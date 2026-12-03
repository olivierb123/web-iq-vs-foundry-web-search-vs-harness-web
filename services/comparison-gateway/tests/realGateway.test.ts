import { afterEach, describe, expect, it, vi } from 'vitest';
import { DemoRunRequestSchema, executionStages, RequestInputSchema } from '@app/shared';
import type { LiveExecutionRequest, RequestInput, RouteId } from '@app/shared';
import {
  APPROVED_ACCOUNT_ID, APPROVED_PROJECT_ENDPOINT, APPROVED_PROJECT_ID, APPROVED_RAI_ID, parseOperatorConfig, toolboxEndpoint,
  APPROVED_WEBIQ_ID,
} from '../src/operatorConfig.ts';
import { verifyFoundryReadback } from '../src/foundryReview.ts';
import { createRealGatewayController, handleOperatorCommand } from '../src/realExecutionGate.ts';
import { createDemoApi } from '../src/demoApi.ts';
import { syntheticNativeWebResponse, syntheticOperatorConfig, syntheticReadback, syntheticSearchResponse, syntheticTransportFixture, SYNTHETIC_NOW } from './syntheticFoundry.ts';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

describe('SYNTHETIC metadata-only operator configuration, not verification', () => {
  it('pins the approved resource without fetching and deeply snapshots configuration', () => {
    const fetchGuard = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('SYNTHETIC forbidden network'));
    const input = syntheticOperatorConfig();
    const config = parseOperatorConfig(input);
    input.agents.reader.version = '99';
    expect(config.agents.reader.version).toBe('3');
    expect(Object.isFrozen(config.agents.reader)).toBe(true);
    expect(toolboxEndpoint(config)).toBe(`${APPROVED_PROJECT_ENDPOINT}/toolboxes/wgw-web-search/versions/4/mcp?api-version=v1`);
    expect(fetchGuard).not.toHaveBeenCalled();
  });

  it('defaults the explicit operator execution switch off even with an enabling environment flag', () => {
    vi.stubEnv('LIVE_EXECUTION_ENABLED', 'true');
    const { operatorExecutionEnabled: ignoredSwitch, ...input } = syntheticOperatorConfig();
    expect(ignoredSwitch).toBe(true);
    expect(parseOperatorConfig(input).operatorExecutionEnabled).toBe(false);
  });

  it('requires an explicit boolean opt-in for manual testing without granting startup authority', () => {
    vi.stubEnv('MANUAL_TESTING_ENABLED', 'true');
    const fetchGuard = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('SYNTHETIC forbidden network'));
    expect(parseOperatorConfig(syntheticOperatorConfig()).manualTestingEnabled).toBe(false);
    expect(() => parseOperatorConfig({ ...syntheticOperatorConfig(), manualTestingEnabled: 'true' })).toThrowError();
    const config = parseOperatorConfig({ ...syntheticOperatorConfig(), manualTestingEnabled: true });
    expect(config.manualTestingEnabled).toBe(true);
    const { controller } = createRealGatewayController(config);
    expect(controller.health().liveEnabled).toBe(false);
    for (const route of controller.health().routes) {
      expect(route.review).toBeNull();
      expect(route.approval).toBeNull();
    }
    expect(fetchGuard).not.toHaveBeenCalled();
  });

  it('supports a direct-only deployment without advertising undeployed routes or making startup requests', async () => {
    const fetchGuard = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('SYNTHETIC forbidden network'));
    const input: Record<string, unknown> = structuredClone(syntheticOperatorConfig());
    input.agents = { direct: syntheticOperatorConfig().agents.direct };
    delete input.toolbox;
    delete input.harness;
    expect(Object.keys(parseOperatorConfig(input).agents)).toEqual(['direct']);
    const { controller } = createRealGatewayController(input);
    for (const route of controller.health().routes) {
      expect(route.configurationRef === null).toBe(route.routeId !== 'foundry-direct');
      expect(route.review).toBeNull();
      expect(route.approval).toBeNull();
    }
    await expect(controller.reviewConfiguration({ route: 'foundry-toolbox', configurationRef: 'SYNTHETIC_UNDEPLOYED' }))
      .resolves.toMatchObject({ matches: false, evidenceStatus: 'unconfigured' });
    expect(controller.health().liveEnabled).toBe(false);
    expect(fetchGuard).not.toHaveBeenCalled();
  });

  it.each([
    { reviewed: true }, { token: 'SYNTHETIC_SECRET' }, { apiKey: 'SYNTHETIC_SECRET' },
    { kind: 'SYNTHETIC_TEST_VERIFICATION' }, { endpoint: 'https://evil.example/' },
    { subscriptionId: '00000000-0000-0000-0000-000000000000' }, { tenantId: 'other' }, { callerObjectId: 'other' },
    { projectEndpoint: `${APPROVED_PROJECT_ENDPOINT}/` }, { projectEndpoint: 'http://127.0.0.1/' },
    { projectEndpoint: 'https://cog-webgrounding-20261201.services.ai.azure.com.evil.example/api/projects/web-grounding-workbench' },
    { projectResourceId: `${APPROVED_PROJECT_ID}-other` }, { accountResourceId: `${APPROVED_ACCOUNT_ID}-other` },
    { region: 'westus' }, { revision: '../private' }, { reviewTtlMs: 900001 }, { candidateTtlMs: 1001 },
  ])('rejects altered targets, identities, unknown fields and excessive authority: %j', changes => {
    expect(() => parseOperatorConfig({ ...syntheticOperatorConfig(), ...changes })).toThrowError('The request is invalid or contains unsupported controls.');
  });

  it.each(['0', '-1', 'latest', 'active', '1.2', '', '01', '1000000000'])('rejects mutable or invalid version %s', version => {
    const input = syntheticOperatorConfig();
    expect(() => parseOperatorConfig({ ...input, agents: { ...input.agents, reader: { ...input.agents.reader, version } } })).toThrowError();
    expect(() => parseOperatorConfig({ ...input, toolbox: { ...input.toolbox, version } })).toThrowError();
  });

  it.each([
    { model: { deployment: 'wgw-gpt-5-mini', name: 'gpt-5-mini', version: 'other', format: 'OpenAI', sku: 'GlobalStandard', capacity: 100 } },
    { harness: { type: 'github_copilot_preview', raiPolicyId: APPROVED_RAI_ID } },
    { harness: { type: 'microsoft_copilot_preview', raiPolicyId: 'wgw-public-docs' } },
  ])('rejects changed models and harness substitution: %j', changes => {
    expect(() => parseOperatorConfig({ ...syntheticOperatorConfig(), ...changes })).toThrowError();
  });
});

