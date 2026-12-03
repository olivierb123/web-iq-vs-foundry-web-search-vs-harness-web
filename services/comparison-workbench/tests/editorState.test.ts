import { describe, expect, it } from 'vitest';
import { ConfigurationReviewResponseSchema, GatewayHealthResponseSchema, LiveExecutionResponseSchema, ROUTES, buildPlan, defaultInput } from '@app/shared';
import type { LiveExecutionResponse, RequestInput, RequestPreview } from '@app/shared';
import { GATEWAY_HEALTH_MAX_AGE_MS, activateDraft, attachPreview, attachSourceReceipt, changeSourceMode, clearSourceReceipt, consentedExecution, createEditorState, createLiveConsent, currentPreview, editRequest, expireSourceSelection, liveBlockReason, scenarioRouteError, scenarioRouteIds, selectSourceUrl, sourceSelectionBlockReason } from '../src/editorState';
import type { GatewayHealthCheck, GatewayReview } from '../src/editorState';
import { clearGatewayHealth } from '../src/workbenchContext';

const scoped: RequestInput = { routeId: 'web-iq', question: 'Public banking question', sourceMode: 'scope', scopeName: 'ApprovedRegulators', resultTypes: ['Web', 'News'] };
const preview = { kind: 'request-preview' } as RequestPreview;

describe('in-memory editor drafts', () => {
  it('limits each demo scenario to meaningful routes and rejects stale incompatible selections', () => {
    expect(scenarioRouteIds('fsi')).toEqual(['web-iq']);
    expect(scenarioRouteIds('briefing')).toEqual(['foundry-direct', 'foundry-toolbox']);
    expect(scenarioRouteIds('migration')).toEqual(['harness-web']);
    expect(scenarioRouteIds('combined')).toEqual(['search-then-fetch']);
    expect(scenarioRouteIds('unknown')).toEqual([]);
    expect(scenarioRouteIds('toString')).toEqual([]);
    expect(scenarioRouteError(createEditorState('fsi', defaultInput('web-iq')))).toBeNull();
    expect(scenarioRouteError(createEditorState('fsi', defaultInput('search-then-fetch')))).toContain('supported by this scenario');
    expect(scenarioRouteError(createEditorState('briefing', defaultInput('foundry-toolbox')))).toBeNull();
    expect(scenarioRouteError(createEditorState('combined', { ...defaultInput('search-then-fetch'), searchRouteId: 'web-iq' }))).toContain('documentation workflow');
    expect(scenarioRouteError(createEditorState('combined', { ...defaultInput('search-then-fetch'), searchRouteId: 'foundry-toolbox' }))).toBeNull();
  });

  it('leaves a newly selected saved Scope empty instead of inventing or submitting an example name', () => {
    const state = changeSourceMode(createEditorState('fsi', defaultInput('web-iq')), 'scope');
    expect(state.input.scopeName).toBe('');
    expect(state.input.includeSites).toBe('');
    expect(() => buildPlan(state.input)).toThrow(/existing saved Scope/);
  });

  it('retains route drafts independently', () => {
    let state = editRequest(createEditorState('fsi', scoped), { question: 'Edited banking question' });
    state = activateDraft(state, { routeId: 'foundry-direct', question: 'Direct question', sourceMode: 'none' });
    state = editRequest(state, { question: 'Edited direct question' });
    state = activateDraft(state, scoped);
    expect(state.input.question).toBe('Edited banking question');
    state = activateDraft(state, { routeId: 'foundry-direct', question: 'Unused default', sourceMode: 'none' });
    expect(state.input.question).toBe('Edited direct question');
  });

  it('retains mutually exclusive source-mode drafts without merging controls', () => {
    let state = changeSourceMode(createEditorState('fsi', scoped), 'sites');
    expect(state.input.scopeName).toBe('');
    state = editRequest(state, { includeSites: 'learn.microsoft.com', excludeSites: 'example.com' });
    state = changeSourceMode(state, 'scope');
    expect(state.input.scopeName).toBe('ApprovedRegulators');
    expect(state.input.includeSites).toBeUndefined();
    state = changeSourceMode(state, 'sites');
    expect(state.input.includeSites).toBe('learn.microsoft.com');
    expect(state.input.excludeSites).toBe('example.com');
    expect(state.input.scopeName).toBe('');
  });

  it('keeps combined search-stage drafts separate', () => {
    const first: RequestInput = { routeId: 'search-then-fetch', question: 'Public sources', sourceMode: 'none', searchRouteId: 'foundry-direct' };
    let state = createEditorState('combined', first);
    state = activateDraft(state, { ...scoped, routeId: 'search-then-fetch', searchRouteId: 'web-iq' });
    state = editRequest(state, { scopeName: 'EditedScope' });
    state = activateDraft(state, first);
    expect(state.input.sourceMode).toBe('none');
    state = activateDraft(state, { ...scoped, routeId: 'search-then-fetch', searchRouteId: 'web-iq' });
    expect(state.input.scopeName).toBe('EditedScope');
  });

  it('invalidates preview on edits and rejects stale completion', () => {
    let state = attachPreview(createEditorState('fsi', scoped), preview);
    expect(currentPreview(state)).toBe(preview);
    state = editRequest(state, { question: 'Changed public query' });
    expect(currentPreview(state)).toBeNull();
    expect(currentPreview(attachPreview(state, preview, 0))).toBeNull();
  });
});

