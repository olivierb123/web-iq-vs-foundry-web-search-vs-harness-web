import { createHash } from 'node:crypto';
import { z as schema } from 'zod';
import { GatewayError } from './errors.ts';
import {
  agentForRoute, APPROVED_HOSTS, FOUNDRY_USER_ROLE_ID, freezeSnapshot, toolboxEndpoint,
} from './operatorConfig.ts';
import type { FoundryRoute, OperatorConfig } from './operatorConfig.ts';

const text = schema.string().max(64 * 1024);
const labels = schema.record(schema.string().max(128), schema.string().max(1024));
const identity = schema.object({ principal_id: schema.uuid(), client_id: schema.uuid(), status: schema.literal('active').optional() }).strict();
const blueprintReference = schema.object({
  type: schema.literal('ManagedAgentIdentityBlueprint'), blueprint_id: schema.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,255}$/),
}).strict();
const version = schema.object({
  object: schema.literal('agent.version'), id: text, name: text, version: schema.string().regex(/^[1-9]\d{0,8}$/),
  created_at: schema.number().int().nonnegative(), definition: schema.unknown(), description: text.optional(),
  metadata: labels.optional(), draft: schema.literal(false).optional(), status: schema.literal('active'),
  instance_identity: identity.optional(), blueprint: identity.optional(), blueprint_reference: blueprintReference.optional(),
  agent_guid: schema.uuid().optional(),
}).strict();
const endpoint = schema.object({
  version_selector: schema.object({ version_selection_rules: schema.array(schema.object({
    type: schema.literal('FixedRatio'), agent_version: text, traffic_percentage: schema.literal(100),
  }).strict()).length(1) }).strict(),
  protocol_configuration: schema.object({ responses: schema.object({}).strict() }).strict().optional(),
  authorization_schemes: schema.tuple([schema.object({
    type: schema.literal('Entra'), isolation_key_source: schema.object({ kind: schema.literal('Entra') }).strict(),
  }).strict()]).optional(),
  protocols: schema.tuple([schema.literal('responses')]).optional(),
  publish_approval_status: schema.literal('not_published').optional(),
}).strict();
const agent = schema.object({
  object: schema.literal('agent'), id: text, name: text, state: schema.literal('enabled'),
  configuration_state: schema.literal('enabled').optional(), versions: schema.object({ latest: version }).strict(),
  agent_endpoint: endpoint.optional(), instance_identity: identity.optional(), blueprint: identity.optional(),
  blueprint_reference: blueprintReference.optional(),
}).strict();
const commonDefinition = {
  kind: schema.literal('prompt'), model: schema.literal('wgw-gpt-5-mini'), instructions: text.optional(),
  skills: schema.array(schema.never()).max(0).optional(),
};
const directDefinition = schema.object({
  ...commonDefinition, tools: schema.tuple([schema.object({ type: schema.literal('web_search') }).strict()]),
}).strict();
const toolboxDefinition = schema.object({
  ...commonDefinition, tools: schema.tuple([schema.object({
    type: schema.literal('mcp'), server_label: text, server_url: text, require_approval: schema.literal('never'),
    project_connection_id: text, allowed_tools: schema.union([
      schema.array(text).length(1), schema.object({ tool_names: schema.array(text).length(1), read_only: schema.null().optional() }).strict(),
    ]).optional(),
  }).strict()]),
}).strict();
const readerDefinition = schema.object({
  ...commonDefinition, harness: schema.object({ type: schema.literal('microsoft_copilot_preview') }).strict(),
  rai_config: schema.object({ rai_policy_name: text }).strict(),
  tools: schema.tuple([schema.object({
    type: schema.literal('microsoft_copilot_toolset_preview'),
    default_config: schema.object({ enabled: schema.literal(false) }).strict(),
    configs: schema.array(schema.object({
      name: schema.enum(['web', 'filesystem_read', 'filesystem_write', 'shell', 'subagents']), enabled: schema.boolean(),
    }).strict()).min(1).max(5),
  }).strict()]),
}).strict();
const systemData = schema.object({
  createdAt: text.optional(), createdBy: text.optional(), createdByType: text.optional(),
  lastModifiedAt: text.optional(), lastModifiedBy: text.optional(), lastModifiedByType: text.optional(),
}).strict();
const resourceEnvelope = { id: text, name: text, type: text, etag: text.optional(), systemData: systemData.optional() };
const deployment = schema.object({
  ...resourceEnvelope,
  sku: schema.object({ name: schema.literal('GlobalStandard'), capacity: schema.literal(100) }).strict(),
  properties: schema.object({
    provisioningState: schema.literal('Succeeded'),
    model: schema.object({ format: schema.literal('OpenAI'), name: schema.literal('gpt-5-mini'), version: schema.literal('2025-08-07') }).strict(),
    versionUpgradeOption: schema.literal('NoAutoUpgrade'), raiPolicyName: text.optional(),
    currentCapacity: schema.literal(100).optional(), capabilities: labels.optional(),
    rateLimits: schema.array(schema.object({
      key: schema.enum(['request', 'token']), count: schema.number().int().nonnegative(), renewalPeriod: schema.number().int().positive(),
    }).strict()).max(10).optional(),
  }).strict(),
}).strict();
const connection = schema.object({
  ...resourceEnvelope,
  tags: labels.nullable().optional(), location: text.nullable().optional(),
  properties: schema.object({
    category: schema.literal('RemoteTool'), target: text, authType: schema.literal('UserEntraToken'),
    audience: schema.literal('https://ai.azure.com'), isSharedToAll: schema.literal(false).optional(),
    metadata: schema.object({}).strict().optional(),
    group: schema.literal('GenericProtocol').optional(), expiryTime: schema.null().optional(),
    useWorkspaceManagedIdentity: schema.literal(false).optional(), sharedUserList: schema.array(schema.never()).max(0).optional(),
    peRequirement: schema.literal('NotRequired').optional(), peStatus: schema.literal('NotApplicable').optional(),
    error: schema.null().optional(), isDefault: schema.boolean().optional(),
  }).strict(),
}).strict();
const toolbox = schema.object({
  object: schema.literal('toolbox.version').optional(),
  id: text, name: text, version: text, created_at: schema.number().int().nonnegative(),
  metadata: labels.nullable().optional(), description: text.optional(),
  tools: schema.tuple([schema.object({ type: schema.literal('web_search'), name: text.optional(), description: text.optional() }).strict()]),
  skills: schema.array(schema.never()).max(0).optional(),
}).strict();
const harmCategories = ['Hate', 'Sexual', 'Violence', 'Selfharm'] as const;
const requiredFilterSlots = new Set([
  ...harmCategories.flatMap(name => ['Prompt', 'Completion'].map(source => `${name}/${source}`)),
  'Jailbreak/Prompt', 'Protected Material Text/Completion', 'Protected Material Code/Completion',
]);
const blockingFilter = {
  enabled: schema.literal(true), blocking: schema.literal(true), action: schema.literal('BLOCKING').optional(),
};
const contentFilters = schema.array(schema.union([
  schema.object({
    ...blockingFilter, name: schema.enum(harmCategories), source: schema.enum(['Prompt', 'Completion']),
    severityThreshold: schema.enum(['Low', 'Medium']),
  }).strict(),
  schema.object({ ...blockingFilter, name: schema.literal('Jailbreak'), source: schema.literal('Prompt') }).strict(),
  schema.object({
    ...blockingFilter, name: schema.enum(['Protected Material Text', 'Protected Material Code']), source: schema.literal('Completion'),
  }).strict(),
])).length(requiredFilterSlots.size).refine(filters => {
  const actualSlots = new Set(filters.map(filter => `${filter.name}/${filter.source}`));
  return actualSlots.size === requiredFilterSlots.size && [...actualSlots].every(slot => requiredFilterSlots.has(slot));
}, 'The complete enabled and blocking moderation baseline is required.');
const policy = schema.object({
  ...resourceEnvelope,
  properties: schema.object({
    mode: schema.literal('Blocking'), basePolicyName: schema.literal('Microsoft.DefaultV2'),
    contentFilters,
    egressPolicy: schema.object({
      mode: schema.literal('Enforced'), defaultAction: schema.literal('Deny'),
      rules: schema.array(schema.object({
        name: schema.string().min(1).max(128), ruleType: schema.literal('Fqdn'),
        match: schema.object({ host: text }).strict(), action: schema.object({ actionType: schema.literal('Allow') }).strict(),
      }).strict()).length(3),
    }).strict(),
  }).strict(),
}).strict();
const assignments = schema.object({ value: schema.array(schema.object({
  id: text, name: schema.uuid(), type: schema.literal('Microsoft.Authorization/roleAssignments'),
  properties: schema.object({
    principalId: schema.uuid(), principalType: schema.literal('ServicePrincipal'), roleDefinitionId: text, scope: text,
    condition: schema.null().optional(), conditionVersion: schema.null().optional(),
    createdOn: text.optional(), updatedOn: text.optional(), createdBy: text.nullable().optional(),
    updatedBy: text.nullable().optional(), delegatedManagedIdentityResourceId: schema.null().optional(), description: text.nullable().optional(),
  }).strict(),
}).strict()).max(1000) }).strict();

