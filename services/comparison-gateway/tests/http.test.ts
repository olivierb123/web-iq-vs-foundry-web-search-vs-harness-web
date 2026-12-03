import { request as localRequest } from 'node:http';
import type { IncomingHttpHeaders, OutgoingHttpHeaders, Server } from 'node:http';
import { Server as SocketServer } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildPlan, DemoRunRequestSchema, GatewayErrorResponseSchema, GatewayHealthResponseSchema, RequestInputSchema } from '@app/shared';
import type { LiveExecutionRequest } from '@app/shared';
import { createGatewayServer, MAX_BODY_BYTES, startGateway } from '../src/server.ts';
import { parseCliOptions, parseCliPort, runCli } from '../src/cli.ts';
import * as operatorConfig from '../src/operatorConfig.ts';
import { createRealGatewayController } from '../src/realExecutionGate.ts';
import { createDemoApi } from '../src/demoApi.ts';
import { syntheticOperatorConfig, syntheticTransportFixture } from './syntheticFoundry.ts';
import { createSyntheticTestController } from '../src/executionGate.ts';
import type { SyntheticConfigurationIdentity, SyntheticExecutionContext, SyntheticProviderAdapter } from '../src/executionGate.ts';
import type { GatewayHttpController } from '../src/server.ts';

interface HttpResult {
  readonly status: number;
  readonly headers: IncomingHttpHeaders;
  readonly text: string;
  readonly body: unknown;
}

async function closeServer(server: Server): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.close(error => { if (error) reject(error); else resolve(); });
    server.closeAllConnections();
  });
}

async function withLoopbackServer(action: (port: number) => Promise<void>, controller?: GatewayHttpController): Promise<void> {
  const server = createGatewayServer(controller);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('SYNTHETIC loopback test listener unavailable');
    await action(address.port);
  } finally { await closeServer(server); }
}

async function callLocal(port: number, options: {
  method?: string; path?: string; body?: string | Buffer; headers?: OutgoingHttpHeaders | readonly string[];
} = {}): Promise<HttpResult> {
  return new Promise<HttpResult>((resolve, reject) => {
    const request = localRequest({
      hostname: '127.0.0.1', port, setHost: false, agent: false, method: options.method ?? 'GET', path: options.path ?? '/api/health',
      headers: options.headers ?? { Host: `127.0.0.1:${port}`, 'Content-Type': 'application/json', Connection: 'close' },
    }, response => {
      const chunks: Buffer[] = [];
      response.on('data', (chunk: Buffer) => { chunks.push(chunk); });
      response.on('error', reject);
      response.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let body: unknown;
        try { body = text ? JSON.parse(text) : null; }
        catch { reject(new Error('SYNTHETIC loopback test received non-JSON')); return; }
        resolve({ status: response.statusCode ?? 0, headers: response.headers, text, body });
      });
    });
    request.on('error', reject);
    request.end(options.body);
  });
}

