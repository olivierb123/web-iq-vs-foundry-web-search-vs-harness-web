import { getRoute } from './catalog.ts';
import { RequestInputSchema, RequestPreviewSchema, SourcePolicySchema } from './schemas.ts';
import type { NormalizedRequestInput, RequestInput, RequestPreview } from './schemas.ts';

export function validatePublicUrl(value: string): string {
  let url: URL;
  try { url = new URL(value); } catch { throw new Error('Enter a complete public HTTP(S) URL.'); }
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('Use public HTTP(S), without embedded credentials.');
  if (!host.includes('.') || /[:[\]*]/.test(host) || /^[\d.]+$/.test(host)
    || /(^|\.)(localhost|local|internal|test|invalid|lan|home)$/.test(host)) {
    throw new Error('Only public DNS hostnames are supported; private hosts and IP literals are not.');
  }
  url.hostname = host;
  url.hash = '';
  return url.href;
}

export function parseSelectors(value: string, label = 'Sites'): string[] {
  const selectors = [...new Set(value.split(/\r?\n/).map((entry) => entry.trim()).filter(Boolean))];
  for (const selector of selectors) {
    try { validatePublicUrl(selector.includes('://') ? selector : `https://${selector}`); }
    catch { throw new Error(`${label}: use public DNS site selectors without credentials or IP literals.`); }
  }
  return selectors;
}

function selectorUrl(selector: string): URL { return new URL(validatePublicUrl(selector.includes('://') ? selector : `https://${selector}`)); }

function excludedBy(include: string, exclude: string): boolean {
  const included = selectorUrl(include);
  const excluded = selectorUrl(exclude);
  const hostMatches = included.hostname === excluded.hostname || included.hostname.endsWith(`.${excluded.hostname}`);
  const path = excluded.pathname.replace(/\/$/, '');
  return hostMatches && (path === '' || included.pathname === path || included.pathname.startsWith(`${path}/`));
}

function sourcePolicy(input: NormalizedRequestInput, searchRouteId: string) {
  const includeSites = parseSelectors(input.includeSites, 'Include sites');
  const excludeSites = parseSelectors(input.excludeSites, 'Exclude sites');
  const scopeName = input.scopeName.trim();
  if (searchRouteId !== 'web-iq' && (input.sourceMode !== 'none' || includeSites.length || excludeSites.length || scopeName || input.resultTypes.length)) {
    throw new Error('Source controls and typed results belong only to standalone Web IQ. Choose a compatible route or explicitly clear those controls.');
  }
  if (input.sourceMode === 'scope' && (includeSites.length || excludeSites.length)) throw new Error('Saved Scope and per-call site lists are alternate modes; clear the inactive controls explicitly.');
  if (input.sourceMode === 'scope' && !scopeName) throw new Error('Enter the name of an existing saved Scope; missing Scope fails closed.');
  if (input.sourceMode === 'scope' && !/^[A-Za-z0-9._-]{1,128}$/.test(scopeName)) {
    throw new Error('Enter the name of an existing saved Scope using 1-128 ASCII letters, digits, dots, underscores or hyphens.');
  }
  if (input.sourceMode !== 'scope' && scopeName) throw new Error('A saved Scope name requires saved Scope mode.');
  if (input.sourceMode !== 'sites' && (includeSites.length || excludeSites.length)) throw new Error('Site selectors require per-call sites mode.');
  return SourcePolicySchema.parse({ mode: input.sourceMode, includeSites, excludeSites,
    effectiveIncludeSites: includeSites.filter((include) => !excludeSites.some((exclude) => excludedBy(include, exclude))),
    scopeName: input.sourceMode === 'scope' ? scopeName : null, failOnMissingScope: input.sourceMode === 'scope',
    precedence: 'exclusion-wins', scopeApplied: 'unknown', supportedLimits: 'unverified' });
}

