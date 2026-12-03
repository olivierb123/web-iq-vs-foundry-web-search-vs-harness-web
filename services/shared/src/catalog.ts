import { ClaimReviewSchema, RouteCapabilitySchema, ScenarioSchema } from './schemas.ts';
import type { RequestInput, RouteId } from './schemas.ts';

export const AS_OF = '2026-12-01';
const DEFAULT_REGULATOR_SITES = 'bis.org\neba.europa.eu';
export const ROUTES = RouteCapabilitySchema.array().parse([
  { id: 'web-iq', name: 'Standalone Web IQ', layer: 'Search engine', expectedEngine: 'Web IQ', action: 'Search', claimStatus: 'draft-derived-unverified' },
  { id: 'foundry-direct', name: 'Foundry direct Web search', layer: 'Direct attachment', expectedEngine: 'Web IQ (draft claim)', action: 'Search', claimStatus: 'draft-derived-unverified' },
  { id: 'foundry-toolbox', name: 'Foundry toolbox Web search', layer: 'Toolbox attachment', expectedEngine: 'Grounding with Bing Search (draft claim)', action: 'Search', claimStatus: 'draft-derived-unverified' },
  { id: 'harness-web', name: 'Native Harness Web', layer: 'Managed-sandbox URL reader', expectedEngine: 'Microsoft Copilot managed harness', action: 'Fetch', claimStatus: 'draft-derived-unverified' },
  { id: 'search-then-fetch', name: 'Search then fetch', layer: 'Two explicitly attributed stages', expectedEngine: 'Selected search route, then native managed harness', action: 'Search then fetch', claimStatus: 'draft-derived-unverified' },
]);
export const SCENARIOS = ScenarioSchema.array().parse([
  { id: 'fsi', number: '01', name: 'Banking / FSI regulator watch', sector: 'Banking / FSI', input: { routeId: 'web-iq', question: 'What changed in EU AI Act enforcement timelines for banks?', sourceMode: 'sites', includeSites: DEFAULT_REGULATOR_SITES, resultTypes: ['Web'] } },
  { id: 'briefing', number: '02', name: 'IBM + Microsoft quarterly partner briefing', sector: 'GSI / Partner intelligence', input: { routeId: 'foundry-direct', question: 'IBM Microsoft partnership announcements this quarter' } },
  { id: 'migration', number: '03', name: 'Coding / migration source read', sector: 'Engineering / Delivery', input: { routeId: 'harness-web', question: 'Read this exact public documentation page. Separate source statements from recommendations and preserve missing dates as unknown.', url: 'https://learn.microsoft.com/azure/foundry/' } },
  { id: 'combined', number: '04', name: 'Search, then read primary sources', sector: 'Research / Delivery', input: { routeId: 'search-then-fetch', question: 'Microsoft Foundry SDK migration announcements', searchRouteId: 'foundry-direct' } },
]);
export const SOURCE_GUIDE = [
  { routeId: 'web-iq', name: 'Standalone Web IQ', best: 'Curated vendor, regulator, industry, and partner retrieval; draft-described typed content and reviewed entitled publisher content.', poor: 'Known-URL reads alone; private or PHI queries; paywall bypass; treating Scopes as compliance.', caveat: 'Exclusion wins; missing Scope fails closed; scopeApplied remains unknown. Auto Scopes cover Web/News, not all typed content.' },
  { routeId: 'foundry-direct', name: 'Foundry direct Web search', best: 'Broad current public facts and announcements; direct-only images and documented model/path deep research, if verified.', poor: 'Fine source controls; confidential or compliance-contained data; assuming every model supports deep research.', caveat: 'The draft claims Web IQ. Verify the actual direct attachment and supported model/API; location/context support is route-specific.' },
  { routeId: 'foundry-toolbox', name: 'Foundry toolbox Web search', best: 'Reusable tool attachment for a public partner briefing.', poor: 'Assuming Web IQ controls, direct image/deep-research parity, or Azure-contained processing.', caveat: 'The draft claims Grounding with Bing Search. Additional applicable terms require review; attachment names alone are not engine evidence.' },
  { routeId: 'harness-web', name: 'Native Harness Web', best: 'Exact public README, raw GitHub, Learn, API, changelog, RSS, JSON, or pricing-page reads.', poor: 'Discovery, ranked retrieval, private-site access, or assuming a successful fetch creates citations.', caveat: 'Native managed-sandbox fetch only, not application HTTP fetch. Preserve Microsoft Copilot microsoft_copilot_preview and require reviewed managed egress before any live route.' },
  { routeId: 'search-then-fetch', name: 'Search then fetch', best: 'Discover public primary sources, then read the explicitly selected returned originals.', poor: 'Silent fallback, lost stage attribution, private-source handoff, or claiming search snippets are complete pages.', caveat: 'Separate search and fetch evidence. Both stages need explicit consent; failure stops progression.' },
] as const;
export const CLAIM_REVIEWS = ClaimReviewSchema.array().parse([
  { id: 'per-call-limit', claim: 'Per-call source selectors', detail: 'Claimed 250 includeSites and 250 excludeSites. This unverified provider limit is not enforced as fact.', status: 'unverified', checkedAt: null },
  { id: 'scope-limit', claim: 'Saved Scope selector limit', detail: '10,000-selectors-total versus 10,000-of-each. Retain the conflict; do not select a winner.', status: 'unresolved', checkedAt: null },
  { id: 'source-policy', claim: 'Source-policy semantics', detail: 'Exclusion wins; missing Scope fails closed; inspect scopeApplied. Auto Scopes cover Web/News only. API support remains unverified.', status: 'unverified', checkedAt: null },
  { id: 'data-handling', claim: 'Data handling and terms', detail: 'Direct Web IQ may also send data outside Azure; toolbox Bing has additional terms. Source controls are not security or compliance boundaries.', status: 'unverified', checkedAt: null },
  { id: 'location-context', claim: 'Location and context', detail: 'Options remain unavailable until documented for the specific route, model, and API.', status: 'unverified', checkedAt: null },
  { id: 'images-research', claim: 'Images and deep research', detail: 'Direct-path/model support does not establish toolbox parity. Separate Bing Custom Search is a guide distinction, not a sixth route.', status: 'unverified', checkedAt: null },
]);

export function getRoute(routeId: string) {
  const route = ROUTES.find((candidate) => candidate.id === routeId);
  if (!route) throw new Error('Choose a supported route.');
  return route;
}

export function defaultInput(routeId: RouteId, question = SCENARIOS[0].input.question): RequestInput {
  return { routeId, question, url: routeId === 'harness-web' ? SCENARIOS[2].input.url : '',
    sourceMode: routeId === 'web-iq' ? 'sites' : 'none', scopeName: '',
    ...(routeId === 'web-iq' ? { includeSites: DEFAULT_REGULATOR_SITES } : {}),
    resultTypes: routeId === 'web-iq' ? ['Web'] : [] };
}