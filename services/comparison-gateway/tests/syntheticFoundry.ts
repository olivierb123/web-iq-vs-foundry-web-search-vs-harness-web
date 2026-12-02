import { vi } from 'vitest';
import {
  APPROVED_ACCOUNT_ID, APPROVED_CALLER, APPROVED_PROJECT_ENDPOINT, APPROVED_PROJECT_ID,
  APPROVED_RAI_ID, APPROVED_SUBSCRIPTION, APPROVED_TENANT, APPROVED_HOSTS, FOUNDRY_USER_ROLE_ID,
  agentForRoute, parseOperatorConfig, toolboxEndpoint,
} from '../src/operatorConfig.ts';
import type { FoundryRoute, OperatorConfig } from '../src/operatorConfig.ts';
import { FoundryTransport } from '../src/foundryTransport.ts';

export const SYNTHETIC_NOW = Date.parse('2026-12-01T00:00:00.000Z');
export const SYNTHETIC_PRINCIPAL = '00000000-0000-4000-8000-000000000001';

export function syntheticOperatorConfig() {
  return {
    schemaVersion: 1, revision: 'SYNTHETIC_METADATA_REVISION', operatorExecutionEnabled: true,
    subscriptionId: APPROVED_SUBSCRIPTION, tenantId: APPROVED_TENANT, callerObjectId: APPROVED_CALLER,
    region: 'westus3', accountResourceId: APPROVED_ACCOUNT_ID, projectResourceId: APPROVED_PROJECT_ID,
    projectEndpoint: APPROVED_PROJECT_ENDPOINT,
    model: { deployment: 'wgw-gpt-5-mini', name: 'gpt-5-mini', version: '2025-08-07', format: 'OpenAI', sku: 'GlobalStandard', capacity: 100 },
    agents: {
      direct: { name: 'wgw-direct-search', version: '1' }, toolbox: { name: 'wgw-toolbox-search', version: '2' },
      reader: { name: 'wgw-harness-reader', version: '3' },
    },
    toolbox: { name: 'wgw-web-search', version: '4', connectionName: 'wgw-web-search-toolbox',
      audience: 'https://ai.azure.com', authentication: 'UserEntraToken', serverLabel: 'toolbox', toolName: 'web_search' },
    harness: { type: 'microsoft_copilot_preview', raiPolicyId: APPROVED_RAI_ID },
    reviewTtlMs: 1000, candidateTtlMs: 500,
  };
}