const syntheticNow = Date.parse('2026-12-01T10:00:00Z');
const syntheticExpiry = '2026-12-01T10:05:00Z';
const syntheticHealth: GatewayHealthCheck = {
  receivedAt: syntheticNow,
  response: GatewayHealthResponseSchema.parse({
    status: 'healthy', liveEnabled: true, configurationStatus: 'reviewed', providersProbed: false,
    routes: ROUTES.map(route => ({ routeId: route.id, configurationRef: 'SYNTHETIC_config',
      review: { reference: 'SYNTHETIC_review', expiresAt: syntheticExpiry },
      approval: { reference: 'SYNTHETIC_approval', expiresAt: syntheticExpiry, remainingAttempts: 1, stopped: false, running: false },
    })),
  }),
};
const syntheticReview: GatewayReview = {
  configurationRef: 'SYNTHETIC_config',
  response: ConfigurationReviewResponseSchema.parse({ route: 'foundry-direct', matches: true, supportedCapabilities: ['search', 'fetch'], evidenceStatus: 'reviewed',
    checkedAt: null, review: { reference: 'SYNTHETIC_review', expiresAt: syntheticExpiry } }),
};

function syntheticEditor(routeId: RequestInput['routeId'] = 'foundry-direct') {
  const input = { ...defaultInput(routeId), question: '  SYNTHETIC public query  ' };
  return attachPreview(createEditorState('SYNTHETIC_scenario', input), buildPlan(input));
}