describe('SYNTHETIC pinned definition readback, not a live review', () => {
  it('accepts Azure canonical MCP tool_names without permitting any additional tool', () => {
    const config = parseOperatorConfig(syntheticOperatorConfig());
    const raw = syntheticReadback(config, 'foundry-toolbox');
    Object.assign(raw.agentVersion.definition.tools[0], { allowed_tools: { tool_names: ['web_search'] } });
    expect(verifyFoundryReadback(config, 'foundry-toolbox', raw).fingerprint).toMatch(/^[a-f0-9]{64}$/);
    Object.assign(raw.agentVersion.definition.tools[0], { allowed_tools: { tool_names: ['shell'] } });
    expect(() => verifyFoundryReadback(config, 'foundry-toolbox', raw)).toThrowError();
  });

  it('accepts observed delegated-connection metadata without permitting managed identity or sharing', () => {
    const config = parseOperatorConfig(syntheticOperatorConfig());
    const raw = syntheticReadback(config, 'foundry-toolbox');
    Object.assign(raw.toolbox, { object: 'toolbox.version' });
    Object.assign(raw.connection, { tags: null, location: null });
    Object.assign(raw.connection.properties, { group: 'GenericProtocol', expiryTime: null, useWorkspaceManagedIdentity: false,
      sharedUserList: [], peRequirement: 'NotRequired', peStatus: 'NotApplicable', error: null, isDefault: true });
    expect(verifyFoundryReadback(config, 'foundry-toolbox', raw).fingerprint).toMatch(/^[a-f0-9]{64}$/);
    Object.assign(raw.connection.properties, { useWorkspaceManagedIdentity: true });
    expect(() => verifyFoundryReadback(config, 'foundry-toolbox', raw)).toThrowError();
  });

  it('accepts the observed Entra endpoint and model metadata shape without changing the direct tool or version pins', () => {
    const config = parseOperatorConfig(syntheticOperatorConfig());
    const raw = syntheticReadback(config, 'foundry-direct');
    const identity = { principal_id: raw.agent.instance_identity.principal_id, client_id: raw.agent.instance_identity.client_id };
    const blueprint = { ...identity };
    const reference = { type: 'ManagedAgentIdentityBlueprint', blueprint_id: 'wgw-direct-search-synthetic' };
    Object.assign(raw.agent, { instance_identity: identity, blueprint, blueprint_reference: reference });
    Object.assign(raw.agentVersion, { instance_identity: identity, blueprint, blueprint_reference: reference });
    Object.assign(raw.agent.agent_endpoint, {
      authorization_schemes: [{ type: 'Entra', isolation_key_source: { kind: 'Entra' } }],
      protocols: ['responses'], publish_approval_status: 'not_published',
    });
    raw.agent.versions.latest = structuredClone(raw.agentVersion);
    Object.assign(raw.deployment.properties, {
      currentCapacity: 100, capabilities: { agentsV2: 'true', responses: 'true' },
      rateLimits: [{ key: 'request', count: 100, renewalPeriod: 60 }, { key: 'token', count: 100000, renewalPeriod: 60 }],
    });
    expect(verifyFoundryReadback(config, 'foundry-direct', raw).fingerprint).toMatch(/^[a-f0-9]{64}$/);
    raw.agentVersion.definition.tools.push({ type: 'shell' });
    expect(() => verifyFoundryReadback(config, 'foundry-direct', raw)).toThrowError();
  });

  it.each(['foundry-direct', 'foundry-toolbox', 'harness-web'] as const)('validates raw %s metadata without trusting a boolean tag', route => {
    const config = parseOperatorConfig(syntheticOperatorConfig());
    const raw = syntheticReadback(config, route);
    expect(verifyFoundryReadback(config, route, raw).fingerprint).toMatch(/^[a-f0-9]{64}$/);
    expect(() => verifyFoundryReadback(config, route, { ...raw, agentVersion: { kind: 'SYNTHETIC_TEST_VERIFICATION', verified: true } })).toThrowError();
  });

  it.each([
    'empty', 'missing-prompt', 'missing-completion', 'missing-jailbreak', 'missing-protected-text', 'missing-protected-code',
    'duplicate', 'disabled', 'nonblocking', 'high-threshold', 'wrong-source', 'annotating-action', 'unknown-field',
  ])('rejects reader moderation baseline %s', variant => {
    const config = parseOperatorConfig(syntheticOperatorConfig());
    const raw = syntheticReadback(config, 'harness-web');
    const filters = raw.policy.properties.contentFilters;
    if (variant === 'empty') filters.length = 0;
    if (variant === 'missing-prompt') raw.policy.properties.contentFilters = filters.filter(filter => filter.name !== 'Hate' || filter.source !== 'Prompt');
    if (variant === 'missing-completion') raw.policy.properties.contentFilters = filters.filter(filter => filter.name !== 'Hate' || filter.source !== 'Completion');
    if (variant === 'missing-jailbreak') raw.policy.properties.contentFilters = filters.filter(filter => filter.name !== 'Jailbreak');
    if (variant === 'missing-protected-text') raw.policy.properties.contentFilters = filters.filter(filter => filter.name !== 'Protected Material Text');
    if (variant === 'missing-protected-code') raw.policy.properties.contentFilters = filters.filter(filter => filter.name !== 'Protected Material Code');
    if (variant === 'duplicate') filters[filters.length - 1] = { ...filters[0] };
    if (variant === 'disabled') filters[0].enabled = false;
    if (variant === 'nonblocking') filters[0].blocking = false;
    if (variant === 'high-threshold') filters[0].severityThreshold = 'High';
    if (variant === 'wrong-source') filters.find(filter => filter.name === 'Jailbreak')!.source = 'Completion';
    if (variant === 'annotating-action') Object.assign(filters[0], { action: 'ANNOTATING' });
    if (variant === 'unknown-field') Object.assign(filters[0], { customOverride: true });
    expect(() => verifyFoundryReadback(config, 'harness-web', raw)).toThrowError('The route requires a current, independently reviewed configuration.');
  });

  it('accepts complete blocking protection with stronger core thresholds and explicit blocking action', () => {
    const config = parseOperatorConfig(syntheticOperatorConfig());
    const raw = syntheticReadback(config, 'harness-web');
    raw.policy.properties.contentFilters[0].severityThreshold = 'Low';
    for (const filter of raw.policy.properties.contentFilters) Object.assign(filter, { action: 'BLOCKING' });
    raw.policy.properties.contentFilters.reverse();
    expect(verifyFoundryReadback(config, 'harness-web', raw).fingerprint).toMatch(/^[a-f0-9]{64}$/);
  });

  it.each(['extra-tool', 'unknown-capability', 'wrong-model', 'wrong-version', 'draft', 'disabled', 'app-only-toolbox', 'wrong-audience', 'wrong-toolbox-version', 'missing-instance-role', 'broader-role-scope', 'unrelated-principal', 'wrong-connection'] as const)('rejects %s', variant => {
    const config = parseOperatorConfig(syntheticOperatorConfig());
    const raw = syntheticReadback(config, 'foundry-toolbox');
    const changed = structuredClone(raw);
    if (variant === 'extra-tool') changed.agentVersion.definition.tools.push({ type: 'shell' });
    if (variant === 'unknown-capability') Object.assign(changed.agentVersion.definition, { structured_inputs: { SYNTHETIC_UNKNOWN: {} } });
    if (variant === 'wrong-model') changed.agentVersion.definition.model = 'other-model';
    if (variant === 'wrong-version') changed.agentVersion.version = '99';
    if (variant === 'draft') Object.assign(changed.agentVersion, { draft: true });
    if (variant === 'disabled') changed.agent.state = 'disabled';
    if (variant === 'app-only-toolbox') changed.connection.properties.authType = 'ProjectManagedIdentity';
    if (variant === 'wrong-audience') changed.connection.properties.audience = 'https://evil.example/';
    if (variant === 'wrong-toolbox-version') changed.toolbox.version = '99';
    if (variant === 'missing-instance-role') changed.instanceRoleAssignments.value = [];
    if (variant === 'broader-role-scope') changed.instanceRoleAssignments.value[0].properties.scope = config.accountResourceId;
    if (variant === 'unrelated-principal') changed.instanceRoleAssignments.value[0].properties.principalId = '00000000-0000-4000-8000-000000000099';
    if (variant === 'wrong-connection') changed.connection.properties.target = 'https://evil.example/mcp';
    expect(() => verifyFoundryReadback(config, 'foundry-toolbox', changed)).toThrowError('The route requires a current, independently reviewed configuration.');
  });

  it.each(['harness-substitution', 'shell', 'default-enabled', 'duplicate-web', 'unknown-toolset', 'different-policy-account', 'audit', 'default-allow', 'wildcard', 'extra-host', 'redirect-host', 'weakened-moderation', 'active-version', 'split-routing'] as const)('rejects reader %s', variant => {
    const config = parseOperatorConfig(syntheticOperatorConfig());
    const raw = syntheticReadback(config, 'harness-web');
    const definition = raw.agentVersion.definition;
    if (variant === 'harness-substitution') Object.assign(definition, { harness: { type: 'github_copilot_preview' } });
    if (variant === 'shell') Object.assign(definition, { tools: [{ type: 'microsoft_copilot_toolset_preview', default_config: { enabled: false }, configs: [{ name: 'web', enabled: true }, { name: 'shell', enabled: true }] }] });
    if (variant === 'default-enabled') Object.assign(definition, { tools: [{ type: 'microsoft_copilot_toolset_preview', default_config: { enabled: true }, configs: [{ name: 'web', enabled: true }] }] });
    if (variant === 'duplicate-web') Object.assign(definition, { tools: [{ type: 'microsoft_copilot_toolset_preview', default_config: { enabled: false }, configs: [{ name: 'web', enabled: true }, { name: 'web', enabled: true }] }] });
    if (variant === 'unknown-toolset') Object.assign(definition, { toolboxes: ['SYNTHETIC_UNEXPECTED'] });
    if (variant === 'different-policy-account') Object.assign(definition, { rai_config: { rai_policy_name: `${APPROVED_ACCOUNT_ID}-other/raiPolicies/wgw-public-docs` } });
    if (variant === 'audit') raw.policy.properties.egressPolicy.mode = 'Audit';
    if (variant === 'default-allow') raw.policy.properties.egressPolicy.defaultAction = 'Allow';
    if (variant === 'wildcard') raw.policy.properties.egressPolicy.rules[0].match.host = '*.microsoft.com';
    if (variant === 'extra-host') raw.policy.properties.egressPolicy.rules.push({ ...raw.policy.properties.egressPolicy.rules[0], match: { host: 'evil.example' } });
    if (variant === 'redirect-host') raw.policy.properties.egressPolicy.rules[0].match.host = 'learn.microsoft.com.evil.example';
    if (variant === 'weakened-moderation') Object.assign(raw.policy.properties, { contentFilters: [{ name: 'Hate', source: 'Prompt', enabled: false, blocking: false, severityThreshold: 'High' }] });
    if (variant === 'active-version') raw.agent.versions.latest.version = '99';
    if (variant === 'split-routing') raw.agent.agent_endpoint.version_selector.version_selection_rules[0].traffic_percentage = 50;
    expect(() => verifyFoundryReadback(config, 'harness-web', raw)).toThrowError();
  });
});

