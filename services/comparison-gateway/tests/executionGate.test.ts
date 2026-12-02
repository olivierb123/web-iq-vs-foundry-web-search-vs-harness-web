import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildPlan, executionStages, GatewayHealthResponseSchema, RequestInputSchema } from '@app/shared';
import type { ExecutionRecord, LiveExecutionRequest, RequestInput, RouteId } from '@app/shared';
import { createGatewayController, createSyntheticTestController } from '../src/executionGate.ts';
import type {
  SyntheticConfiguration, SyntheticConfigurationIdentity, SyntheticExecutionContext, SyntheticProviderAdapter, SyntheticReadiness, SyntheticVerification,
} from '../src/executionGate.ts';
import { sanitizeError } from '../src/errors.ts';

const SYNTHETIC_NOW = Date.parse('2026-12-01T00:00:00.000Z');

function syntheticRecord(routeId: RouteId = 'web-iq', overrides: Partial<ExecutionRecord> = {}): ExecutionRecord {
  return {
    kind: 'actual-provider-evidence', id: 'SYNTHETIC_TEST_RECORD', routeId, status: 'completed',
    text: 'SYNTHETIC TEST ONLY: not provider evidence.', observedEngine: null,
    startedAt: null, completedAt: null, sourceDate: null, usage: null, citations: [], events: [], ...overrides,
  };
}

function syntheticVerification(configuration: SyntheticConfigurationIdentity): SyntheticVerification {
  return {
    kind: 'SYNTHETIC_TEST_VERIFICATION', verified: true, configuration,
    expectedEngine: buildPlan({ routeId: configuration.routeId, question: 'SYNTHETIC TEST',
      url: configuration.routeId === 'harness-web' ? 'https://example.com/' : '' }).expectedEngine,
    engineIdentity: 'SYNTHETIC_ENGINE',
    harnessIdentity: configuration.routeId === 'harness-web' || configuration.routeId === 'search-then-fetch' ? 'microsoft_copilot_preview' : null,
    supportedCapabilities: ['search', 'fetch', 'source-policy'], allowedEventNames: ['SYNTHETIC_SEARCH'],
  };
}

function syntheticReadiness(context: SyntheticExecutionContext): SyntheticReadiness {
  return {
    kind: 'SYNTHETIC_TEST_READINESS', ready: true, configuration: context.configuration,
    configurationReviewRef: context.configurationReviewRef, outboundStages: context.plan.outboundSteps.map(step => step.stage),
    publicEgressVerified: true, sourcePolicyVerified: true,
  };
}

function syntheticFixture(routeId: RouteId = 'web-iq') {
  let now = SYNTHETIC_NOW;
  const provider = {
    kind: 'SYNTHETIC_TEST_PROVIDER' as const,
    review: vi.fn<SyntheticProviderAdapter['review']>(async (configuration, expectation) => ({ ...syntheticVerification(configuration), ...expectation })),
    readiness: vi.fn<SyntheticProviderAdapter['readiness']>(context => syntheticReadiness(context)),
    execute: vi.fn<SyntheticProviderAdapter['execute']>(async context => syntheticRecord(context.configuration.routeId)),
  };
  const configuration: SyntheticConfiguration = {
    routeId, configurationRef: `SYNTHETIC_CONFIG_${routeId}`, identity: 'SYNTHETIC_IDENTITY', revision: 'revision_1', provider,
  };
  const controller = createSyntheticTestController({ liveEnabled: true, configurations: [configuration], now: () => now, reviewTtlMs: 1000 });
  async function authorize(options: { request?: RequestInput; maxAttempts?: number; expiresInMs?: number } = {}) {
    const review = await controller.reviewConfiguration({ route: routeId, configurationRef: configuration.configurationRef });
    if (!review.review) throw new Error('SYNTHETIC test setup requires a review');
    const approval = controller.issueFiniteApproval({
      route: routeId, configurationReviewRef: review.review.reference, maxAttempts: options.maxAttempts ?? 2,
      expiresAt: now + (options.expiresInMs ?? 500),
    });
    const request = RequestInputSchema.parse(options.request ?? {
      routeId, question: 'SYNTHETIC public query', url: routeId === 'harness-web' ? 'https://example.com/' : '',
    });
    const payload: LiveExecutionRequest = {
      request, approvalRef: approval.reference,
      consentEnvelope: {
        confirmed: true, routeId, exactRequest: structuredClone(request), configurationReviewRef: review.review.reference,
        finiteApprovalRef: approval.reference, outboundStages: executionStages(request),
      },
    };
    return { review, approval, payload };
  }
  return { controller, provider, configuration, authorize, advance: (milliseconds: number) => { now += milliseconds; } };
}

