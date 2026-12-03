import { describe, expect, it, vi } from 'vitest';
import { defaultInput, RequestInputSchema } from '@app/shared';
import { APPROVED_WEBIQ_ID, parseOperatorConfig } from '../src/operatorConfig.ts';
import { buildWebIqBody, normalizeWebIqError, normalizeWebIqResponse, WebIqTransport } from '../src/webIqTransport.ts';
import { sanitizeError } from '../src/errors.ts';
import { syntheticOperatorConfig } from './syntheticFoundry.ts';

const request = RequestInputSchema.parse({ routeId: 'web-iq', question: 'SYNTHETIC public query', resultTypes: ['Web'] });
const payload = { traceId: 'SYNTHETIC_TRACE', results: [{ evidence: { type: 'text', content: 'SYNTHETIC_RAW_GROUNDING_DO_NOT_RETAIN' },
  citations: [{ title: 'SYNTHETIC source', url: 'https://learn.microsoft.com/azure/foundry/', lastUpdatedAt: '2026-11-10T00:00:00Z' }] }] };

function fixture() {
  const config = parseOperatorConfig({ ...syntheticOperatorConfig(), webIq: { resourceId: APPROVED_WEBIQ_ID,
    termsReviewed: true, resourceBindingConfirmed: true } });
  const readResource = vi.fn(async () => ({ id: APPROVED_WEBIQ_ID, location: 'global', kind: 'WebIQ.Grounding',
    sku: { name: 'G3' }, properties: { provisioningState: 'Succeeded' } }));
  const credentials = vi.fn(async () => ({ apiKey: 'SYNTHETIC_PRIVATE_KEY' }));
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json(payload));
  return { config, readResource, credentials, fetch, transport: new WebIqTransport(config, readResource, { fetch, credentials }) };
}

