import { z as schema } from 'zod';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { ExecutionRecordSchema } from '@app/shared';
import type { Citation, ExecutionRecord, NativeToolEvent, NormalizedRequestInput } from '@app/shared';
import { GatewayError } from './errors.ts';
import { agentForRoute, toolboxEndpoint } from './operatorConfig.ts';
import type { FoundryRoute, OperatorConfig } from './operatorConfig.ts';
import { MAX_PROVIDER_BYTES } from './foundryTransport.ts';
import { approvedReaderUrls, safeCitationUrl } from './publicEgress.ts';

const text = schema.string().max(128 * 1024);
const identifier = schema.string().min(1).max(256);
const agentReference = schema.object({ type: schema.literal('agent_reference'), name: identifier, version: identifier }).strict();
const itemBinding = { agent_reference: agentReference.optional(), response_id: identifier.optional() };
const annotation = schema.object({
  type: schema.literal('url_citation'), url: schema.string().max(8192), title: schema.string().max(2048).optional(),
  start_index: schema.number().int().nonnegative().optional(), end_index: schema.number().int().nonnegative().optional(),
}).strict();
const message = schema.object({
  type: schema.literal('message'), id: identifier, role: schema.literal('assistant'), status: schema.literal('completed'),
  ...itemBinding,
  phase: schema.enum(['commentary', 'final_answer']).nullable().optional(),
  content: schema.array(schema.object({ type: schema.literal('output_text'), text,
    annotations: schema.array(annotation).max(100), logprobs: schema.array(schema.never()).max(0).optional() }).strict()).min(1).max(50),
}).strict();
const searchCall = schema.object({
  type: schema.literal('web_search_call'), id: identifier, status: schema.literal('completed'),
  ...itemBinding,
  action: schema.discriminatedUnion('type', [
    schema.object({
      type: schema.literal('search'), query: text.optional(), queries: schema.array(text).max(50).optional(),
      sources: schema.array(schema.object({ type: schema.literal('url'), url: text }).strict()).max(100).optional(),
    }).strict(),
    schema.object({ type: schema.literal('open_page'), url: text }).strict(),
  ]),
}).strict();
const mcpCall = schema.object({
  type: schema.literal('mcp_call'), id: identifier, name: identifier, server_label: identifier,
  ...itemBinding,
  status: schema.literal('completed'), arguments: text, output: text,
  approval_request_id: schema.null().optional(), error: schema.null().optional(),
}).strict();
const mcpList = schema.object({
  type: schema.literal('mcp_list_tools'), id: identifier, server_label: identifier, error: schema.null().optional(),
  ...itemBinding,
  tools: schema.array(schema.object({
    name: identifier, input_schema: schema.record(schema.string(), schema.unknown()),
    description: text.nullable().optional(), annotations: schema.unknown().optional(),
  }).strict()).length(1),
}).strict();
const resultMeta = schema.object({
  annotations: schema.array(annotation).max(100).optional(),
  action: schema.object({ type: schema.literal('search'), query: text.optional(), queries: schema.array(text).max(50).optional() }).strict().optional(),
  response_id: identifier.optional(),
}).strict();
const mcpResult = schema.object({
  isError: schema.literal(false),
  _meta: schema.object({ tool_configuration: schema.object({ type: schema.literal('web_search'), name: identifier.optional() }).strict() }).strict(),
  content: schema.array(schema.object({
    type: schema.literal('resource'),
    resource: schema.object({ uri: schema.literal('about:web-search-answer'), mimeType: schema.literal('text/plain'), text, _meta: resultMeta.optional() }).strict(),
    annotations: schema.object({ audience: schema.array(schema.literal('assistant')).length(1) }).strict().optional(),
    _meta: resultMeta.optional(),
  }).strict()).min(1).max(50),
}).strict();
const rpcResult = schema.object({ jsonrpc: schema.literal('2.0'), id: schema.union([identifier, schema.number().int()]), result: mcpResult }).strict();
const mcpDocuments = schema.object({ documents: schema.array(schema.object({
  id: identifier, title: schema.literal('about:web-search-answer'), url: schema.literal('about:web-search-answer'),
  content: text, metadata: text.optional(), knowledgeSourceIndex: schema.number().int().nonnegative().optional(),
}).strict()).length(1) }).strict();
const tokenCount = schema.number().int().nonnegative().nullable().optional();
const usage = schema.object({
  input_tokens: tokenCount, output_tokens: tokenCount, total_tokens: tokenCount,
  input_tokens_details: schema.object({ cached_tokens: tokenCount, cache_write_tokens: tokenCount }).strict().optional(),
  output_tokens_details: schema.object({ reasoning_tokens: tokenCount }).strict().optional(),
}).strict();
const contentFilter = schema.object({
  blocked: schema.literal(false), source_type: identifier,
  tool_call_id: identifier.optional(),
  content_filter_results: schema.record(identifier, schema.object({
    filtered: schema.literal(false).optional(), blocked: schema.literal(false).optional(),
  }).passthrough()),
  content_filter_raw: schema.array(schema.never()).max(0),
  content_filter_offsets: schema.object({ start_offset: tokenCount, end_offset: tokenCount, check_offset: tokenCount }).strict(),
}).strict();
const response = schema.object({
  id: identifier, object: schema.literal('response').optional(), status: schema.literal('completed'),
  output: schema.array(schema.unknown()).min(1).max(200), usage: usage.nullable().optional(),
  created_at: schema.number().nonnegative().optional(), completed_at: schema.number().nonnegative().nullable().optional(),
  error: schema.null().optional(), incomplete_details: schema.null().optional(),
  output_text: text.optional(), model: text.optional(), metadata: schema.record(schema.string(), text).nullable().optional(),
  conversation: schema.object({ id: identifier }).strict().nullable().optional(), _request_id: identifier.nullable().optional(),
  tools: schema.array(schema.unknown()).max(1).optional(), instructions: text.nullable().optional(),
  parallel_tool_calls: schema.boolean().optional(), tool_choice: schema.enum(['auto', 'required']).optional(),
  previous_response_id: schema.null().optional(), store: schema.boolean().optional(),
  max_output_tokens: tokenCount, max_tool_calls: tokenCount, temperature: schema.number().optional(), top_p: schema.number().optional(),
  top_logprobs: tokenCount, prompt_cache_retention: schema.literal('in_memory').nullable().optional(),
  agent_reference: agentReference.optional(), content_filters: schema.array(contentFilter).max(100).optional(),
  truncation: schema.enum(['auto', 'disabled']).optional(), user: schema.null().optional(),
  background: schema.boolean().optional(), service_tier: text.nullable().optional(),
  reasoning: schema.object({ effort: text.nullable().optional(), summary: text.nullable().optional(),
    context: text.nullable().optional(), mode: text.nullable().optional() }).strict().nullable().optional(),
  text: schema.object({ format: schema.object({ type: schema.literal('text') }).strict(), verbosity: text.optional() }).strict().optional(),
}).strict();