function syntheticRealFixture(configChanges: Record<string, unknown> = {}) {
  const runtime = syntheticTransportFixture();
  let now = SYNTHETIC_NOW;
  const composition = createRealGatewayController({ ...syntheticOperatorConfig(), ...configChanges }, { ...runtime.options, now: () => now });
  const { controller, operator } = composition;
  const state = (routeId: RouteId = 'foundry-direct') => controller.health().routes.find(route => route.routeId === routeId)!;
  const payload = (request: RequestInput, reviewRef: string, approvalRef: string): LiveExecutionRequest => {
    const normalized = RequestInputSchema.parse(request);
    return { request: normalized, approvalRef, consentEnvelope: { confirmed: true, routeId: normalized.routeId,
      exactRequest: structuredClone(normalized), configurationReviewRef: reviewRef, finiteApprovalRef: approvalRef,
      outboundStages: executionStages(normalized) } };
  };
  const authorize = async (request: RequestInput = { routeId: 'foundry-direct', question: 'SYNTHETIC public query' }, maxAttempts = 2) => {
    const review = await controller.reviewConfiguration({ route: request.routeId, configurationRef: state(request.routeId).configurationRef });
    if (!review.review) throw new Error('SYNTHETIC real-adapter fixture requires valid fake readback');
    const approval = operator.issueFiniteApproval({ route: request.routeId, configurationReviewRef: review.review.reference, maxAttempts, expiresAt: now + 800 });
    return { review, approval, payload: payload(request, review.review.reference, approval.reference) };
  };
  return { ...runtime, ...composition, state, payload, authorize, advance: (milliseconds: number) => { now += milliseconds; } };
}

