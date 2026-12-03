import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { createGatewayController } from './executionGate.ts';
import type { GatewayController } from './executionGate.ts';
import { GatewayError, sanitizeError } from './errors.ts';
import type { DemoStatusResponse, LiveExecutionResponse } from '@app/shared';

export const MAX_BODY_BYTES = 256 * 1024;
export const DEFAULT_GATEWAY_PORT = 8787;
const methods = new Map([
  ['/api/status', 'GET'],
  ['/api/run', 'POST'],
  ['/api/health', 'GET'],
  ['/api/configuration/review', 'POST'],
  ['/api/live/execute', 'POST'],
  ['/api/executions/completed', 'GET'],
]);

export type GatewayHttpController = Pick<GatewayController, 'health' | 'reviewConfiguration' | 'execute'> & {
  demoStatus?(): DemoStatusResponse;
  runDemo?(input: unknown): Promise<LiveExecutionResponse>;
  recoverCompletedExecution?(): Promise<LiveExecutionResponse>;
};

function loopbackAuthority(value: string): string {
  const parsed = /^(localhost|127\.0\.0\.1|\[::1\])(?::([1-9]\d{0,4}))?$/i.exec(value);
  if (!parsed || (parsed[2] !== undefined && Number(parsed[2]) > 65535)) throw new GatewayError('ORIGIN_FORBIDDEN');
  return value.toLowerCase();
}

function protectLocalOrigin(request: IncomingMessage): string {
  const remoteAddress = request.socket.remoteAddress;
  if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remoteAddress ?? '')) throw new GatewayError('ORIGIN_FORBIDDEN');
  const counts = new Map<string, number>();
  for (let index = 0; index < request.rawHeaders.length; index += 2) {
    const name = request.rawHeaders[index].toLowerCase();
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  if (counts.get('host') !== 1 || (counts.get('origin') ?? 0) > 1 || (counts.get('content-type') ?? 0) > 1) {
    throw new GatewayError('ORIGIN_FORBIDDEN');
  }
  if (typeof request.headers.host !== 'string') throw new GatewayError('ORIGIN_FORBIDDEN');
  const authority = loopbackAuthority(request.headers.host);
  const fetchSite = request.headers['sec-fetch-site'];
  if (fetchSite !== undefined && !['none', 'same-origin', 'same-site'].includes(String(fetchSite))) {
    throw new GatewayError('ORIGIN_FORBIDDEN');
  }
  const origin = request.headers.origin;
  if (origin === undefined) return authority;
  if (typeof origin !== 'string') throw new GatewayError('ORIGIN_FORBIDDEN');
  let parsedOrigin: URL;
  try { parsedOrigin = new URL(origin); }
  catch { throw new GatewayError('ORIGIN_FORBIDDEN'); }
  if (!['http:', 'https:'].includes(parsedOrigin.protocol) || parsedOrigin.origin !== origin) throw new GatewayError('ORIGIN_FORBIDDEN');
  loopbackAuthority(parsedOrigin.host);
  const expectedHost = new URL(`${parsedOrigin.protocol}//${authority}`).host;
  if (parsedOrigin.host !== expectedHost) throw new GatewayError('ORIGIN_FORBIDDEN');
  return authority;
}

async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  const contentType = request.headers['content-type'];
  if (typeof contentType !== 'string' || !/^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?\s*$/i.test(contentType)
    || (request.headers['content-encoding'] !== undefined && request.headers['content-encoding'] !== 'identity')) {
    throw new GatewayError('UNSUPPORTED_MEDIA_TYPE');
  }
  if (Number(request.headers['content-length']) > MAX_BODY_BYTES) throw new GatewayError('VALIDATION_ERROR', 413);
  const chunks: Buffer[] = [];
  let bytes = 0;
  try {
    for await (const chunk of request.iterator({ destroyOnReturn: false }) as AsyncIterable<unknown>) {
      if (!Buffer.isBuffer(chunk) && typeof chunk !== 'string') throw new GatewayError('VALIDATION_ERROR', 400);
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      bytes += buffer.length;
      if (bytes > MAX_BODY_BYTES) throw new GatewayError('VALIDATION_ERROR', 413);
      chunks.push(buffer);
    }
  } catch (error) {
    if (error instanceof GatewayError) throw error;
    throw new GatewayError('VALIDATION_ERROR', 400);
  }
  let body: unknown;
  try { body = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(Buffer.concat(chunks, bytes))); }
  catch { throw new GatewayError('VALIDATION_ERROR', 400); }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) throw new GatewayError('VALIDATION_ERROR');
  return body;
}

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.statusCode = status;
  response.end(JSON.stringify(body));
}

