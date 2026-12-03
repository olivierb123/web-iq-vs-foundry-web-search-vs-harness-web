import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { z as schema } from 'zod';
import { buildPlan, ExecutionRecordSchema, ProviderDiagnosticSchema } from '@app/shared';
import type { ExecutionRecord, NormalizedRequestInput, ProviderDiagnostic } from '@app/shared';
import { GatewayError } from './errors.ts';
import type { OperatorConfig } from './operatorConfig.ts';
import { safeCitationUrl } from './publicEgress.ts';

const MAX_BYTES = 1024 * 1024;
const credentialsSchema = schema.object({ apiKey: schema.string().min(1).max(4096)
  .refine(value => value === value.trim() && !/[\r\n]/.test(value)) }).strict();
const citationSchema = schema.object({ url: schema.string().max(8192), title: schema.string().max(2048).nullable().optional(),
  lastUpdatedAt: schema.string().max(128).nullable().optional(), isAdult: schema.literal(false).optional() }).passthrough();
const resultSchema = schema.object({ evidence: schema.object({ type: schema.enum(['text', 'text/news']),
  content: schema.string().max(500000) }).passthrough(), citations: schema.array(citationSchema).max(50) }).passthrough();
const responseSchema = schema.object({ results: schema.array(resultSchema).max(100),
  scopeApplied: schema.boolean().nullable().optional(), traceId: schema.string().regex(/^[A-Za-z0-9_-]{1,128}$/) }).passthrough();

export function normalizeWebIqError(input: unknown, status: number, secret: string): ProviderDiagnostic {
  const parsed = schema.object({ errorCode: schema.string().max(128).optional(), traceId: schema.string().max(256).optional(),
    userMessage: schema.string().max(8192).optional(), technicalDetails: schema.string().max(8192).optional() }).passthrough().safeParse(input);
  const candidate = parsed.success ? parsed.data : {};
  const code = ProviderDiagnosticSchema.shape.code.safeParse(candidate.errorCode);
  const traceId = candidate.traceId && /^[A-Za-z0-9_-]{1,128}$/.test(candidate.traceId)
    && (!secret || !candidate.traceId.includes(secret)) ? candidate.traceId : null;
  const text = `${candidate.userMessage ?? ''} ${candidate.technicalDetails ?? ''}`;
  const parameters = ProviderDiagnosticSchema.shape.parameter.unwrap().options;
  const parameter = parameters.find(name => new RegExp(`\\b${name}\\b`, 'i').test(text)) ?? null;
  return ProviderDiagnosticSchema.parse({ provider: 'web-iq', httpStatus: status,
    code: code.success ? code.data : 'Unknown', parameter, traceId });
}

async function readErrorDiagnostic(response: Response, secret: string): Promise<ProviderDiagnostic> {
  const reader = response.body?.getReader();
  let payload: unknown;
  if (reader) {
    const chunks: Uint8Array[] = [];
    let bytes = 0;
    try {
      for (;;) {
        const item = await reader.read();
        if (item.done) break;
        bytes += item.value.byteLength;
        if (bytes > 32768) throw new Error('Error response too large');
        chunks.push(item.value);
      }
      payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, bytes)));
    } catch { payload = null; }
    finally { await reader.cancel().catch(() => undefined); reader.releaseLock(); }
  }
  return normalizeWebIqError(payload, response.status, secret);
}

export interface WebIqTransportOptions {
  readonly fetch?: typeof globalThis.fetch;
  readonly credentials?: () => Promise<unknown>;
}

async function loadCredentials(): Promise<unknown> {
  try {
    const handle = await open(new URL('../operator/webiq-credentials.json', import.meta.url), constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.size > 8192 || (stat.mode & 0o077) !== 0) throw new GatewayError('CONFIGURATION_UNVERIFIED');
      return JSON.parse(await handle.readFile('utf8')) as unknown;
    } finally { await handle.close(); }
  } catch { throw new GatewayError('CONFIGURATION_UNVERIFIED'); }
}

export function buildWebIqBody(request: Readonly<NormalizedRequestInput>): Record<string, unknown> {
  if (request.routeId !== 'web-iq' || request.question.length > 1000 || request.resultTypes.length === 0
    || new Set(request.resultTypes).size !== request.resultTypes.length) throw new GatewayError('VALIDATION_ERROR');
  const policy = buildPlan(request).sourcePolicy;
  if (policy.mode === 'sites' && request.resultTypes.includes('News')) throw new GatewayError('VALIDATION_ERROR');
  return {
    query: request.question, mode: 'lite', maxResponseLength: 1500, maxCitations: 5,
    responseFilter: request.resultTypes.map(type => type.toLowerCase()),
    ...(policy.mode === 'scope' ? { scopeName: policy.scopeName, failOnMissingScope: true } : {}),
    ...(policy.mode === 'sites' ? { includeSites: policy.effectiveIncludeSites, excludeSites: policy.excludeSites } : {}),
  };
}

