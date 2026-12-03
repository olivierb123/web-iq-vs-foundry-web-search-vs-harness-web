import { constants } from 'node:fs';
import { open, realpath } from 'node:fs/promises';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z as schema } from 'zod';
import { GatewayReferenceSchema, RequestInputSchema } from '@app/shared';
import { GatewayError } from './errors.ts';

export const MAX_AUTHORITY_TTL_MS = 15 * 60 * 1000;
export const MAX_CONFIG_BYTES = 32 * 1024;
export const MAX_SELECTED_SOURCES = 5;
export const APPROVED_SUBSCRIPTION = 'b7fdcea6-b30a-43fc-b3a1-7f2e30b31e7e';
export const APPROVED_TENANT = 'f81ccca0-e708-41b0-9ad9-577672515a1a';
export const APPROVED_CALLER = 'ae08b288-5970-45e1-819c-1f49ae80724d';
export const APPROVED_ACCOUNT_ID = `/subscriptions/${APPROVED_SUBSCRIPTION}/resourceGroups/rg-web-grounding-workbench-20261201/providers/Microsoft.CognitiveServices/accounts/cog-webgrounding-20261201`;
export const APPROVED_PROJECT_ID = `${APPROVED_ACCOUNT_ID}/projects/web-grounding-workbench`;
export const APPROVED_PROJECT_ENDPOINT = 'https://cog-webgrounding-20261201.services.ai.azure.com/api/projects/web-grounding-workbench';
export const APPROVED_RAI_ID = `${APPROVED_ACCOUNT_ID}/raiPolicies/wgw-public-docs`;
export const APPROVED_WEBIQ_ID = `/subscriptions/${APPROVED_SUBSCRIPTION}/resourceGroups/rg-web-grounding-workbench-20261201/providers/Microsoft.WebIQ/accounts/webiq-webgrounding-20261201`;
export const APPROVED_HOSTS = Object.freeze(['learn.microsoft.com', 'github.com', 'raw.githubusercontent.com']);
export const FOUNDRY_USER_ROLE_ID = `/subscriptions/${APPROVED_SUBSCRIPTION}/providers/Microsoft.Authorization/roleDefinitions/53ca6127-db72-4b80-b1b0-d745d6d5456d`;

const versionSchema = schema.string().regex(/^[1-9]\d{0,8}$/);
const agentPin = <Name extends string>(name: Name) => schema.object({
  name: schema.literal(name), version: versionSchema,
}).strict();
const operatorConfigSchema = schema.object({
  schemaVersion: schema.literal(1), revision: GatewayReferenceSchema,
  operatorExecutionEnabled: schema.boolean().default(false),
  manualTestingEnabled: schema.boolean().default(false),
  combinedSearchRoute: schema.enum(['foundry-direct', 'foundry-toolbox']).default('foundry-direct'),
  subscriptionId: schema.literal(APPROVED_SUBSCRIPTION), tenantId: schema.literal(APPROVED_TENANT),
  callerObjectId: schema.literal(APPROVED_CALLER), region: schema.literal('westus3'),
  accountResourceId: schema.literal(APPROVED_ACCOUNT_ID), projectResourceId: schema.literal(APPROVED_PROJECT_ID),
  projectEndpoint: schema.literal(APPROVED_PROJECT_ENDPOINT),
  model: schema.object({
    deployment: schema.literal('wgw-gpt-5-mini'), name: schema.literal('gpt-5-mini'),
    version: schema.literal('2025-08-07'), format: schema.literal('OpenAI'),
    sku: schema.literal('GlobalStandard'), capacity: schema.literal(100),
  }).strict(),
  agents: schema.object({
    direct: agentPin('wgw-direct-search'), toolbox: agentPin('wgw-toolbox-search').optional(), reader: agentPin('wgw-harness-reader').optional(),
  }).strict(),
  toolbox: schema.object({
    name: schema.literal('wgw-web-search'), version: versionSchema,
    connectionName: schema.literal('wgw-web-search-toolbox'), audience: schema.literal('https://ai.azure.com'),
    authentication: schema.literal('UserEntraToken'), serverLabel: schema.literal('toolbox'),
    toolName: schema.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/),
  }).strict().optional(),
  harness: schema.object({
    type: schema.literal('microsoft_copilot_preview'), raiPolicyId: schema.literal(APPROVED_RAI_ID),
  }).strict().optional(),
  nativeFetchMode: schema.literal('managed-egress-demo').optional(),
  webIq: schema.object({ resourceId: schema.literal(APPROVED_WEBIQ_ID), termsReviewed: schema.literal(true),
    resourceBindingConfirmed: schema.literal(true) }).strict().optional(),
  completedResponse: schema.object({
    responseId: schema.string().regex(/^resp_[A-Za-z0-9_-]{1,240}$/),
    conversationId: schema.string().regex(/^conv_[A-Za-z0-9_-]{1,200}$/),
    request: RequestInputSchema.refine(request => request.routeId === 'foundry-direct' && request.sourceMode === 'none'
      && request.selectedUrls.length === 0 && request.returnedUrls.length === 0 && !request.sourceSetRef),
  }).strict().optional(),
  reviewTtlMs: schema.number().int().min(1).max(MAX_AUTHORITY_TTL_MS).default(5 * 60 * 1000),
  candidateTtlMs: schema.number().int().min(1).max(MAX_AUTHORITY_TTL_MS).default(2 * 60 * 1000),
}).strict().refine(config => config.candidateTtlMs <= config.reviewTtlMs
  && Boolean(config.agents.toolbox) === Boolean(config.toolbox)
  && Boolean(config.agents.reader) === Boolean(config.harness)
  && (config.nativeFetchMode === undefined || Boolean(config.agents.reader))
  && (config.combinedSearchRoute !== 'foundry-toolbox' || Boolean(config.toolbox)));