describe('SYNTHETIC real-controller composition through fake credentials and transport', () => {
  it.each([false, true])('executes standalone Web IQ only through its own reviewed API and exact consent; manual mode %s', async manualTestingEnabled => {
    const runtime = syntheticTransportFixture();
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = String(input);
      if (url === 'https://api.microsoft.ai/v3/auto') return Response.json({ traceId: 'SYNTHETIC_WEBIQ', results: [{
        evidence: { type: 'text', content: 'SYNTHETIC_RAW_GROUNDING_DO_NOT_RETAIN' },
        citations: [{ title: 'SYNTHETIC source', url: 'https://learn.microsoft.com/azure/foundry/' }],
      }] });
      if (url.includes('/providers/Microsoft.WebIQ/accounts/')) return Response.json({ id: APPROVED_WEBIQ_ID,
        location: 'global', kind: 'WebIQ.Grounding', sku: { name: 'G3' }, properties: { provisioningState: 'Succeeded' } });
      return runtime.fetchTransport(input, init);
    });
    const { controller, operator } = createRealGatewayController({ ...syntheticOperatorConfig(), manualTestingEnabled,
      webIq: { resourceId: APPROVED_WEBIQ_ID, termsReviewed: true, resourceBindingConfirmed: true } },
    { ...runtime.options, fetch, webIq: { credentials: async () => ({ apiKey: 'SYNTHETIC_PRIVATE_KEY' }) } });
    const route = controller.health().routes.find(item => item.routeId === 'web-iq')!;
    const review = await controller.reviewConfiguration({ route: 'web-iq', configurationRef: route.configurationRef });
    expect(review.matches).toBe(true);
    const approval = manualTestingEnabled ? controller.health().routes.find(item => item.routeId === 'web-iq')!.approval!
      : operator.issueFiniteApproval({ route: 'web-iq', configurationReviewRef: review.review!.reference,
        maxAttempts: 1, expiresAt: SYNTHETIC_NOW + 800 });
    const request = RequestInputSchema.parse({ routeId: 'web-iq', question: 'SYNTHETIC actual standalone query', resultTypes: ['Web'] });
    const result = await controller.execute({ request, approvalRef: approval.reference, consentEnvelope: { confirmed: true,
      routeId: 'web-iq', exactRequest: request, configurationReviewRef: review.review!.reference,
      finiteApprovalRef: approval.reference, outboundStages: ['search'] } });
    expect(result.executionRecord).toMatchObject({ routeId: 'web-iq', status: 'completed', observedEngine: 'Microsoft Web IQ Auto API' });
    expect(fetch.mock.calls.filter(([, options]) => options?.method === 'POST').map(([url]) => url)).toEqual(['https://api.microsoft.ai/v3/auto']);
    expect(JSON.stringify(result)).not.toMatch(/SYNTHETIC_PRIVATE_KEY|SYNTHETIC_RAW_GROUNDING/);
  });

  it('completes separately consented combined stages and consumes the source receipt before fetch dispatch', async () => {
    const fixture = syntheticRealFixture({ nativeFetchMode: 'managed-egress-demo' });
    const authorized = await fixture.authorize({ routeId: 'search-then-fetch', searchRouteId: 'foundry-direct', question: 'SYNTHETIC staged native read' }, 3);
    const searched = await fixture.controller.execute(authorized.payload);
    const candidates = searched.executionRecord.candidateSet!;
    const selectedUrls = [candidates.candidates[0].url];
    const request = { ...authorized.payload.request, selectedUrls, returnedUrls: candidates.candidates.map(item => item.url), sourceSetRef: candidates.reference };
    const payload = fixture.payload(request, authorized.review.review!.reference, authorized.approval.reference);
    fixture.setResponse(syntheticNativeWebResponse(fixture.config, selectedUrls));
    const fetched = await fixture.controller.execute(payload);
    expect(fetched.executionRecord).toMatchObject({ routeId: 'search-then-fetch', stage: 'fetch', status: 'completed' });
    expect(fetched.executionRecord.events[0].name).toBe('web_fetch');
    expect(fetched.executionRecord.candidateSet).toBeUndefined();
    const calls = fixture.calls.length;
    await expect(fixture.controller.execute(payload)).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(fixture.calls).toHaveLength(calls);
    expect(fixture.state('search-then-fetch').approval?.remainingAttempts).toBe(1);
  });

  it('recovers only a registered completed response with its original user request using GETs and no inference authority', async () => {
    const runtime = syntheticTransportFixture();
    const question = 'SYNTHETIC registered public query';
    const registration = { responseId: 'resp_SYNTHETIC_ONLY', conversationId: 'conv_SYNTHETIC_ONLY',
      request: { routeId: 'foundry-direct', question, sourceMode: 'none' } };
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/responses/resp_SYNTHETIC_ONLY')) return Response.json({ ...syntheticSearchResponse(),
        conversation: { id: registration.conversationId }, agent_reference: { type: 'agent_reference', name: 'wgw-direct-search', version: '1' } });
      if (url.includes(`/conversations/${registration.conversationId}/items?`)) return Response.json({ has_more: false,
        data: [{ role: 'user', content: [{ type: 'input_text', text: question }] }] });
      return runtime.fetchTransport(input, init);
    });
    const { controller } = createRealGatewayController({ ...syntheticOperatorConfig(), operatorExecutionEnabled: false,
      completedResponse: registration }, { ...runtime.options, fetch });
    await expect(controller.recoverCompletedExecution()).resolves.toMatchObject({ executionRecord: {
      id: registration.responseId, status: 'completed', request: { question },
    } });
    expect(fetch.mock.calls.every(([, options]) => options?.method === 'GET')).toBe(true);
    const calls = fetch.mock.calls.length;
    await controller.recoverCompletedExecution();
    expect(fetch).toHaveBeenCalledTimes(calls);
    expect(controller.health().liveEnabled).toBe(false);
    expect(controller.health().routes.every(route => route.approval === null)).toBe(true);
  });

  it('advertises opaque configured refs without startup, health, credential or HTTP work', async () => {
    const fixture = syntheticRealFixture();
    expect(fixture.controller.health()).toMatchObject({ liveEnabled: false, configurationStatus: 'unverified', providersProbed: false });
    expect(fixture.state('web-iq')).toMatchObject({ configurationRef: null, review: null, approval: null });
    expect(JSON.stringify(fixture.controller.health())).not.toContain('cog-webgrounding');
    await expect(fixture.controller.reviewConfiguration({ route: 'web-iq', configurationRef: 'SYNTHETIC_FORGED' })).resolves.toMatchObject({ evidenceStatus: 'unconfigured' });
    expect(fixture.fetchTransport).not.toHaveBeenCalled();
    expect(fixture.credentialFactory).not.toHaveBeenCalled();
    expect('issueFiniteApproval' in fixture.controller).toBe(false);
  });

  it('does not auto-issue or restore finite authority from configuration, review, environment or restart', async () => {
    vi.stubEnv('LIVE_EXECUTION_ENABLED', 'true');
    const fixture = syntheticRealFixture();
    const review = await fixture.controller.reviewConfiguration({ route: 'foundry-direct', configurationRef: fixture.state().configurationRef });
    expect(review.matches).toBe(true);
    expect(fixture.state().approval).toBeNull();
    expect(fixture.controller.health().liveEnabled).toBe(false);
    expect(() => fixture.operator.issueFiniteApproval({ route: 'foundry-direct', configurationReviewRef: 'SYNTHETIC_FORGED', maxAttempts: 1, expiresAt: SYNTHETIC_NOW + 100 })).toThrowError();
    const authorized = await fixture.authorize();
    const restarted = syntheticRealFixture();
    await restarted.authorize();
    await expect(restarted.controller.execute(authorized.payload)).rejects.toMatchObject({ code: 'APPROVAL_EXHAUSTED' });
    const disabled = syntheticRealFixture({ operatorExecutionEnabled: false });
    const checked = await disabled.controller.reviewConfiguration({ route: 'foundry-direct', configurationRef: disabled.state().configurationRef });
    expect(() => disabled.operator.issueFiniteApproval({ route: 'foundry-direct', configurationReviewRef: checked.review!.reference, maxAttempts: 1, expiresAt: SYNTHETIC_NOW + 100 })).toThrowError('Live execution is disabled.');
    await expect(disabled.controller.execute(authorized.payload)).rejects.toMatchObject({ code: 'LIVE_DISABLED' });
  });

  it('does not let unreviewed optional routes block an independently reviewed finite route', async () => {
    const fixture = syntheticRealFixture();
    await fixture.authorize({ routeId: 'foundry-direct', question: 'SYNTHETIC independently reviewed search' }, 1);
    const health = fixture.controller.health();
    expect(health).toMatchObject({ status: 'healthy', configurationStatus: 'reviewed', liveEnabled: true, providersProbed: false });
    expect(fixture.state('foundry-direct').review).not.toBeNull();
    expect(fixture.state('foundry-toolbox').review).toBeNull();
    expect(fixture.state('harness-web').review).toBeNull();
    expect(fixture.state('harness-web').approval).toBeNull();
  });

  it.each([0, -1, 1.5, 1001, Infinity])('rejects invalid private allowance %s', async maxAttempts => {
    const fixture = syntheticRealFixture();
    const review = await fixture.controller.reviewConfiguration({ route: 'foundry-direct', configurationRef: fixture.state().configurationRef });
    expect(() => fixture.operator.issueFiniteApproval({ route: 'foundry-direct', configurationReviewRef: review.review!.reference, maxAttempts, expiresAt: SYNTHETIC_NOW + 100 })).toThrowError();
    expect(fixture.state().approval).toBeNull();
  });

  it.each(['foundry-direct', 'foundry-toolbox'] as const)('runs one finite %s attempt only after explicit review, operator approval and exact consent', async route => {
    const fixture = syntheticRealFixture();
    fixture.setResponse(syntheticSearchResponse(route));
    const authorized = await fixture.authorize({ routeId: route, question: '  SYNTHETIC normalized query  ' }, 1);
    fixture.calls.length = 0;
    const result = await fixture.controller.execute(authorized.payload);
    expect(result.executionRecord).toMatchObject({ routeId: route, status: 'completed', stage: 'search', request: { question: 'SYNTHETIC normalized query' }, observedEngine: null });
    expect(fixture.state(route).approval).toMatchObject({ remainingAttempts: 0, running: false });
    expect(fixture.calls.filter(call => call.method === 'POST')).toHaveLength(2);
    await expect(fixture.controller.execute(authorized.payload)).rejects.toMatchObject({ code: 'APPROVAL_EXHAUSTED' });
    expect(fixture.calls.filter(call => call.url.includes('/responses'))).toHaveLength(1);
  });

  it.each(['request', 'review', 'approval', 'stage', 'missing'] as const)('rejects mismatched %s consent before reservation or HTTP', async variant => {
    const fixture = syntheticRealFixture();
    const authorized = await fixture.authorize();
    const changed = structuredClone(authorized.payload);
    if (variant === 'request') changed.request.question = 'SYNTHETIC edited';
    if (variant === 'review') changed.consentEnvelope.configurationReviewRef = 'SYNTHETIC_OTHER';
    if (variant === 'approval') changed.consentEnvelope.finiteApprovalRef = 'SYNTHETIC_OTHER';
    if (variant === 'stage') changed.consentEnvelope.outboundStages = ['fetch'];
    fixture.calls.length = 0;
    await expect(fixture.controller.execute(variant === 'missing' ? { request: changed.request, approvalRef: changed.approvalRef } : changed)).rejects.toMatchObject({ code: 'CONSENT_REQUIRED' });
    expect(fixture.state().approval?.remainingAttempts).toBe(2);
    expect(fixture.calls).toHaveLength(0);
  });

  it.each(['review', 'approval'] as const)('rejects expired %s before reservation', async expiry => {
    const fixture = syntheticRealFixture();
    const authorized = await fixture.authorize();
    fixture.advance(expiry === 'review' ? 1000 : 800);
    fixture.calls.length = 0;
    await expect(fixture.controller.execute(authorized.payload)).rejects.toMatchObject({ code: expiry === 'review' ? 'CONFIGURATION_UNVERIFIED' : 'APPROVAL_EXHAUSTED' });
    expect(fixture.calls).toHaveLength(0);
    expect(fixture.state().approval?.remainingAttempts).toBe(2);
  });

  it('reserves synchronously before metadata await and blocks all concurrent routes', async () => {
    const fixture = syntheticRealFixture();
    const direct = await fixture.authorize();
    const toolbox = await fixture.authorize({ routeId: 'foundry-toolbox', question: 'SYNTHETIC other' });
    let complete!: (response: Response) => void;
    let enter!: () => void;
    const entered = new Promise<void>(resolve => { enter = resolve; });
    const original = fixture.fetchTransport.getMockImplementation()!;
    fixture.fetchTransport.mockImplementationOnce((input, init) => {
      expect(fixture.state().approval?.remainingAttempts).toBe(1);
      enter();
      return new Promise<Response>(resolve => { complete = resolve; }).then(() => original(input, init));
    });
    const first = fixture.controller.execute(direct.payload);
    expect(fixture.state().approval).toMatchObject({ remainingAttempts: 1, running: true });
    await expect(fixture.controller.execute(toolbox.payload)).rejects.toMatchObject({ code: 'EXECUTION_IN_PROGRESS' });
    await entered;
    complete(new Response());
    await expect(first).resolves.toMatchObject({ executionRecord: { status: 'completed' } });
    expect(fixture.state('foundry-toolbox').approval?.remainingAttempts).toBe(2);
  });

  it('accepts finite grants only through the private operator object, with strict commands and explicit stop', async () => {
    const fixture = syntheticRealFixture();
    const review = await fixture.controller.reviewConfiguration({ route: 'foundry-direct', configurationRef: fixture.state().configurationRef });
    const command = { command: 'approve', route: 'foundry-direct', configurationReviewRef: review.review!.reference, maxAttempts: 1, expiresAt: SYNTHETIC_NOW + 100 };
    expect(() => handleOperatorCommand({ ...command, token: 'SYNTHETIC_PRIVATE' }, fixture.operator)).toThrowError();
    expect(fixture.state().approval).toBeNull();
    expect(handleOperatorCommand(command, fixture.operator)).toMatchObject({ remainingAttempts: 1, running: false, stopped: false });
    expect(fixture.controller.health().liveEnabled).toBe(true);
    expect(handleOperatorCommand({ command: 'stop' }, fixture.operator)).toEqual({ stopped: true });
    expect(fixture.state().approval?.stopped).toBe(true);
    expect(fixture.controller.health().liveEnabled).toBe(false);
  });

  it('stops every review, allowance and candidate on partial, malformed or unexpected native output without retry', async () => {
    const fixture = syntheticRealFixture();
    const direct = await fixture.authorize();
    await fixture.authorize({ routeId: 'foundry-toolbox', question: 'SYNTHETIC other' });
    fixture.setResponse({ status: 'partial', privatePayload: 'SYNTHETIC_PRIVATE' });
    const error: unknown = await fixture.controller.execute(direct.payload).catch(failure => failure);
    expect(error).toMatchObject({ code: 'PROVIDER_FAILURE' });
    expect(String(error)).not.toContain('SYNTHETIC_PRIVATE');
    expect(fixture.controller.health().routes.filter(route => route.approval).every(route => route.approval?.stopped && !route.review)).toBe(true);
    await expect(fixture.controller.execute(direct.payload)).rejects.toMatchObject({ code: 'LIVE_DISABLED' });
    expect(fixture.calls.filter(call => call.url.includes('/responses'))).toHaveLength(1);
  });
});

