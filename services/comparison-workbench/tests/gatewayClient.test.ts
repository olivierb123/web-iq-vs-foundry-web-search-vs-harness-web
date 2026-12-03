import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfigurationReviewResponseSchema, DemoRunRequestSchema, GatewayHealthResponseSchema, LiveExecutionRequestSchema, LiveExecutionResponseSchema, ROUTES, defaultInput } from '@app/shared';
import type { ConfigurationReviewRequest, LiveExecutionRequest, LiveExecutionResponse, RequestInput } from '@app/shared';
import { createGatewayClient } from '../src/api/gatewayClient';

const syntheticHealth = GatewayHealthResponseSchema.parse({
  status: 'healthy', liveEnabled: false, configurationStatus: 'unconfigured', providersProbed: false,
  routes: ROUTES.map(route => ({ routeId: route.id, configurationRef: null, review: null, approval: null })),
});

const syntheticReview = ConfigurationReviewResponseSchema.parse({ route: 'foundry-direct', matches: false, supportedCapabilities: [], evidenceStatus: 'unverified', checkedAt: null, review: null });
const syntheticInput = defaultInput('foundry-direct', 'SYNTHETIC public question');
const syntheticRequest = LiveExecutionRequestSchema.parse({ request: syntheticInput, approvalRef: 'SYNTHETIC_approval', consentEnvelope: {
  confirmed: true, routeId: 'foundry-direct', exactRequest: syntheticInput,
  configurationReviewRef: 'SYNTHETIC_review', finiteApprovalRef: 'SYNTHETIC_approval', outboundStages: ['search'],
} });
const syntheticExecution = LiveExecutionResponseSchema.parse({ executionRecord: {
  kind: 'actual-provider-evidence', id: 'SYNTHETIC_execution', routeId: 'foundry-direct', request: syntheticInput,
  status: 'completed', text: 'SYNTHETIC injected response, not real provider evidence.', observedEngine: null,
  startedAt: null, completedAt: null, sourceDate: null, usage: null, citations: [], events: [],
} });

afterEach(() => vi.useRealTimers());