export function syntheticReadback(config: Readonly<OperatorConfig>, route: FoundryRoute) {
  const pin = agentForRoute(config, route);
  const definition = route === 'foundry-direct' ? {
    kind: 'prompt', model: config.model.deployment, tools: [{ type: 'web_search' }],
  } : route === 'foundry-toolbox' ? {
    kind: 'prompt', model: config.model.deployment, tools: [{ type: 'mcp', server_label: config.toolbox.serverLabel,
      server_url: toolboxEndpoint(config), require_approval: 'never', project_connection_id: config.toolbox.connectionName }],
  } : {
    kind: 'prompt', model: config.model.deployment, harness: { type: 'microsoft_copilot_preview' },
    rai_config: { rai_policy_name: config.harness.raiPolicyId },
    tools: [{ type: 'microsoft_copilot_toolset_preview', default_config: { enabled: false }, configs: [{ name: 'web', enabled: true }] }],
  };
  const agentVersion = { object: 'agent.version', id: `SYNTHETIC_${pin.name}_${pin.version}`, name: pin.name,
    version: pin.version, created_at: SYNTHETIC_NOW / 1000, status: 'active', definition };
  return {
    agent: {
      object: 'agent', id: `SYNTHETIC_${pin.name}`, name: pin.name, state: 'enabled', versions: { latest: structuredClone(agentVersion) },
      instance_identity: { principal_id: SYNTHETIC_PRINCIPAL, client_id: SYNTHETIC_PRINCIPAL, status: 'active' },
      agent_endpoint: { version_selector: { version_selection_rules: [{ type: 'FixedRatio', agent_version: pin.version, traffic_percentage: 100 }] } },
    },
    agentVersion,
    deployment: {
      id: `${config.accountResourceId}/deployments/${config.model.deployment}`, name: config.model.deployment,
      type: 'Microsoft.CognitiveServices/accounts/deployments', sku: { name: 'GlobalStandard', capacity: 100 },
      properties: { provisioningState: 'Succeeded', model: { format: 'OpenAI', name: 'gpt-5-mini', version: '2025-08-07' }, versionUpgradeOption: 'NoAutoUpgrade' },
    },
    toolbox: { id: 'SYNTHETIC_TOOLBOX', name: config.toolbox.name, version: config.toolbox.version,
      created_at: SYNTHETIC_NOW / 1000, tools: [{ type: 'web_search', name: config.toolbox.toolName }] },
    connection: {
      id: `${config.projectResourceId}/connections/${config.toolbox.connectionName}`, name: config.toolbox.connectionName,
      type: 'Microsoft.CognitiveServices/accounts/projects/connections',
      properties: { category: 'RemoteTool', target: toolboxEndpoint(config), authType: 'UserEntraToken', audience: 'https://ai.azure.com' },
    },
    policy: { id: config.harness.raiPolicyId, name: 'wgw-public-docs', type: 'Microsoft.CognitiveServices/accounts/raiPolicies',
      properties: { mode: 'Blocking', basePolicyName: 'Microsoft.DefaultV2', contentFilters: [
        ...['Hate', 'Sexual', 'Violence', 'Selfharm'].flatMap(name => ['Prompt', 'Completion'].map(source => ({
          name, source, enabled: true, blocking: true, severityThreshold: 'Medium',
        }))),
        { name: 'Jailbreak', source: 'Prompt', enabled: true, blocking: true },
        { name: 'Protected Material Text', source: 'Completion', enabled: true, blocking: true },
        { name: 'Protected Material Code', source: 'Completion', enabled: true, blocking: true },
      ],
        egressPolicy: { mode: 'Enforced', defaultAction: 'Deny', rules: APPROVED_HOSTS.map((host, index) => ({
          name: `SYNTHETIC_ALLOW_${index}`, ruleType: 'Fqdn', match: { host }, action: { actionType: 'Allow' },
        })) } } },
    instanceRoleAssignments: { value: [{
      id: `${config.projectResourceId}/providers/Microsoft.Authorization/roleAssignments/${SYNTHETIC_PRINCIPAL}`,
      name: SYNTHETIC_PRINCIPAL, type: 'Microsoft.Authorization/roleAssignments', properties: {
        principalId: SYNTHETIC_PRINCIPAL, principalType: 'ServicePrincipal', roleDefinitionId: FOUNDRY_USER_ROLE_ID, scope: config.projectResourceId,
      },
    }] },
  };
}

export function syntheticSearchResponse(route: 'foundry-direct' | 'foundry-toolbox' = 'foundry-direct') {
  const annotations = [{ type: 'url_citation', url: 'https://learn.microsoft.com/azure/foundry/', title: 'SYNTHETIC source attribution', start_index: 0, end_index: 9 }];
  const nativeCall = route === 'foundry-direct'
    ? { id: 'SYNTHETIC_NATIVE_SEARCH', type: 'web_search_call', status: 'completed', action: { type: 'search', queries: ['SYNTHETIC query'] } }
    : { id: 'SYNTHETIC_NATIVE_MCP', type: 'mcp_call', status: 'completed', name: 'web_search', server_label: 'toolbox', arguments: '{"query":"SYNTHETIC query"}',
      output: JSON.stringify({ isError: false, _meta: { tool_configuration: { type: 'web_search', name: 'web_search' } }, content: [{
        type: 'resource', resource: { uri: 'about:web-search-answer', mimeType: 'text/plain', text: 'SYNTHETIC_RAW_GROUNDING_DO_NOT_RETAIN' },
        _meta: { annotations, action: { type: 'search', queries: ['SYNTHETIC query'] } },
      }] }) };
  return { id: 'resp_SYNTHETIC_ONLY', status: 'completed', output: [nativeCall, {
    id: 'SYNTHETIC_ASSISTANT', type: 'message', status: 'completed', role: 'assistant',
    content: [{ type: 'output_text', text: 'SYNTHETIC assistant summary, not live proof.', annotations }],
  }] };
}