describe('SYNTHETIC uncapped manual testing, not paid runtime verification', () => {
  it('keeps the configured manual service healthy without a review or after review expiry, without claiming provider readiness', async () => {
    const fixture = syntheticRealFixture({ manualTestingEnabled: true });
    expect(fixture.controller.health()).toMatchObject({ status: 'healthy', liveEnabled: false, configurationStatus: 'unverified', providersProbed: false });
    expect(fixture.fetchTransport).not.toHaveBeenCalled();
    await fixture.controller.reviewConfiguration({ route: 'foundry-direct', configurationRef: fixture.state().configurationRef });
    fixture.advance(1000);
    expect(fixture.controller.health()).toMatchObject({ status: 'healthy', liveEnabled: false, configurationStatus: 'unverified' });
    expect(fixture.state().review).toBeNull();
    fixture.operator.stop();
    expect(fixture.controller.health()).toMatchObject({ status: 'degraded', liveEnabled: false });
  });

  it.each(['foundry-direct', 'foundry-toolbox'] as const)('allows repeated %s calls after review without finite grants or a hidden counter', async route => {
    const fixture = syntheticRealFixture({ manualTestingEnabled: true });
    fixture.setResponse(syntheticSearchResponse(route));
    const review = await fixture.controller.reviewConfiguration({ route, configurationRef: fixture.state(route).configurationRef });
    const approval = fixture.state(route).approval!;
    expect(approval).toMatchObject({ mode: 'manual', remainingAttempts: null, stopped: false });
    expect(fixture.controller.health()).toMatchObject({ manualTestingEnabled: true, liveEnabled: true });
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await expect(fixture.controller.execute(fixture.payload({ routeId: route, question: `SYNTHETIC manual ${attempt}` },
        review.review!.reference, approval.reference))).resolves.toMatchObject({ executionRecord: { status: 'completed' } });
    }
    expect(fixture.state(route).approval).toMatchObject({ mode: 'manual', remainingAttempts: null, running: false, stopped: false });
    expect(fixture.calls.filter(call => call.url.includes('/responses'))).toHaveLength(3);
  });

  it('keeps manual testing disabled when the operator execution switch is off', async () => {
    const fixture = syntheticRealFixture({ manualTestingEnabled: true, operatorExecutionEnabled: false });
    const review = await fixture.controller.reviewConfiguration({ route: 'foundry-direct', configurationRef: fixture.state().configurationRef });
    expect(review.matches).toBe(true);
    expect(fixture.state().approval).toBeNull();
    expect(fixture.controller.health().liveEnabled).toBe(false);
    expect(() => fixture.operator.resumeManualTesting()).toThrowError('Live execution is disabled.');
  });

  it.each(['missing', 'request', 'stage'] as const)('still rejects %s exact-request consent before provider work', async variant => {
    const fixture = syntheticRealFixture({ manualTestingEnabled: true });
    const review = await fixture.controller.reviewConfiguration({ route: 'foundry-direct', configurationRef: fixture.state().configurationRef });
    const payload = fixture.payload({ routeId: 'foundry-direct', question: 'SYNTHETIC consent required' }, review.review!.reference, fixture.state().approval!.reference);
    if (variant === 'request') payload.request.question = 'SYNTHETIC changed after consent';
    if (variant === 'stage') payload.consentEnvelope.outboundStages = ['fetch'];
    fixture.calls.length = 0;
    await expect(fixture.controller.execute(variant === 'missing' ? { request: payload.request, approvalRef: payload.approvalRef } : payload))
      .rejects.toMatchObject({ code: 'CONSENT_REQUIRED' });
    expect(fixture.calls).toHaveLength(0);
    expect(fixture.state().approval?.remainingAttempts).toBeNull();
  });

  it('requires a new review after expiry and rejects the previous manual reference', async () => {
    const fixture = syntheticRealFixture({ manualTestingEnabled: true });
    const review = await fixture.controller.reviewConfiguration({ route: 'foundry-direct', configurationRef: fixture.state().configurationRef });
    const payload = fixture.payload({ routeId: 'foundry-direct', question: 'SYNTHETIC expiring review' }, review.review!.reference, fixture.state().approval!.reference);
    fixture.advance(1000);
    fixture.calls.length = 0;
    await expect(fixture.controller.execute(payload)).rejects.toMatchObject({ code: 'CONFIGURATION_UNVERIFIED' });
    expect(fixture.calls).toHaveLength(0);
    await fixture.controller.reviewConfiguration({ route: 'foundry-direct', configurationRef: fixture.state().configurationRef });
    await expect(fixture.controller.execute(payload)).rejects.toMatchObject({ code: 'APPROVAL_EXHAUSTED' });
    expect(fixture.state().approval?.reference).not.toBe(payload.approvalRef);
  });

  it('keeps operator stop latched across reviews until an explicit private manual resume', async () => {
    const fixture = syntheticRealFixture({ manualTestingEnabled: true });
    await fixture.controller.reviewConfiguration({ route: 'foundry-direct', configurationRef: fixture.state().configurationRef });
    fixture.operator.stop();
    const review = await fixture.controller.reviewConfiguration({ route: 'foundry-direct', configurationRef: fixture.state().configurationRef });
    expect(fixture.state().approval?.stopped).toBe(true);
    expect(fixture.controller.health().liveEnabled).toBe(false);
    await expect(fixture.controller.execute(fixture.payload({ routeId: 'foundry-direct', question: 'SYNTHETIC stopped' },
      review.review!.reference, fixture.state().approval!.reference))).rejects.toMatchObject({ code: 'LIVE_DISABLED' });
    expect(() => handleOperatorCommand({ command: 'resume-manual', route: 'foundry-direct' }, fixture.operator)).toThrowError();
    expect(handleOperatorCommand({ command: 'resume-manual' }, fixture.operator)).toEqual({ manualTestingEnabled: true, stopped: false });
    expect(fixture.state().review).toBeNull();
    await fixture.controller.reviewConfiguration({ route: 'foundry-direct', configurationRef: fixture.state().configurationRef });
    expect(fixture.state().approval).toMatchObject({ mode: 'manual', remainingAttempts: null, stopped: false });
    expect(fixture.controller.health().liveEnabled).toBe(true);
  });

  it('cannot enable manual testing through the operator command in the default finite configuration', () => {
    const fixture = syntheticRealFixture();
    expect(() => handleOperatorCommand({ command: 'resume-manual' }, fixture.operator)).toThrowError('Live execution is disabled.');
    expect(fixture.controller.health().liveEnabled).toBe(false);
    expect('resumeManualTesting' in fixture.controller).toBe(false);
  });

  it.each(['partial', 'http400'] as const)('fails only the submitted manual request on %s without retrying or shutting down subsequent explicit requests', async failure => {
    const fixture = syntheticRealFixture({ manualTestingEnabled: true });
    const review = await fixture.controller.reviewConfiguration({ route: 'foundry-direct', configurationRef: fixture.state().configurationRef });
    const payload = fixture.payload({ routeId: 'foundry-direct', question: 'SYNTHETIC manual failure' }, review.review!.reference, fixture.state().approval!.reference);
    const original = fixture.fetchTransport.getMockImplementation()!;
    if (failure === 'partial') fixture.setResponse({ status: 'partial' });
    else fixture.fetchTransport.mockImplementation(async (input, init) => String(input).endsWith('/responses') && init?.method === 'POST'
      ? Response.json({ error: 'SYNTHETIC bad request' }, { status: 400 }) : original(input, init));
    const responseCalls = () => fixture.fetchTransport.mock.calls.filter(([input, init]) => String(input).endsWith('/responses') && init?.method === 'POST');
    await expect(fixture.controller.execute(payload)).rejects.toMatchObject({ code: 'PROVIDER_FAILURE' });
    expect(responseCalls()).toHaveLength(1);
    expect(fixture.controller.health()).toMatchObject({ status: 'healthy', liveEnabled: false });
    fixture.fetchTransport.mockImplementation(original);
    const renewed = await fixture.controller.reviewConfiguration({ route: 'foundry-direct', configurationRef: fixture.state().configurationRef });
    await expect(fixture.controller.execute(payload)).rejects.toMatchObject({ code: 'APPROVAL_EXHAUSTED' });
    fixture.setResponse(syntheticSearchResponse());
    const next = fixture.payload(payload.request, renewed.review!.reference, fixture.state().approval!.reference);
    await expect(fixture.controller.execute(next)).resolves.toMatchObject({ executionRecord: { status: 'completed' } });
    expect(responseCalls()).toHaveLength(2);
  });

  it('keeps combined fetch separately consented and consumes its source receipt exactly once without a counter', async () => {
    const fixture = syntheticRealFixture({ manualTestingEnabled: true, nativeFetchMode: 'managed-egress-demo' });
    const review = await fixture.controller.reviewConfiguration({ route: 'search-then-fetch', configurationRef: fixture.state('search-then-fetch').configurationRef });
    const approval = fixture.state('search-then-fetch').approval!;
    const search = fixture.payload({ routeId: 'search-then-fetch', question: 'SYNTHETIC uncapped staged search' }, review.review!.reference, approval.reference);
    const searched = await fixture.controller.execute(search);
    const candidates = searched.executionRecord.candidateSet!;
    const selectedUrls = [candidates.candidates[0].url];
    const fetch = fixture.payload({ ...search.request, selectedUrls, sourceSetRef: candidates.reference }, review.review!.reference, approval.reference);
    fixture.setResponse(syntheticNativeWebResponse(fixture.config, selectedUrls));
    await expect(fixture.controller.execute({ ...fetch, consentEnvelope: search.consentEnvelope })).rejects.toMatchObject({ code: 'CONSENT_REQUIRED' });
    await expect(fixture.controller.execute(fetch)).resolves.toMatchObject({ executionRecord: { stage: 'fetch', status: 'completed' } });
    const calls = fixture.calls.length;
    await expect(fixture.controller.execute(fetch)).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(fixture.calls).toHaveLength(calls);
    expect(fixture.state('search-then-fetch').approval?.remainingAttempts).toBeNull();
  });
});

