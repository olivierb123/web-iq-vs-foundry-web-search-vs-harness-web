import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  buildPlan, CLAIM_REVIEWS, ConfigurationReviewRequestSchema, ConsentEnvelopeSchema, ExecutionRecordSchema,
  executionStages, GatewayErrorResponseSchema, GatewayHealthResponseSchema, LiveExecutionResponseSchema,
  parseSelectors, ROUTES, SCENARIOS, validatePublicUrl,
} from '../src/index.ts';

test('approved catalog contains five independently selectable routes', () => {
  assert.deepEqual(ROUTES.map((route) => route.id), [
    'web-iq', 'foundry-direct', 'foundry-toolbox', 'harness-web', 'search-then-fetch',
  ]);
});

test('all four approved scenarios build independent local previews', () => {
  assert.deepEqual(SCENARIOS.map((scenario) => scenario.id), ['fsi', 'briefing', 'migration', 'combined']);
  for (const scenario of SCENARIOS) assert.equal(buildPlan(scenario.input).routeId, scenario.input.routeId);
});

test('exclusion wins without discarding the requested source lists', () => {
  const plan = buildPlan({ routeId: 'web-iq', question: 'Public guidance', sourceMode: 'sites',
    includeSites: 'bis.org\neba.europa.eu', excludeSites: 'bis.org' });
  assert.deepEqual(plan.sourcePolicy.includeSites, ['bis.org', 'eba.europa.eu']);
  assert.deepEqual(plan.sourcePolicy.excludeSites, ['bis.org']);
  assert.deepEqual(plan.sourcePolicy.effectiveIncludeSites, ['eba.europa.eu']);
  assert.equal(plan.sourcePolicy.precedence, 'exclusion-wins');
});

test('saved Scopes fail closed and remain alternate to site lists', () => {
  const plan = buildPlan(SCENARIOS[0].input);
  assert.equal(plan.sourcePolicy.scopeName, 'ApprovedRegulators');
  assert.equal(plan.sourcePolicy.failOnMissingScope, true);
  assert.equal(plan.sourcePolicy.scopeApplied, 'unknown');
  assert.throws(() => buildPlan({ ...SCENARIOS[0].input, scopeName: '' }), /existing saved Scope/);
  assert.throws(() => buildPlan({ ...SCENARIOS[0].input, includeSites: 'bis.org' }), /alternate modes/);
});

test('direct and toolbox expectations are draft claims and incompatible controls are rejected', () => {
  const direct = buildPlan({ routeId: 'foundry-direct', question: 'Public partner announcements' });
  const toolbox = buildPlan({ routeId: 'foundry-toolbox', question: 'Public partner announcements' });
  assert.match(direct.expectedEngine, /Web IQ \(draft claim\)/);
  assert.match(toolbox.expectedEngine, /Grounding with Bing Search \(draft claim\)/);
  assert.equal(direct.observedEngine, 'unknown');
  for (const routeId of ['foundry-direct', 'foundry-toolbox', 'harness-web'] as const) {
    assert.throws(() => buildPlan({ ...SCENARIOS[0].input, routeId }), /only to standalone Web IQ/);
  }
});

test('native fetch is an agent-scoped Microsoft Copilot sandbox expectation, never an app fetch', () => {
  const preview = buildPlan(SCENARIOS[2].input);
  const body = preview.outboundSteps[0].request?.body;
  assert.equal(preview.operation, 'Fetch');
  assert.equal(body?.harness, 'microsoft_copilot_preview');
  assert.equal(body?.fetchLocation, 'native managed sandbox');
  assert.equal(body?.conversation, '<new explicit native conversation>');
  assert.equal(body?.tool_choice, undefined);
  assert.throws(() => buildPlan({ ...SCENARIOS[2].input, url: '' }), /public HTTP\(S\) URL/);
});

test('disputed selector limits are retained rather than enforced as established fact', () => {
  assert.deepEqual(parseSelectors('bis.org\n bis.org\n\neba.europa.eu'), ['bis.org', 'eba.europa.eu']);
  assert.equal(parseSelectors(Array.from({ length: 251 }, (_, index) => `source${index}.com`).join('\n')).length, 251);
  assert.equal(CLAIM_REVIEWS.find((claim) => claim.id === 'scope-limit')?.status, 'unresolved');
  assert.equal(CLAIM_REVIEWS.every((claim) => claim.checkedAt === null), true);
});