export interface FoundryReadback {
  readonly agent: unknown;
  readonly agentVersion: unknown;
  readonly deployment: unknown;
  readonly toolbox?: unknown;
  readonly connection?: unknown;
  readonly policy?: unknown;
  readonly instanceRoleAssignments?: unknown;
}

function parseMetadata<Validator extends schema.ZodType>(validator: Validator, input: unknown): schema.infer<Validator> {
  const parsed = validator.safeParse(input);
  if (!parsed.success) throw new GatewayError('CONFIGURATION_UNVERIFIED');
  return parsed.data;
}

function canonicalValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalValue);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).sort(([left], [right]) => left.localeCompare(right))
      .map(([name, nested]) => [name, canonicalValue(nested)]));
  }
  return value;
}

export function verifyFoundryReadback(config: Readonly<OperatorConfig>, route: FoundryRoute, raw: FoundryReadback): Readonly<{ fingerprint: string }> {
  const pin = agentForRoute(config, route);
  const actualAgent = parseMetadata(agent, raw.agent);
  const actualVersion = parseMetadata(version, raw.agentVersion);
  const actualDeployment = parseMetadata(deployment, raw.deployment);
  const reviewed: unknown[] = [actualAgent, actualVersion, actualDeployment];
  if (actualAgent.name !== pin.name || actualVersion.name !== pin.name || actualVersion.version !== pin.version
    || actualDeployment.id !== `${config.accountResourceId}/deployments/${config.model.deployment}`
    || actualDeployment.name !== config.model.deployment || actualDeployment.type !== 'Microsoft.CognitiveServices/accounts/deployments') {
    throw new GatewayError('CONFIGURATION_UNVERIFIED');
  }
  if (route === 'foundry-direct') parseMetadata(directDefinition, actualVersion.definition);
  if (route === 'foundry-toolbox') {
    if (!config.toolbox) throw new GatewayError('CONFIGURATION_UNVERIFIED');
    const definition = parseMetadata(toolboxDefinition, actualVersion.definition);
    const tool = definition.tools[0];
    const actualToolbox = parseMetadata(toolbox, raw.toolbox);
    const actualConnection = parseMetadata(connection, raw.connection);
    const principal = actualAgent.instance_identity?.principal_id;
    const actualAssignments = parseMetadata(assignments, raw.instanceRoleAssignments);
    reviewed.push(actualToolbox, actualConnection, actualAssignments);
    if (tool.server_url !== toolboxEndpoint(config) || tool.server_label !== config.toolbox.serverLabel
      || tool.project_connection_id !== config.toolbox.connectionName
      || (tool.allowed_tools && (Array.isArray(tool.allowed_tools) ? tool.allowed_tools[0] : tool.allowed_tools.tool_names[0]) !== config.toolbox.toolName)
      || actualToolbox.name !== config.toolbox.name || actualToolbox.version !== config.toolbox.version
      || (actualToolbox.tools[0].name !== undefined && actualToolbox.tools[0].name !== config.toolbox.toolName)
      || actualConnection.id !== `${config.projectResourceId}/connections/${config.toolbox.connectionName}`
      || actualConnection.name !== config.toolbox.connectionName || actualConnection.type !== 'Microsoft.CognitiveServices/accounts/projects/connections'
      || actualConnection.properties.target !== toolboxEndpoint(config) || !principal
      || !actualAssignments.value.some(assignment => assignment.properties.principalId === principal
        && assignment.properties.roleDefinitionId === FOUNDRY_USER_ROLE_ID && assignment.properties.scope === config.projectResourceId)) {
      throw new GatewayError('CONFIGURATION_UNVERIFIED');
    }
  }
  if (route === 'harness-web') {
    if (!config.harness) throw new GatewayError('CONFIGURATION_UNVERIFIED');
    const definition = parseMetadata(readerDefinition, actualVersion.definition);
    const configs = definition.tools[0].configs;
    const actualPolicy = parseMetadata(policy, raw.policy);
    reviewed.push(actualPolicy);
    const hosts = actualPolicy.properties.egressPolicy.rules.map(rule => rule.match.host).sort();
    const selector = actualAgent.agent_endpoint?.version_selector.version_selection_rules[0];
    if (definition.rai_config.rai_policy_name !== config.harness.raiPolicyId
      || !configs.some(capability => capability.name === 'web' && capability.enabled)
      || configs.some(capability => capability.name !== 'web' && capability.enabled)
      || new Set(configs.map(capability => capability.name)).size !== configs.length
      || actualAgent.versions.latest.version !== pin.version || actualAgent.versions.latest.name !== pin.name
      || !selector || selector.agent_version !== pin.version
      || actualPolicy.id !== config.harness.raiPolicyId || actualPolicy.name !== 'wgw-public-docs'
      || actualPolicy.type !== 'Microsoft.CognitiveServices/accounts/raiPolicies'
      || JSON.stringify(hosts) !== JSON.stringify([...APPROVED_HOSTS].sort())) {
      throw new GatewayError('CONFIGURATION_UNVERIFIED');
    }
    parseMetadata(readerDefinition, actualAgent.versions.latest.definition);
    if (JSON.stringify(canonicalValue(actualAgent.versions.latest.definition)) !== JSON.stringify(canonicalValue(actualVersion.definition))) {
      throw new GatewayError('CONFIGURATION_UNVERIFIED');
    }
  }
  return freezeSnapshot({ fingerprint: createHash('sha256').update(JSON.stringify(canonicalValue(reviewed))).digest('hex') });
}