describe('SYNTHETIC exact consent and finite gateway guards', () => {
  it('retains explicit manual readiness beyond the finite status timeout without extending the reviewed authority', () => {
    const health = structuredClone(syntheticHealth);
    health.response.manualTestingEnabled = true;
    health.response.routes[1].approval = { reference: 'SYNTHETIC_manual', expiresAt: syntheticExpiry,
      mode: 'manual', remainingAttempts: null, stopped: false, running: false };
    const now = syntheticNow + GATEWAY_HEALTH_MAX_AGE_MS + 1;
    expect(createLiveConsent(syntheticEditor(), health, syntheticReview, now)).not.toBeNull();
    expect(createLiveConsent(syntheticEditor(), syntheticHealth, syntheticReview, now)).toBeNull();
    expect(createLiveConsent(syntheticEditor(), health, syntheticReview, Date.parse(syntheticExpiry))).toBeNull();
  });

  it('explains an expired manual review before the generic disabled/stopped state', () => {
    const health = structuredClone(syntheticHealth);
    health.response.manualTestingEnabled = true;
    health.response.liveEnabled = false;
    health.response.status = 'degraded';
    health.response.configurationStatus = 'unverified';
    health.response.routes[1].review = null;
    health.response.routes[1].approval = { reference: 'SYNTHETIC_manual', expiresAt: syntheticExpiry,
      mode: 'manual', remainingAttempts: null, stopped: true, running: false };
    const now = Date.parse(syntheticExpiry);
    health.receivedAt = now;
    expect(liveBlockReason(syntheticEditor(), health, null, now)).toBe('Configuration review expired. Review configuration again.');
    expect(createLiveConsent(syntheticEditor(), health, null, now)).toBeNull();
  });

  it('accepts explicit uncapped manual authority without skipping consent, edits or the server opt-in', () => {
    const health = structuredClone(syntheticHealth);
    health.response.manualTestingEnabled = true;
    health.response.routes[1].approval = { reference: 'SYNTHETIC_manual', expiresAt: syntheticExpiry,
      mode: 'manual', remainingAttempts: null, stopped: false, running: false };
    expect(GatewayHealthResponseSchema.safeParse(health.response).success).toBe(true);
    const initial = syntheticEditor();
    expect(liveBlockReason(initial, health, syntheticReview, syntheticNow)).toBeNull();
    const consent = createLiveConsent(initial, health, syntheticReview, syntheticNow);
    expect(consent?.value.approvalRef).toBe('SYNTHETIC_manual');
    expect(consentedExecution({ ...initial, consent }, health, syntheticReview, syntheticNow)).toBeNull();
    const editor = { ...initial, consent: consent && { ...consent, checked: true } };
    expect(consentedExecution(editor, health, syntheticReview, syntheticNow)).toEqual(consent?.value);
    expect(consentedExecution(editRequest(editor, { question: 'SYNTHETIC changed manual request' }), health, syntheticReview, syntheticNow)).toBeNull();
    delete health.response.manualTestingEnabled;
    expect(liveBlockReason(initial, health, syntheticReview, syntheticNow)).toBe('Manual testing is not enabled.');
    expect(GatewayHealthResponseSchema.safeParse(health.response).success).toBe(false);
  });

  it.each(['stopped', 'busy', 'expired'] as const)('blocks %s manual authority without treating it as a finite counter', variant => {
    const health = structuredClone(syntheticHealth);
    health.response.manualTestingEnabled = true;
    const approval = { reference: 'SYNTHETIC_manual', expiresAt: syntheticExpiry, mode: 'manual' as const,
      remainingAttempts: null, stopped: variant === 'stopped', running: variant === 'busy' };
    if (variant === 'expired') approval.expiresAt = '2026-12-01T10:00:00Z';
    health.response.routes[1].approval = approval;
    expect(createLiveConsent(syntheticEditor(), health, syntheticReview, syntheticNow)).toBeNull();
  });

  it('retains a valid review across health refresh without accepting stale health or a changed server review', () => {
    const now = syntheticNow + GATEWAY_HEALTH_MAX_AGE_MS;
    const gateway = clearGatewayHealth({ health: syntheticHealth, review: syntheticReview, pending: null, message: null }, now);
    expect(gateway.health).toBeNull();
    expect(gateway.review).toBe(syntheticReview);
    expect(createLiveConsent(syntheticEditor(), gateway.health, gateway.review, now)).toBeNull();
    const refreshedHealth = structuredClone(syntheticHealth);
    refreshedHealth.receivedAt = now;
    expect(createLiveConsent(syntheticEditor(), refreshedHealth, gateway.review, now)).not.toBeNull();
    refreshedHealth.response.routes[1].review = null;
    expect(createLiveConsent(syntheticEditor(), refreshedHealth, gateway.review, now)).toBeNull();
    expect(clearGatewayHealth(gateway, Date.parse(syntheticExpiry)).review).toBeNull();
    expect(clearGatewayHealth(gateway, Number.NaN).review).toBeNull();
  });

  it('does not turn a definition-only review into executable stage consent', () => {
    const search = syntheticEditor();
    const noStageReview = { ...syntheticReview, response: { ...syntheticReview.response, supportedCapabilities: [] } };
    expect(createLiveConsent(search, syntheticHealth, noStageReview, syntheticNow)).toBeNull();
    const reader = syntheticEditor('harness-web');
    const definitionReview = { ...syntheticReview, response: { ...syntheticReview.response, route: 'harness-web' as const,
      supportedCapabilities: ['reader-definition', 'managed-egress-policy'] } };
    expect(liveBlockReason(reader, syntheticHealth, definitionReview, syntheticNow)).toMatch(/outbound stage is not verified/);
    expect(createLiveConsent(reader, syntheticHealth, definitionReview, syntheticNow)).toBeNull();
  });

  it('requires a separate checkbox and binds normalized input, route, stages and both references', () => {
    let editor = syntheticEditor();
    const consent = createLiveConsent(editor, syntheticHealth, syntheticReview, syntheticNow);
    expect(consent).not.toBeNull();
    expect(consent?.value.request.question).toBe('SYNTHETIC public query');
    expect(consent?.value.consentEnvelope).toMatchObject({ exactRequest: consent?.value.request, outboundStages: ['search'], configurationReviewRef: 'SYNTHETIC_review', finiteApprovalRef: 'SYNTHETIC_approval' });
    editor = { ...editor, consent };
    expect(consentedExecution(editor, syntheticHealth, syntheticReview, syntheticNow)).toBeNull();
    editor = { ...editor, consent: consent && { ...consent, checked: true } };
    expect(consentedExecution(editor, syntheticHealth, syntheticReview, syntheticNow)).toEqual(consent?.value);
    const changed = editRequest(editor, { question: 'SYNTHETIC edited request' });
    expect(changed.consent).toBeNull();
    expect(consentedExecution({ ...changed, consent: editor.consent }, syntheticHealth, syntheticReview, syntheticNow)).toBeNull();
  });

  it('clears consent on route, scenario, search-route and source-mode changes', () => {
    const initial = syntheticEditor();
    const consent = createLiveConsent(initial, syntheticHealth, syntheticReview, syntheticNow);
    const editor = { ...initial, consent: consent && { ...consent, checked: true } };
    for (const changed of [
      activateDraft(editor, defaultInput('harness-web')),
      activateDraft(editor, editor.input, 'SYNTHETIC_other_scenario'),
      activateDraft(editor, { ...defaultInput('search-then-fetch'), searchRouteId: 'web-iq' }),
      changeSourceMode(editor, 'sites'),
    ]) {
      expect(changed.consent).toBeNull();
      expect(changed.revision).toBe(editor.revision + 1);
    }
  });

  it.each([
    ['default disabled', (health: GatewayHealthCheck) => { health.response.liveEnabled = false; }],
    ['degraded', (health: GatewayHealthCheck) => { health.response.status = 'degraded'; }],
    ['unconfigured', (health: GatewayHealthCheck) => { health.response.routes[1].configurationRef = null; }],
    ['unreviewed', (health: GatewayHealthCheck) => { health.response.configurationStatus = 'unverified'; }],
    ['changed review', (health: GatewayHealthCheck) => { health.response.routes[1].review = null; }],
    ['no approval', (health: GatewayHealthCheck) => { health.response.routes[1].approval = null; }],
    ['exhausted', (health: GatewayHealthCheck) => { const approval = health.response.routes[1].approval; if (approval) approval.remainingAttempts = 0; }],
    ['stopped', (health: GatewayHealthCheck) => { const approval = health.response.routes[1].approval; if (approval) approval.stopped = true; }],
    ['busy', (health: GatewayHealthCheck) => { const approval = health.response.routes[1].approval; if (approval) approval.running = true; }],
    ['expired approval', (health: GatewayHealthCheck) => { const approval = health.response.routes[1].approval; if (approval) approval.expiresAt = '2026-12-01T10:00:00Z'; }],
  ])('blocks %s', (_label, mutate) => {
    const health = structuredClone(syntheticHealth);
    mutate(health);
    expect(createLiveConsent(syntheticEditor(), health, syntheticReview, syntheticNow)).toBeNull();
  });

  it('rejects stale health, mismatched or expired reviews and missing current previews', () => {
    const editor = syntheticEditor();
    expect(createLiveConsent(editor, null, syntheticReview, syntheticNow)).toBeNull();
    expect(createLiveConsent(editor, syntheticHealth, syntheticReview, syntheticNow + GATEWAY_HEALTH_MAX_AGE_MS)).toBeNull();
    expect(createLiveConsent(editor, syntheticHealth, syntheticReview, syntheticNow - 1)).toBeNull();
    expect(createLiveConsent(editor, syntheticHealth, null, syntheticNow)).toBeNull();
    expect(createLiveConsent(editor, syntheticHealth, { ...syntheticReview, configurationRef: 'SYNTHETIC_other' }, syntheticNow)).toBeNull();
    expect(createLiveConsent(editor, syntheticHealth, { ...syntheticReview, response: { ...syntheticReview.response, matches: false } }, syntheticNow)).toBeNull();
    expect(createLiveConsent(editor, syntheticHealth, { ...syntheticReview, response: { ...syntheticReview.response, evidenceStatus: 'unverified' } }, syntheticNow)).toBeNull();
    const health = structuredClone(syntheticHealth);
    const review = structuredClone(syntheticReview);
    if (health.response.routes[1].review) health.response.routes[1].review.expiresAt = '2026-12-01T10:00:00Z';
    if (review.response.review) review.response.review.expiresAt = '2026-12-01T10:00:00Z';
    expect(createLiveConsent(editor, health, review, syntheticNow)).toBeNull();
    expect(createLiveConsent({ ...editor, preview: null }, syntheticHealth, syntheticReview, syntheticNow)).toBeNull();
    expect(createLiveConsent({ ...editor, input: { ...editor.input, question: '' } }, syntheticHealth, syntheticReview, syntheticNow)).toBeNull();
  });

  it('blocks combined fetch with client-supplied returned URLs and no actual receipt', () => {
    const input = { ...defaultInput('search-then-fetch'), returnedUrls: ['https://example.com/SYNTHETIC'], selectedUrls: ['https://example.com/SYNTHETIC'] };
    const editor = attachPreview({ ...createEditorState('SYNTHETIC_combined', input), input }, buildPlan(input));
    const review = { ...syntheticReview, response: { ...syntheticReview.response, route: 'search-then-fetch' as const } };
    expect(liveBlockReason(editor, syntheticHealth, review, syntheticNow)).toMatch(/receipt unavailable/);
    expect(createLiveConsent(editor, syntheticHealth, review, syntheticNow)).toBeNull();
  });

  it('invalidates captured approval and exact-request consent when their values change', () => {
    const initial = syntheticEditor();
    const consent = createLiveConsent(initial, syntheticHealth, syntheticReview, syntheticNow);
    const editor = { ...initial, consent: consent && { ...consent, checked: true } };
    const health = structuredClone(syntheticHealth);
    const approval = health.response.routes[1].approval;
    if (approval) approval.reference = 'SYNTHETIC_replaced_approval';
    expect(consentedExecution(editor, health, syntheticReview, syntheticNow)).toBeNull();
    expect(consentedExecution({ ...editor, input: { ...editor.input, question: 'SYNTHETIC replaced without revision' } }, syntheticHealth, syntheticReview, syntheticNow)).toBeNull();
    const harness = syntheticEditor('harness-web');
    const review = { ...syntheticReview, response: { ...syntheticReview.response, route: 'harness-web' as const } };
    expect(createLiveConsent(harness, syntheticHealth, review, syntheticNow)?.value.consentEnvelope.outboundStages).toEqual(['fetch']);
  });
});