test('lexical URL validation rejects credentials, IP tricks, unsafe schemes, and private names', () => {
  for (const url of [
    'file:///etc/passwd', 'javascript:alert(1)', 'https://user:secret@example.com',
    'https://localhost', 'https://api.local', 'https://api.internal', 'https://127.0.0.1',
    'http://127.0.0.1/', 'https://2130706433', 'https://[::1]', 'https://0x7f000001',
    'https://169.254.169.254/', 'https://10.0.0.1/', 'https://api.lan/',
  ]) assert.throws(() => validatePublicUrl(url), undefined, url);
  assert.equal(validatePublicUrl('https://learn.microsoft.com/azure/#section'), 'https://learn.microsoft.com/azure/');
  assert.equal(validatePublicUrl('http://www.bis.org/'), 'http://www.bis.org/');
});

test('empty, oversized, unknown, and incompatible request data fails validation', () => {
  assert.throws(() => buildPlan({ routeId: 'web-iq', question: ' ' }));
  assert.throws(() => buildPlan({ routeId: 'web-iq', question: 'query'.repeat(1001) }));
  assert.throws(() => buildPlan({ ...SCENARIOS[1].input, url: 'https://learn.microsoft.com/' }), /known URL/);
});

test('combined route separates discovery from selected native fetch without inventing candidates', () => {
  const input = SCENARIOS[3].input;
  const preview = buildPlan(input);
  assert.deepEqual(preview.outboundSteps.map((step) => step.stage), ['search', 'fetch']);
  assert.equal(preview.outboundSteps[1].status, 'awaiting-source-selection');
  assert.equal(preview.outboundSteps[1].request, null);
  assert.throws(() => buildPlan({ ...input, selectedUrls: ['https://learn.microsoft.com/'] }), /returned search evidence/);
  const selected = buildPlan({ ...input, returnedUrls: ['https://learn.microsoft.com/'], selectedUrls: ['https://learn.microsoft.com/#a'] });
  assert.deepEqual(selected.outboundSteps[1].request?.body.selectedPublicUrls, ['https://learn.microsoft.com/']);
});

test('request previews never dispatch network calls', () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = () => { calls += 1; throw new Error('Network forbidden'); };
  try {
    for (const scenario of SCENARIOS) {
      const preview = buildPlan(scenario.input);
      assert.equal(preview.kind, 'request-preview');
      assert.equal(preview.liveEnabled, false);
      assert.equal(preview.observedEngine, 'unknown');
    }
    assert.throws(() => buildPlan({ ...SCENARIOS[2].input, url: 'http://127.0.0.1/' }));
    assert.equal(calls, 0);
  } finally { globalThis.fetch = originalFetch; }
});

test('previews are not actual evidence and missing usage is unknown, not zero', () => {
  assert.equal(ExecutionRecordSchema.safeParse(buildPlan(SCENARIOS[0].input)).success, false);
  const record = ExecutionRecordSchema.parse({
    kind: 'actual-provider-evidence', id: 'schema-only-fixture', routeId: 'web-iq', status: 'failed',
    text: '', observedEngine: null, startedAt: null, completedAt: null, sourceDate: null,
    usage: null, citations: [], events: [],
  });
  assert.equal(record.usage, null);
  assert.equal(record.sourceDate, null);
  assert.equal(ExecutionRecordSchema.parse({ ...record, request: SCENARIOS[0].input }).request?.question, SCENARIOS[0].input.question);
  assert.equal(ExecutionRecordSchema.safeParse({ ...record, request: SCENARIOS[1].input }).success, false);
});

test('gateway health distinguishes local availability from provider verification', () => {
  const health = {
    status: 'healthy', liveEnabled: false, configurationStatus: 'unconfigured', providersProbed: false,
    routes: ROUTES.map(route => ({ routeId: route.id, configurationRef: null, review: null, approval: null })),
  };
  assert.equal(GatewayHealthResponseSchema.parse(health).liveEnabled, false);
  assert.equal(GatewayHealthResponseSchema.safeParse({ ...health, providersProbed: true }).success, false);
  assert.equal(GatewayHealthResponseSchema.safeParse({ ...health, routes: Array.from({ length: 5 }, () => health.routes[0]) }).success, false);
});