function syntheticHttpFixture() {
  const now = Date.parse('2026-12-01T00:00:00.000Z');
  const provider: SyntheticProviderAdapter = {
    kind: 'SYNTHETIC_TEST_PROVIDER',
    review: vi.fn(async (configuration: SyntheticConfigurationIdentity, expectation) => ({
      kind: 'SYNTHETIC_TEST_VERIFICATION', verified: true, configuration, ...expectation,
      engineIdentity: 'SYNTHETIC_ENGINE', supportedCapabilities: ['search'], allowedEventNames: [],
    })),
    readiness: vi.fn((context: SyntheticExecutionContext) => ({
      kind: 'SYNTHETIC_TEST_READINESS', ready: true, configuration: context.configuration,
      configurationReviewRef: context.configurationReviewRef, outboundStages: ['search'], publicEgressVerified: true, sourcePolicyVerified: true,
    })),
    execute: vi.fn(async () => { throw new Error('SYNTHETIC_PRIVATE_PROVIDER_ERROR stack endpoint token'); }),
  };
  const controller = createSyntheticTestController({ liveEnabled: true, now: () => now, configurations: [{
    routeId: 'web-iq', configurationRef: 'SYNTHETIC_HTTP_CONFIG', identity: 'SYNTHETIC_HTTP_IDENTITY', revision: 'revision_1', provider,
  }] });
  async function authorize(): Promise<LiveExecutionRequest> {
    const review = await controller.reviewConfiguration({ route: 'web-iq', configurationRef: 'SYNTHETIC_HTTP_CONFIG' });
    if (!review.review) throw new Error('SYNTHETIC HTTP fixture requires a review');
    const approval = controller.issueFiniteApproval({ route: 'web-iq', configurationReviewRef: review.review.reference, maxAttempts: 1, expiresAt: now + 1000 });
    const request = RequestInputSchema.parse({ routeId: 'web-iq', question: 'SYNTHETIC TEST ONLY' });
    return {
      request, approvalRef: approval.reference,
      consentEnvelope: { confirmed: true, routeId: 'web-iq', exactRequest: request, configurationReviewRef: review.review.reference,
        finiteApprovalRef: approval.reference, outboundStages: buildPlan(request).outboundSteps.map(step => step.stage) },
    };
  }
  return { provider, controller, authorize };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('local-only default HTTP composition', () => {
  it('serves the thin API with exact consent and origin checks but no gateway handshake', async () => {
    const runtime = syntheticTransportFixture();
    const demo = createDemoApi({ ...syntheticOperatorConfig(), manualTestingEnabled: true }, runtime.options);
    const request = RequestInputSchema.parse({ routeId: 'foundry-direct', question: 'SYNTHETIC thin HTTP request' });
    const payload = DemoRunRequestSchema.parse({ request, consent: { confirmed: true, exactRequest: request, outboundStages: ['search'] } });
    await withLoopbackServer(async port => {
      const status = await callLocal(port, { path: '/api/status' });
      expect(status.status).toBe(200);
      expect(status.body).toMatchObject({ ready: true });
      expect(runtime.fetchTransport).not.toHaveBeenCalled();
      const missing = await callLocal(port, { path: '/api/run', method: 'POST', body: JSON.stringify({ request }) });
      expect(missing.status).toBe(403);
      expect(runtime.fetchTransport).not.toHaveBeenCalled();
      const result = await callLocal(port, { path: '/api/run', method: 'POST', body: JSON.stringify(payload) });
      expect(result.status).toBe(200);
      expect(result.body).toMatchObject({ executionRecord: { routeId: 'foundry-direct', status: 'completed', request } });
      expect(result.headers['cache-control']).toBe('no-store');
      const calls = runtime.fetchTransport.mock.calls.length;
      expect((await callLocal(port, { path: '/api/run', method: 'POST', body: JSON.stringify(payload),
        headers: { Host: `127.0.0.1:${port}`, Origin: 'https://evil.example', 'Content-Type': 'application/json' } })).status).toBe(403);
      expect((await callLocal(port, { path: '/api/run?approvalRef=FORGED', method: 'POST', body: JSON.stringify(payload) })).status).toBe(404);
      expect((await callLocal(port, { path: '/api/run' })).status).toBe(405);
      expect(runtime.fetchTransport).toHaveBeenCalledTimes(calls);
    }, demo.controller);
  });

  it('serves registered completed evidence only through a fixed GET without accepting IDs or POSTs', async () => {
    const fixture = syntheticHttpFixture();
    const result = { executionRecord: { kind: 'actual-provider-evidence' as const, id: 'SYNTHETIC_RECOVERED',
      routeId: 'foundry-direct' as const, status: 'completed' as const, text: 'SYNTHETIC recovered record, not live proof.',
      observedEngine: null, startedAt: null, completedAt: null, sourceDate: null, usage: null, citations: [], events: [] } };
    const recover = vi.fn(async () => result);
    const controller: GatewayHttpController = {
      health: () => fixture.controller.health(), reviewConfiguration: input => fixture.controller.reviewConfiguration(input),
      execute: input => fixture.controller.execute(input), recoverCompletedExecution: recover,
    };
    await withLoopbackServer(async port => {
      const loaded = await callLocal(port, { path: '/api/executions/completed' });
      expect(loaded.status).toBe(200);
      expect(loaded.body).toEqual(result);
      expect(loaded.headers['cache-control']).toBe('no-store');
      expect((await callLocal(port, { path: '/api/executions/completed?responseId=resp_GUESSED' })).status).toBe(404);
      expect((await callLocal(port, { path: '/api/executions/completed', method: 'POST', body: '{}' })).status).toBe(405);
      expect((await callLocal(port, { path: '/api/executions/completed', headers: { Host: `127.0.0.1:${port}`, Origin: 'https://evil.example' } })).status).toBe(403);
    }, controller);
    expect(recover).toHaveBeenCalledTimes(1);
    expect(fixture.provider.execute).not.toHaveBeenCalled();
  });

  it('imports and constructs without starting a listener or probing a provider', async () => {
    const listen = vi.spyOn(SocketServer.prototype, 'listen');
    const fetchGuard = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('SYNTHETIC forbidden fetch'));
    const gateway = await import('../src/index.ts');
    const server = gateway.createGatewayServer();
    expect(server.listening).toBe(false);
    expect(server.address()).toBeNull();
    expect(listen).not.toHaveBeenCalled();
    expect(fetchGuard).not.toHaveBeenCalled();
  });

  it('starts on literal 127.0.0.1 with port 0 and ignores environment enabling', async () => {
    vi.stubEnv('LIVE_EXECUTION_ENABLED', 'true');
    const running = await startGateway({ port: 0 });
    try {
      expect(running.server.address()).toMatchObject({ address: '127.0.0.1', port: running.port });
      const response = await fetch(`${running.url}api/health`);
      expect(response.status).toBe(200);
      const body: unknown = await response.json();
      expect(GatewayHealthResponseSchema.parse(body)).toMatchObject({ liveEnabled: false, configurationStatus: 'unconfigured', providersProbed: false });
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(response.headers.has('access-control-allow-origin')).toBe(false);
    } finally { await running.close(); }
    expect(running.server.listening).toBe(false);
    await running.close();
  });

  it('has provider-free health, an explicit unconfigured review, and default LIVE_DISABLED 409', async () => {
    const fetchGuard = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('SYNTHETIC forbidden provider fetch'));
    await withLoopbackServer(async port => {
      const health = await callLocal(port);
      expect(health.status).toBe(200);
      expect(GatewayHealthResponseSchema.parse(health.body).routes).toHaveLength(5);
      const review = await callLocal(port, { method: 'POST', path: '/api/configuration/review', body: JSON.stringify({ route: 'web-iq', configurationRef: 'SYNTHETIC_absent' }) });
      expect(review.status).toBe(200);
      expect(review.body).toMatchObject({ matches: false, evidenceStatus: 'unconfigured', checkedAt: null, review: null });
      const execute = await callLocal(port, { method: 'POST', path: '/api/live/execute', body: '{}' });
      expect(execute.status).toBe(409);
      expect(GatewayErrorResponseSchema.parse(execute.body).error.code).toBe('LIVE_DISABLED');
      for (const response of [health, review, execute]) {
        expect(response.headers['cache-control']).toBe('no-store');
        expect(response.headers['x-content-type-options']).toBe('nosniff');
        expect(response.headers['access-control-allow-origin']).toBeUndefined();
      }
    });
    expect(fetchGuard).not.toHaveBeenCalled();
  });

  it('does not probe an injected SYNTHETIC adapter during HTTP health', async () => {
    const fixture = syntheticHttpFixture();
    await withLoopbackServer(async port => { expect((await callLocal(port)).status).toBe(200); }, fixture.controller);
    expect(fixture.provider.review).not.toHaveBeenCalled();
    expect(fixture.provider.readiness).not.toHaveBeenCalled();
    expect(fixture.provider.execute).not.toHaveBeenCalled();
  });

  it.each(['/api/approvals', '/api/live/approve', '/api/configuration', '/api/live/execute/extra'])('does not expose authority or extra route %s', async path => {
    await withLoopbackServer(async port => {
      const response = await callLocal(port, { method: 'POST', path, body: '{}' });
      expect(response.status).toBe(404);
      expect(GatewayErrorResponseSchema.parse(response.body).error.code).toBe('NOT_FOUND');
    });
  });

  it.each([
    ['POST', '/api/health', 'GET'], ['GET', '/api/configuration/review', 'POST'],
    ['GET', '/api/live/execute', 'POST'], ['OPTIONS', '/api/live/execute', 'POST'],
  ])('rejects %s %s without permissive CORS', async (method, path, allowed) => {
    await withLoopbackServer(async port => {
      const response = await callLocal(port, { method, path });
      expect(response.status).toBe(405);
      expect(response.headers.allow).toBe(allowed);
      expect(response.headers['access-control-allow-origin']).toBeUndefined();
      expect(response.headers['access-control-allow-methods']).toBeUndefined();
      expect(GatewayErrorResponseSchema.parse(response.body).error.code).toBe('METHOD_NOT_ALLOWED');
    });
  });
});