describe('SYNTHETIC thin demo API without gateway review or allowance sessions', () => {
  const payload = (input: RequestInput) => {
    const request = RequestInputSchema.parse(input);
    return DemoRunRequestSchema.parse({ request, consent: { confirmed: true, exactRequest: request, outboundStages: executionStages(request) } });
  };
  const fixture = (changes: Record<string, unknown> = {}) => {
    const runtime = syntheticTransportFixture();
    let now = SYNTHETIC_NOW;
    const api = createDemoApi({ ...syntheticOperatorConfig(), manualTestingEnabled: true, nativeFetchMode: 'managed-egress-demo', ...changes },
      { ...runtime.options, now: () => now });
    return { ...runtime, ...api, advance: (milliseconds: number) => { now += milliseconds; } };
  };

  it('starts ready without provider calls, gateway reviews, allowance IDs or expiry windows', () => {
    const demo = fixture();
    expect(demo.controller.demoStatus().ready).toBe(true);
    expect(demo.fetchTransport).not.toHaveBeenCalled();
    expect(demo.credentialFactory).not.toHaveBeenCalled();
    demo.advance(10000000);
    expect(demo.controller.demoStatus().ready).toBe(true);
    expect(demo.controller.health().liveEnabled).toBe(false);
  });

  it.each(['foundry-direct', 'foundry-toolbox', 'harness-web'] as const)('runs consented %s directly with server-validated pins and real evidence decoding', async routeId => {
    const demo = fixture();
    const request = { routeId, question: 'SYNTHETIC direct API task', ...(routeId === 'harness-web' ? { url: 'https://learn.microsoft.com/azure/foundry/' } : {}) };
    demo.setResponse(routeId === 'harness-web' ? syntheticNativeWebResponse(demo.config, [request.url!]) : syntheticSearchResponse(routeId));
    await expect(demo.controller.runDemo(payload(request))).resolves.toMatchObject({ executionRecord: { routeId, status: 'completed' } });
    expect(demo.fetchTransport.mock.calls.filter(([url, init]) => String(url).includes('/responses') && init?.method === 'POST')).toHaveLength(1);
  });

  it.each(['missing', 'changed', 'stage'] as const)('rejects %s consent before credential or provider work', async variant => {
    const demo = fixture();
    const request = payload({ routeId: 'foundry-direct', question: 'SYNTHETIC consent required' });
    if (variant === 'changed') request.request.question = 'SYNTHETIC changed after consent';
    if (variant === 'stage') request.consent.outboundStages = ['fetch'];
    await expect(demo.controller.runDemo(variant === 'missing' ? { request: request.request } : request)).rejects.toMatchObject({ code: 'CONSENT_REQUIRED' });
    expect(demo.fetchTransport).not.toHaveBeenCalled();
    expect(demo.credentialFactory).not.toHaveBeenCalled();
  });

  it('keeps errors request-local and operator Stop effective without allowing concurrent runs', async () => {
    const demo = fixture();
    const request = payload({ routeId: 'foundry-direct', question: 'SYNTHETIC direct API failure' });
    demo.setResponse({ status: 'partial' });
    await expect(demo.controller.runDemo(request)).rejects.toMatchObject({ code: 'PROVIDER_FAILURE' });
    expect(demo.controller.demoStatus().ready).toBe(true);
    demo.setResponse(syntheticSearchResponse());
    const first = demo.controller.runDemo(request);
    await expect(demo.controller.runDemo(request)).rejects.toMatchObject({ code: 'EXECUTION_IN_PROGRESS' });
    await first;
    demo.operator.stop();
    await expect(demo.controller.runDemo(request)).rejects.toMatchObject({ code: 'LIVE_DISABLED' });
    demo.operator.resumeManualTesting();
    await expect(demo.controller.runDemo(request)).resolves.toMatchObject({ executionRecord: { status: 'completed' } });
    const disabled = fixture({ manualTestingEnabled: false });
    await expect(disabled.controller.runDemo(request)).rejects.toMatchObject({ code: 'LIVE_DISABLED' });
  });

  it('keeps combined sources server-owned, separately consented, bounded and one-use without a gateway session', async () => {
    const demo = fixture();
    const searched = await demo.controller.runDemo(payload({ routeId: 'search-then-fetch', question: 'SYNTHETIC direct API sources' }));
    const sources = searched.executionRecord.candidateSet!;
    const selectedUrls = [sources.candidates[0].url];
    const fetch = payload({ ...searched.executionRecord.request!, selectedUrls, sourceSetRef: sources.reference });
    const forged = payload({ ...fetch.request, sourceSetRef: 'SYNTHETIC_FORGED' });
    const calls = demo.calls.length;
    await expect(demo.controller.runDemo(forged)).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(demo.calls).toHaveLength(calls);
    demo.setResponse(syntheticNativeWebResponse(demo.config, selectedUrls));
    await expect(demo.controller.runDemo(fetch)).resolves.toMatchObject({ executionRecord: { stage: 'fetch', status: 'completed' } });
    const completed = demo.calls.length;
    await expect(demo.controller.runDemo(fetch)).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(demo.calls).toHaveLength(completed);
    demo.setResponse(syntheticSearchResponse());
    const next = await demo.controller.runDemo(payload({ routeId: 'search-then-fetch', question: 'SYNTHETIC expiring sources' }));
    demo.advance(501);
    await expect(demo.controller.runDemo(payload({ ...next.executionRecord.request!, selectedUrls: [next.executionRecord.candidateSet!.candidates[0].url],
      sourceSetRef: next.executionRecord.candidateSet!.reference }))).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });
});