export type OperatorConfig = schema.infer<typeof operatorConfigSchema>;
export type FoundryRoute = 'foundry-direct' | 'foundry-toolbox' | 'harness-web';

export function freezeSnapshot<Value>(value: Value): Value {
  if (value !== null && typeof value === 'object') {
    for (const nested of Object.values(value)) freezeSnapshot(nested);
    Object.freeze(value);
  }
  return value;
}

export function parseOperatorConfig(input: unknown): Readonly<OperatorConfig> {
  const parsed = operatorConfigSchema.safeParse(input);
  if (!parsed.success) throw new GatewayError('VALIDATION_ERROR');
  return freezeSnapshot(parsed.data);
}

export async function loadOperatorConfig(path: string): Promise<Readonly<OperatorConfig>> {
  const root = fileURLToPath(new URL('../operator/', import.meta.url));
  const within = (value: string) => {
    const local = relative(root, value);
    return local !== '' && !isAbsolute(local) && local !== '..' && !local.startsWith(`..${sep}`) && extname(value) === '.json';
  };
  if (!path || path.length > 4096 || path.includes('\0') || !within(resolve(path))) throw new GatewayError('VALIDATION_ERROR');
  try {
    const canonical = await realpath(resolve(path));
    if (!within(canonical)) throw new GatewayError('VALIDATION_ERROR');
    const handle = await open(canonical, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.size > MAX_CONFIG_BYTES) throw new GatewayError('VALIDATION_ERROR');
      const buffer = Buffer.alloc(MAX_CONFIG_BYTES + 1);
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
      if (bytesRead > MAX_CONFIG_BYTES) throw new GatewayError('VALIDATION_ERROR');
      const input: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, bytesRead)));
      return parseOperatorConfig(input);
    } finally { await handle.close(); }
  } catch { throw new GatewayError('VALIDATION_ERROR'); }
}

export function toolboxEndpoint(config: Readonly<OperatorConfig>): string {
  if (!config.toolbox) throw new GatewayError('CONFIGURATION_UNVERIFIED');
  return `${config.projectEndpoint}/toolboxes/${config.toolbox.name}/versions/${config.toolbox.version}/mcp?api-version=v1`;
}

export function agentForRoute(config: Readonly<OperatorConfig>, route: FoundryRoute): NonNullable<OperatorConfig['agents'][keyof OperatorConfig['agents']]> {
  const pin = route === 'foundry-direct' ? config.agents.direct : route === 'foundry-toolbox' ? config.agents.toolbox : config.agents.reader;
  if (!pin) throw new GatewayError('CONFIGURATION_UNVERIFIED');
  return pin;
}