describe('DNS-rebinding and same-origin HTTP boundary', () => {
  it.each(['localhost:32895', '127.0.0.1:32895', '[::1]:32895', 'localhost', 'localhost:65535'])('accepts preserved frontend authority %s without matching the gateway listen port', async authority => {
    await withLoopbackServer(async port => {
      const response = await callLocal(port, { headers: { Host: authority, Origin: `http://${authority}`, Connection: 'close' } });
      expect(response.status).toBe(200);
    });
  });

  it.each([
    'evil.example', '127.0.0.1.evil.example:32895', '0.0.0.0:32895', '127.1:32895', '2130706433:32895',
    'localhost:0', 'localhost:65536', 'localhost:-1', 'localhost:32895@evil.example', 'user@localhost:32895', '[::]:32895', 'localhost.:32895',
  ])('rejects rebinding or malformed Host %s', async authority => {
    await withLoopbackServer(async port => {
      const response = await callLocal(port, { headers: { Host: authority, Connection: 'close' } });
      expect(response.status).toBe(403);
      expect(GatewayErrorResponseSchema.parse(response.body).error.code).toBe('ORIGIN_FORBIDDEN');
      expect(response.text).not.toContain(authority);
    });
  });

  it.each(['https://evil.example', 'http://localhost:32896', 'http://127.0.0.1:32895', 'null', 'http://localhost:32895/path', 'http://user:secret@localhost:32895'])('rejects mismatched or non-origin Origin %s', async origin => {
    await withLoopbackServer(async port => {
      const response = await callLocal(port, { headers: { Host: 'localhost:32895', Origin: origin, Connection: 'close' } });
      expect(response.status).toBe(403);
      const error = GatewayErrorResponseSchema.parse(response.body).error;
      expect(error.code).toBe('ORIGIN_FORBIDDEN');
      expect(error.message).not.toContain(origin);
    });
  });

  it('blocks cross-site browser metadata even when Origin is omitted', async () => {
    await withLoopbackServer(async port => {
      const response = await callLocal(port, { headers: { Host: `localhost:${port}`, 'Sec-Fetch-Site': 'cross-site', Connection: 'close' } });
      expect(response.status).toBe(403);
    });
  });

  it('rejects duplicate Host and Origin headers', async () => {
    await withLoopbackServer(async port => {
      for (const headers of [
        ['Host', 'localhost:32895', 'Host', 'evil.example', 'Connection', 'close'],
        ['Host', 'localhost:32895', 'Origin', 'http://localhost:32895', 'Origin', 'https://evil.example', 'Connection', 'close'],
      ]) {
        const response = await callLocal(port, { headers });
        expect([400, 403]).toContain(response.status);
        expect(GatewayErrorResponseSchema.safeParse(response.body).success).toBe(true);
      }
    });
  });

  it.each(['http://evil.example/api/health', '//evil.example/api/health'])('rejects absolute or network-path targets %s', async path => {
    await withLoopbackServer(async port => { expect((await callLocal(port, { path })).status).toBe(404); });
  });
});