describe('SYNTHETIC server-owned combined search receipts; reader execution deliberately unavailable', () => {
  it('reviews both chosen search and reader metadata but dispatches only search, with a completed search-stage receipt', async () => {
    const fixture = syntheticRealFixture();
    const authorized = await fixture.authorize({ routeId: 'search-then-fetch', question: 'SYNTHETIC primary sources' });
    expect(fixture.calls.some(call => call.url.includes('/raiPolicies/'))).toBe(true);
    expect(authorized.review.supportedCapabilities).not.toContain('fetch');
    fixture.calls.length = 0;
    const { executionRecord } = await fixture.controller.execute(authorized.payload);
    expect(executionRecord).toMatchObject({ routeId: 'search-then-fetch', stage: 'search', status: 'completed', candidateSet: {
      reference: expect.stringMatching(/^sources_/), expiresAt: new Date(SYNTHETIC_NOW + 500).toISOString(),
    } });
    expect(executionRecord.candidateSet?.candidates).toEqual(executionRecord.citations);
    expect(fixture.calls.some(call => call.url.includes('/endpoint/protocols/openai'))).toBe(false);
    expect(fixture.calls.filter(call => call.url.includes('/responses'))).toHaveLength(1);
    expect(fixture.state('search-then-fetch').approval?.remainingAttempts).toBe(1);
  });

  it.each(['forged-ref', 'expired', 'changed-query', 'changed-source', 'changed-route', 'forged-url', 'returned-assertion', 'too-many', 'missing-ref'] as const)('rejects %s source selection before any additional provider call', async variant => {
    const fixture = syntheticRealFixture();
    const authorized = await fixture.authorize({ routeId: 'search-then-fetch', question: 'SYNTHETIC primary sources' });
    const { executionRecord } = await fixture.controller.execute(authorized.payload);
    const candidates = executionRecord.candidateSet!;
    const selected = RequestInputSchema.parse({ ...authorized.payload.request, sourceSetRef: candidates.reference, selectedUrls: [candidates.candidates[0].url] });
    if (variant === 'forged-ref') selected.sourceSetRef = 'sources_SYNTHETIC_FORGED';
    if (variant === 'expired') fixture.advance(500);
    if (variant === 'changed-query') selected.question = 'SYNTHETIC other query';
    if (variant === 'changed-source') selected.sourceMode = 'scope';
    if (variant === 'changed-route') selected.searchRouteId = 'foundry-toolbox';
    if (variant === 'forged-url') selected.selectedUrls = ['https://github.com/SYNTHETIC/forged'];
    if (variant === 'returned-assertion') selected.returnedUrls = ['https://github.com/SYNTHETIC/forged'];
    if (variant === 'too-many') selected.selectedUrls = Array.from({ length: 6 }, (_value, index) => `https://github.com/SYNTHETIC/${index}`);
    if (variant === 'missing-ref') delete selected.sourceSetRef;
    fixture.calls.length = 0;
    await expect(fixture.controller.execute(fixture.payload(selected, authorized.review.review!.reference, authorized.approval.reference))).rejects.toThrow();
    expect(fixture.calls).toHaveLength(0);
    expect(fixture.state('search-then-fetch').approval?.remainingAttempts).toBe(1);
  });

  it('requires fetch-only consent, then refuses both replaying/racing reader requests without consuming an attempt or sending inference', async () => {
    const fixture = syntheticRealFixture();
    const authorized = await fixture.authorize({ routeId: 'search-then-fetch', question: 'SYNTHETIC primary sources' });
    const { executionRecord } = await fixture.controller.execute(authorized.payload);
    const candidates = executionRecord.candidateSet!;
    const selected = fixture.payload({ ...authorized.payload.request, sourceSetRef: candidates.reference,
      selectedUrls: [candidates.candidates[0].url] }, authorized.review.review!.reference, authorized.approval.reference);
    expect(selected.consentEnvelope.outboundStages).toEqual(['fetch']);
    fixture.calls.length = 0;
    await expect(fixture.controller.execute({ ...selected, consentEnvelope: { ...selected.consentEnvelope, outboundStages: ['search', 'fetch'] } })).rejects.toMatchObject({ code: 'CONSENT_REQUIRED' });
    const refused = await Promise.allSettled([fixture.controller.execute(selected), fixture.controller.execute(selected)]);
    expect(refused.every(result => result.status === 'rejected' && result.reason.code === 'GATEWAY_UNAVAILABLE')).toBe(true);
    expect(fixture.calls).toHaveLength(0);
    expect(fixture.state('search-then-fetch').approval?.remainingAttempts).toBe(1);
  });

  it('invalidates receipts on a new review or an operator stop, never accepting browser returnedUrls as evidence', async () => {
    const fixture = syntheticRealFixture();
    const authorized = await fixture.authorize({ routeId: 'search-then-fetch', question: 'SYNTHETIC primary sources' });
    const { executionRecord } = await fixture.controller.execute(authorized.payload);
    const fresh = await fixture.authorize({ routeId: 'search-then-fetch', question: 'SYNTHETIC primary sources' });
    fixture.calls.length = 0;
    await expect(fixture.controller.execute(fixture.payload({ ...fresh.payload.request, sourceSetRef: executionRecord.candidateSet!.reference,
      selectedUrls: [executionRecord.citations[0].url], returnedUrls: [executionRecord.citations[0].url] }, fresh.review.review!.reference, fresh.approval.reference))).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    fixture.operator.stop();
    await expect(fixture.controller.execute(fresh.payload)).rejects.toMatchObject({ code: 'LIVE_DISABLED' });
    expect(fixture.calls).toHaveLength(0);
  });
});