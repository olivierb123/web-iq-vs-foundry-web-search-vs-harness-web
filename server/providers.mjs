import { randomUUID } from 'node:crypto';
import dns from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { buildPlan, validatePublicUrl } from '../src/domain.mjs';
import { GatewayError } from './gateway.mjs';

const blocked = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
]) blocked.addSubnet(network, prefix, 'ipv4');
for (const [network, prefix] of [
  ['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['2001:db8::', 32],
]) blocked.addSubnet(network, prefix, 'ipv6');

export async function checkPublicDns(value, lookup = dns.lookup) {
  const url = new URL(validatePublicUrl(value));
  const addresses = await lookup(url.hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(({ address }) => !isIP(address) || address.toLowerCase().startsWith('::ffff:')
    || blocked.check(address, isIP(address) === 6 ? 'ipv6' : 'ipv4'))) {
    throw new GatewayError('The supplied URL does not resolve exclusively to public addresses.', 400, 'private_destination');
  }
  return url.href;
}

export function verifyDefinition(routeId, agent, toolbox) {
  const definition = agent?.definition;
  if (definition?.kind !== 'prompt' || definition.skills?.length) throw new GatewayError('Use a dedicated prompt agent without attached skills.', 409, 'definition_mismatch');
  const tools = definition.tools ?? [];
  const direct = tools.filter((tool) => ['web_search', 'web_search_preview'].includes(tool.type));
  const native = tools.filter((tool) => tool.type === 'microsoft_copilot_toolset_preview');
  const isHarness = definition.harness?.type === 'microsoft_copilot_preview';
  const plain = !definition.harness || definition.harness.type === 'default';
  if (direct.some((tool) => tool.custom_search_configuration || tool.filters || tool.search_content_types?.includes('image'))) {
    throw new GatewayError('This text-search comparison does not accept custom-search or image-only tool configurations.', 409, 'definition_mismatch');
  }
  if (routeId === 'foundry-direct' && plain && tools.length === 1 && direct.length === 1) return {};
  if (routeId === 'foundry-toolbox' && plain && tools.length === 1 && tools[0].type === 'mcp') {
    const toolboxTools = toolbox?.tools ?? [];
    if (toolboxTools.length === 1 && toolboxTools[0].type === 'web_search') return { serverLabel: tools[0].server_label };
  }
  if (['harness-web', 'search-then-fetch'].includes(routeId) && isHarness && native.length === 1) {
    const toolset = native[0];
    const configs = toolset.configs ?? [];
    const names = configs.map((entry) => entry.name);
    const allowed = new Set(['web', 'filesystem_read']);
    const explicitReadOnly = toolset.default_config?.enabled === false
      && new Set(names).size === names.length
      && configs.some((entry) => entry.name === 'web' && entry.enabled === true)
      && configs.every((entry) => entry.enabled === false || allowed.has(entry.name));
    const combined = routeId === 'search-then-fetch';
    if (explicitReadOnly && direct.length === (combined ? 1 : 0) && tools.length === (combined ? 2 : 1)) return {};
  }
  throw new GatewayError('The configured agent does not match this route. No response request was sent.', 409, 'definition_mismatch');
}

function safeCitation(value, title = '') {
  try { validatePublicUrl(value); return { url: value, title: typeof title === 'string' ? title : '' }; } catch { return null; }
}

function usageCounts(usage) {
  if (!usage) return null;
  const counts = Object.fromEntries(['input_tokens', 'output_tokens', 'total_tokens'].filter((key) => Number.isFinite(usage[key])).map((key) => [key, usage[key]]));
  for (const [key, field] of [['input_tokens_details', 'cached_tokens'], ['output_tokens_details', 'reasoning_tokens']]) {
    if (Number.isFinite(usage[key]?.[field])) counts[key] = { [field]: usage[key][field] };
  }
  return Object.keys(counts).length ? counts : null;
}

export function normalizeFoundry(response, plan, options = {}) {
  const output = response.output ?? [];
  const textBlocks = output.filter((item) => item.type === 'message').flatMap((item) => item.content ?? []).filter((item) => item.type === 'output_text');
  const citations = textBlocks.flatMap((item) => item.annotations ?? []).filter((item) => item.type === 'url_citation')
    .map((item) => safeCitation(item.url, item.title)).filter(Boolean);
  const events = [];
  let search = false;
  let fetchPage = false;
  let unexpected = false;
  let searchSeen = false;
  for (const item of output) {
    if (item.type === 'web_search_call') {
      search ||= item.status === 'completed';
      searchSeen ||= item.status === 'completed';
      events.push({ type: item.type, name: 'Direct Web search', status: item.status ?? 'unknown' });
    } else if (item.type === 'mcp_call') {
      const matched = plan.routeId === 'foundry-toolbox' && item.server_label === options.serverLabel;
      const succeeded = matched && !item.error && item.status !== 'failed' && item.output != null;
      search ||= succeeded;
      unexpected ||= !matched;
      events.push({ type: item.type, name: matched ? 'Verified search toolbox' : 'Unrecognized MCP call', status: succeeded ? 'completed' : item.status ?? 'unverified' });
    } else if (item.type === 'function_call') {
      const result = output.find((entry) => entry.type === 'function_call_output' && entry.call_id === item.call_id);
      const nativeWeb = ['harness-web', 'search-then-fetch'].includes(plan.routeId) && item.name?.toLowerCase() === 'web';
      let argumentsValue;
      try { argumentsValue = JSON.parse(item.arguments ?? '{}'); } catch { argumentsValue = {}; }
      const requestedUrl = argumentsValue.url ?? argumentsValue.urls?.[0];
      const expectedUrl = options.expectedUrl;
      const matchesUrl = !expectedUrl || (requestedUrl && validateComparableUrl(requestedUrl) === validateComparableUrl(expectedUrl));
      const combinedMatches = plan.routeId !== 'search-then-fetch' || (searchSeen && requestedUrl
        && citations.some((source) => validateComparableUrl(source.url) === validateComparableUrl(requestedUrl)));
      let returnedError;
      try {
        const parsed = typeof result?.output === 'string' ? JSON.parse(result.output) : result?.output;
        returnedError = Boolean(parsed?.error || parsed?.isError || parsed?.is_error);
      } catch { returnedError = false; }
      const succeeded = nativeWeb && matchesUrl && combinedMatches && result?.output
        && result.status !== 'failed' && result.is_error !== true && !returnedError;
      fetchPage ||= Boolean(succeeded);
      unexpected ||= !nativeWeb;
      events.push({ type: item.type, name: item.name ?? 'Unnamed function', status: succeeded ? 'completed' : 'unverified' });
    } else if (item.type?.endsWith('_call') && !['function_call_output'].includes(item.type)) {
      unexpected = true;
      events.push({ type: item.type, name: 'Unrecognized tool event', status: item.status ?? 'unverified' });
    }
  }
  const fetchRequired = ['harness-web', 'search-then-fetch'].includes(plan.routeId);
  const searchRequired = plan.routeId !== 'harness-web';
  const evidenceVerified = response.status === 'completed' && !unexpected
    && (!searchRequired || (search && citations.length > 0)) && (!fetchRequired || fetchPage);
  const warnings = ['Engine attribution follows the inspected tool configuration, not service-side engine telemetry.'];
  if (searchRequired && !search) warnings.push('A successful search tool result was not exposed. Assistant narration is not execution evidence.');
  if (searchRequired && !citations.length) warnings.push('No valid public URL citations were returned.');
  if (fetchRequired && !fetchPage) warnings.push('A paired native Web call/result was not verified. Preview event shapes may require an adapter update; no HTTP-fetch fallback was used.');
  if (unexpected) warnings.push('Unexpected tool activity was returned. The live approval has been stopped.');
  warnings.push('Publication dates are unknown unless explicitly supported by the returned sources.');
  return {
    id: response.id || randomUUID(), routeId: plan.routeId, expectedEngine: plan.expectedEngine,
    status: evidenceVerified ? 'completed' : 'partial', providerStatus: response.status ?? 'unknown',
    outputText: textBlocks.map((item) => item.text ?? '').join('\n\n') || response.output_text || '',
    citations: [...new Map(citations.map((citation) => [citation.url, citation])).values()],
    events, usage: usageCounts(response.usage), scopeApplied: null, evidenceVerified, warnings,
  };
}

function validateComparableUrl(value) {
  try { return validatePublicUrl(value); } catch { return null; }
}

export function normalizeWebIq(payload, plan) {
  if (!Array.isArray(payload.webResults)) throw new GatewayError('Web IQ returned an unsupported response shape.', 502, 'unsupported_response');
  const scopeApplied = typeof payload.scopeApplied === 'boolean' ? payload.scopeApplied : null;
  const scoped = Boolean(plan.request.body.scopeName);
  const results = payload.webResults.map((item) => ({ ...item, citation: safeCitation(item.url, item.title) }));
  const matches = (url, selector) => {
    const source = new URL(url);
    const rule = new URL(selector.includes('://') ? selector : `https://${selector}`);
    const rulePath = rule.pathname.replace(/\/$/, '');
    return (source.hostname === rule.hostname || source.hostname.endsWith(`.${rule.hostname}`))
      && (!rulePath || source.pathname === rulePath || source.pathname.startsWith(`${rulePath}/`));
  };
  const includes = plan.request.body.includeSites ?? [];
  const excludes = plan.request.body.excludeSites ?? [];
  const sourceMismatch = results.some((item) => item.citation
    && ((includes.length > 0 && !includes.some((selector) => matches(item.url, selector)))
      || excludes.some((selector) => matches(item.url, selector))));
  const warnings = ['Retrieval passages only: no additional model call or synthesized answer.', 'Crawl and last-update timestamps are not automatically publication dates.'];
  if (scoped && scopeApplied !== true) warnings.push('The required saved Scope was not confirmed. Treat the response as unverified; no unscoped retry was sent.');
  if (results.some((item) => !item.citation)) warnings.push('At least one returned source URL was not a supported public HTTPS URL.');
  if (sourceMismatch) warnings.push('A returned URL did not match the requested per-call source policy. No result was silently removed.');
  const verified = !sourceMismatch && (!scoped || scopeApplied === true) && results.every((item) => item.citation);
  return {
    id: randomUUID(), routeId: plan.routeId, expectedEngine: plan.expectedEngine,
    status: verified ? 'completed' : 'partial', providerStatus: 'HTTP 200', evidenceVerified: verified,
    outputText: results.length ? results.map((item, index) => [
      `## ${index + 1}. ${item.title || 'Untitled source'}`, item.content || 'No passage returned.',
      `Source: ${item.citation ? item.url : 'Unsupported public URL'}`,
      `Last updated, reported: ${item.lastUpdatedAt || 'Unknown'}. Crawled, reported: ${item.crawledAt || 'Unknown'}. Publication date: not established.`,
    ].join('\n\n')).join('\n\n') : 'No results returned. No answer was synthesized.',
    citations: results.map((item) => item.citation).filter(Boolean),
    events: [{ type: 'webiq_search_response', name: 'Web IQ REST search', status: 'completed', detail: { resultCount: results.length, scopeApplied } }],
    usage: null, scopeApplied, warnings,
  };
}

async function boundedJson(response) {
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.length;
    if (length > 1_048_576) throw new GatewayError('The Web IQ response exceeded the local evidence limit.', 502, 'response_too_large');
    chunks.push(Buffer.from(chunk));
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export async function invokeProvider(input, unusedPlan, config) {
  const plan = buildPlan(input);
  const startedAt = new Date().toISOString();
  const started = performance.now();
  let result;
  if (plan.routeId === 'web-iq') {
    const response = await fetch('https://api.microsoft.ai/v3/search/web', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-apikey': config.webiqKey },
      body: JSON.stringify(plan.request.body), signal: AbortSignal.timeout(45_000), redirect: 'error',
    });
    if (!response.ok) throw new GatewayError(`Web IQ returned HTTP ${response.status}. The attempt is stopped; no retry was sent.`, 502, 'webiq_failed');
    result = normalizeWebIq(await boundedJson(response), plan);
  } else {
    if (plan.routeId === 'harness-web') await checkPublicDns(input.url);
    const [{ AIProjectClient }, { AzureCliCredential }] = await Promise.all([import('@azure/ai-projects'), import('@azure/identity')]);
    const project = new AIProjectClient(config.endpoint, new AzureCliCredential({ tenantId: config.tenantId }), { retryOptions: { maxRetries: 0 } });
    const binding = config.agents[plan.routeId];
    const signal = AbortSignal.timeout(180_000);
    const agent = await project.agents.getVersion(binding.name, binding.version, { foundryFeatures: 'MicrosoftCopilot=V1Preview', abortSignal: signal });
    let toolbox;
    if (plan.routeId === 'foundry-toolbox') {
      const url = new URL(agent.definition?.tools?.[0]?.server_url || 'https://invalid.invalid');
      const projectUrl = new URL(config.endpoint);
      const match = url.pathname.match(/^(.+)\/toolboxes\/([^/]+)\/versions\/(\d+)\/mcp$/);
      if (url.origin !== projectUrl.origin || !match || match[1] !== projectUrl.pathname.replace(/\/$/, '')) {
        throw new GatewayError('The toolbox must be an explicit version in the configured Foundry project.', 409, 'toolbox_mismatch');
      }
      toolbox = await project.toolboxes.getVersion(match[2], match[3], { abortSignal: signal });
    }
    const verified = verifyDefinition(plan.routeId, agent, toolbox);
    const openai = project.getOpenAIClient({ azureConfig: { allowPreview: true, agentName: binding.name }, maxRetries: 0, timeout: 180_000 });
    const conversation = await openai.conversations.create({}, { signal, maxRetries: 0 });
    const response = await openai.responses.create({ conversation: conversation.id, input: plan.request.body.input }, {
      signal, maxRetries: 0, body: { agent_reference: { type: 'agent_reference', name: binding.name, version: binding.version } },
    });
    result = normalizeFoundry(response, plan, { ...verified, expectedUrl: input.url || undefined });
    result.warnings.push('A fresh service-side conversation was created. Its retention follows Foundry policies; browser history clearing does not delete it.');
  }
  return { ...result, startedAt, elapsedMs: Math.round(performance.now() - started) };
}