async function handleRequest(request: IncomingMessage, response: ServerResponse, controller: GatewayHttpController): Promise<void> {
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Pragma', 'no-cache');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'no-referrer');
  try {
    const authority = protectLocalOrigin(request);
    const target = request.url ?? '';
    if (!target.startsWith('/') || target.startsWith('//') || target.includes('#')) throw new GatewayError('NOT_FOUND');
    const parsedUrl = new URL(target, `http://${authority}`);
    if (parsedUrl.host !== new URL(`http://${authority}`).host) throw new GatewayError('NOT_FOUND');
    const path = parsedUrl.pathname;
    const expectedMethod = methods.get(path);
    if (!expectedMethod) throw new GatewayError('NOT_FOUND');
    if (request.method !== expectedMethod) {
      response.setHeader('Allow', expectedMethod);
      throw new GatewayError('METHOD_NOT_ALLOWED');
    }
    if ((path === '/api/status' || path === '/api/run') && parsedUrl.search) throw new GatewayError('NOT_FOUND');
    if (path === '/api/health' || path === '/api/status' || path === '/api/executions/completed') {
      if (Number(request.headers['content-length']) > 0 || request.headers['transfer-encoding'] !== undefined) throw new GatewayError('VALIDATION_ERROR', 400);
      if (path === '/api/status') {
        sendJson(response, 200, controller.demoStatus ? controller.demoStatus() : { ready: false,
          routes: controller.health().routes.map(route => ({ routeId: route.routeId, configured: false })) });
      } else if (path === '/api/executions/completed') {
        if (parsedUrl.search || !controller.recoverCompletedExecution) throw new GatewayError('NOT_FOUND');
        sendJson(response, 200, await controller.recoverCompletedExecution());
      } else sendJson(response, 200, controller.health());
      return;
    }
    const body = await readJsonBody(request);
    if (path === '/api/run') {
      if (!controller.runDemo) throw new GatewayError('LIVE_DISABLED');
      sendJson(response, 200, await controller.runDemo(body));
      return;
    }
    const result = path === '/api/configuration/review' ? await controller.reviewConfiguration(body) : await controller.execute(body);
    sendJson(response, 200, result);
  } catch (error) {
    request.resume();
    const safe = sanitizeError(error);
    response.setHeader('Connection', 'close');
    sendJson(response, safe.status, safe.body);
  }
}

export function createGatewayServer(controller: GatewayHttpController = createGatewayController()): Server {
  const server = createServer({ maxHeaderSize: 16 * 1024 }, (request, response) => {
    void handleRequest(request, response, controller);
  });
  server.headersTimeout = 10_000;
  server.requestTimeout = 15_000;
  server.keepAliveTimeout = 1000;
  server.on('clientError', (_error, socket) => {
    if (!socket.writable || socket.destroyed) { socket.destroy(); return; }
    const body = JSON.stringify(sanitizeError(new GatewayError('VALIDATION_ERROR', 400)).body);
    socket.end(`HTTP/1.1 400 Bad Request\r\nContent-Type: application/json; charset=utf-8\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\nContent-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
  });
  return server;
}

export interface RunningGateway {
  readonly server: Server;
  readonly controller: GatewayHttpController;
  readonly port: number;
  readonly url: string;
  close(): Promise<void>;
}

export async function startGateway(options: { readonly port?: number; readonly controller?: GatewayHttpController } = {}): Promise<RunningGateway> {
  const port = options.port ?? DEFAULT_GATEWAY_PORT;
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new GatewayError('VALIDATION_ERROR');
  const controller = options.controller ?? createGatewayController();
  const server = createGatewayServer(controller);
  await new Promise<void>((resolve, reject) => {
    const onError = () => { reject(new GatewayError('GATEWAY_UNAVAILABLE')); };
    server.once('error', onError);
    server.listen({ host: '127.0.0.1', port, exclusive: true }, () => {
      server.off('error', onError);
      resolve();
    });
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new GatewayError('GATEWAY_UNAVAILABLE');
  let closing: Promise<void> | undefined;
  return {
    server, controller, port: address.port, url: `http://127.0.0.1:${address.port}/`,
    close: () => closing ??= new Promise<void>((resolve, reject) => {
      server.close(error => { if (error) reject(new GatewayError('GATEWAY_UNAVAILABLE')); else resolve(); });
      server.closeAllConnections();
    }),
  };
}