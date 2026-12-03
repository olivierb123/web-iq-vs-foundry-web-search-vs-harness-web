import { DemoRunRequestSchema, LiveExecutionRequestSchema, LiveExecutionResponseSchema, RequestInputSchema, buildPlan, executionStages, validatePublicUrl } from '@app/shared';
import type { ConfigurationReviewResponse, DemoRunRequest, ExecutionRecord, GatewayHealthResponse, LiveExecutionRequest, LiveExecutionResponse, RequestInput, RequestPreview, RouteId } from '@app/shared';

export type SourceMode = NonNullable<RequestInput['sourceMode']>;

const scenarioRoutes: Readonly<Record<string, readonly RouteId[]>> = {
  fsi: ['web-iq'],
  briefing: ['foundry-direct', 'foundry-toolbox'],
  migration: ['harness-web'],
  combined: ['search-then-fetch'],
};

export function scenarioRouteIds(scenarioId: string): readonly RouteId[] {
  return Object.hasOwn(scenarioRoutes, scenarioId) ? scenarioRoutes[scenarioId] : [];
}

export function scenarioRouteError(state: Pick<EditorState, 'scenarioId' | 'input'>): string | null {
  if (!scenarioRouteIds(state.scenarioId).includes(state.input.routeId)) return 'Choose a route supported by this scenario.';
  if (state.input.routeId === 'search-then-fetch' && !['foundry-direct', 'foundry-toolbox'].includes(state.input.searchRouteId ?? 'foundry-direct')) {
    return 'Choose Foundry direct or toolbox search for this documentation workflow.';
  }
  return null;
}

export const GATEWAY_HEALTH_MAX_AGE_MS = 60000;
export const MAX_SELECTED_SOURCES = 5;

export interface GatewayHealthCheck {
  response: GatewayHealthResponse;
  receivedAt: number;
}

export function gatewayHealthMaxAge(health: GatewayHealthCheck): number {
  return health.response.manualTestingEnabled ? 15 * 60 * 1000 : GATEWAY_HEALTH_MAX_AGE_MS;
}

export function createDemoRequest(input: RequestInput): DemoRunRequest {
  const request = RequestInputSchema.parse(input);
  buildPlan(request);
  return DemoRunRequestSchema.parse({ request, consent: { confirmed: true, exactRequest: request, outboundStages: executionStages(request) } });
}

export interface GatewayReview {
  configurationRef: string;
  response: ConfigurationReviewResponse;
}

export interface LiveConsent {
  revision: number;
  value: LiveExecutionRequest;
  checked: boolean;
}

export interface EditorState {
  scenarioId: string;
  input: RequestInput;
  drafts: Readonly<Record<string, RequestInput>>;
  revision: number;
  preview: { revision: number; value: RequestPreview } | null;
  consent: LiveConsent | null;
  sourceReceipt: Readonly<ExecutionRecord> | null;
}

function draftKey(scenarioId: string, input: RequestInput): string {
  const search = input.routeId === 'search-then-fetch' ? input.searchRouteId ?? 'foundry-direct' : 'self';
  return `${scenarioId}/${input.routeId}/${search}/${input.sourceMode ?? 'none'}`;
}

function withoutSourceSelection(input: RequestInput): RequestInput {
  if (input.routeId !== 'search-then-fetch' && !input.sourceSetRef && !input.selectedUrls?.length && !input.returnedUrls?.length) return input;
  return { ...input, sourceSetRef: undefined, returnedUrls: [], selectedUrls: [] };
}

export function createEditorState(scenarioId: string, input: RequestInput): EditorState {
  const draft = withoutSourceSelection(input);
  return { scenarioId, input: draft, drafts: { [draftKey(scenarioId, draft)]: draft }, revision: 0, preview: null, consent: null, sourceReceipt: null };
}