test('configuration review accepts opaque server references, never browser-owned endpoints or secrets', () => {
  assert.deepEqual(ConfigurationReviewRequestSchema.parse({ route: 'web-iq', configurationRef: 'reviewed-search' }), {
    route: 'web-iq', configurationRef: 'reviewed-search',
  });
  assert.equal(ConfigurationReviewRequestSchema.safeParse({ route: 'web-iq', configurationRef: '../private/config' }).success, false);
  assert.equal(ConfigurationReviewRequestSchema.safeParse({ route: 'web-iq', configurationRef: 'search', endpoint: 'https://example.com/', token: 'SYNTHETIC-NOT-A-CREDENTIAL' }).success, false);
});

test('consent is explicit and includes the exact request and outbound stages', () => {
  const consent = {
    confirmed: true, routeId: 'web-iq', exactRequest: SCENARIOS[0].input,
    configurationReviewRef: 'synthetic-review', finiteApprovalRef: 'synthetic-approval', outboundStages: ['search'],
  };
  assert.equal(ConsentEnvelopeSchema.parse(consent).confirmed, true);
  assert.equal(ConsentEnvelopeSchema.safeParse({ ...consent, confirmed: false }).success, false);
  assert.equal(ConsentEnvelopeSchema.safeParse({ ...consent, outboundStages: [] }).success, false);
  assert.equal(ConsentEnvelopeSchema.safeParse({ ...consent, finiteApprovalRef: '' }).success, false);
});

test('gateway responses reject previews as results and keep sanitized errors structured', () => {
  assert.equal(LiveExecutionResponseSchema.safeParse({ executionRecord: buildPlan(SCENARIOS[0].input) }).success, false);
  const error = { error: { code: 'LIVE_DISABLED', message: 'Live execution is disabled.', details: null } };
  assert.deepEqual(GatewayErrorResponseSchema.parse(error), error);
  assert.equal(GatewayErrorResponseSchema.safeParse({ error: { ...error.error, stack: 'SYNTHETIC PRIVATE DETAIL' } }).success, false);
});

test('combined stages require separate exact outbound consent rather than consenting to unknown fetch targets', () => {
  assert.deepEqual(executionStages(SCENARIOS[3].input), ['search']);
  assert.deepEqual(executionStages({ ...SCENARIOS[3].input, sourceSetRef: 'synthetic-source-set', returnedUrls: ['https://learn.microsoft.com/'], selectedUrls: ['https://learn.microsoft.com/'] }), ['fetch']);
  assert.deepEqual(executionStages(SCENARIOS[2].input), ['fetch']);
  assert.deepEqual(executionStages(SCENARIOS[0].input), ['search']);
  assert.throws(() => buildPlan({ ...SCENARIOS[1].input, sourceSetRef: 'synthetic-source-set' }), /two-stage route/);
});

test('source candidate receipts remain separate from ordinary execution records and previews', () => {
  const record = {
    kind: 'actual-provider-evidence', id: 'SYNTHETIC-COMBINED-SEARCH', routeId: 'search-then-fetch', stage: 'search',
    status: 'completed', text: 'SYNTHETIC SUMMARY', observedEngine: null, startedAt: null, completedAt: null, sourceDate: null,
    usage: null, citations: [], events: [], candidateSet: { reference: 'synthetic-source-set', expiresAt: '2026-12-01T22:00:00Z',
      candidates: [{ id: 'synthetic-citation', title: 'SYNTHETIC PUBLIC SOURCE', url: 'https://learn.microsoft.com/', sourceDate: null, origin: 'returned-provider-evidence' }] },
  };
  assert.equal(ExecutionRecordSchema.parse(record).candidateSet?.candidates.length, 1);
  assert.equal(ExecutionRecordSchema.safeParse({ ...record, routeId: 'foundry-direct' }).success, false);
  assert.equal(ExecutionRecordSchema.safeParse({ ...record, stage: 'fetch' }).success, false);
  assert.equal(ExecutionRecordSchema.safeParse({ ...record, status: 'failed' }).success, false);
  assert.equal(ExecutionRecordSchema.safeParse({ ...record, status: 'partial' }).success, false);
});