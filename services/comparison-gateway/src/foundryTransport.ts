import type { AIProjectClient } from '@azure/ai-projects';
import { AzureCliCredential } from '@azure/identity';
import { z as schema } from 'zod';
import type { NormalizedRequestInput } from '@app/shared';
import { GatewayError } from './errors.ts';
import { agentForRoute, parseOperatorConfig } from './operatorConfig.ts';
import type { FoundryRoute, OperatorConfig } from './operatorConfig.ts';
import { verifyFoundryReadback } from './foundryReview.ts';
import type { FoundryReadback } from './foundryReview.ts';
import { assertPublicDestinations } from './publicEgress.ts';
import type { PublicLookup } from './publicEgress.ts';

export const MAX_PROVIDER_BYTES = 1024 * 1024;
const AI_SCOPE = 'https://ai.azure.com/.default';
const ARM_SCOPE = 'https://management.azure.com/.default';
type SelectedCredential = ConstructorParameters<typeof AIProjectClient>[1];

export interface FoundryTransportOptions {
  readonly fetch?: typeof globalThis.fetch;
  readonly credentialFactory?: () => SelectedCredential;
  readonly now?: () => number;
  readonly lookup?: PublicLookup;
}

const tokenClaims = schema.object({
  tid: schema.string(), oid: schema.string(), aud: schema.string(), iss: schema.string(),
  exp: schema.number().int(), nbf: schema.number().int(), scp: schema.string().min(1),
  idtyp: schema.literal('user').optional(),
});

function verifiedToken(token: Awaited<ReturnType<SelectedCredential['getToken']>>, config: Readonly<OperatorConfig>, scope: string, now: number): string {
  if (!token || token.expiresOnTimestamp <= now || token.token.length > 32 * 1024
    || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token.token)) throw new GatewayError('CONFIGURATION_UNVERIFIED');
  let claims: unknown;
  try { claims = JSON.parse(Buffer.from(token.token.split('.')[1], 'base64url').toString('utf8')); }
  catch { throw new GatewayError('CONFIGURATION_UNVERIFIED'); }
  const parsed = tokenClaims.safeParse(claims);
  const audiences = scope === AI_SCOPE ? ['https://ai.azure.com', 'https://ai.azure.com/']
    : ['https://management.azure.com', 'https://management.azure.com/', 'https://management.core.windows.net/'];
  if (!parsed.success || parsed.data.tid !== config.tenantId || parsed.data.oid !== config.callerObjectId
    || !audiences.includes(parsed.data.aud) || parsed.data.exp * 1000 <= now || parsed.data.nbf * 1000 > now
    || ![`https://sts.windows.net/${config.tenantId}/`, `https://login.microsoftonline.com/${config.tenantId}/v2.0`].includes(parsed.data.iss)) {
    throw new GatewayError('CONFIGURATION_UNVERIFIED');
  }
  return token.token;
}

async function boundedResponse(response: Response): Promise<Response> {
  if (!response.ok && /^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '')
    && Number(response.headers.get('content-length')) <= MAX_PROVIDER_BYTES) {
    const status = response.status;
    const buffered = await boundedResponse(new Response(response.body, { status: 200, headers: response.headers }));
    const payload: unknown = await buffered.json().catch(() => null);
    const error = schema.object({ error: schema.object({ code: schema.unknown().optional(), param: schema.unknown().optional() }) }).safeParse(payload);
    const identifier = (value: unknown) => typeof value === 'string' && /^[A-Za-z_][A-Za-z0-9_.-]{0,127}$/.test(value) ? value : null;
    process.stderr.write(`${JSON.stringify({ kind: 'foundry_http_rejected', status,
      providerCode: error.success ? identifier(error.data.error.code) : null,
      parameter: error.success ? identifier(error.data.error.param) : null,
      requestId: identifier(response.headers.get('apim-request-id') ?? response.headers.get('x-request-id')) })}\n`);
    throw new GatewayError('GATEWAY_UNAVAILABLE');
  }
  if (!response.ok || response.redirected || !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '')
    || Number(response.headers.get('content-length')) > MAX_PROVIDER_BYTES) {
    await response.body?.cancel();
    throw new GatewayError('GATEWAY_UNAVAILABLE');
  }
  const reader = response.body?.getReader();
  if (!reader) throw new GatewayError('GATEWAY_UNAVAILABLE');
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_PROVIDER_BYTES) throw new GatewayError('GATEWAY_UNAVAILABLE');
      chunks.push(value);
    }
  } finally { await reader.cancel(); reader.releaseLock(); }
  return new Response(Buffer.concat(chunks, size), { status: response.status, headers: response.headers });
}