export function syntheticNativeWebResponse(config: Readonly<OperatorConfig>, urls: readonly string[]) {
  const pin = agentForRoute(config, 'harness-web');
  const id = 'caresp_SYNTHETIC_NATIVE_WEB';
  const binding = { agent_reference: { type: 'agent_reference', name: pin.name, version: pin.version }, response_id: id };
  return { id, status: 'completed', ...binding, agent_session_id: 'SYNTHETIC_SESSION', output: [
    ...urls.flatMap((url, index) => [
      { type: 'function_call', id: `SYNTHETIC_FETCH_${index}`, call_id: `SYNTHETIC_CALL_${index}`,
        name: 'web_fetch', status: 'completed', arguments: JSON.stringify({ url, max_length: 20000 }), ...binding },
      { type: 'function_call_output', id: `SYNTHETIC_OUTPUT_${index}`, call_id: `SYNTHETIC_CALL_${index}`,
        status: 'completed', output: '# SYNTHETIC_RAW_FETCH_CONTENT_NOT_RETAINED', ...binding },
    ]),
    { type: 'message', id: 'SYNTHETIC_FINAL', role: 'assistant', status: 'completed', ...binding,
      content: [{ type: 'output_text', text: 'SYNTHETIC final page summary.', annotations: [] }] },
  ] };
}

export function syntheticToken(scope: string, changes: Record<string, unknown> = {}) {
  const config = syntheticOperatorConfig();
  const claims = { tid: config.tenantId, oid: config.callerObjectId, aud: scope.replace('/.default', ''),
    iss: `https://sts.windows.net/${config.tenantId}/`, nbf: SYNTHETIC_NOW / 1000 - 1, exp: SYNTHETIC_NOW / 1000 + 60,
    scp: 'user_impersonation', idtyp: 'user', ...changes };
  return { token: `${Buffer.from('{"alg":"SYNTHETIC_ONLY"}').toString('base64url')}.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.SYNTHETIC_SIGNATURE`, expiresOnTimestamp: SYNTHETIC_NOW + 60_000 };
}

export function syntheticTransportFixture() {
  const config = parseOperatorConfig(syntheticOperatorConfig());
  const readbacks = {
    'foundry-direct': syntheticReadback(config, 'foundry-direct'),
    'foundry-toolbox': syntheticReadback(config, 'foundry-toolbox'),
    'harness-web': syntheticReadback(config, 'harness-web'),
  };
  const calls: { url: string; method: string; body: Record<string, unknown> | null; redirect: RequestRedirect | undefined }[] = [];
  const getToken = vi.fn(async (scopes: string | string[]) => syntheticToken(String(scopes)));
  const credentialFactory = vi.fn(() => ({ getToken }));
  let response: unknown = syntheticSearchResponse();
  const fetchTransport = vi.fn<typeof fetch>(async (input, init) => {
    const url = String(input);
    const path = new URL(url).pathname;
    calls.push({ url, method: init?.method ?? 'GET', body: typeof init?.body === 'string' ? JSON.parse(init.body) as Record<string, unknown> : null, redirect: init?.redirect });
    const readback = path.includes('wgw-toolbox-search') ? readbacks['foundry-toolbox'] : path.includes('wgw-harness-reader') ? readbacks['harness-web'] : readbacks['foundry-direct'];
    let returned: unknown;
    if (path.endsWith('/conversations')) returned = { id: 'conv_SYNTHETIC_ONLY', object: 'conversation', created_at: SYNTHETIC_NOW / 1000, metadata: null };
    else if (path.endsWith('/responses')) returned = response;
    else if (path.includes('/deployments/')) returned = readbacks['foundry-direct'].deployment;
    else if (path.includes('/raiPolicies/')) returned = readbacks['harness-web'].policy;
    else if (path.includes('/connections/')) returned = readbacks['foundry-toolbox'].connection;
    else if (path.endsWith('/roleAssignments')) returned = readbacks['foundry-toolbox'].instanceRoleAssignments;
    else if (path.includes('/toolboxes/')) returned = readbacks['foundry-toolbox'].toolbox;
    else if (path.includes('/versions/')) returned = readback.agentVersion;
    else returned = readback.agent;
    return new Response(JSON.stringify(returned), { status: 200, headers: { 'content-type': 'application/json' } });
  });
  const options = { credentialFactory, fetch: fetchTransport, now: () => SYNTHETIC_NOW,
    lookup: vi.fn(async () => [{ address: '8.8.8.8', family: 4 }]),
  };
  const transport = new FoundryTransport(config, options);
  return { config, readbacks, calls, getToken, credentialFactory, fetchTransport, transport, options,
    setResponse: (value: unknown) => { response = value; } };
}