export function editRequest(state: EditorState, patch: Partial<Omit<RequestInput, 'routeId' | 'sourceMode' | 'searchRouteId'>>): EditorState {
  const input = withoutSourceSelection({ ...state.input, ...patch });
  return { ...state, input, drafts: { ...state.drafts, [draftKey(state.scenarioId, input)]: input }, revision: state.revision + 1, preview: null, consent: null, sourceReceipt: null };
}

export function activateDraft(state: EditorState, candidate: RequestInput, scenarioId = state.scenarioId): EditorState {
  const drafts = { ...state.drafts, [draftKey(state.scenarioId, state.input)]: withoutSourceSelection(state.input) };
  const input = withoutSourceSelection(drafts[draftKey(scenarioId, candidate)] ?? candidate);
  return { scenarioId, input, drafts, revision: state.revision + 1, preview: null, consent: null, sourceReceipt: null };
}

export function changeSourceMode(state: EditorState, sourceMode: SourceMode): EditorState {
  return activateDraft(state, { ...state.input, sourceMode, scopeName: '', includeSites: '', excludeSites: '' });
}

export function attachPreview(state: EditorState, value: RequestPreview, revision = state.revision): EditorState {
  return revision === state.revision ? { ...state, preview: { revision, value } } : state;
}

export function currentPreview(state: EditorState): RequestPreview | null {
  return state.preview?.revision === state.revision ? state.preview.value : null;
}

function searchSnapshot(input: RequestInput): string {
  const request = RequestInputSchema.parse({ ...input, sourceSetRef: undefined, returnedUrls: [], selectedUrls: [] });
  const plan = buildPlan(request);
  return JSON.stringify({ routeId: request.routeId, question: request.question, searchRouteId: request.searchRouteId, sourcePolicy: plan.sourcePolicy, resultTypes: request.resultTypes });
}

export function sourceSelectionBlockReason(state: EditorState, now: number): string | null {
  const record = state.sourceReceipt;
  if (!record?.candidateSet) return 'Returned source receipt unavailable. Candidate set: Unknown.';
  if (!record.request) return 'Returned source receipt unavailable. Request snapshot: Unknown.';
  if (state.input.routeId !== 'search-then-fetch' || record.routeId !== 'search-then-fetch' || record.stage !== 'search' || record.status !== 'completed') return 'Returned source receipt does not identify a completed search stage.';
  const expiresAt = Date.parse(record.candidateSet.expiresAt);
  if (!Number.isFinite(now) || !Number.isFinite(expiresAt) || expiresAt <= now) return 'Returned source receipt expired. Run a new search stage before selecting sources.';
  try {
    const request = RequestInputSchema.parse(record.request);
    if (request.sourceSetRef || request.returnedUrls.length || request.selectedUrls.length || searchSnapshot(request) !== searchSnapshot(state.input)) return 'Returned source receipt does not match the current query, source policy or search route.';
    const urls = record.candidateSet.candidates.map(candidate => validatePublicUrl(candidate.url));
    if (!urls.length || urls.length > 100 || new Set(urls).size !== urls.length) return 'Returned source receipt contains unavailable or duplicate public URLs.';
  } catch {
    return 'Returned source receipt is invalid for the current request.';
  }
  return null;
}

export function attachSourceReceipt(state: EditorState, response: LiveExecutionResponse, revision = state.revision): EditorState {
  if (revision !== state.revision || state.input.routeId !== 'search-then-fetch') return state;
  const decoded = LiveExecutionResponseSchema.safeParse(response);
  if (!decoded.success || decoded.data.executionRecord.routeId !== 'search-then-fetch' || decoded.data.executionRecord.stage !== 'search') return state;
  return { ...state, sourceReceipt: decoded.data.executionRecord, consent: null };
}