export class FoundryTransport {
  readonly #config: Readonly<OperatorConfig>;
  readonly #fetch: typeof globalThis.fetch;
  readonly #credentialFactory: () => SelectedCredential;
  readonly #clock: () => number;
  readonly #lookup: PublicLookup | undefined;
  #selectedCredential?: SelectedCredential;

  constructor(config: Readonly<OperatorConfig>, options: FoundryTransportOptions = {}) {
    this.#config = parseOperatorConfig(config);
    this.#fetch = options.fetch ?? globalThis.fetch;
    this.#clock = options.now ?? Date.now;
    this.#lookup = options.lookup;
    this.#credentialFactory = options.credentialFactory ?? (() => new AzureCliCredential({
      subscription: this.#config.subscriptionId, processTimeoutInMs: 10_000,
    }));
  }

  #credential(): SelectedCredential {
    return this.#selectedCredential ??= this.#credentialFactory();
  }

  async #token(scope: string): Promise<string> {
    return verifiedToken(await this.#credential().getToken(scope, { enableCae: false }), this.#config, scope, this.#clock());
  }

  #metadataUrls(route: FoundryRoute, principal?: string): Set<string> {
    const config = this.#config;
    const pin = agentForRoute(config, route);
    const urls = new Set([
      `${config.projectEndpoint}/agents/${pin.name}?api-version=v1`,
      `${config.projectEndpoint}/agents/${pin.name}/versions/${pin.version}?api-version=v1`,
      `https://management.azure.com${config.accountResourceId}/deployments/${config.model.deployment}?api-version=2024-10-01`,
    ]);
    if (route === 'harness-web') {
      if (!config.harness) throw new GatewayError('CONFIGURATION_UNVERIFIED');
      urls.add(`https://management.azure.com${config.harness.raiPolicyId}?api-version=2026-05-15-preview`);
    }
    if (route === 'foundry-toolbox') {
      if (!config.toolbox) throw new GatewayError('CONFIGURATION_UNVERIFIED');
      urls.add(`${config.projectEndpoint}/toolboxes/${config.toolbox.name}/versions/${config.toolbox.version}?api-version=v1`);
      urls.add(`https://management.azure.com${config.projectResourceId}/connections/${config.toolbox.connectionName}?api-version=2025-06-01`);
      if (principal && schema.uuid().safeParse(principal).success) {
        const query = new URLSearchParams({ 'api-version': '2022-04-01', '$filter': `principalId eq '${principal}'` });
        urls.add(`https://management.azure.com${config.projectResourceId}/providers/Microsoft.Authorization/roleAssignments?${query}`);
      }
    }
    return urls;
  }

  async #get(url: string, allowed: ReadonlySet<string>): Promise<unknown> {
    if (!allowed.has(url)) throw new GatewayError('CONFIGURATION_UNVERIFIED');
    const scope = new URL(url).hostname === 'management.azure.com' ? ARM_SCOPE : AI_SCOPE;
    const token = await this.#token(scope);
    const response = await boundedResponse(await this.#fetch(url, {
      method: 'GET', redirect: 'error', signal: AbortSignal.timeout(30_000),
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', 'foundry-features': 'MicrosoftCopilot=V1Preview' },
    }));
    try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await response.arrayBuffer())); }
    catch { throw new GatewayError('CONFIGURATION_UNVERIFIED'); }
  }

  async #postNative(route: FoundryRoute, path: '/conversations' | '/responses', body: unknown): Promise<unknown> {
    const token = await this.#token(AI_SCOPE);
    const config = this.#config;
    const prefix = route === 'harness-web'
      ? `${config.projectEndpoint}/agents/${agentForRoute(config, route).name}/endpoint/protocols/openai`
      : `${config.projectEndpoint}/openai/v1`;
    const suffix = route === 'harness-web' ? '?api-version=v1' : '';
    const response = await boundedResponse(await this.#fetch(`${prefix}${path}${suffix}`, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(60_000),
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', 'Content-Type': 'application/json',
        ...(route === 'harness-web' ? { 'foundry-features': 'MicrosoftCopilot=V1Preview' } : {}) },
      body: JSON.stringify(body),
    }));
    try {
      const payload: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await response.arrayBuffer()));
      if (path === '/responses') {
        const metadata = schema.object({ id: schema.string().regex(/^(?:resp|caresp)_[A-Za-z0-9_-]{1,240}$/),
          status: schema.enum(['completed', 'failed', 'incomplete', 'in_progress', 'queued', 'cancelled']) }).safeParse(payload);
        if (metadata.success) process.stderr.write(`${JSON.stringify({ kind: 'foundry_response_received', ...metadata.data })}\n`);
      }
      return payload;
    }
    catch { throw new GatewayError('PROVIDER_FAILURE'); }
  }

  async readback(route: FoundryRoute): Promise<FoundryReadback> {
    if (!['foundry-direct', 'foundry-toolbox', 'harness-web'].includes(route)) throw new GatewayError('CONFIGURATION_UNVERIFIED');
    const config = this.#config;
    const pin = agentForRoute(config, route);
    const allowed = this.#metadataUrls(route);
    const actualAgent = await this.#get(`${config.projectEndpoint}/agents/${pin.name}?api-version=v1`, allowed);
    const agentVersion = await this.#get(`${config.projectEndpoint}/agents/${pin.name}/versions/${pin.version}?api-version=v1`, allowed);
    const deployment = await this.#get(`https://management.azure.com${config.accountResourceId}/deployments/${config.model.deployment}?api-version=2024-10-01`, allowed);
    if (route === 'harness-web') {
      if (!config.harness) throw new GatewayError('CONFIGURATION_UNVERIFIED');
      return { agent: actualAgent, agentVersion, deployment,
        policy: await this.#get(`https://management.azure.com${config.harness.raiPolicyId}?api-version=2026-05-15-preview`, allowed) };
    }
    if (route === 'foundry-toolbox') {
      if (!config.toolbox) throw new GatewayError('CONFIGURATION_UNVERIFIED');
      const principal = schema.object({ instance_identity: schema.object({ principal_id: schema.uuid() }) }).safeParse(actualAgent);
      if (!principal.success) throw new GatewayError('CONFIGURATION_UNVERIFIED');
      const withRoles = this.#metadataUrls(route, principal.data.instance_identity.principal_id);
      const rolesUrl = [...withRoles].find(url => url.includes('/providers/Microsoft.Authorization/roleAssignments?'));
      if (!rolesUrl) throw new GatewayError('CONFIGURATION_UNVERIFIED');
      return {
        agent: actualAgent, agentVersion, deployment,
        toolbox: await this.#get(`${config.projectEndpoint}/toolboxes/${config.toolbox.name}/versions/${config.toolbox.version}?api-version=v1`, allowed),
        connection: await this.#get(`https://management.azure.com${config.projectResourceId}/connections/${config.toolbox.connectionName}?api-version=2025-06-01`, allowed),
        instanceRoleAssignments: await this.#get(rolesUrl, withRoles),
      };
    }
    return { agent: actualAgent, agentVersion, deployment };
  }

  async readWebIqResource(): Promise<unknown> {
    const config = this.#config.webIq;
    if (!config) throw new GatewayError('CONFIGURATION_UNVERIFIED');
    const url = `https://management.azure.com${config.resourceId}?api-version=2026-06-01-preview`;
    return this.#get(url, new Set([url]));
  }

  async readCompletedResponse(): Promise<unknown> {
    const config = this.#config;
    const registration = config.completedResponse;
    if (!registration) throw new GatewayError('GATEWAY_UNAVAILABLE');
    verifyFoundryReadback(config, 'foundry-direct', await this.readback('foundry-direct'));
    const prefix = `${config.projectEndpoint}/openai/v1`;
    const responseUrl = `${prefix}/responses/${registration.responseId}`;
    const itemsUrl = `${prefix}/conversations/${registration.conversationId}/items?order=asc&limit=100`;
    const allowed = new Set([responseUrl, itemsUrl]);
    const returned = await this.#get(responseUrl, allowed);
    const proof = schema.object({
      id: schema.literal(registration.responseId), conversation: schema.object({ id: schema.literal(registration.conversationId) }),
      agent_reference: schema.object({ type: schema.literal('agent_reference'), name: schema.literal(config.agents.direct.name),
        version: schema.literal(config.agents.direct.version) }),
    }).safeParse(returned);
    if (!proof.success) throw new GatewayError('CONFIGURATION_UNVERIFIED');
    const items = schema.object({ data: schema.array(schema.unknown()).max(100), has_more: schema.literal(false).optional() })
      .safeParse(await this.#get(itemsUrl, allowed));
    if (!items.success) throw new GatewayError('CONFIGURATION_UNVERIFIED');
    const users = items.data.data.filter(item => schema.object({ role: schema.literal('user') }).safeParse(item).success);
    const user = schema.object({ role: schema.literal('user'), content: schema.array(schema.object({
      type: schema.literal('input_text'), text: schema.string().max(128 * 1024),
    })).min(1) }).safeParse(users[0]);
    if (users.length !== 1 || !user.success || user.data.content.map(part => part.text).join('\n') !== registration.request.question) {
      throw new GatewayError('CONFIGURATION_UNVERIFIED');
    }
    return returned;
  }

  async invoke(route: FoundryRoute, request: Readonly<NormalizedRequestInput>, expectedFingerprint: string): Promise<unknown> {
    const actual = await this.readback(route);
    if (verifyFoundryReadback(this.#config, route, actual).fingerprint !== expectedFingerprint) throw new GatewayError('CONFIGURATION_UNVERIFIED');
    const config = this.#config;
    const pin = agentForRoute(config, route);
    if (route === 'harness-web') {
      if (config.nativeFetchMode !== 'managed-egress-demo') throw new GatewayError('GATEWAY_UNAVAILABLE');
      await assertPublicDestinations(request.routeId === 'search-then-fetch' ? request.selectedUrls : [request.url], this.#lookup);
    }
    const conversation = schema.object({ id: schema.string().regex(/^conv_[A-Za-z0-9_-]{1,200}$/) })
      .safeParse(await this.#postNative(route, '/conversations', {}));
    if (!conversation.success) throw new GatewayError('PROVIDER_FAILURE');
    const input = route === 'harness-web'
      ? JSON.stringify({ task: request.question, selectedPublicUrls: request.routeId === 'search-then-fetch' ? request.selectedUrls : [request.url],
        instruction: 'Read only these explicitly selected public URLs with native Web. Return a summary and URL citations. Do not search, select other sources, or follow unapproved redirects.' })
      : request.question;
    const body = { conversation: conversation.data.id, input };
    return this.#postNative(route, '/responses', route === 'harness-web' ? body
      : { ...body, tool_choice: 'required', agent_reference: { type: 'agent_reference', name: pin.name, version: pin.version } });
  }
}