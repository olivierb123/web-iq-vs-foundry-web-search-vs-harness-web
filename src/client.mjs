import { buildPlan, ROUTES, validatePublicUrl } from './domain.mjs';

export function toRunInput(input) {
  const webiq = input.routeId === 'web-iq';
  const sourceMode = webiq ? (input.sourceMode ?? 'sites') : 'sites';
  return {
    routeId: input.routeId,
    question: String(input.question ?? '').trim(),
    url: input.routeId === 'harness-web' ? String(input.url ?? '').trim() : '',
    sourceMode,
    includeSites: webiq && sourceMode === 'sites' ? String(input.includeSites ?? '') : '',
    excludeSites: webiq && sourceMode === 'sites' ? String(input.excludeSites ?? '') : '',
    scopeName: webiq && sourceMode === 'scope' ? String(input.scopeName ?? '').trim() : '',
  };
}

export function publicLink(value) {
  try { return validatePublicUrl(value); } catch { return null; }
}

export function sanitize(value, depth = 0) {
  if (depth > 12) return '[Omitted: nesting limit]';
  if (Array.isArray(value)) return value.map((entry) => sanitize(entry, depth + 1));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [
      key,
      /authorization|api.?key|access.?token|refresh.?token|id.?token|secret|password|credential|cookie/i.test(key)
        ? '[Redacted]'
        : sanitize(entry, depth + 1),
    ]));
  }
  return value;
}

async function localJson(path, options = {}) {
  const response = await fetch(path, {
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    ...options,
    headers: { Accept: 'application/json', ...options.headers },
  });
  let body;
  try { body = await response.json(); } catch {
    throw new Error(`The local gateway returned an unreadable response (HTTP ${response.status}).`);
  }
  if (!response.ok) {
    const error = new Error(typeof body?.error === 'string'
      ? body.error
      : `The local gateway rejected the request (HTTP ${response.status}).`);
    error.code = typeof body?.code === 'string' ? body.code : null;
    throw error;
  }
  return body;
}

export async function fetchStatus(signal) {
  const body = await localJson('/api/status', { signal });
  if (typeof body?.liveEnabled !== 'boolean' || typeof body.busy !== 'boolean'
    || !Number.isSafeInteger(body.limit) || body.limit < 0
    || !Number.isSafeInteger(body.remaining) || body.remaining < 0 || body.remaining > body.limit
    || !Array.isArray(body.routes) || typeof body.asOf !== 'string') {
    throw new Error('Local gateway status is incomplete. Live requests are locked.');
  }
  return {
    liveEnabled: body.liveEnabled,
    busy: body.busy,
    limit: body.limit,
    remaining: body.remaining,
    asOf: body.asOf,
    routes: ROUTES.map((route) => {
      const entries = body.routes.filter((entry) => entry?.id === route.id);
      const entry = entries.length === 1 ? entries[0] : null;
      return {
        id: route.id,
        configured: entry?.configured === true,
        reason: typeof entry?.reason === 'string' ? entry.reason : 'Route not reported by the local gateway.',
      };
    }),
  };
}

export async function postRun(input) {
  const submitted = toRunInput(input);
  buildPlan(submitted);
  const body = await localJson('/api/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ input: submitted, consent: true }),
  });
  if (!body || body.routeId !== submitted.routeId || typeof body.id !== 'string'
    || !['completed', 'partial'].includes(body.status) || typeof body.outputText !== 'string') {
    throw new Error('The local gateway returned an unexpected result. Provider outcome is unverified.');
  }
  return {
    id: body.id,
    routeId: body.routeId,
    status: body.status,
    startedAt: typeof body.startedAt === 'string' ? body.startedAt : null,
    elapsedMs: Number.isFinite(body.elapsedMs) && body.elapsedMs >= 0 ? body.elapsedMs : null,
    outputText: body.outputText,
    citations: Array.isArray(body.citations) ? body.citations
      .filter((entry) => entry && typeof entry.url === 'string')
      .map((entry) => ({ url: entry.url, title: typeof entry.title === 'string' ? entry.title : '' })) : [],
    events: Array.isArray(body.events) ? body.events.filter((entry) => entry && typeof entry === 'object')
      .map((entry) => ({
        type: typeof entry.type === 'string' ? entry.type : 'Not returned',
        name: typeof entry.name === 'string' ? entry.name : 'Unnamed event',
        status: typeof entry.status === 'string' ? entry.status : 'Not returned',
        ...(entry.detail === undefined ? {} : { detail: sanitize(entry.detail) }),
      })) : [],
    usage: body.usage && typeof body.usage === 'object' ? sanitize(body.usage) : null,
    scopeApplied: typeof body.scopeApplied === 'boolean' ? body.scopeApplied : null,
    warnings: Array.isArray(body.warnings) ? body.warnings.filter((entry) => typeof entry === 'string') : [],
    evidenceVerified: body.evidenceVerified === true,
    providerStatus: typeof body.providerStatus === 'string' ? body.providerStatus : 'Not returned',
    expectedEngine: typeof body.expectedEngine === 'string' ? body.expectedEngine : 'Not returned',
  };
}