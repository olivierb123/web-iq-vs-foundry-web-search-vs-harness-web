import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { approvedTarget, createAuthoringPlan } from './author.mjs';

const plan = createAuthoringPlan();
const compilerDirectory = String.raw`\\wsl.localhost\Ubuntu\home\olivi\web-iq-vs-foundry-web-search-vs-harness-web\infra`;
const compilerEnvironment = {
  ...process.env,
  AZURE_CORE_COLLECT_TELEMETRY: 'no',
  AZURE_BICEP_CHECK_VERSION: 'false',
  BICEP_CLI_TELEMETRY_OPTOUT: '1',
};

function runCompiler(operation, filename) {
  const result = spawnSync('az', ['bicep', operation, '--file', `${compilerDirectory}\\${filename}`, '--stdout'], {
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
    env: compilerEnvironment,
  });
  assert.equal(result.error, undefined);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr.trim(), '', result.stderr);
  return JSON.parse(result.stdout);
}

function collectResources(template) {
  return Object.values(template.resources ?? {}).flatMap(resource => [
    resource,
    ...collectResources(resource.properties?.template ?? {}),
  ]);
}

test('default CLI and --plan are identical and need no credentials or network', () => {
  const invoke = argumentsList => spawnSync(process.execPath, ['infra/author.mjs', ...argumentsList], {
    encoding: 'utf8',
    env: {},
  });
  const defaultRun = invoke([]);
  const explicitRun = invoke(['--plan']);
  assert.equal(defaultRun.status, 0, defaultRun.stderr);
  assert.equal(explicitRun.status, 0, explicitRun.stderr);
  assert.equal(defaultRun.stdout, explicitRun.stdout);
  assert.deepEqual(JSON.parse(defaultRun.stdout), plan);

  const source = readFileSync(new URL('./author.mjs', import.meta.url), 'utf8');
  assert.deepEqual([...source.matchAll(/^import .+ from '([^']+)'(?: with \{ type: 'json' \})?;$/gm)].map(match => match[1]), ['node:url', './content-filters.json']);
  assert.doesNotMatch(source, /\bimport\s*\(|\brequire\s*\(|\bfetch\s*\(|\bspawn(?:Sync)?\s*\(|process\.env/);
  assert.doesNotMatch(source, /\bnew\s+(?:AIProjectClient|AzureCliCredential|DefaultAzureCredential)\s*\(|\b(?:responses|conversations)\s*\.\s*\w+\s*\(|\b(?:invoke|search|fetch)\s*\(/);
  assert.equal(plan.status, 'preparation-only');
  assert.equal(plan.cloudMutationsAuthorized, false);
  assert.equal(plan.inferenceAuthorized, false);
  assert.equal(plan.applySupported, false);
  assert.deepEqual(plan.permissionsToGrant, []);
  assert.deepEqual(plan.actualCreatedMetadata, { toolboxVersion: null, agents: [], connectionId: null });
});

test('--apply and target overrides fail before credentials, clients, or calls', () => {
  for (const argumentsList of [['--apply'], ['--apply', '--project-endpoint', 'https://example.com'], ['--plan', '--apply'], ['--unknown']]) {
    const result = spawnSync(process.execPath, ['infra/author.mjs', ...argumentsList], { encoding: 'utf8' });
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /APPLY_UNAVAILABLE|Usage:/);
  }
});

test('all references use only the exact proposed account/project and version 1', () => {
  assert.equal(approvedTarget.subscriptionId, 'b7fdcea6-b30a-43fc-b3a1-7f2e30b31e7e');
  assert.equal(approvedTarget.tenantId, 'f81ccca0-e708-41b0-9ad9-577672515a1a');
  assert.equal(approvedTarget.location, 'westus3');
  const endpoint = new URL(plan.proposedProjectEndpoint);
  assert.equal(endpoint.protocol, 'https:');
  assert.equal(endpoint.host, 'cog-webgrounding-20261201.services.ai.azure.com');
  assert.equal(endpoint.pathname, '/api/projects/web-grounding-workbench');
  assert.equal(endpoint.search, '');
  assert.equal(endpoint.username, '');
  assert.equal(endpoint.password, '');
  for (const resourceId of Object.values(plan.proposedIds)) {
    assert.ok(resourceId.startsWith('/subscriptions/b7fdcea6-b30a-43fc-b3a1-7f2e30b31e7e/resourceGroups/rg-web-grounding-workbench-20261201'));
  }
  assert.equal(plan.toolbox.endpoint, `${plan.proposedProjectEndpoint}/toolboxes/wgw-web-search/versions/1/mcp?api-version=v1`);
  const toolboxUrl = new URL(plan.toolbox.endpoint);
  assert.equal(toolboxUrl.pathname, '/api/projects/web-grounding-workbench/toolboxes/wgw-web-search/versions/1/mcp');
  assert.deepEqual([...toolboxUrl.searchParams], [['api-version', 'v1']]);
  assert.equal(toolboxUrl.hash, '');
  assert.equal(plan.toolbox.version, '1');
  assert.deepEqual(plan.agents.map(agent => [agent.name, agent.version]), [
    ['wgw-direct-search', '1'],
    ['wgw-toolbox-search', '1'],
    ['wgw-harness-reader', '1'],
  ]);
  assert.match(plan.versionPinStatus, /not service-returned/);
  assert.deepEqual(plan.intendedSdkOptions, { retryOptions: { maxRetries: 0 } });
});

test('ordinary agents have only the direct tool or the pinned toolbox MCP', () => {
  const [directAgent, toolboxAgent] = plan.agents;
  assert.equal(directAgent.definition.kind, 'prompt');
  assert.equal(Object.hasOwn(directAgent.definition, 'harness'), false);
  assert.deepEqual(directAgent.definition.tools, [{ type: 'web_search' }]);
  assert.equal(toolboxAgent.definition.kind, 'prompt');
  assert.equal(Object.hasOwn(toolboxAgent.definition, 'harness'), false);
  assert.deepEqual(toolboxAgent.definition.tools, [{
    type: 'mcp',
    server_label: 'toolbox',
    server_url: plan.toolbox.endpoint,
    project_connection_id: 'wgw-web-search-toolbox',
    allowed_tools: ['web_search'],
    require_approval: 'never',
  }]);
  assert.deepEqual(plan.toolbox.tools, [{ type: 'web_search' }]);
  for (const agent of plan.agents) assert.equal(agent.definition.model, 'wgw-gpt-5-mini');
});

test('search-only MCP approval is proposed for deployment review, not granted by preparation', () => {
  assert.deepEqual(plan.toolboxApprovalIntent, {
    status: 'proposed-requires-separate-deployment-review',
    applicationQueryConsentRequired: true,
    actualToolApprovalGranted: false,
  });
  assert.deepEqual(plan.agents[1].definition.tools[0].allowed_tools, ['web_search']);
  assert.equal(plan.agents[1].definition.tools[0].require_approval, 'never');
  assert.equal(plan.cloudMutationsAuthorized, false);
  assert.equal(plan.inferenceAuthorized, false);
  assert.ok(plan.limitations.some(limitation => limitation.includes('changes no active policy')));
});

test('reader is exact Microsoft harness, only native web, and full ARM RAI ID', () => {
  const reader = plan.agents[2];
  assert.deepEqual(reader.options, { foundryFeatures: 'MicrosoftCopilot=V1Preview' });
  assert.deepEqual(reader.definition.harness, { type: 'microsoft_copilot_preview' });
  assert.deepEqual(reader.definition.tools, [{
    type: 'microsoft_copilot_toolset_preview',
    default_config: { enabled: false },
    configs: [{ name: 'web', enabled: true }],
  }]);
  assert.deepEqual(reader.definition.rai_config, { rai_policy_name: plan.proposedIds.policyId });
  assert.equal(Object.hasOwn(reader.definition, 'tool_choice'), false);
  assert.equal(Object.hasOwn(reader.definition, 'max_output_tokens'), false);
  assert.equal(Object.hasOwn(reader.definition, 'skills'), false);
});

test('connection is an explicitly review-blocked, credential-free same-project draft', () => {
  assert.equal(plan.connection.status, 'review-blocked-draft');
  assert.deepEqual(plan.connection.authIntent, { type: 'delegatedUser', audience: 'https://ai.azure.com' });
  assert.deepEqual(plan.connection.requestBody.properties, {
    category: 'RemoteTool',
    authType: 'UserEntraToken',
    audience: 'https://ai.azure.com',
    target: plan.toolbox.endpoint,
    isSharedToAll: false,
  });
  const manifest = JSON.parse(readFileSync(new URL('./toolbox-connection.json', import.meta.url), 'utf8'));
  assert.deepEqual(manifest, plan.connection.requestBody);
  assert.ok(plan.limitations.some(limitation => limitation.includes('BCP036') && limitation.includes('type-schema mismatch') && limitation.includes('acceptance remains unverified')));
});

test('manual connection reference is exact, after-approval only, and never an ARM write', () => {
  const documentation = readFileSync(new URL('./README.md', import.meta.url), 'utf8');
  const commands = [...documentation.matchAll(/```bash\r?\n([\s\S]*?)\r?\n```/g)]
    .map(match => match[1]).filter(command => command.includes('ai connection create wgw-web-search-toolbox'));
  assert.equal(commands.length, 1);
  assert.equal(commands[0].replace(/\\\r?\n\s*/g, ' ').replace(/\s+/g, ' ').trim(),
    `AZURE_DEV_USER_AGENT=microsoft_foundry_skill /home/olivi/.local/bin/azd-linux-amd64 ai connection create wgw-web-search-toolbox --project-endpoint ${plan.proposedProjectEndpoint} --kind remote-tool --target '${plan.toolbox.endpoint}' --auth-type user-entra-token --audience https://ai.azure.com --no-prompt`);
  assert.match(documentation, /AFTER DEPLOYMENT APPROVAL ONLY/);
  assert.match(documentation, /BCP036 is a local type-schema mismatch/);
  assert.match(documentation, /not a compiled resource/);
  assert.doesNotMatch(documentation, /az rest --method put/);
});

test('installed SDK serializers preserve agent and toolbox definitions without clients', async () => {
  const serializers = await import('../node_modules/@azure/ai-projects/dist/esm/models/models.js');
  for (const agent of plan.agents) {
    const requestBody = JSON.parse(JSON.stringify(serializers.promptAgentDefinitionSerializer(agent.definition)));
    assert.deepEqual(requestBody, agent.definition);
  }
  for (const tool of plan.toolbox.tools) {
    const requestBody = JSON.parse(JSON.stringify(serializers.toolboxToolUnionSerializer(tool)));
    assert.deepEqual(requestBody, tool);
  }
});

test('offline Bicep emits only RG/account/project/model/RAI and no role assignments', () => {
  const before = readdirSync(new URL('./', import.meta.url)).sort();
  const template = runCompiler('build', 'main.bicep');
  const allResources = collectResources(template);
  const deploymentWrappers = allResources.filter(resource => resource.type === 'Microsoft.Resources/deployments');
  assert.equal(deploymentWrappers.length, 1);
  const resources = allResources.filter(resource => resource.type !== 'Microsoft.Resources/deployments');
  assert.deepEqual(resources.map(resource => resource.type).sort(), [
    'Microsoft.Resources/resourceGroups',
    'Microsoft.CognitiveServices/accounts',
    'Microsoft.CognitiveServices/accounts/projects',
    'Microsoft.CognitiveServices/accounts/deployments',
    'Microsoft.CognitiveServices/accounts/raiPolicies',
  ].sort());

  for (const [parameterName, expected] of Object.entries({
    resourceGroupName: approvedTarget.resourceGroupName,
    location: approvedTarget.location,
    accountName: approvedTarget.accountName,
    projectName: approvedTarget.projectName,
    modelDeploymentName: approvedTarget.modelDeploymentName,
    modelCapacity: 100,
    policyName: approvedTarget.policyName,
  })) {
    assert.equal(template.parameters[parameterName].defaultValue, expected);
    assert.deepEqual(template.parameters[parameterName].allowedValues, [expected]);
  }
  assert.ok(JSON.stringify(template.variables).includes(approvedTarget.subscriptionId));
  assert.ok(JSON.stringify(template.variables).includes(approvedTarget.tenantId));
  const group = resources.find(resource => resource.type === 'Microsoft.Resources/resourceGroups');
  assert.match(group.name, /approvedScope/);
  const account = resources.find(resource => resource.type === 'Microsoft.CognitiveServices/accounts');
  assert.equal(account.kind, 'AIServices');
  assert.equal(account.sku.name, 'S0');
  assert.deepEqual(account.identity, { type: 'SystemAssigned' });
  assert.equal(account.properties.disableLocalAuth, true);
  assert.equal(account.properties.allowProjectManagement, true);
  const project = resources.find(resource => resource.type.endsWith('/projects'));
  assert.deepEqual(project.identity, { type: 'SystemAssigned' });
  assert.equal(resources.filter(resource => resource.identity?.type === 'SystemAssigned').length, 2);
  const model = resources.find(resource => resource.type.endsWith('/deployments'));
  assert.deepEqual(model.properties.model, { format: 'OpenAI', name: 'gpt-5-mini', version: '2025-08-07' });
  assert.equal(model.sku.name, 'GlobalStandard');
  assert.equal(model.sku.capacity, "[parameters('modelCapacity')]");
  assert.equal(model.properties.versionUpgradeOption, 'NoAutoUpgrade');
  const policy = resources.find(resource => resource.type.endsWith('/raiPolicies'));
  assert.equal(policy.apiVersion, '2026-05-15-preview');
  const contentFilters = policy.properties.contentFilters;
  assert.ok(Array.isArray(contentFilters), 'The deployed filter configuration must resolve to a nonempty array.');
  assert.deepEqual({ ...policy.properties, contentFilters }, plan.policy);
  const expectedFilters = [
    ...['Hate', 'Sexual', 'Violence', 'Selfharm'].flatMap(name => ['Prompt', 'Completion'].map(source => ({
      name, source, enabled: true, blocking: true, action: 'BLOCKING', severityThreshold: 'Medium',
    }))),
    { name: 'Jailbreak', source: 'Prompt', enabled: true, blocking: true, action: 'BLOCKING' },
    { name: 'Protected Material Text', source: 'Completion', enabled: true, blocking: true, action: 'BLOCKING' },
    { name: 'Protected Material Code', source: 'Completion', enabled: true, blocking: true, action: 'BLOCKING' },
  ];
  assert.deepEqual(contentFilters, expectedFilters);
  assert.deepEqual(JSON.parse(readFileSync(new URL('./content-filters.json', import.meta.url), 'utf8')), expectedFilters);
  assert.equal(new Set(contentFilters.map(filter => `${filter.name}/${filter.source}`)).size, 11);
  for (const resource of [account, project, model]) assert.equal(resource.apiVersion, '2025-06-01');
  assert.deepEqual(policy.properties.egressPolicy.rules.map(rule => rule.match.host), [
    'learn.microsoft.com', 'github.com', 'raw.githubusercontent.com',
  ]);
  assert.equal(policy.properties.egressPolicy.rules.every(rule => rule.ruleType === 'Fqdn' && rule.action.actionType === 'Allow'), true);
  const outputs = deploymentWrappers[0].properties.template.outputs;
  for (const name of ['accountId', 'accountEndpoint', 'accountPrincipalId', 'projectId', 'projectEndpoint', 'projectPrincipalId', 'modelDeploymentId', 'modelDeploymentName', 'modelVersion', 'policyId']) {
    assert.ok(Object.hasOwn(outputs, name), name);
  }
  assert.equal(Object.keys(outputs).some(name => /secret|key|token/i.test(name)), false);
  for (const filename of ['main.bicep', 'foundry.bicep']) {
    assert.doesNotMatch(readFileSync(new URL(filename, import.meta.url), 'utf8'), /\bexisting\b|\blistKeys\s*\(|\blistSecrets\s*\(|br:|ts:/);
  }
  assert.deepEqual(readdirSync(new URL('./', import.meta.url)).sort(), before);
});

test('offline Bicep parameters retain all exact approved values without writing output', () => {
  const before = readdirSync(new URL('./', import.meta.url)).sort();
  const compiled = runCompiler('build-params', 'prepared.bicepparam');
  const parameters = typeof compiled.parametersJson === 'string' ? JSON.parse(compiled.parametersJson) : compiled;
  assert.deepEqual(Object.fromEntries(Object.entries(parameters.parameters).map(([name, parameter]) => [name, parameter.value])), {
    resourceGroupName: approvedTarget.resourceGroupName,
    location: approvedTarget.location,
    accountName: approvedTarget.accountName,
    projectName: approvedTarget.projectName,
    modelDeploymentName: approvedTarget.modelDeploymentName,
    modelCapacity: 100,
    policyName: approvedTarget.policyName,
  });
  assert.deepEqual(readdirSync(new URL('./', import.meta.url)).sort(), before);
});

test('all preparation sources are ASCII and contain no generated build/state files', () => {
  const filenames = readdirSync(new URL('./', import.meta.url));
  for (const filename of filenames) {
    assert.doesNotMatch(filename, /schema-probe|\.map$|\.ts$|\.tfstate|\.parameters\.json$|^main\.json$/);
    const bytes = readFileSync(new URL(filename, import.meta.url));
    assert.equal(bytes.every(byte => byte < 128), true, filename);
  }
});