function parseEvidence<Validator extends schema.ZodType>(validator: Validator, input: unknown): schema.infer<Validator> {
  const parsed = validator.safeParse(input);
  if (!parsed.success) {
    const field = (value: PropertyKey) => typeof value === 'number' ? value : typeof value === 'string' && /^[A-Za-z_][A-Za-z0-9_]{0,79}$/.test(value) ? value : 'field';
    process.stderr.write(`${JSON.stringify({ kind: 'foundry_evidence_rejected', issues: parsed.error.issues.slice(0, 20).map(issue => ({
      code: issue.code, path: issue.path.map(field).join('.'),
      ...('keys' in issue ? { keys: issue.keys.slice(0, 20).map(field) } : {}),
    })) })}\n`);
    throw new GatewayError('PROVIDER_FAILURE');
  }
  return parsed.data;
}

function boundedJson(input: string): unknown {
  try { return JSON.parse(input); }
  catch { throw new GatewayError('PROVIDER_FAILURE'); }
}

interface MarkdownNode {
  type: string;
  url?: string;
  identifier?: string;
  value?: string;
  children?: MarkdownNode[];
}

function markdownCitations(input: string): schema.infer<typeof annotation>[] {
  const tree = fromMarkdown(input);
  const definitions = new Map<string, string>();
  const citations: schema.infer<typeof annotation>[] = [];
  const visit = (node: MarkdownNode, callback: (node: MarkdownNode) => void): void => {
    callback(node);
    for (const child of node.children ?? []) visit(child, callback);
  };
  const label = (node: MarkdownNode): string => node.value ?? node.children?.map(label).join('') ?? '';
  visit(tree, node => {
    if (node.type === 'definition' && node.identifier && node.url) definitions.set(node.identifier, node.url);
  });
  visit(tree, node => {
    const url = node.type === 'link' ? node.url : node.type === 'linkReference' && node.identifier ? definitions.get(node.identifier) : undefined;
    if (url) citations.push({ type: 'url_citation', url, title: label(node) });
  });
  return citations;
}