export function buildPlan(rawInput: RequestInput): RequestPreview {
  const input = RequestInputSchema.parse(rawInput);
  const route = getRoute(input.routeId);
  const searchRoute = getRoute(input.routeId === 'search-then-fetch' ? input.searchRouteId : input.routeId);
  const policy = sourcePolicy(input, searchRoute.id);
  if (input.routeId !== 'harness-web' && input.url.trim()) throw new Error('A known URL belongs to native Harness Web, not a discovery route.');
  if (input.routeId !== 'search-then-fetch' && (input.selectedUrls.length || input.returnedUrls.length)) throw new Error('Selected returned URLs belong only to the two-stage route.');
  if (input.routeId !== 'search-then-fetch' && input.sourceSetRef) throw new Error('A source-set reference belongs only to the two-stage route.');
  const controls = [
    'Local configuration only; no provider dispatch or automatic retry.',
    'Engine expectation is draft-derived; actual attachment, engine, usage, and source dates are unknown.',
    'URL checks are lexical only. DNS, redirect, terms, entitlement, and managed-egress checks remain unverified; live execution is unavailable.',
  ];
  const steps: RequestPreview['outboundSteps'] = [];
  if (input.routeId === 'harness-web') {
    const url = validatePublicUrl(input.url.trim());
    steps.push({ stage: 'fetch', routeId: 'harness-web', expectedEngine: route.expectedEngine, status: 'preview-only', request: {
      method: 'POST', endpoint: '<reviewed-agent-scoped-harness-api>', body: { publicUrl: url, task: input.question,
        harness: 'microsoft_copilot_preview', conversation: '<new explicit native conversation>', fetchLocation: 'native managed sandbox' },
    } });
    controls.push('Known public URL read, not ranked search. No application URL fetch and no tool_choice override.');
  } else {
    const searchBody: Record<string, unknown> = { query: input.question };
    if (searchRoute.id === 'web-iq') {
      searchBody.sourcePolicy = policy;
      searchBody.resultTypes = input.resultTypes;
      controls.push('Exclusion wins. Saved Scope existence and returned scopeApplied are unknown; unsupported limits block future live execution.');
    } else controls.push('Attachment/model/API capabilities require separate review; no source-control or direct/toolbox feature parity assumed.');
    steps.push({ stage: 'search', routeId: searchRoute.id, expectedEngine: searchRoute.expectedEngine, status: 'preview-only',
      request: { method: 'POST', endpoint: '<unconfigured-reviewed-search-api>', body: searchBody } });
    if (input.routeId === 'search-then-fetch') {
      const returned = new Set(input.returnedUrls.map(validatePublicUrl));
      const selected = [...new Set(input.selectedUrls.map(validatePublicUrl))];
      if (selected.some((url) => !returned.has(url))) throw new Error('Fetch only explicitly selected public URLs from the returned search evidence.');
      steps.push({ stage: 'fetch', routeId: 'harness-web', expectedEngine: getRoute('harness-web').expectedEngine,
        status: selected.length ? 'preview-only' : 'awaiting-source-selection',
        request: selected.length ? { method: 'POST', endpoint: '<reviewed-agent-scoped-harness-api>', body: {
          selectedPublicUrls: selected, harness: 'microsoft_copilot_preview', fetchLocation: 'native managed sandbox' },
        } : null });
      controls.push('Search first; select actual returned public URLs; consent to both exact stages. No automatic progression or fallback.');
    }
  }
  return RequestPreviewSchema.parse({ kind: 'request-preview', routeId: route.id, routeName: route.name, expectedEngine: route.expectedEngine,
    observedEngine: 'unknown', claimStatus: 'draft-derived-unverified', operation: route.action, liveEnabled: false,
    sourcePolicy: policy, outboundSteps: steps, controls,
    notice: 'Request preview only. Normalized application data, not a verified provider API schema, execution, or returned evidence.' });
}

export function executionStages(rawInput: RequestInput): ('search' | 'fetch')[] {
  const input = RequestInputSchema.parse(rawInput);
  if (input.routeId === 'search-then-fetch') return [input.selectedUrls.length ? 'fetch' : 'search'];
  return [input.routeId === 'harness-web' ? 'fetch' : 'search'];
}