const combinedReview: GatewayReview = { ...syntheticReview, response: { ...syntheticReview.response, route: 'search-then-fetch' } };

function syntheticSearchResponse(input: RequestInput): LiveExecutionResponse {
  return LiveExecutionResponseSchema.parse({ executionRecord: {
    kind: 'actual-provider-evidence', id: 'SYNTHETIC_search', routeId: 'search-then-fetch', request: input,
    stage: 'search', status: 'completed', text: 'SYNTHETIC search output', observedEngine: null,
    startedAt: null, completedAt: null, sourceDate: null, usage: null, citations: [], events: [],
    candidateSet: { reference: 'SYNTHETIC_sources', expiresAt: syntheticExpiry,
      candidates: Array.from({ length: 6 }, (_value, index) => ({ id: `SYNTHETIC_${index}`, title: `SYNTHETIC source ${index}`,
        url: `https://example.com/SYNTHETIC/${index}`, sourceDate: null, origin: 'returned-provider-evidence' })),
    },
  } });
}

function syntheticReceiptEditor() {
  const editor = syntheticEditor('search-then-fetch');
  return attachSourceReceipt(editor, syntheticSearchResponse(editor.input));
}

describe('SYNTHETIC server-owned combined source selection', () => {
  it('consents only to search while the full preview still includes pending fetch', () => {
    const editor = syntheticEditor('search-then-fetch');
    expect(currentPreview(editor)?.outboundSteps.map(step => step.stage)).toEqual(['search', 'fetch']);
    const consent = createLiveConsent(editor, syntheticHealth, combinedReview, syntheticNow);
    expect(consent?.value.consentEnvelope.outboundStages).toEqual(['search']);
    expect(consent?.value.request).toMatchObject({ returnedUrls: [], selectedUrls: [] });
    expect(consent?.value.request.sourceSetRef).toBeUndefined();
    expect(consentedExecution({ ...editor, consent }, syntheticHealth, combinedReview, syntheticNow)).toBeNull();
  });

  it('never preselects or progresses from a returned search receipt and binds explicit fetch consent', () => {
    let editor = syntheticReceiptEditor();
    expect(editor.input.selectedUrls).toEqual([]);
    expect(editor.input.returnedUrls).toEqual([]);
    expect(editor.input.sourceSetRef).toBeUndefined();
    expect(sourceSelectionBlockReason(editor, syntheticNow)).toBeNull();
    expect(createLiveConsent(editor, syntheticHealth, combinedReview, syntheticNow)).toBeNull();
    const url = editor.sourceReceipt?.candidateSet?.candidates[1].url ?? '';
    editor = selectSourceUrl(editor, url, true, syntheticNow);
    expect(currentPreview(editor)).toBeNull();
    expect(editor.input).toMatchObject({ sourceSetRef: 'SYNTHETIC_sources', selectedUrls: [url] });
    expect(editor.input.returnedUrls).toHaveLength(6);
    editor = attachPreview(editor, buildPlan(editor.input));
    const consent = createLiveConsent(editor, syntheticHealth, combinedReview, syntheticNow);
    expect(consent?.value.consentEnvelope.outboundStages).toEqual(['fetch']);
    expect(consent?.value.consentEnvelope.exactRequest).toEqual(consent?.value.request);
    expect(consentedExecution({ ...editor, consent }, syntheticHealth, combinedReview, syntheticNow)).toBeNull();
    expect(consentedExecution({ ...editor, consent: consent && { ...consent, checked: true } }, syntheticHealth, combinedReview, syntheticNow)?.request.selectedUrls).toEqual([url]);
    const deselected = selectSourceUrl({ ...editor, consent }, url, false, syntheticNow);
    expect(deselected.input).toMatchObject({ selectedUrls: [], returnedUrls: [] });
    expect(deselected.input.sourceSetRef).toBeUndefined();
    expect(deselected.consent).toBeNull();
  });

  it('caps explicit selections at five and rejects invented candidate URLs', () => {
    let editor = syntheticReceiptEditor();
    const candidates = editor.sourceReceipt?.candidateSet?.candidates ?? [];
    for (const candidate of candidates) editor = selectSourceUrl(editor, candidate.url, true, syntheticNow);
    expect(editor.input.selectedUrls).toEqual(candidates.slice(0, 5).map(candidate => candidate.url));
    expect(selectSourceUrl(editor, 'https://example.com/SYNTHETIC/invented', true, syntheticNow)).toBe(editor);
    expect(selectSourceUrl(editor, candidates[0].url, true, syntheticNow).input.selectedUrls).toHaveLength(5);
    const deselected = selectSourceUrl(editor, candidates[0].url, false, syntheticNow);
    expect(selectSourceUrl(deselected, candidates[5].url, true, syntheticNow).input.selectedUrls).toHaveLength(5);
  });

  it.each(['question', 'includeSites', 'excludeSites', 'scopeName', 'resultTypes'] as const)('clears receipt, URLs and consent after %s edits, even when the previous value is restored', field => {
    let editor = syntheticReceiptEditor();
    const url = editor.sourceReceipt?.candidateSet?.candidates[0].url ?? '';
    editor = selectSourceUrl(editor, url, true, syntheticNow);
    editor = attachPreview(editor, buildPlan(editor.input));
    editor = { ...editor, consent: createLiveConsent(editor, syntheticHealth, combinedReview, syntheticNow) };
    const changed = editRequest(editor, field === 'resultTypes' ? { resultTypes: ['News'] } : { [field]: 'SYNTHETIC changed value' });
    expect(changed.sourceReceipt).toBeNull();
    expect(changed.input.selectedUrls).toEqual([]);
    expect(changed.input.returnedUrls).toEqual([]);
    expect(changed.input.sourceSetRef).toBeUndefined();
    expect(changed.consent).toBeNull();
    expect(editRequest(changed, { [field]: editor.input[field] }).sourceReceipt).toBeNull();
  });

  it('does not restore receipt selections across source modes, search routes, routes or scenarios', () => {
    let editor = syntheticReceiptEditor();
    editor = selectSourceUrl(editor, editor.sourceReceipt?.candidateSet?.candidates[0].url ?? '', true, syntheticNow);
    for (const changed of [
      changeSourceMode(editor, 'sites'),
      activateDraft(editor, { ...editor.input, searchRouteId: 'foundry-toolbox' }),
      activateDraft(editor, defaultInput('foundry-direct')),
      activateDraft(editor, editor.input, 'SYNTHETIC_other_scenario'),
    ]) {
      expect(changed.sourceReceipt).toBeNull();
      expect(changed.input.sourceSetRef).toBeUndefined();
      expect(changed.input.selectedUrls ?? []).toEqual([]);
      const restored = activateDraft(changed, editor.input, editor.scenarioId);
      expect(restored.sourceReceipt).toBeNull();
      expect(restored.input.selectedUrls).toEqual([]);
    }
  });

  it('rejects stale asynchronous receipts and mismatched query, source policy and search-route snapshots', () => {
    const editor = syntheticEditor('search-then-fetch');
    const response = syntheticSearchResponse(editor.input);
    expect(attachSourceReceipt(editRequest(editor, { question: 'SYNTHETIC changed' }), response, editor.revision).sourceReceipt).toBeNull();
    for (const input of [
      { ...editor.input, question: 'SYNTHETIC another query' },
      { ...editor.input, searchRouteId: 'foundry-toolbox' as const },
      { ...editor.input, searchRouteId: 'web-iq' as const, sourceMode: 'scope' as const, scopeName: 'SYNTHETIC_scope' },
    ]) {
      const mismatched = attachSourceReceipt(editor, syntheticSearchResponse(input));
      expect(sourceSelectionBlockReason(mismatched, syntheticNow)).toMatch(/does not match/);
      expect(selectSourceUrl(mismatched, response.executionRecord.candidateSet?.candidates[0].url ?? '', true, syntheticNow)).toBe(mismatched);
    }
  });

  it('keeps missing receipt or request metadata Unknown and rejects expired or unsafe candidates', () => {
    const editor = syntheticEditor('search-then-fetch');
    for (const missing of ['candidateSet', 'request'] as const) {
      const response = syntheticSearchResponse(editor.input);
      delete response.executionRecord[missing];
      const unavailable = attachSourceReceipt(editor, response);
      expect(sourceSelectionBlockReason(unavailable, syntheticNow)).toMatch(/Unknown/);
      expect(selectSourceUrl(unavailable, 'https://example.com/SYNTHETIC/0', true, syntheticNow)).toBe(unavailable);
    }
    const expired = syntheticReceiptEditor();
    expect(sourceSelectionBlockReason(expired, Date.parse(syntheticExpiry))).toMatch(/expired/);
    expect(selectSourceUrl(expired, 'https://example.com/SYNTHETIC/0', true, Date.parse(syntheticExpiry))).toBe(expired);
    const unsafe = syntheticSearchResponse(editor.input);
    const candidateSet = unsafe.executionRecord.candidateSet;
    if (candidateSet) candidateSet.candidates[0].url = 'http://127.0.0.1/';
    expect(sourceSelectionBlockReason(attachSourceReceipt(editor, unsafe), syntheticNow)).toMatch(/invalid/);
  });

  it('clears expired and rejected selections without changing the retained returned record', () => {
    let editor = syntheticReceiptEditor();
    editor = selectSourceUrl(editor, 'https://example.com/SYNTHETIC/0', true, syntheticNow);
    const original = JSON.stringify(editor.sourceReceipt);
    const expired = expireSourceSelection(editor, Date.parse(syntheticExpiry));
    expect(expired.input.selectedUrls).toEqual([]);
    expect(expired.input.sourceSetRef).toBeUndefined();
    expect(expired.preview).toBeNull();
    expect(expired.consent).toBeNull();
    expect(JSON.stringify(expired.sourceReceipt)).toBe(original);
    const rejected = clearSourceReceipt(editor);
    expect(rejected.sourceReceipt).toBeNull();
    expect(rejected.input.selectedUrls).toEqual([]);
    expect(JSON.stringify(editor.sourceReceipt)).toBe(original);
  });

  it('blocks forged references, returned lists, oversized subsets and unconfigured stage routes', () => {
    let editor = syntheticReceiptEditor();
    editor = selectSourceUrl(editor, 'https://example.com/SYNTHETIC/0', true, syntheticNow);
    for (const patch of [
      { sourceSetRef: 'SYNTHETIC_forged' },
      { returnedUrls: ['https://example.com/SYNTHETIC/0'] },
      { selectedUrls: editor.sourceReceipt?.candidateSet?.candidates.map(candidate => candidate.url) },
      { selectedUrls: ['https://example.com/SYNTHETIC/0', 'https://example.com/SYNTHETIC/0'] },
    ]) {
      const forged = { ...editor, input: { ...editor.input, ...patch } };
      expect(createLiveConsent(attachPreview(forged, buildPlan(forged.input)), syntheticHealth, combinedReview, syntheticNow)).toBeNull();
    }
    for (const routeId of ['foundry-direct', 'harness-web'] as const) {
      const health = structuredClone(syntheticHealth);
      const route = health.response.routes.find(candidate => candidate.routeId === routeId);
      if (route) route.configurationRef = null;
      expect(createLiveConsent(attachPreview(editor, buildPlan(editor.input)), health, combinedReview, syntheticNow)).toBeNull();
    }
  });
});