export function selectSourceUrl(state: EditorState, url: string, selected: boolean, now: number): EditorState {
  if (sourceSelectionBlockReason(state, now)) return state;
  const candidateSet = state.sourceReceipt?.candidateSet;
  if (!candidateSet || !candidateSet.candidates.some(candidate => candidate.url === url)) return state;
  const previous = state.input.selectedUrls ?? [];
  const selectedUrls = selected ? [...new Set([...previous, url])] : previous.filter(candidate => candidate !== url);
  if (selectedUrls.length > MAX_SELECTED_SOURCES || selectedUrls.some(candidate => !candidateSet.candidates.some(source => source.url === candidate))) return state;
  const input = selectedUrls.length ? { ...state.input, sourceSetRef: candidateSet.reference, returnedUrls: candidateSet.candidates.map(candidate => candidate.url), selectedUrls } : withoutSourceSelection(state.input);
  return { ...state, input, drafts: { ...state.drafts, [draftKey(state.scenarioId, input)]: input }, revision: state.revision + 1, preview: null, consent: null };
}

export function clearSourceReceipt(state: EditorState): EditorState {
  return { ...state, input: withoutSourceSelection(state.input), sourceReceipt: null, revision: state.revision + 1, preview: null, consent: null };
}

export function expireSourceSelection(state: EditorState, now: number): EditorState {
  if (!state.sourceReceipt || !sourceSelectionBlockReason(state, now)) return state;
  if (!state.input.sourceSetRef && !state.input.returnedUrls?.length && !state.input.selectedUrls?.length && !state.consent) return state;
  return { ...state, input: withoutSourceSelection(state.input), revision: state.revision + 1, preview: null, consent: null };
}

export function executionNotice(record: Readonly<ExecutionRecord>, now = Date.now()): string {
  if (record.routeId !== 'search-then-fetch') return 'Returned execution record retained in memory. Check gateway again before another request.';
  if (!record.stage) return 'Returned stage: Unknown. Workflow completion is unavailable. Check gateway again before another request.';
  const stage = record.stage === 'search' ? 'Search' : 'Fetch';
  if (record.status !== 'completed') return `${stage} stage ${record.status}. Workflow incomplete. No automatic retry. Check gateway again before another request.`;
  if (record.stage === 'fetch') return 'Fetch stage completed. Returned record retained in memory. Check gateway again before another request.';
  if (!record.candidateSet || !record.request) return 'Search stage completed. Returned source receipt unavailable. No fetch was submitted.';
  if (Date.parse(record.candidateSet.expiresAt) <= now) return 'Search stage completed. Returned source receipt expired. No fetch was submitted.';
  return 'Search stage completed. Awaiting source selection. No fetch was submitted. Check gateway again before fetch consent.';
}