describe('SYNTHETIC injected gateway transport', () => {
  it('displays safe provider rejection codes and trace IDs without echoing provider messages or retrying', async () => {
    const fetchRequest = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ error: {
      code: 'WEB_IQ_BAD_REQUEST', message: 'SYNTHETIC_PRIVATE_PROVIDER_MESSAGE',
      details: { provider: 'web-iq', httpStatus: 400, code: 'HandlerInvalidInput', parameter: 'scopeName', traceId: 'SYNTHETIC_trace' },
    } }, { status: 502 }));
    const request = DemoRunRequestSchema.parse({ request: syntheticInput,
      consent: { confirmed: true, exactRequest: syntheticInput, outboundStages: ['search'] } });
    const error = await createGatewayClient({ fetch: fetchRequest }).runDemo(request).catch(failure => failure);
    expect(error.message).toContain('HandlerInvalidInput');
    expect(error.message).toContain('Parameter: scopeName');
    expect(error.message).toContain('The saved Scope was rejected.');
    expect(error.message).toContain('explicitly choose website filters');
    expect(error.message).toContain('Trace: SYNTHETIC_trace');
    expect(error.message).not.toContain('SYNTHETIC_PRIVATE_PROVIDER_MESSAGE');
    expect(fetchRequest).toHaveBeenCalledTimes(1);
  });

  it('uses only status and a consented run for the thin demo without health/review/allowance requests', async () => {
    const status = { ready: true, routes: ROUTES.map(route => ({ routeId: route.id, configured: true })) };
    const fetchRequest = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(status)).mockResolvedValueOnce(Response.json(syntheticExecution));
    const client = createGatewayClient({ fetch: fetchRequest });
    const payload = DemoRunRequestSchema.parse({ request: syntheticInput,
      consent: { confirmed: true, exactRequest: syntheticInput, outboundStages: ['search'] } });
    await expect(client.getDemoStatus()).resolves.toEqual(status);
    await expect(client.runDemo(payload)).resolves.toEqual(syntheticExecution);
    expect(fetchRequest.mock.calls.map(([url]) => url)).toEqual(['/api/status', '/api/run']);
    expect(JSON.parse(String(fetchRequest.mock.calls[1][1]?.body))).toEqual(payload);
    const count = fetchRequest.mock.calls.length;
    await expect(client.runDemo({ ...payload, request: { ...payload.request, question: 'Changed after consent' } })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(fetchRequest).toHaveBeenCalledTimes(count);
  });

  it('loads the registered completed result with a GET and no caller-selected provider ID or execution request', async () => {
    const fetchRequest = vi.fn<typeof fetch>().mockResolvedValue(Response.json(syntheticExecution));
    const client = createGatewayClient({ fetch: fetchRequest });
    await expect(client.recoverCompletedExecution?.()).resolves.toEqual(syntheticExecution);
    expect(fetchRequest).toHaveBeenCalledExactlyOnceWith('/api/executions/completed', expect.objectContaining({
      method: 'GET', body: undefined, redirect: 'error', credentials: 'omit',
    }));
  });

  it('does not fetch until explicitly asked for local health', async () => {
    const fetchRequest = vi.fn<typeof fetch>().mockResolvedValue(Response.json(syntheticHealth));
    const client = createGatewayClient({ fetch: fetchRequest });
    expect(fetchRequest).not.toHaveBeenCalled();
    await expect(client.getGatewayHealth()).resolves.toEqual(syntheticHealth);
    expect(fetchRequest).toHaveBeenCalledExactlyOnceWith('/api/health', expect.objectContaining({ method: 'GET', mode: 'same-origin', redirect: 'error', credentials: 'omit' }));
  });

  it('sends only canonical review references and exact execution consent to the same-origin endpoints', async () => {
    const fetchRequest = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(syntheticReview))
      .mockResolvedValueOnce(Response.json(syntheticExecution));
    const client = createGatewayClient({ fetch: fetchRequest });
    const reviewRequest = { route: 'foundry-direct' as const, configurationRef: 'SYNTHETIC_config' };
    await expect(client.reviewConfiguration(reviewRequest)).resolves.toEqual(syntheticReview);
    await expect(client.executeLive(syntheticRequest)).resolves.toEqual(syntheticExecution);
    expect(fetchRequest.mock.calls.map(([path]) => path)).toEqual(['/api/configuration/review', '/api/live/execute']);
    expect(fetchRequest.mock.calls.map(([, options]) => JSON.parse(String(options?.body)))).toEqual([reviewRequest, syntheticRequest]);
    for (const [, options] of fetchRequest.mock.calls) expect(options).toMatchObject({ method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, redirect: 'error' });
  });

  it('rejects malformed or non-opaque requests and combined multi-stage consent before fetching', async () => {
    const fetchRequest = vi.fn<typeof fetch>();
    const client = createGatewayClient({ fetch: fetchRequest });
    await expect(client.reviewConfiguration({ route: 'foundry-direct', configurationRef: 'https://SYNTHETIC.example/config' })).rejects.toThrow('Invalid gateway request.');
    await expect(client.reviewConfiguration({ route: 'foundry-direct', configurationRef: 'SYNTHETIC_config', endpoint: 'SYNTHETIC' } as ConfigurationReviewRequest)).rejects.toThrow('Invalid gateway request.');
    await expect(client.executeLive({ ...syntheticRequest, consentEnvelope: { ...syntheticRequest.consentEnvelope, confirmed: false } } as unknown as LiveExecutionRequest)).rejects.toThrow('Invalid gateway request.');
    await expect(client.executeLive({ ...syntheticRequest, request: { ...syntheticRequest.request, question: '' } })).rejects.toThrow('Invalid gateway request.');
    const combined = defaultInput('search-then-fetch', 'SYNTHETIC combined request');
    await expect(client.executeLive({ ...syntheticRequest, request: combined, consentEnvelope: { ...syntheticRequest.consentEnvelope, routeId: combined.routeId, exactRequest: combined, outboundStages: ['search', 'fetch'] } } as LiveExecutionRequest)).rejects.toThrow('Invalid gateway request.');
    expect(fetchRequest).not.toHaveBeenCalled();
  });

  it('uses fixed messages for decoded errors without echoing server details or retrying', async () => {
    const fetchRequest = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ error: { code: 'LIVE_DISABLED', message: 'SYNTHETIC private provider details', details: null } }, { status: 409 }));
    await expect(createGatewayClient({ fetch: fetchRequest }).executeLive(syntheticRequest)).rejects.toMatchObject({ code: 'LIVE_DISABLED', message: 'Live execution is disabled.' });
    expect(fetchRequest).toHaveBeenCalledTimes(1);
  });

  it('rejects mismatched review routes and internally inconsistent execution snapshots', async () => {
    const fetchRequest = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ ...syntheticReview, route: 'harness-web' }))
      .mockResolvedValueOnce(Response.json({ executionRecord: { ...syntheticExecution.executionRecord, request: { ...syntheticExecution.executionRecord.request, routeId: 'harness-web' } } }));
    const client = createGatewayClient({ fetch: fetchRequest });
    await expect(client.reviewConfiguration({ route: 'foundry-direct', configurationRef: 'SYNTHETIC_config' })).rejects.toThrow('Gateway returned an invalid response.');
    await expect(client.executeLive(syntheticRequest)).rejects.toThrow('Gateway returned an invalid response.');
    expect(fetchRequest).toHaveBeenCalledTimes(2);
  });

  it.each([
    () => new Response('<html>SYNTHETIC private response</html>', { headers: { 'Content-Type': 'text/html' } }),
    () => new Response('{SYNTHETIC invalid json', { headers: { 'Content-Type': 'application/json' } }),
    () => Response.json({ status: 'SYNTHETIC unknown schema' }),
    () => Response.json({ error: { code: 'SYNTHETIC_UNKNOWN', message: 'private', details: null } }, { status: 503 }),
  ])('sanitizes invalid replies without retries', async response => {
    const fetchRequest = vi.fn<typeof fetch>().mockImplementation(async () => response());
    await expect(createGatewayClient({ fetch: fetchRequest }).getGatewayHealth()).rejects.toThrow('Gateway returned an invalid response.');
    expect(fetchRequest).toHaveBeenCalledTimes(1);
  });

  it('gives live execution time to finish without extending the health deadline or retrying', async () => {
    vi.useFakeTimers();
    let capturedSignal: AbortSignal | null = null;
    const fetchRequest = vi.fn<typeof fetch>().mockImplementation((_input, init) => new Promise((_resolve, reject) => {
      capturedSignal = init?.signal ?? null;
      init?.signal?.addEventListener('abort', () => reject(new Error('SYNTHETIC aborted')), { once: true });
    }));
    const pending = expect(createGatewayClient({ fetch: fetchRequest }).executeLive(syntheticRequest)).rejects.toThrow('Gateway unavailable.');
    await vi.advanceTimersByTimeAsync(10000);
    expect(capturedSignal).toHaveProperty('aborted', false);
    await vi.advanceTimersByTimeAsync(80000);
    await pending;
    expect(capturedSignal).toHaveProperty('aborted', true);
    expect(fetchRequest).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('clears deadlines after successful and failed requests and aborts timeouts', async () => {
    vi.useFakeTimers();
    const success = createGatewayClient({ fetch: vi.fn<typeof fetch>().mockResolvedValue(Response.json(syntheticHealth)) });
    await success.getGatewayHealth();
    expect(vi.getTimerCount()).toBe(0);
    const failed = createGatewayClient({ fetch: vi.fn<typeof fetch>().mockRejectedValue(new Error('SYNTHETIC private stack')) });
    await expect(failed.getGatewayHealth()).rejects.toThrow('Gateway unavailable.');
    expect(vi.getTimerCount()).toBe(0);
    let capturedSignal: AbortSignal | null = null;
    const fetchRequest = vi.fn<typeof fetch>().mockImplementation((_input, init) => new Promise((_resolve, reject) => {
      capturedSignal = init?.signal ?? null;
      init?.signal?.addEventListener('abort', () => reject(new Error('SYNTHETIC aborted')), { once: true });
    }));
    const pending = expect(createGatewayClient({ fetch: fetchRequest, timeoutMs: 20 }).getGatewayHealth()).rejects.toThrow('Gateway unavailable.');
    await vi.advanceTimersByTimeAsync(20);
    await pending;
    expect(capturedSignal).toHaveProperty('aborted', true);
    expect(fetchRequest).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});

const syntheticCandidates = Array.from({ length: 6 }, (_value, index) => ({
  id: `SYNTHETIC_source_${index}`, title: `SYNTHETIC source ${index}`, url: `https://example.com/SYNTHETIC/${index}`,
  sourceDate: null, origin: 'returned-provider-evidence' as const,
}));

function combinedRequest(patch: Partial<RequestInput> = {}): LiveExecutionRequest {
  const request = { ...defaultInput('search-then-fetch', 'SYNTHETIC combined query'), ...patch };
  return LiveExecutionRequestSchema.parse({ request, approvalRef: 'SYNTHETIC_approval', consentEnvelope: {
    confirmed: true, routeId: 'search-then-fetch', exactRequest: request, configurationReviewRef: 'SYNTHETIC_review',
    finiteApprovalRef: 'SYNTHETIC_approval', outboundStages: request.selectedUrls?.length ? ['fetch'] : ['search'],
  } });
}

function combinedResponse(request: LiveExecutionRequest, stage: 'search' | 'fetch'): LiveExecutionResponse {
  return LiveExecutionResponseSchema.parse({ executionRecord: {
    ...syntheticExecution.executionRecord, id: `SYNTHETIC_${stage}`, routeId: 'search-then-fetch', request: request.request, stage,
    ...(stage === 'search' ? { candidateSet: { reference: 'SYNTHETIC_sources', expiresAt: '2026-12-01T10:05:00Z', candidates: syntheticCandidates } } : {}),
  } });
}

describe('SYNTHETIC explicit combined-stage gateway transport', () => {
  it('dispatches search once, then fetch only on a second explicit call with exact consent, selected URLs and the server reference', async () => {
    const search = combinedRequest();
    const searched = combinedResponse(search, 'search');
    const fetch = combinedRequest({ sourceSetRef: 'SYNTHETIC_sources', returnedUrls: syntheticCandidates.map(candidate => candidate.url), selectedUrls: [syntheticCandidates[1].url, syntheticCandidates[3].url] });
    const fetched = combinedResponse(fetch, 'fetch');
    const fetchRequest = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(Response.json(searched)).mockResolvedValueOnce(Response.json(fetched));
    const client = createGatewayClient({ fetch: fetchRequest });
    expect(fetchRequest).not.toHaveBeenCalled();
    await expect(client.executeLive(search)).resolves.toEqual(searched);
    await Promise.resolve();
    expect(fetchRequest).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetchRequest.mock.calls[0][1]?.body))).toEqual(search);
    expect(search.consentEnvelope.outboundStages).toEqual(['search']);
    expect(search.request.sourceSetRef).toBeUndefined();
    await expect(client.executeLive(fetch)).resolves.toEqual(fetched);
    expect(fetchRequest).toHaveBeenCalledTimes(2);
    expect(fetchRequest.mock.calls.map(([path]) => path)).toEqual(['/api/live/execute', '/api/live/execute']);
    const sent = JSON.parse(String(fetchRequest.mock.calls[1][1]?.body)) as LiveExecutionRequest;
    expect(sent).toEqual(fetch);
    expect(sent.consentEnvelope.outboundStages).toEqual(['fetch']);
    expect(sent.consentEnvelope.exactRequest.sourceSetRef).toBe('SYNTHETIC_sources');
    expect(sent.consentEnvelope.exactRequest.selectedUrls).toEqual([syntheticCandidates[1].url, syntheticCandidates[3].url]);
    for (const [, options] of fetchRequest.mock.calls) expect(options).toMatchObject({ method: 'POST', mode: 'same-origin', credentials: 'omit', redirect: 'error', cache: 'no-store' });
  });

  it.each([
    { sourceSetRef: undefined },
    { selectedUrls: syntheticCandidates.map(candidate => candidate.url) },
    { selectedUrls: [syntheticCandidates[0].url, syntheticCandidates[0].url] },
    { selectedUrls: ['https://example.com/SYNTHETIC/invented'] },
    { returnedUrls: ['http://127.0.0.1/'], selectedUrls: ['http://127.0.0.1/'] },
    { sourceSetRef: 'https://example.com/SYNTHETIC/reference' },
  ])('rejects invalid fetch selection %j before any transport', async patch => {
    const request = combinedRequest({ sourceSetRef: 'SYNTHETIC_sources', returnedUrls: syntheticCandidates.map(candidate => candidate.url), selectedUrls: [syntheticCandidates[0].url] });
    const input = { ...request.request, ...patch };
    const fetchRequest = vi.fn<typeof fetch>();
    await expect(createGatewayClient({ fetch: fetchRequest }).executeLive({ ...request, request: input, consentEnvelope: { ...request.consentEnvelope, exactRequest: input } } as LiveExecutionRequest)).rejects.toThrow('Invalid gateway request.');
    expect(fetchRequest).not.toHaveBeenCalled();
  });

  it('rejects mismatched exact request, approval, route and dispatched stages before fetching', async () => {
    const request = combinedRequest();
    const fetchRequest = vi.fn<typeof fetch>();
    const client = createGatewayClient({ fetch: fetchRequest });
    for (const consentEnvelope of [
      { ...request.consentEnvelope, exactRequest: { ...request.request, question: 'SYNTHETIC other query' } },
      { ...request.consentEnvelope, finiteApprovalRef: 'SYNTHETIC_other_approval' },
      { ...request.consentEnvelope, routeId: 'foundry-direct' as const },
      { ...request.consentEnvelope, outboundStages: ['fetch'] as const },
    ]) await expect(client.executeLive({ ...request, consentEnvelope } as LiveExecutionRequest)).rejects.toThrow('Invalid gateway request.');
    for (const input of [
      { ...request.request, sourceSetRef: 'SYNTHETIC_sources' },
      { ...request.request, returnedUrls: [syntheticCandidates[0].url] },
    ]) await expect(client.executeLive({ ...request, request: input, consentEnvelope: { ...request.consentEnvelope, exactRequest: input } })).rejects.toThrow('Invalid gateway request.');
    expect(fetchRequest).not.toHaveBeenCalled();
  });

  it.each(['snapshot', 'stage', 'unsafe-url', 'duplicate-url', 'oversized'] as const)('rejects a returned %s mismatch without retrying', async mismatch => {
    const request = combinedRequest();
    const response = combinedResponse(request, 'search');
    const record = response.executionRecord;
    if (mismatch === 'snapshot' && record.request) record.request.question = 'SYNTHETIC different query';
    if (mismatch === 'stage') { delete record.candidateSet; record.stage = 'fetch'; }
    if (mismatch === 'unsafe-url' && record.candidateSet) record.candidateSet.candidates[0].url = 'http://localhost/';
    if (mismatch === 'duplicate-url' && record.candidateSet) record.candidateSet.candidates[1].url = record.candidateSet.candidates[0].url;
    if (mismatch === 'oversized' && record.candidateSet) record.candidateSet.candidates = Array.from({ length: 101 }, () => syntheticCandidates[0]);
    const fetchRequest = vi.fn<typeof fetch>().mockResolvedValue(Response.json(response));
    await expect(createGatewayClient({ fetch: fetchRequest }).executeLive(request)).rejects.toThrow('Gateway returned an invalid response.');
    expect(fetchRequest).toHaveBeenCalledTimes(1);
  });

  it('preserves missing optional snapshot, stage and receipt fields without inventing returned metadata', async () => {
    const request = combinedRequest();
    const response = combinedResponse(request, 'search');
    delete response.executionRecord.request;
    delete response.executionRecord.stage;
    delete response.executionRecord.candidateSet;
    const fetchRequest = vi.fn<typeof fetch>().mockResolvedValue(Response.json(response));
    const returned = await createGatewayClient({ fetch: fetchRequest }).executeLive(request);
    expect(returned).toEqual(response);
    expect(returned.executionRecord).not.toHaveProperty('request');
    expect(returned.executionRecord).not.toHaveProperty('stage');
    expect(returned.executionRecord).not.toHaveProperty('candidateSet');
    expect(fetchRequest).toHaveBeenCalledTimes(1);
  });
});