describe('SYNTHETIC standalone Web IQ, never a Foundry fallback', () => {
  it('sends fresh demo defaults as explicit Web-only sites without a scopeName or a scope fallback', () => {
    const body = buildWebIqBody(RequestInputSchema.parse(defaultInput('web-iq')));
    expect(body).toMatchObject({ includeSites: ['bis.org', 'eba.europa.eu'], responseFilter: ['web'] });
    expect(body).not.toHaveProperty('scopeName');
    expect(body).not.toHaveProperty('failOnMissingScope');
  });

  it('retains only documented error codes, recognized parameter names and a safe trace ID', () => {
    const diagnostic = normalizeWebIqError({ errorCode: 'HandlerInvalidInput', traceId: 'SYNTHETIC_trace_123',
      userMessage: 'SYNTHETIC_PRIVATE_KEY', technicalDetails: 'scopeName SYNTHETIC_PRIVATE_KEY was not found',
      privateBody: 'SYNTHETIC_RAW_GROUNDING_DO_NOT_RETAIN' }, 400, 'SYNTHETIC_PRIVATE_KEY');
    expect(diagnostic).toEqual({ provider: 'web-iq', httpStatus: 400, code: 'HandlerInvalidInput', parameter: 'scopeName', traceId: 'SYNTHETIC_trace_123' });
    expect(JSON.stringify(diagnostic)).not.toMatch(/SYNTHETIC_PRIVATE_KEY|SYNTHETIC_RAW_GROUNDING/);
    expect(normalizeWebIqError({ errorCode: 'SYNTHETIC_PRIVATE_KEY', traceId: 'SYNTHETIC_PRIVATE_KEY' }, 400, 'SYNTHETIC_PRIVATE_KEY'))
      .toMatchObject({ code: 'Unknown', traceId: null, parameter: null });
  });

  it('constructs without credentials or network and reviews only explicit resource and credential metadata', async () => {
    const fake = fixture();
    expect(fake.credentials).not.toHaveBeenCalled();
    expect(fake.fetch).not.toHaveBeenCalled();
    await expect(fake.transport.review()).resolves.toMatchObject({ fingerprint: expect.stringMatching(/^[a-f0-9]{64}$/) });
    expect(fake.readResource).toHaveBeenCalledTimes(1);
    expect(fake.fetch).not.toHaveBeenCalled();
  });

  it('uses the exact API, explicit source controls and no automatic retry', async () => {
    const fake = fixture();
    const review = await fake.transport.review();
    const result = await fake.transport.invoke(request, review.fingerprint);
    expect(fake.fetch).toHaveBeenCalledExactlyOnceWith('https://api.microsoft.ai/v3/auto', expect.objectContaining({
      method: 'POST', redirect: 'error', headers: expect.objectContaining({ 'x-apikey': 'SYNTHETIC_PRIVATE_KEY' }),
    }));
    expect(JSON.parse(String(fake.fetch.mock.calls[0][1]?.body))).toEqual({ query: request.question, mode: 'lite',
      maxResponseLength: 1500, maxCitations: 5, responseFilter: ['web'] });
    expect(result).toMatchObject({ routeId: 'web-iq', observedEngine: 'Microsoft Web IQ Auto API', usage: null,
      sourcePolicyResult: { requestedMode: 'none', scopeName: null, scopeApplied: null } });
    expect(result.citations[0].sourceDate).toBe('2026-11-10T00:00:00Z');
    expect(result.events).toEqual([]);
    expect(JSON.stringify(result)).not.toMatch(/SYNTHETIC_RAW_GROUNDING|SYNTHETIC_PRIVATE_KEY/);
  });

  it('requires an actually applied named Scope and never falls back to unscoped results', () => {
    const scoped = RequestInputSchema.parse({ ...request, sourceMode: 'scope', scopeName: 'SYNTHETIC_SCOPE' });
    expect(buildWebIqBody(scoped)).toMatchObject({ scopeName: 'SYNTHETIC_SCOPE', failOnMissingScope: true });
    expect(() => normalizeWebIqResponse({ ...payload, scopeApplied: false }, scoped)).toThrowError();
    expect(() => normalizeWebIqResponse(payload, scoped)).toThrowError();
    expect(normalizeWebIqResponse({ ...payload, scopeApplied: true }, scoped).sourcePolicyResult?.scopeApplied).toBe(true);
  });

  it('keeps nullable citation dates and unreported Scope outcomes Unknown without a Scope fallback', () => {
    const returned = { ...payload, scopeApplied: null, results: [{ ...payload.results[0],
      citations: [{ url: 'https://learn.microsoft.com/azure/foundry/', title: null, lastUpdatedAt: null }] }] };
    const record = normalizeWebIqResponse(returned, request);
    expect(record.citations[0]).toMatchObject({ title: '', sourceDate: null });
    expect(record.sourcePolicyResult?.scopeApplied).toBeNull();
    expect(() => normalizeWebIqResponse(returned, RequestInputSchema.parse({ ...request, sourceMode: 'scope', scopeName: 'SYNTHETIC_SCOPE' }))).toThrowError();
  });

  it('logs only schema paths without provider content or credential values', () => {
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    try {
      expect(() => normalizeWebIqResponse({ ...payload, traceId: null, privateContent: 'SYNTHETIC_PRIVATE_KEY_AND_GROUNDING' }, request)).toThrowError();
      const logged = stderr.mock.calls.map(([value]) => String(value)).join('');
      expect(logged).toContain('traceId');
      expect(logged).not.toContain('SYNTHETIC_PRIVATE_KEY_AND_GROUNDING');
      expect(logged).not.toContain('SYNTHETIC_RAW_GROUNDING');
    } finally { stderr.mockRestore(); }
  });

  it('rejects unsupported image/unsafe citation and inline News filtering requests', () => {
    expect(() => buildWebIqBody(RequestInputSchema.parse({ ...request, sourceMode: 'sites', includeSites: 'learn.microsoft.com', resultTypes: ['News'] }))).toThrowError();
    expect(() => normalizeWebIqResponse({ ...payload, results: [{ evidence: { type: 'media/image', content: {} }, citations: [] }] }, request)).toThrowError();
    expect(() => normalizeWebIqResponse({ ...payload, results: [{ ...payload.results[0], citations: [{ url: 'http://127.0.0.1/' }] }] }, request)).toThrowError();
  });

  it('rejects changed credentials before runtime HTTP and never echoes provider error bodies', async () => {
    const fake = fixture();
    const review = await fake.transport.review();
    fake.credentials.mockResolvedValue({ apiKey: 'SYNTHETIC_CHANGED_KEY' });
    await expect(fake.transport.invoke(request, review.fingerprint)).rejects.toMatchObject({ code: 'CONFIGURATION_UNVERIFIED' });
    expect(fake.fetch).not.toHaveBeenCalled();
    const current = await fake.transport.review();
    fake.fetch.mockResolvedValue(new Response('{"error":"SYNTHETIC_PRIVATE_PROVIDER_ERROR"}', { status: 403, headers: { 'Content-Type': 'application/json' } }));
    const error = await fake.transport.invoke(request, current.fingerprint).catch(failure => failure);
    expect(String(error)).not.toContain('SYNTHETIC_PRIVATE_PROVIDER_ERROR');
    expect(fake.fetch).toHaveBeenCalledTimes(1);
  });

  it('identifies Web IQ HTTP 400 without exposing the provider body or retrying', async () => {
    const fake = fixture();
    const review = await fake.transport.review();
    fake.fetch.mockResolvedValue(Response.json({ error: 'SYNTHETIC_PRIVATE_KEY_AND_PROVIDER_BODY' }, { status: 400 }));
    const error = await fake.transport.invoke(request, review.fingerprint).catch(failure => failure);
    expect(error).toMatchObject({ code: 'WEB_IQ_BAD_REQUEST' });
    expect(String(error)).toContain('HTTP 400');
    expect(String(error)).not.toContain('SYNTHETIC_PRIVATE_KEY');
    expect(fake.fetch).toHaveBeenCalledTimes(1);
  });

  it('passes safe structured Web IQ rejection diagnostics through the API without reflecting raw messages', async () => {
    const fake = fixture();
    const review = await fake.transport.review();
    fake.fetch.mockResolvedValue(Response.json({ errorCode: 'RequestBlockedHeader', traceId: 'SYNTHETIC_trace',
      userMessage: 'SYNTHETIC_PRIVATE_KEY_AND_BODY' }, { status: 400 }));
    const error = await fake.transport.invoke(request, review.fingerprint).catch(failure => failure);
    const safe = sanitizeError(error);
    expect(safe.body.error.details).toMatchObject({ provider: 'web-iq', code: 'RequestBlockedHeader', traceId: 'SYNTHETIC_trace', httpStatus: 400 });
    expect(JSON.stringify(safe)).not.toContain('SYNTHETIC_PRIVATE_KEY_AND_BODY');
    expect(fake.fetch).toHaveBeenCalledTimes(1);
  });
});