describe('bounded JSON and sanitized SYNTHETIC provider failures', () => {
  it.each(['missing-content-type', 'compressed-body'] as const)('rejects %s without provider work', async variant => {
    await withLoopbackServer(async port => {
      const response = await callLocal(port, { method: 'POST', path: '/api/configuration/review', body: '{}', headers: {
        Host: `127.0.0.1:${port}`, ...(variant === 'compressed-body' ? { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' } : {}),
      } });
      expect(response.status).toBe(415);
      expect(GatewayErrorResponseSchema.parse(response.body).error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
    });
  });

  it.each(['text/plain', 'application/x-www-form-urlencoded', 'application/json; charset=iso-8859-1', 'application/json; boundary=SYNTHETIC'])('rejects unsupported content type %s', async contentType => {
    await withLoopbackServer(async port => {
      const response = await callLocal(port, { method: 'POST', path: '/api/configuration/review', body: '{}', headers: { Host: `127.0.0.1:${port}`, 'Content-Type': contentType } });
      expect(response.status).toBe(415);
      expect(GatewayErrorResponseSchema.parse(response.body).error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
    });
  });

  it.each(['', '{"SYNTHETIC_PRIVATE":', '{"route":"web-iq",}', Buffer.from([0xc3, 0x28])])('rejects malformed or non-UTF-8 JSON without reflecting it', async body => {
    await withLoopbackServer(async port => {
      const response = await callLocal(port, { method: 'POST', path: '/api/configuration/review', body });
      expect(response.status).toBe(400);
      expect(GatewayErrorResponseSchema.parse(response.body).error.code).toBe('VALIDATION_ERROR');
      expect(response.text).not.toContain('SYNTHETIC_PRIVATE');
    });
  });

  it.each(['null', '[]', '"SYNTHETIC_PRIVATE"', '123'])('rejects a non-object JSON body %s', async body => {
    await withLoopbackServer(async port => {
      const response = await callLocal(port, { method: 'POST', path: '/api/configuration/review', body });
      expect(response.status).toBe(422);
    });
  });

  it.each([false, true])('bounds declared and chunked bodies at 256 KiB (chunked=%s)', async chunked => {
    await withLoopbackServer(async port => {
      const response = await callLocal(port, {
        method: 'POST', path: '/api/configuration/review', body: JSON.stringify({ value: 'S'.repeat(MAX_BODY_BYTES) }),
        headers: { Host: `127.0.0.1:${port}`, 'Content-Type': 'application/json', ...(chunked ? { 'Transfer-Encoding': 'chunked' } : {}) },
      });
      expect(response.status).toBe(413);
      expect(GatewayErrorResponseSchema.parse(response.body).error.code).toBe('VALIDATION_ERROR');
    });
  });

  it('accepts a bounded large editor body but rejects extra configuration schema fields', async () => {
    await withLoopbackServer(async port => {
      const response = await callLocal(port, { method: 'POST', path: '/api/configuration/review', body: JSON.stringify({
        route: 'web-iq', configurationRef: 'SYNTHETIC_absent', privateEndpoint: 'S'.repeat(100_000),
      }) });
      expect(response.status).toBe(422);
      expect(GatewayErrorResponseSchema.parse(response.body).error.details).toBeNull();
      expect(response.text).not.toContain('privateEndpoint');
    });
  });

  it('permits preserved same-origin frontend POSTs without granting live authority', async () => {
    await withLoopbackServer(async port => {
      const response = await callLocal(port, { method: 'POST', path: '/api/live/execute', body: '{}', headers: {
        Host: 'localhost:32895', Origin: 'http://localhost:32895', 'Content-Type': 'application/json; charset=utf-8', Connection: 'close',
      } });
      expect(response.status).toBe(409);
      expect(GatewayErrorResponseSchema.parse(response.body).error.code).toBe('LIVE_DISABLED');
    });
  });

  it('performs configuration verification only after an explicit HTTP review', async () => {
    const fixture = syntheticHttpFixture();
    await withLoopbackServer(async port => {
      await callLocal(port);
      expect(fixture.provider.review).not.toHaveBeenCalled();
      const response = await callLocal(port, { method: 'POST', path: '/api/configuration/review', body: JSON.stringify({ route: 'web-iq', configurationRef: 'SYNTHETIC_HTTP_CONFIG' }) });
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ matches: true, evidenceStatus: 'reviewed' });
      expect(fixture.provider.review).toHaveBeenCalledTimes(1);
      expect(fixture.provider.execute).not.toHaveBeenCalled();
    }, fixture.controller);
  });

  it('rejects strict live schemas and missing consent without reserving authority', async () => {
    const fixture = syntheticHttpFixture();
    const payload = await fixture.authorize();
    await withLoopbackServer(async port => {
      const extra = await callLocal(port, { method: 'POST', path: '/api/live/execute', body: JSON.stringify({ ...payload, privatePayload: 'SYNTHETIC_PRIVATE' }) });
      expect(extra.status).toBe(422);
      const missing = await callLocal(port, { method: 'POST', path: '/api/live/execute', body: JSON.stringify({ request: payload.request, approvalRef: payload.approvalRef }) });
      expect(missing.status).toBe(403);
      expect(fixture.controller.health().routes[0].approval?.remainingAttempts).toBe(1);
      expect(fixture.provider.execute).not.toHaveBeenCalled();
    }, fixture.controller);
  });

  it('never sends raw SYNTHETIC provider errors, stacks, unknown bodies or logs', async () => {
    const fixture = syntheticHttpFixture();
    const payload = await fixture.authorize();
    const logs = [vi.spyOn(console, 'log'), vi.spyOn(console, 'warn'), vi.spyOn(console, 'error')];
    await withLoopbackServer(async port => {
      const response = await callLocal(port, { method: 'POST', path: '/api/live/execute', body: JSON.stringify(payload) });
      expect(response.status).toBe(502);
      expect(GatewayErrorResponseSchema.parse(response.body).error).toMatchObject({ code: 'PROVIDER_FAILURE', details: null });
      expect(response.text).not.toMatch(/SYNTHETIC_PRIVATE|endpoint|token|stack/);
      expect(fixture.controller.health().liveEnabled).toBe(false);
      for (const log of logs) expect(log).not.toHaveBeenCalled();
    }, fixture.controller);
  });
});

describe('default-disabled CLI', () => {
  it('parses only explicit metadata-config and opt-in operator stdin flags', () => {
    expect(parseCliOptions(['--config', 'services/comparison-gateway/operator/metadata.json', '--port=0', '--operator-stdin']))
      .toEqual({ configPath: 'services/comparison-gateway/operator/metadata.json', port: 0, operatorStdin: true });
    for (const args of [['--operator-stdin'], ['--config'], ['--config='], ['--config', 'one', '--config', 'two'], ['--port=1', '--port=2'], ['--operator-stdin', '--operator-stdin']]) {
      expect(() => parseCliOptions(args)).toThrowError();
    }
  });

  it.each(['../sibling/.env', '.env', '/home/olivi/another-demo/config.json', 'https://evil.example/config.json'])('rejects disallowed config path %s before reading a config', async path => {
    await expect(operatorConfig.loadOperatorConfig(path)).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('starts configured CLI metadata-only without credentials, reviews, provider calls or approvals', async () => {
    const fetchGuard = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('SYNTHETIC no external network'));
    const output = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    const load = vi.spyOn(operatorConfig, 'loadOperatorConfig').mockResolvedValue(operatorConfig.parseOperatorConfig(syntheticOperatorConfig()));
    const running = await runCli(['--port=0', '--config', 'SYNTHETIC_INJECTED_METADATA_ONLY']);
    try {
      expect(load).toHaveBeenCalledExactlyOnceWith('SYNTHETIC_INJECTED_METADATA_ONLY');
      expect(running.controller.health()).toMatchObject({ liveEnabled: false, configurationStatus: 'unverified', providersProbed: false });
      expect(running.controller.health().routes.every(route => route.approval === null && route.review === null)).toBe(true);
      expect(fetchGuard).not.toHaveBeenCalled();
      expect(output).toHaveBeenCalledWith(expect.stringContaining('live execution disabled until explicit review and private finite approval'));
    } finally { await running.close(); }
    expect(running.server.listening).toBe(false);
  });

  it('offers no HTTP grant route even on an explicitly configured real-controller path', async () => {
    const fixture = syntheticTransportFixture();
    const { controller } = createRealGatewayController(syntheticOperatorConfig(), fixture.options);
    await withLoopbackServer(async port => {
      for (const path of ['/api/approvals', '/api/operator', '/api/live/approve', '/api/operator/approve']) {
        const result = await callLocal(port, { method: 'POST', path, body: '{"command":"approve"}' });
        expect(result.status).toBe(404);
      }
    }, controller);
    expect(fixture.getToken).not.toHaveBeenCalled();
    expect(fixture.fetchTransport).not.toHaveBeenCalled();
  });

  it.each([
    { args: [], expected: 8787 }, { args: ['--port', '0'], expected: 0 }, { args: ['--port=12345'], expected: 12345 },
  ])('supports bounded port syntax $args', ({ args, expected }) => {
    expect(parseCliPort(args)).toBe(expected);
  });

  it.each([
    { args: ['--host', '0.0.0.0'] }, { args: ['--live'] }, { args: ['--port', '-1'] },
    { args: ['--port', '65536'] }, { args: ['--port', 'NaN'] }, { args: ['--port', '0', '--live'] },
  ])('rejects unsupported or unsafe arguments $args', ({ args }) => {
    expect(() => parseCliPort(args)).toThrowError();
  });

  it('prints only a local URL and disabled state and closes its ephemeral test listener', async () => {
    vi.stubEnv('LIVE_EXECUTION_ENABLED', 'true');
    const output = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    const running = await runCli(['--port', '0']);
    try {
      expect(running.controller.health().liveEnabled).toBe(false);
      expect(output).toHaveBeenCalledExactlyOnceWith(`Local comparison gateway: ${running.url} (live execution disabled; providers unconfigured)\n`);
      expect(running.server.address()).toMatchObject({ address: '127.0.0.1' });
    } finally { await running.close(); }
    expect(running.server.listening).toBe(false);
  });
});