function remaining(controller: ReturnType<typeof createGatewayController>, routeId: RouteId = 'web-iq'): number | undefined {
  return controller.health().routes.find(route => route.routeId === routeId)?.approval?.remainingAttempts;
}

function deferred<Value>() {
  let resolve!: (value: Value) => void;
  const promise = new Promise<Value>(complete => { resolve = complete; });
  return { promise, resolve };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('default local gateway', () => {
  it('constructs without configuration and reports metadata without fetch calls', () => {
    const fetchGuard = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('SYNTHETIC network guard'));
    const controller = createGatewayController();
    const health = controller.health();
    expect(GatewayHealthResponseSchema.safeParse(health).success).toBe(true);
    expect(health).toMatchObject({ liveEnabled: false, configurationStatus: 'unconfigured', providersProbed: false });
    expect(health.routes).toHaveLength(5);
    expect(health.routes.every(route => route.configurationRef === null && route.review === null && route.approval === null)).toBe(true);
    expect(fetchGuard).not.toHaveBeenCalled();
  });

  it('cannot be enabled by an environment variable', async () => {
    vi.stubEnv('LIVE_EXECUTION_ENABLED', 'true');
    const controller = createGatewayController();
    expect(controller.health().liveEnabled).toBe(false);
    await expect(controller.execute()).rejects.toMatchObject({ code: 'LIVE_DISABLED', status: 409 });
  });

  it('returns an honest unconfigured explicit review without provider work', async () => {
    const fetchGuard = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('SYNTHETIC network guard'));
    const controller = createGatewayController();
    await expect(controller.reviewConfiguration({ route: 'web-iq', configurationRef: 'SYNTHETIC_missing' })).resolves.toEqual({
      route: 'web-iq', matches: false, supportedCapabilities: [], evidenceStatus: 'unconfigured', checkedAt: null, review: null,
    });
    expect(fetchGuard).not.toHaveBeenCalled();
  });

  it('rejects configuration objects and private extra fields instead of treating them as server references', async () => {
    const controller = createGatewayController();
    await expect(controller.reviewConfiguration({ route: 'web-iq', configurationRef: { endpoint: 'SYNTHETIC_PRIVATE' } })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(controller.reviewConfiguration({ route: 'web-iq', configurationRef: 'SYNTHETIC_missing', endpoint: 'SYNTHETIC_PRIVATE' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });
});

describe('synthetic-only reviewed configuration and finite authority', () => {
  it('does not probe injected providers during construction or health reads', () => {
    const fixture = syntheticFixture();
    expect(fixture.controller.health().configurationStatus).toBe('unverified');
    fixture.controller.health();
    expect(fixture.provider.review).not.toHaveBeenCalled();
    expect(fixture.provider.readiness).not.toHaveBeenCalled();
    expect(fixture.provider.execute).not.toHaveBeenCalled();
  });

  it('rejects the synthetic enabling factory outside unit-test mode', () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect(() => createSyntheticTestController({ liveEnabled: true })).toThrowError('Live execution is disabled.');
  });

  it('reviews only on explicit request and pins the route, identity, revision and expiry', async () => {
    const fixture = syntheticFixture();
    const { review } = await fixture.authorize();
    expect(review).toMatchObject({ matches: true, evidenceStatus: 'reviewed', checkedAt: new Date(SYNTHETIC_NOW).toISOString() });
    expect(review.review?.expiresAt).toBe(new Date(SYNTHETIC_NOW + 1000).toISOString());
    expect(fixture.provider.review).toHaveBeenCalledExactlyOnceWith({
      routeId: 'web-iq', configurationRef: fixture.configuration.configurationRef, identity: 'SYNTHETIC_IDENTITY', revision: 'revision_1',
    }, { expectedEngine: 'Web IQ', harnessIdentity: null });
    expect(fixture.controller.health().configurationStatus).toBe('reviewed');
    expect(fixture.provider.execute).not.toHaveBeenCalled();
  });

  it.each(['verified', 'revision', 'route', 'engine', 'capabilities', 'private-field'] as const)('rejects false or mismatched %s verification', async variant => {
    const fixture = syntheticFixture();
    const { provider: ignoredProvider, ...identity } = fixture.configuration;
    expect(ignoredProvider.kind).toBe('SYNTHETIC_TEST_PROVIDER');
    const verification = syntheticVerification(identity);
    const returned = {
      ...verification,
      ...(variant === 'verified' ? { verified: false } : {}),
      ...(variant === 'revision' ? { configuration: { ...identity, revision: 'revision_2' } } : {}),
      ...(variant === 'route' ? { configuration: { ...identity, routeId: 'foundry-toolbox' } } : {}),
      ...(variant === 'engine' ? { expectedEngine: 'SYNTHETIC_WRONG_ENGINE' } : {}),
      ...(variant === 'capabilities' ? { supportedCapabilities: [] } : {}),
      ...(variant === 'private-field' ? { privatePayload: 'SYNTHETIC_PRIVATE' } : {}),
    };
    fixture.provider.review.mockResolvedValue(returned);
    const review = await fixture.controller.reviewConfiguration({ route: 'web-iq', configurationRef: identity.configurationRef });
    expect(review).toMatchObject({ matches: false, evidenceStatus: 'unverified', review: null });
    expect(JSON.stringify(review)).not.toContain('SYNTHETIC_PRIVATE');
    expect(() => fixture.controller.issueFiniteApproval({ route: 'web-iq', configurationReviewRef: 'SYNTHETIC_missing', maxAttempts: 1, expiresAt: SYNTHETIC_NOW + 10 })).toThrowError();
    expect(fixture.provider.execute).not.toHaveBeenCalled();
  });

  it('invalidates an existing review on a wrong reference without probing the provider', async () => {
    const fixture = syntheticFixture();
    const { payload } = await fixture.authorize();
    fixture.provider.review.mockClear();
    const reviewed = await fixture.controller.reviewConfiguration({ route: 'web-iq', configurationRef: 'SYNTHETIC_wrong' });
    expect(reviewed).toMatchObject({ matches: false, review: null, checkedAt: null });
    expect(fixture.provider.review).not.toHaveBeenCalled();
    await expect(fixture.controller.execute(payload)).rejects.toMatchObject({ code: 'CONFIGURATION_UNVERIFIED' });
    expect(remaining(fixture.controller)).toBe(2);
  });

  it('invalidates an earlier positive review when a later explicit check is false', async () => {
    const fixture = syntheticFixture();
    const { payload } = await fixture.authorize();
    fixture.provider.review.mockImplementation(async (configuration, expectation) => ({
      ...syntheticVerification(configuration), ...expectation, verified: false,
    }));
    await expect(fixture.controller.reviewConfiguration({ route: 'web-iq', configurationRef: fixture.configuration.configurationRef })).resolves.toMatchObject({ matches: false, review: null });
    await expect(fixture.controller.execute(payload)).rejects.toMatchObject({ code: 'CONFIGURATION_UNVERIFIED' });
    expect(remaining(fixture.controller)).toBe(2);
    expect(fixture.provider.execute).not.toHaveBeenCalled();
  });

  it('copies configuration identity and invalidates authority on an explicit revision change', async () => {
    const fixture = syntheticFixture();
    fixture.configuration.revision = 'caller_mutation';
    const { payload } = await fixture.authorize();
    expect(fixture.provider.review.mock.calls[0][0].revision).toBe('revision_1');
    fixture.controller.replaceSyntheticConfiguration({ ...fixture.configuration, revision: 'revision_2' });
    await expect(fixture.controller.execute(payload)).rejects.toMatchObject({ code: 'CONFIGURATION_UNVERIFIED' });
    expect(remaining(fixture.controller)).toBe(2);
    expect(fixture.controller.health().routes[0].approval?.stopped).toBe(true);
  });

  it('does not let a stale asynchronous review authorize a replaced configuration', async () => {
    const fixture = syntheticFixture();
    const pending = deferred<SyntheticVerification>();
    fixture.provider.review.mockReturnValue(pending.promise);
    const review = fixture.controller.reviewConfiguration({ route: 'web-iq', configurationRef: fixture.configuration.configurationRef });
    const { provider: ignoredProvider, ...identity } = fixture.configuration;
    expect(ignoredProvider.kind).toBe('SYNTHETIC_TEST_PROVIDER');
    fixture.controller.replaceSyntheticConfiguration({ ...fixture.configuration, revision: 'revision_2' });
    pending.resolve(syntheticVerification(identity));
    await expect(review).resolves.toMatchObject({ matches: false, review: null });
    expect(fixture.controller.health().routes[0].review).toBeNull();
  });

  it('expires configuration review without refreshing or consuming authority', async () => {
    const fixture = syntheticFixture();
    const { payload } = await fixture.authorize();
    fixture.advance(1000);
    await expect(fixture.controller.execute(payload)).rejects.toMatchObject({ code: 'CONFIGURATION_UNVERIFIED' });
    expect(fixture.controller.health().routes[0].review).toBeNull();
    expect(remaining(fixture.controller)).toBe(2);
    expect(fixture.provider.review).toHaveBeenCalledTimes(1);
  });

  it('expires approval independently of configuration review', async () => {
    const fixture = syntheticFixture();
    const { payload } = await fixture.authorize({ expiresInMs: 10 });
    fixture.advance(10);
    await expect(fixture.controller.execute(payload)).rejects.toMatchObject({ code: 'APPROVAL_EXHAUSTED' });
    expect(remaining(fixture.controller)).toBe(2);
    expect(fixture.provider.execute).not.toHaveBeenCalled();
  });

  it.each([0, -1, 1.5, Infinity, 1001])('rejects a non-positive, unbounded, or excessive allowance %s', async maxAttempts => {
    const fixture = syntheticFixture();
    const review = await fixture.controller.reviewConfiguration({ route: 'web-iq', configurationRef: fixture.configuration.configurationRef });
    expect(() => fixture.controller.issueFiniteApproval({
      route: 'web-iq', configurationReviewRef: review.review!.reference, maxAttempts, expiresAt: SYNTHETIC_NOW + 10,
    })).toThrowError();
    expect(fixture.controller.health().routes[0].approval).toBeNull();
  });

  it('rejects wrong approval and route references without reservation', async () => {
    const fixture = syntheticFixture();
    const { payload, review } = await fixture.authorize();
    await expect(fixture.controller.execute({ ...payload, approvalRef: 'SYNTHETIC_wrong' })).rejects.toMatchObject({ code: 'APPROVAL_EXHAUSTED' });
    expect(() => fixture.controller.issueFiniteApproval({
      route: 'foundry-direct', configurationReviewRef: review.review!.reference, maxAttempts: 1, expiresAt: SYNTHETIC_NOW + 10,
    })).toThrowError();
    expect(remaining(fixture.controller)).toBe(2);
    expect(fixture.provider.execute).not.toHaveBeenCalled();
  });

  it('requires an expiry inside the finite reviewed window', async () => {
    const fixture = syntheticFixture();
    const review = await fixture.controller.reviewConfiguration({ route: 'web-iq', configurationRef: fixture.configuration.configurationRef });
    for (const expiresAt of [SYNTHETIC_NOW, SYNTHETIC_NOW + 1001, Infinity]) {
      expect(() => fixture.controller.issueFiniteApproval({ route: 'web-iq', configurationReviewRef: review.review!.reference, maxAttempts: 1, expiresAt })).toThrowError();
    }
    expect(fixture.controller.health().routes[0].approval).toBeNull();
  });

  it('does not restore authority in a fresh controller', async () => {
    const original = syntheticFixture();
    const { payload } = await original.authorize();
    const restarted = syntheticFixture();
    await restarted.authorize();
    await expect(restarted.controller.execute(payload)).rejects.toMatchObject({ code: 'APPROVAL_EXHAUSTED' });
    expect(remaining(restarted.controller)).toBe(2);
    expect(restarted.provider.execute).not.toHaveBeenCalled();
  });
});

describe('exact consent and fail-closed request validation with SYNTHETIC providers', () => {
  it.each([
    ['question', (payload: LiveExecutionRequest) => { payload.request.question = 'SYNTHETIC edited question'; }],
    ['source lists', (payload: LiveExecutionRequest) => { payload.request.sourceMode = 'sites'; payload.request.includeSites = 'example.com'; }],
    ['source scope', (payload: LiveExecutionRequest) => { payload.request.sourceMode = 'scope'; payload.request.scopeName = 'SYNTHETIC_SCOPE'; }],
    ['result types', (payload: LiveExecutionRequest) => { payload.request.resultTypes = ['News']; }],
    ['exact snapshot', (payload: LiveExecutionRequest) => { payload.consentEnvelope.exactRequest.question = 'SYNTHETIC unrelated question'; }],
    ['stages', (payload: LiveExecutionRequest) => { payload.consentEnvelope.outboundStages = ['fetch', 'search']; }],
    ['route', (payload: LiveExecutionRequest) => { payload.consentEnvelope.routeId = 'foundry-direct'; }],
    ['review', (payload: LiveExecutionRequest) => { payload.consentEnvelope.configurationReviewRef = 'SYNTHETIC_other_review'; }],
    ['approval', (payload: LiveExecutionRequest) => { payload.consentEnvelope.finiteApprovalRef = 'SYNTHETIC_other_approval'; }],
  ] as const)('rejects changed %s consent without consuming an attempt', async (_label, mutate) => {
    const fixture = syntheticFixture();
    const { payload } = await fixture.authorize();
    mutate(payload);
    await expect(fixture.controller.execute(payload)).rejects.toMatchObject({ code: 'CONSENT_REQUIRED' });
    expect(remaining(fixture.controller)).toBe(2);
    expect(fixture.provider.readiness).not.toHaveBeenCalled();
    expect(fixture.provider.execute).not.toHaveBeenCalled();
  });

  it.each(['harness-web', 'search-then-fetch'] as const)('rejects edited URLs or selected search route for %s before reservation', async routeId => {
    const fixture = syntheticFixture(routeId);
    const { payload } = await fixture.authorize();
    if (routeId === 'harness-web') payload.request.url = 'https://example.org/changed';
    else {
      payload.request.selectedUrls = ['https://example.org/'];
      payload.request.returnedUrls = ['https://example.org/'];
      payload.request.searchRouteId = 'foundry-toolbox';
    }
    await expect(fixture.controller.execute(payload)).rejects.toMatchObject({ code: 'CONSENT_REQUIRED' });
    expect(remaining(fixture.controller, routeId)).toBe(2);
    expect(fixture.provider.execute).not.toHaveBeenCalled();
  });

  it('requires explicit consent and rejects private extra request fields', async () => {
    const fixture = syntheticFixture();
    const { payload } = await fixture.authorize();
    await expect(fixture.controller.execute({ request: payload.request, approvalRef: payload.approvalRef })).rejects.toMatchObject({ code: 'CONSENT_REQUIRED' });
    await expect(fixture.controller.execute({ ...payload, consentEnvelope: { ...payload.consentEnvelope, confirmed: false } })).rejects.toMatchObject({ code: 'CONSENT_REQUIRED' });
    await expect(fixture.controller.execute({ ...payload, request: { ...payload.request, privateToken: 'SYNTHETIC_PRIVATE' } })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(remaining(fixture.controller)).toBe(2);
  });

  it.each([
    ['harness-web', { url: 'http://127.0.0.1/' }],
    ['harness-web', { url: 'https://user:secret@example.com/' }],
    ['harness-web', { url: 'file:///SYNTHETIC_PRIVATE' }],
    ['web-iq', { sourceMode: 'scope', scopeName: '' }],
    ['web-iq', { sourceMode: 'sites', includeSites: '10.0.0.1' }],
    ['web-iq', { question: 'S'.repeat(4001) }],
    ['foundry-direct', { sourceMode: 'sites', includeSites: 'example.com' }],
    ['foundry-toolbox', { resultTypes: ['News'] }],
  ] as const)('rejects unsafe or incompatible %s inputs without reservation', async (routeId, changes) => {
    const fixture = syntheticFixture(routeId);
    const { payload } = await fixture.authorize();
    const request = { ...payload.request, ...changes };
    await expect(fixture.controller.execute({ ...payload, request, consentEnvelope: { ...payload.consentEnvelope, exactRequest: request } })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(remaining(fixture.controller, routeId)).toBe(2);
    expect(fixture.provider.execute).not.toHaveBeenCalled();
  });

  it('blocks client-forged returned URLs even when the combined consent matches', async () => {
    const fixture = syntheticFixture('search-then-fetch');
    const { payload } = await fixture.authorize({ request: {
      routeId: 'search-then-fetch', question: 'SYNTHETIC search then fetch',
      selectedUrls: ['https://example.com/forged'], returnedUrls: ['https://example.com/forged'],
    } });
    expect(buildPlan(payload.request).outboundSteps[1].request).not.toBeNull();
    await expect(fixture.controller.execute(payload)).rejects.toMatchObject({ code: 'GATEWAY_UNAVAILABLE' });
    expect(remaining(fixture.controller, 'search-then-fetch')).toBe(2);
    expect(fixture.provider.readiness).not.toHaveBeenCalled();
    expect(fixture.provider.execute).not.toHaveBeenCalled();
  });

  it('requires only dispatched-stage consent without enabling synthetic combined execution', async () => {
    const fixture = syntheticFixture('search-then-fetch');
    const { payload } = await fixture.authorize();
    expect(payload.consentEnvelope.outboundStages).toEqual(['search']);
    expect(buildPlan(payload.request).outboundSteps.map(step => step.stage)).toEqual(['search', 'fetch']);
    await expect(fixture.controller.execute({ ...payload, consentEnvelope: {
      ...payload.consentEnvelope, outboundStages: ['search', 'fetch'],
    } })).rejects.toMatchObject({ code: 'CONSENT_REQUIRED' });
    await expect(fixture.controller.execute(payload)).rejects.toMatchObject({ code: 'GATEWAY_UNAVAILABLE' });
    expect(remaining(fixture.controller, 'search-then-fetch')).toBe(2);
    expect(fixture.provider.execute).not.toHaveBeenCalled();
  });

  it('preserves Microsoft Copilot expectations but blocks harness dispatch without managed-egress evidence', async () => {
    const fixture = syntheticFixture('harness-web');
    const { payload } = await fixture.authorize();
    expect(fixture.provider.review.mock.calls[0][1]).toEqual({ expectedEngine: 'Microsoft Copilot managed harness', harnessIdentity: 'microsoft_copilot_preview' });
    expect(buildPlan(payload.request).outboundSteps[0].request?.body.harness).toBe('microsoft_copilot_preview');
    await expect(fixture.controller.execute(payload)).rejects.toMatchObject({ code: 'GATEWAY_UNAVAILABLE' });
    expect(remaining(fixture.controller, 'harness-web')).toBe(2);
    expect(fixture.provider.execute).not.toHaveBeenCalled();
  });

  it.each(['ready', 'egress', 'source-policy', 'revision', 'review', 'stage'] as const)('requires positive, matching %s readiness before reservation', async variant => {
    const fixture = syntheticFixture();
    const { payload } = await fixture.authorize();
    fixture.provider.readiness.mockImplementation(context => ({
      ...syntheticReadiness(context),
      ...(variant === 'ready' ? { ready: false } : {}),
      ...(variant === 'egress' ? { publicEgressVerified: false } : {}),
      ...(variant === 'source-policy' ? { sourcePolicyVerified: false } : {}),
      ...(variant === 'revision' ? { configuration: { ...context.configuration, revision: 'revision_2' } } : {}),
      ...(variant === 'review' ? { configurationReviewRef: 'SYNTHETIC_other_review' } : {}),
      ...(variant === 'stage' ? { outboundStages: ['fetch'] as const } : {}),
    }));
    await expect(fixture.controller.execute(payload)).rejects.toMatchObject({ code: 'CONFIGURATION_UNVERIFIED' });
    expect(remaining(fixture.controller)).toBe(2);
    expect(fixture.controller.health().routes[0].review).toBeNull();
    expect(fixture.provider.execute).not.toHaveBeenCalled();
  });
});

describe('SYNTHETIC dispatch reservation, evidence and stopping', () => {
  it('reserves synchronously before adapter entry and globally blocks a concurrent request', async () => {
    const fixture = syntheticFixture();
    const { payload } = await fixture.authorize();
    const pending = deferred<unknown>();
    fixture.provider.execute.mockImplementation(() => {
      expect(remaining(fixture.controller)).toBe(1);
      expect(fixture.controller.health().routes[0].approval?.running).toBe(true);
      return pending.promise;
    });
    const first = fixture.controller.execute(payload);
    try {
      await expect(fixture.controller.execute(payload)).rejects.toMatchObject({ code: 'EXECUTION_IN_PROGRESS' });
      expect(fixture.provider.execute).toHaveBeenCalledTimes(1);
      expect(remaining(fixture.controller)).toBe(1);
    } finally { pending.resolve(syntheticRecord()); await first; }
    expect(fixture.controller.health().routes[0].approval?.running).toBe(false);
  });

  it.each(['concurrency', 'failure'] as const)('enforces global %s across independently approved routes', async mode => {
    const fixture = syntheticFixture();
    fixture.controller.replaceSyntheticConfiguration({
      ...fixture.configuration, routeId: 'foundry-direct', configurationRef: 'SYNTHETIC_OTHER_CONFIG',
    });
    const first = await fixture.authorize();
    const otherReview = await fixture.controller.reviewConfiguration({ route: 'foundry-direct', configurationRef: 'SYNTHETIC_OTHER_CONFIG' });
    const otherApproval = fixture.controller.issueFiniteApproval({
      route: 'foundry-direct', configurationReviewRef: otherReview.review!.reference, maxAttempts: 2, expiresAt: SYNTHETIC_NOW + 500,
    });
    const otherRequest = RequestInputSchema.parse({ routeId: 'foundry-direct', question: 'SYNTHETIC other route' });
    const otherPayload: LiveExecutionRequest = {
      request: otherRequest, approvalRef: otherApproval.reference,
      consentEnvelope: { ...first.payload.consentEnvelope, routeId: 'foundry-direct', exactRequest: otherRequest,
        finiteApprovalRef: otherApproval.reference, configurationReviewRef: otherReview.review!.reference },
    };
    if (mode === 'concurrency') {
      const pending = deferred<unknown>();
      fixture.provider.execute.mockReturnValue(pending.promise);
      const running = fixture.controller.execute(first.payload);
      try {
        await expect(fixture.controller.execute(otherPayload)).rejects.toMatchObject({ code: 'EXECUTION_IN_PROGRESS' });
        expect(remaining(fixture.controller, 'foundry-direct')).toBe(2);
        expect(fixture.provider.execute).toHaveBeenCalledTimes(1);
      } finally { pending.resolve(syntheticRecord()); await running; }
    } else {
      fixture.provider.execute.mockResolvedValue(syntheticRecord('web-iq', { status: 'failed' }));
      await fixture.controller.execute(first.payload);
      await expect(fixture.controller.execute(otherPayload)).rejects.toMatchObject({ code: 'LIVE_DISABLED' });
      expect(fixture.controller.health().routes.find(route => route.routeId === 'foundry-direct')?.approval).toMatchObject({ stopped: true, remainingAttempts: 2 });
      expect(fixture.provider.execute).toHaveBeenCalledTimes(1);
    }
  });

  it('does not retry or fall back once the finite allowance is exhausted', async () => {
    const fixture = syntheticFixture();
    const { payload } = await fixture.authorize({ maxAttempts: 1 });
    await fixture.controller.execute(payload);
    await expect(fixture.controller.execute(payload)).rejects.toMatchObject({ code: 'APPROVAL_EXHAUSTED' });
    expect(remaining(fixture.controller)).toBe(0);
    expect(fixture.provider.execute).toHaveBeenCalledTimes(1);
  });

  it('stamps the normalized consented input instead of trusting a provider snapshot and keeps unknown metadata unknown', async () => {
    const fixture = syntheticFixture();
    const { payload } = await fixture.authorize({ request: { routeId: 'web-iq', question: '  SYNTHETIC normalized query  ' } });
    fixture.provider.execute.mockResolvedValue(syntheticRecord('web-iq', {
      request: RequestInputSchema.parse({ routeId: 'web-iq', question: 'SYNTHETIC provider supplied private question' }),
      usage: { inputTokens: null, outputTokens: 2 },
    }));
    const response = await fixture.controller.execute(payload);
    expect(response.executionRecord.request).toEqual(RequestInputSchema.parse(payload.request));
    expect(response.executionRecord.request?.question).toBe('SYNTHETIC normalized query');
    expect(response.executionRecord).toMatchObject({ observedEngine: null, sourceDate: null, startedAt: null, completedAt: null, usage: { inputTokens: null, outputTokens: 2 } });
    expect(JSON.stringify(response)).not.toContain('private question');
    expect(Object.isFrozen(fixture.provider.execute.mock.calls[0][0].request)).toBe(true);
  });

  it.each(['failed', 'partial', 'stopped'] as const)('permanently stops old authority after a %s record', async status => {
    const fixture = syntheticFixture();
    const { payload, review } = await fixture.authorize();
    fixture.provider.execute.mockResolvedValue(syntheticRecord('web-iq', { status }));
    await expect(fixture.controller.execute(payload)).resolves.toMatchObject({ executionRecord: { status } });
    expect(fixture.controller.health().liveEnabled).toBe(false);
    expect(fixture.controller.health().routes[0].approval).toMatchObject({ stopped: true, running: false, remainingAttempts: 1 });
    await expect(fixture.controller.execute(payload)).rejects.toMatchObject({ code: 'LIVE_DISABLED' });
    expect(() => fixture.controller.issueFiniteApproval({ route: 'web-iq', configurationReviewRef: review.review!.reference, maxAttempts: 1, expiresAt: SYNTHETIC_NOW + 100 })).toThrowError();
    expect(fixture.provider.execute).toHaveBeenCalledTimes(1);
  });

  it('requires a fresh explicit review and private finite approval after stopping', async () => {
    const fixture = syntheticFixture();
    const original = await fixture.authorize();
    fixture.provider.execute.mockRejectedValueOnce(new Error('SYNTHETIC_PRIVATE_PROVIDER_ERROR'));
    await expect(fixture.controller.execute(original.payload)).rejects.toMatchObject({ code: 'PROVIDER_FAILURE' });
    const fresh = await fixture.authorize({ maxAttempts: 1 });
    expect(fresh.payload.approvalRef).not.toBe(original.payload.approvalRef);
    expect(fresh.payload.consentEnvelope.configurationReviewRef).not.toBe(original.payload.consentEnvelope.configurationReviewRef);
    await expect(fixture.controller.execute(fresh.payload)).resolves.toMatchObject({ executionRecord: { status: 'completed' } });
    expect(fixture.provider.execute).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['private extra field', { ...syntheticRecord(), privatePayload: 'SYNTHETIC_PRIVATE_PAYLOAD' }],
    ['wrong route', syntheticRecord('foundry-direct')],
    ['wrong engine', syntheticRecord('web-iq', { observedEngine: 'SYNTHETIC_WRONG_ENGINE' })],
    ['unexpected event', syntheticRecord('web-iq', { events: [{ id: 'SYNTHETIC_EVENT', name: 'SYNTHETIC_UNEXPECTED_TOOL', status: 'completed', reportedAt: null }] })],
    ['failed event', syntheticRecord('web-iq', { events: [{ id: 'SYNTHETIC_EVENT', name: 'SYNTHETIC_SEARCH', status: 'failed', reportedAt: null }] })],
    ['unknown event status', syntheticRecord('web-iq', { events: [{ id: 'SYNTHETIC_EVENT', name: 'SYNTHETIC_SEARCH', status: 'unknown', reportedAt: null }] })],
    ['private citation', syntheticRecord('web-iq', { citations: [{ id: 'SYNTHETIC_CITATION', title: 'SYNTHETIC', url: 'http://127.0.0.1/', sourceDate: null, origin: 'returned-provider-evidence' }] })],
    ['preview instead of evidence', buildPlan({ routeId: 'web-iq', question: 'SYNTHETIC' })],
    ['unknown payload', { secret: 'SYNTHETIC_PRIVATE_PAYLOAD' }],
  ] as const)('stops and sanitizes %s without returning unknown payloads', async (_label, returned) => {
    const fixture = syntheticFixture();
    const { payload } = await fixture.authorize();
    fixture.provider.execute.mockResolvedValue(returned);
    const failure = await fixture.controller.execute(payload).catch(error => sanitizeError(error));
    expect(failure).toMatchObject({ status: 502, body: { error: { code: 'PROVIDER_FAILURE', details: null } } });
    expect(JSON.stringify(failure)).not.toContain('SYNTHETIC_PRIVATE_PAYLOAD');
    expect(fixture.controller.health().liveEnabled).toBe(false);
    await expect(fixture.controller.execute(payload)).rejects.toMatchObject({ code: 'LIVE_DISABLED' });
    expect(fixture.provider.execute).toHaveBeenCalledTimes(1);
  });

  it('sanitizes thrown review errors without authorizing execution', async () => {
    const fixture = syntheticFixture();
    fixture.provider.review.mockRejectedValue(new Error('SYNTHETIC_PRIVATE_CONFIGURATION'));
    const response = await fixture.controller.reviewConfiguration({ route: 'web-iq', configurationRef: fixture.configuration.configurationRef }).catch(error => sanitizeError(error));
    expect(response).toMatchObject({ status: 503, body: { error: { code: 'GATEWAY_UNAVAILABLE', details: null } } });
    expect(JSON.stringify(response)).not.toContain('SYNTHETIC_PRIVATE_CONFIGURATION');
    expect(fixture.controller.health().routes[0].review).toBeNull();
  });
});