export function liveBlockReason(state: EditorState, health: GatewayHealthCheck | null, review: GatewayReview | null, now: number): string | null {
  if (!health) return 'Check gateway to obtain current status.';
  if (!Number.isFinite(now) || !Number.isFinite(health.receivedAt) || now < health.receivedAt || now - health.receivedAt >= gatewayHealthMaxAge(health)) return 'Gateway status expired. Check gateway again.';
  const route = health.response.routes.find(candidate => candidate.routeId === state.input.routeId);
  if (health.response.manualTestingEnabled && route?.approval?.remainingAttempts === null
    && Date.parse(route.approval.expiresAt) <= now) return 'Configuration review expired. Review configuration again.';
  if (!health.response.liveEnabled) return 'Live execution is Off.';
  if (health.response.status !== 'healthy') return 'Gateway is degraded. Check gateway again.';
  if (!route?.configurationRef) return 'Selected route is unconfigured.';
  if (!review || review.configurationRef !== route.configurationRef || review.response.route !== route.routeId || !review.response.matches || review.response.evidenceStatus !== 'reviewed' || !review.response.review) return 'Selected route requires a configuration review.';
  if (health.response.configurationStatus !== 'reviewed' || route.review?.reference !== review.response.review.reference || route.review.expiresAt !== review.response.review.expiresAt) return 'Check gateway again to match the reviewed configuration.';
  if (!Number.isFinite(Date.parse(review.response.review.expiresAt)) || Date.parse(review.response.review.expiresAt) <= now) return 'Configuration review expired.';
  if (!route.approval || (route.approval.remainingAttempts !== null && route.approval.remainingAttempts <= 0)) return 'No finite attempts are available.';
  const manual = route.approval.remainingAttempts === null;
  if (manual && (!('mode' in route.approval) || route.approval.mode !== 'manual' || !health.response.manualTestingEnabled)) return 'Manual testing is not enabled.';
  if (!Number.isFinite(Date.parse(route.approval.expiresAt)) || Date.parse(route.approval.expiresAt) <= now) return manual ? 'Manual authority expired. Review configuration again.' : 'Finite approval expired.';
  if (route.approval.stopped) return manual ? 'Manual testing is stopped. Operator resume required.' : 'Finite approval is stopped.';
  if (route.approval.running) return 'An execution is already in progress.';
  const preview = currentPreview(state);
  if (!preview || preview.routeId !== state.input.routeId) return 'Inspect the current request before live consent.';
  try {
    buildPlan(state.input);
    const request = RequestInputSchema.parse(state.input);
    if (request.routeId === 'search-then-fetch') {
      if (!health.response.routes.find(candidate => candidate.routeId === request.searchRouteId)?.configurationRef) return 'Selected search-stage route is unconfigured.';
      if (request.selectedUrls.length) {
        const receiptError = sourceSelectionBlockReason(state, now);
        if (receiptError) return receiptError;
        const candidateSet = state.sourceReceipt?.candidateSet;
        if (!candidateSet || request.sourceSetRef !== candidateSet.reference || JSON.stringify(request.returnedUrls) !== JSON.stringify(candidateSet.candidates.map(candidate => candidate.url))) return 'Selected sources require their matching returned receipt.';
        if (request.selectedUrls.length > MAX_SELECTED_SOURCES || new Set(request.selectedUrls).size !== request.selectedUrls.length || request.selectedUrls.some(url => !candidateSet.candidates.some(candidate => candidate.url === url))) return 'Select one to five distinct URLs from the returned source receipt.';
        if (!health.response.routes.find(candidate => candidate.routeId === 'harness-web')?.configurationRef) return 'Fetch-stage route is unconfigured.';
      } else {
        if (request.sourceSetRef || request.returnedUrls.length) return 'Source-set references require explicit selection from a returned receipt.';
        if (state.sourceReceipt && !sourceSelectionBlockReason(state, now)) return 'Awaiting source selection. Select one to five returned sources.';
      }
    }
  } catch {
    return 'The current request is invalid.';
  }
  if (executionStages(state.input).some(stage => !review.response.supportedCapabilities.includes(stage))) return 'Required outbound stage is not verified for this route.';
  return null;
}

export function createLiveConsent(state: EditorState, health: GatewayHealthCheck | null, review: GatewayReview | null, now: number): LiveConsent | null {
  if (liveBlockReason(state, health, review, now)) return null;
  const route = health?.response.routes.find(candidate => candidate.routeId === state.input.routeId);
  const preview = currentPreview(state);
  if (!route?.approval || !review?.response.review || !preview) return null;
  const request = RequestInputSchema.parse(state.input);
  const value = LiveExecutionRequestSchema.parse({
    request,
    approvalRef: route.approval.reference,
    consentEnvelope: {
      confirmed: true, routeId: request.routeId, exactRequest: request,
      configurationReviewRef: review.response.review.reference, finiteApprovalRef: route.approval.reference,
      outboundStages: executionStages(request),
    },
  });
  return { revision: state.revision, value, checked: false };
}

export function consentedExecution(state: EditorState, health: GatewayHealthCheck | null, review: GatewayReview | null, now: number): LiveExecutionRequest | null {
  if (!state.consent?.checked || state.consent.revision !== state.revision) return null;
  const expected = createLiveConsent(state, health, review, now);
  if (!expected || JSON.stringify(expected.value) !== JSON.stringify(state.consent.value)) return null;
  return expected.value;
}