export function normalizeWebIqResponse(input: unknown, request: Readonly<NormalizedRequestInput>): ExecutionRecord {
  const parsed = responseSchema.safeParse(input);
  if (!parsed.success) {
    process.stderr.write(`${JSON.stringify({ kind: 'webiq_response_schema_rejected', issues: parsed.error.issues.slice(0, 20)
      .map(issue => ({ code: issue.code, path: issue.path.map(part => typeof part === 'number' ? part
        : /^[A-Za-z0-9_]{1,64}$/.test(String(part)) ? String(part) : 'field').join('.') })) })}\n`);
    throw new GatewayError('PROVIDER_FAILURE');
  }
  const actual = parsed.data;
  if (request.sourceMode === 'scope' && actual.scopeApplied !== true) throw new GatewayError('PROVIDER_FAILURE');
  const citations = new Map<string, { id: string; title: string; url: string; sourceDate: string | null; origin: 'returned-provider-evidence' }>();
  for (const result of actual.results) {
    if ((result.evidence.type === 'text' && !request.resultTypes.includes('Web'))
      || (result.evidence.type === 'text/news' && !request.resultTypes.includes('News'))) throw new GatewayError('PROVIDER_FAILURE');
    for (const source of result.citations) {
      const url = safeCitationUrl(source.url);
      if (!citations.has(url)) citations.set(url, { id: `citation_${citations.size + 1}`, title: source.title ?? '', url,
        sourceDate: source.lastUpdatedAt?.trim() ? source.lastUpdatedAt : null, origin: 'returned-provider-evidence' });
    }
  }
  if (actual.results.length && citations.size === 0) throw new GatewayError('PROVIDER_FAILURE');
  const records = [...citations.values()];
  return ExecutionRecordSchema.parse({
    kind: 'actual-provider-evidence', id: `webiq_${actual.traceId}`, routeId: 'web-iq', stage: 'search', status: 'completed',
    text: records.length ? records.map(source => `${source.title || source.url}\n${source.url}`).join('\n\n') : 'No results returned.',
    observedEngine: 'Microsoft Web IQ Auto API', startedAt: null, completedAt: null, sourceDate: null, usage: null,
    citations: records, events: [], sourcePolicyResult: { requestedMode: request.sourceMode,
      scopeName: request.sourceMode === 'scope' ? request.scopeName : null, scopeApplied: actual.scopeApplied ?? null },
  });
}

export class WebIqTransport {
  readonly #config: Readonly<OperatorConfig>;
  readonly #resource: () => Promise<unknown>;
  readonly #fetch: typeof globalThis.fetch;
  readonly #credentials: () => Promise<unknown>;

  constructor(config: Readonly<OperatorConfig>, readResource: () => Promise<unknown>, options: WebIqTransportOptions = {}) {
    this.#config = config;
    this.#resource = readResource;
    this.#fetch = options.fetch ?? globalThis.fetch;
    this.#credentials = options.credentials ?? loadCredentials;
  }

  async #review(): Promise<{ fingerprint: string; apiKey: string }> {
    const config = this.#config.webIq;
    if (!config) throw new GatewayError('CONFIGURATION_UNVERIFIED');
    const credentials = credentialsSchema.safeParse(await this.#credentials());
    if (!credentials.success) throw new GatewayError('CONFIGURATION_UNVERIFIED');
    const resource = schema.object({ id: schema.string(), location: schema.literal('global'), kind: schema.literal('WebIQ.Grounding'),
      sku: schema.object({ name: schema.literal('G3') }), properties: schema.object({ provisioningState: schema.literal('Succeeded') }) })
      .safeParse(await this.#resource());
    if (!resource.success || resource.data.id.toLowerCase() !== config.resourceId.toLowerCase()) throw new GatewayError('CONFIGURATION_UNVERIFIED');
    return { apiKey: credentials.data.apiKey,
      fingerprint: createHash('sha256').update(JSON.stringify({ resource: resource.data, key: credentials.data.apiKey })).digest('hex') };
  }

  async review(): Promise<{ fingerprint: string }> {
    const { fingerprint } = await this.#review();
    return { fingerprint };
  }

  async invoke(request: Readonly<NormalizedRequestInput>, expectedFingerprint: string): Promise<ExecutionRecord> {
    const body = buildWebIqBody(request);
    const reviewed = await this.#review();
    if (reviewed.fingerprint !== expectedFingerprint) throw new GatewayError('CONFIGURATION_UNVERIFIED');
    let response: Response;
    try {
      response = await this.#fetch('https://api.microsoft.ai/v3/auto', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(60000),
        headers: { 'x-apikey': reviewed.apiKey, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body),
      });
    } catch {
      process.stderr.write(`${JSON.stringify({ kind: 'webiq_request_failed', phase: 'network' })}\n`);
      throw new GatewayError('PROVIDER_FAILURE');
    }
    if (!response.ok || response.redirected || !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '')
      || Number(response.headers.get('content-length')) > MAX_BYTES) {
      const details = response.status >= 400 && response.status <= 599 && !response.redirected ? await readErrorDiagnostic(response, reviewed.apiKey) : null;
      process.stderr.write(`${JSON.stringify({ kind: 'webiq_response_rejected', observedAt: new Date().toISOString(), status: response.status,
        redirected: response.redirected, jsonContentType: /^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? ''), details })}\n`);
      if (!details) await response.body?.cancel();
      throw new GatewayError(response.status === 400 ? 'WEB_IQ_BAD_REQUEST' : 'PROVIDER_FAILURE', undefined, details);
    }
    const reader = response.body?.getReader();
    if (!reader) throw new GatewayError('PROVIDER_FAILURE');
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BYTES) throw new GatewayError('PROVIDER_FAILURE');
        chunks.push(value);
      }
    } finally { await reader.cancel(); reader.releaseLock(); }
    let payload: unknown;
    try { payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, size))); }
    catch {
      process.stderr.write(`${JSON.stringify({ kind: 'webiq_response_rejected', status: response.status, phase: 'json-decoding' })}\n`);
      throw new GatewayError('PROVIDER_FAILURE');
    }
    return normalizeWebIqResponse(payload, request);
  }
}