function reportedDate(seconds: number | null | undefined): string | null {
  if (seconds === undefined || seconds === null) return null;
  const milliseconds = seconds * 1000;
  if (!Number.isSafeInteger(milliseconds) || milliseconds > 8_640_000_000_000_000) throw new GatewayError('PROVIDER_FAILURE');
  return new Date(milliseconds).toISOString();
}

function rejectFilteredResponse(input: unknown): void {
  const filters = schema.object({
    incomplete_details: schema.object({ reason: schema.string().max(128).optional() }).passthrough().nullable().optional(),
    content_filters: schema.array(schema.object({ blocked: schema.boolean().optional(),
      content_filter_results: schema.record(identifier, schema.object({ filtered: schema.boolean().optional(),
        blocked: schema.boolean().optional() }).passthrough()).optional(),
    }).passthrough()).max(100).optional(),
  }).passthrough().safeParse(input);
  if (filters.success && (filters.data.incomplete_details?.reason === 'content_filter'
    || filters.data.content_filters?.some(filter => filter.blocked
      || Object.values(filter.content_filter_results ?? {}).some(category => category.filtered || category.blocked)))) {
    throw new GatewayError('CONTENT_FILTERED');
  }
}

export function normalizeNativeWebResponse(input: unknown, config: Readonly<OperatorConfig>, request: Readonly<NormalizedRequestInput>): ExecutionRecord {
  if (config.nativeFetchMode !== 'managed-egress-demo') throw new GatewayError('GATEWAY_UNAVAILABLE');
  let bytes: number;
  try { bytes = Buffer.byteLength(JSON.stringify(input)); }
  catch { throw new GatewayError('PROVIDER_FAILURE'); }
  if (bytes > MAX_PROVIDER_BYTES) throw new GatewayError('PROVIDER_FAILURE');
  rejectFilteredResponse(input);
  const actual = parseEvidence(response.extend({ response_id: identifier.optional(), agent_session_id: identifier.optional() }), input);
  const pin = agentForRoute(config, 'harness-web');
  if (!actual.agent_reference || actual.agent_reference.name !== pin.name || actual.agent_reference.version !== pin.version) {
    throw new GatewayError('PROVIDER_FAILURE');
  }
  const requestedUrls = approvedReaderUrls(request.routeId === 'search-then-fetch' ? request.selectedUrls : [request.url]);
  const calls = new Map<string, { id: string; url: string }>();
  const outputs = new Set<string>();
  const identifiers = new Set<string>();
  const messages: { position: number; text: string }[] = [];
  let lastOutput = -1;
  for (const [position, item] of actual.output.entries()) {
    const header = parseEvidence(schema.object({ type: identifier, id: identifier, ...itemBinding }).passthrough(), item);
    if (identifiers.has(header.id)) throw new GatewayError('PROVIDER_FAILURE');
    identifiers.add(header.id);
    if (!header.agent_reference || header.agent_reference.name !== pin.name || header.agent_reference.version !== pin.version
      || (header.response_id && header.response_id !== actual.id && header.response_id !== actual.response_id)) {
      throw new GatewayError('PROVIDER_FAILURE');
    }
    if (header.type === 'reasoning') continue;
    if (header.type === 'message') {
      const returned = parseEvidence(message, item);
      if (returned.phase !== 'commentary') messages.push({ position, text: returned.content.map(part => part.text).join('\n') });
    } else if (header.type === 'function_call') {
      const returned = parseEvidence(schema.object({ type: schema.literal('function_call'), id: identifier, call_id: identifier,
        name: schema.literal('web_fetch'), arguments: text, status: schema.literal('completed'), ...itemBinding }).strict(), item);
      const args = parseEvidence(schema.object({ url: text,
        max_length: schema.number().int().positive().max(MAX_PROVIDER_BYTES).optional(),
        start_index: schema.number().int().nonnegative().max(MAX_PROVIDER_BYTES).optional(),
      }).strict(), boundedJson(returned.arguments));
      const url = approvedReaderUrls([args.url])[0];
      if (!requestedUrls.includes(url) || calls.has(returned.call_id)) throw new GatewayError('PROVIDER_FAILURE');
      calls.set(returned.call_id, { id: returned.id, url });
    } else if (header.type === 'function_call_output') {
      const returned = parseEvidence(schema.object({ type: schema.literal('function_call_output'), id: identifier, call_id: identifier,
        output: text, status: schema.literal('completed'), ...itemBinding }).strict(), item);
      if (!calls.has(returned.call_id) || outputs.has(returned.call_id) || !returned.output.trim()
        || /^\s*(?:error\b|failed\b|unable\b|forbidden\b|access denied\b)/i.test(returned.output)) throw new GatewayError('PROVIDER_FAILURE');
      outputs.add(returned.call_id);
      lastOutput = position;
    } else throw new GatewayError('PROVIDER_FAILURE');
  }
  const fetchedUrls = new Set([...calls.values()].map(call => call.url));
  const finalMessage = messages.filter(item => item.position > lastOutput).at(-1);
  if (!calls.size || outputs.size !== calls.size || requestedUrls.some(url => !fetchedUrls.has(url)) || !finalMessage?.text.trim()) {
    throw new GatewayError('PROVIDER_FAILURE');
  }
  return ExecutionRecordSchema.parse({
    kind: 'actual-provider-evidence', id: actual.id, routeId: request.routeId, stage: 'fetch', status: 'completed',
    text: finalMessage.text, observedEngine: null, sourceDate: null,
    startedAt: reportedDate(actual.created_at), completedAt: reportedDate(actual.completed_at),
    usage: actual.usage ? { inputTokens: actual.usage.input_tokens ?? null, outputTokens: actual.usage.output_tokens ?? null } : null,
    citations: [...fetchedUrls].map((url, index) => ({ id: `citation_${index + 1}`, title: '', url, sourceDate: null, origin: 'returned-provider-evidence' })),
    events: [...calls.values()].map(call => ({ id: call.id, name: 'web_fetch', status: 'completed', reportedAt: null })),
  });
}

export function normalizeFoundryResponse(route: FoundryRoute, input: unknown, config: Readonly<OperatorConfig>, request?: Readonly<NormalizedRequestInput>): ExecutionRecord {
  if (route === 'harness-web') {
    if (!request) throw new GatewayError('GATEWAY_UNAVAILABLE');
    return normalizeNativeWebResponse(input, config, request);
  }
  let bytes: number;
  try { bytes = Buffer.byteLength(JSON.stringify(input)); }
  catch { throw new GatewayError('PROVIDER_FAILURE'); }
  if (bytes > MAX_PROVIDER_BYTES) throw new GatewayError('PROVIDER_FAILURE');
  rejectFilteredResponse(input);
  const actual = parseEvidence(response, input);
  const pin = agentForRoute(config, route);
  const matchesAgent = (reference: schema.infer<typeof agentReference> | undefined) => !reference
    || (reference.name === pin.name && reference.version === pin.version);
  if (!matchesAgent(actual.agent_reference)) throw new GatewayError('PROVIDER_FAILURE');
  const citations = new Map<string, Citation>();
  const toolCitations = new Set<string>();
  const events: NativeToolEvent[] = [];
  const texts: string[] = [];
  let calls = 0;
  const addCitation = (returned: schema.infer<typeof annotation>, fromTool = false) => {
    const url = safeCitationUrl(returned.url);
    if (fromTool) toolCitations.add(url);
    if (!citations.has(url)) citations.set(url, { id: `citation_${citations.size + 1}`, title: returned.title ?? '', url,
      sourceDate: null, origin: 'returned-provider-evidence' });
  };
  if (actual.tools) {
    for (const tool of actual.tools) {
      if (route === 'foundry-direct') parseEvidence(schema.object({
        type: schema.literal('web_search'), return_token_budget: schema.union([schema.literal('default'), tokenCount]),
        search_content_types: schema.tuple([schema.literal('text')]).optional(),
        user_location: schema.object({
          type: schema.literal('approximate'), country: text.nullable().optional(), city: text.nullable().optional(),
          region: text.nullable().optional(), timezone: text.nullable().optional(),
        }).strict().nullable().optional(),
        search_context_size: schema.enum(['low', 'medium', 'high']).optional(),
      }).strict(), tool);
      else {
        const echoed = parseEvidence(schema.object({
          type: schema.literal('mcp'), server_label: identifier, server_url: text, require_approval: schema.literal('never'),
          project_connection_id: identifier, allowed_tools: schema.union([
            schema.array(identifier).length(1), schema.object({ tool_names: schema.array(identifier).length(1), read_only: schema.null().optional() }).strict(),
          ]).optional(),
        }).strict(), tool);
        if (!config.toolbox || echoed.server_label !== config.toolbox.serverLabel || echoed.server_url !== toolboxEndpoint(config)
          || echoed.project_connection_id !== config.toolbox.connectionName
          || (echoed.allowed_tools && (Array.isArray(echoed.allowed_tools) ? echoed.allowed_tools[0]
            : echoed.allowed_tools.tool_names[0]) !== config.toolbox.toolName)) throw new GatewayError('PROVIDER_FAILURE');
      }
    }
  }
  const identifiers = new Set<string>();
  for (const item of actual.output) {
    const header = parseEvidence(schema.object({ type: identifier, id: identifier, ...itemBinding }).passthrough(), item);
    if (!matchesAgent(header.agent_reference) || (header.response_id && header.response_id !== actual.id)) throw new GatewayError('PROVIDER_FAILURE');
    if (identifiers.has(header.id)) throw new GatewayError('PROVIDER_FAILURE');
    identifiers.add(header.id);
    if (header.type === 'reasoning') continue;
    if (header.type === 'message') {
      const returned = parseEvidence(message, item);
      if (returned.phase === 'commentary') continue;
      for (const part of returned.content) {
        texts.push(part.text);
        for (const citation of part.annotations) addCitation(citation);
      }
    } else if (route === 'foundry-direct' && header.type === 'web_search_call') {
      const returned = parseEvidence(searchCall, item);
      if (returned.action.type === 'open_page') safeCitationUrl(returned.action.url);
      else for (const source of returned.action.sources ?? []) safeCitationUrl(source.url);
      calls += 1;
      events.push({ id: returned.id, name: 'web_search', status: 'completed', reportedAt: null });
    } else if (route === 'foundry-toolbox' && header.type === 'mcp_list_tools') {
      const returned = parseEvidence(mcpList, item);
      if (!config.toolbox || returned.server_label !== config.toolbox.serverLabel || returned.tools[0].name !== config.toolbox.toolName) throw new GatewayError('PROVIDER_FAILURE');
      events.push({ id: returned.id, name: 'mcp_list_tools', status: 'completed', reportedAt: null });
    } else if (route === 'foundry-toolbox' && header.type === 'mcp_call') {
      const returned = parseEvidence(mcpCall, item);
      if (!config.toolbox || returned.server_label !== config.toolbox.serverLabel || returned.name !== config.toolbox.toolName) throw new GatewayError('PROVIDER_FAILURE');
      parseEvidence(schema.record(schema.string(), schema.unknown()), boundedJson(returned.arguments));
      const payload = boundedJson(returned.output);
      let returnedCitationCount = 0;
      const addToolCitation = (citation: schema.infer<typeof annotation>) => {
        addCitation(citation, true);
        returnedCitationCount += 1;
      };
      const documents = mcpDocuments.safeParse(payload);
      if (documents.success) {
        for (const document of documents.data.documents) {
          for (const citation of markdownCitations(document.content)) addToolCitation(citation);
        }
      } else {
        const rpc = rpcResult.safeParse(payload);
        const result = rpc.success ? rpc.data.result : parseEvidence(mcpResult, payload);
        if (result._meta.tool_configuration.name !== undefined && result._meta.tool_configuration.name !== config.toolbox.toolName) throw new GatewayError('PROVIDER_FAILURE');
        for (const content of result.content) {
          for (const citation of [...(content._meta?.annotations ?? []), ...(content.resource._meta?.annotations ?? [])]) addToolCitation(citation);
        }
      }
      if (!returnedCitationCount) throw new GatewayError('PROVIDER_FAILURE');
      calls += 1;
      events.push({ id: returned.id, name: `${returned.server_label}/${returned.name}`, status: 'completed', reportedAt: null });
    } else throw new GatewayError('PROVIDER_FAILURE');
  }
  if (!calls || !texts.length || !texts.join('').trim() || !citations.size || citations.size > 100
    || (route === 'foundry-toolbox' && [...citations.keys()].some(url => !toolCitations.has(url)))) {
    process.stderr.write(`${JSON.stringify({ kind: 'foundry_evidence_incomplete', calls, textParts: texts.length, citations: citations.size })}\n`);
    throw new GatewayError(!calls || !citations.size ? 'WEB_EVIDENCE_MISSING' : 'PROVIDER_FAILURE');
  }
  return ExecutionRecordSchema.parse({
    kind: 'actual-provider-evidence', id: actual.id, routeId: route, stage: 'search', status: 'completed',
    text: texts.join('\n'), observedEngine: null, sourceDate: null,
    startedAt: reportedDate(actual.created_at), completedAt: reportedDate(actual.completed_at),
    usage: actual.usage ? { inputTokens: actual.usage.input_tokens ?? null, outputTokens: actual.usage.output_tokens ?? null } : null,
    citations: [...citations.values()], events,
  });
}