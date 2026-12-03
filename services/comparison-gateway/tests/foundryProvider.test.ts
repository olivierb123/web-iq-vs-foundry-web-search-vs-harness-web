import { afterEach, describe, expect, it, vi } from 'vitest';
import { RequestInputSchema } from '@app/shared';
import { parseOperatorConfig } from '../src/operatorConfig.ts';
import { FoundryTransport, MAX_PROVIDER_BYTES } from '../src/foundryTransport.ts';
import { verifyFoundryReadback } from '../src/foundryReview.ts';
import { normalizeFoundryResponse } from '../src/foundryEvidence.ts';
import { approvedReaderUrls, assertPublicDestinations, isPublicAddress } from '../src/publicEgress.ts';
import { syntheticOperatorConfig, syntheticReadback, syntheticSearchResponse, syntheticToken, syntheticTransportFixture, SYNTHETIC_NOW } from './syntheticFoundry.ts';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

describe('SYNTHETIC bounded native Foundry HTTP transport', () => {
  it('constructs without SDK calls, credentials, DNS, HTTP or environment enablement', () => {
    vi.stubEnv('LIVE_EXECUTION_ENABLED', 'true');
    const fixture = syntheticTransportFixture();
    expect(fixture.credentialFactory).not.toHaveBeenCalled();
    expect(fixture.getToken).not.toHaveBeenCalled();
    expect(fixture.fetchTransport).not.toHaveBeenCalled();
    expect(() => new FoundryTransport({ ...fixture.config, reviewed: true } as typeof fixture.config)).toThrowError();
  });

  it.each(['foundry-direct', 'foundry-toolbox', 'harness-web'] as const)('uses the correct %s native URLs and no unsupported harness fields', async route => {
    const fixture = syntheticTransportFixture();
    const fingerprint = verifyFoundryReadback(fixture.config, route, fixture.readbacks[route]).fingerprint;
    const request = RequestInputSchema.parse({ routeId: route, question: 'SYNTHETIC ONLY, not live proof', url: route === 'harness-web' ? 'https://learn.microsoft.com/azure/foundry/' : '' });
    fixture.setResponse(syntheticSearchResponse(route === 'foundry-toolbox' ? 'foundry-toolbox' : 'foundry-direct'));
    const transport = route === 'harness-web'
      ? new FoundryTransport(parseOperatorConfig({ ...fixture.config, nativeFetchMode: 'managed-egress-demo' }), fixture.options)
      : fixture.transport;
    const returned = await transport.invoke(route, request, fingerprint);
    if (route !== 'harness-web') expect(normalizeFoundryResponse(route, { ...returned as object, tool_choice: 'required' }, fixture.config).status).toBe('completed');
    const posts = fixture.calls.filter(call => call.method === 'POST');
    expect(posts).toHaveLength(2);
    const base = route === 'harness-web' ? `${fixture.config.projectEndpoint}/agents/wgw-harness-reader/endpoint/protocols/openai` : `${fixture.config.projectEndpoint}/openai/v1`;
    const query = route === 'harness-web' ? '?api-version=v1' : '';
    expect(posts.map(call => call.url)).toEqual([`${base}/conversations${query}`, `${base}/responses${query}`]);
    expect(posts[1].body).toMatchObject({ conversation: 'conv_SYNTHETIC_ONLY', input: expect.any(String) });
    expect(Object.keys(posts[1].body ?? {}).sort()).toEqual(route === 'harness-web' ? ['conversation', 'input'] : ['agent_reference', 'conversation', 'input', 'tool_choice']);
    if (route !== 'harness-web') {
      expect(posts[1].body?.agent_reference).toMatchObject({ type: 'agent_reference', version: route === 'foundry-direct' ? '1' : '2' });
      expect(posts[1].body?.tool_choice).toBe('required');
    }
    expect(fixture.calls.every(call => call.redirect === 'error')).toBe(true);
    expect(fixture.credentialFactory).toHaveBeenCalledTimes(1);
  });

  it.each([{ oid: 'other' }, { tid: 'other' }, { aud: 'https://evil.example' }, { idtyp: 'app' }, { scp: '' }, { exp: SYNTHETIC_NOW / 1000 }, { iss: 'https://evil.example' }])('blocks mismatched or app-only identity before metadata HTTP: %j', claims => {
    const fixture = syntheticTransportFixture();
    fixture.getToken.mockImplementation(async scopes => syntheticToken(String(scopes), claims));
    return expect(fixture.transport.readback('foundry-direct')).rejects.toMatchObject({ code: 'CONFIGURATION_UNVERIFIED' }).then(() => {
      expect(fixture.fetchTransport).not.toHaveBeenCalled();
    });
  });

  it('blocks a changed deployment or active-reader definition before any conversation', async () => {
    const fixture = syntheticTransportFixture();
    const fingerprint = verifyFoundryReadback(fixture.config, 'harness-web', fixture.readbacks['harness-web']).fingerprint;
    fixture.readbacks['harness-web'].agent.agent_endpoint.version_selector.version_selection_rules[0].agent_version = '99';
    await expect(fixture.transport.invoke('harness-web', RequestInputSchema.parse({ routeId: 'harness-web', question: 'SYNTHETIC', url: 'https://learn.microsoft.com/' }), fingerprint)).rejects.toMatchObject({ code: 'CONFIGURATION_UNVERIFIED' });
    expect(fixture.calls.every(call => call.method === 'GET')).toBe(true);
  });

  it('never retries a metadata 429, response 500 or an unrecognized response shape', async () => {
    const fixture = syntheticTransportFixture();
    fixture.fetchTransport.mockResolvedValueOnce(new Response('{"error":"SYNTHETIC_SECRET"}', { status: 429, headers: { 'content-type': 'application/json' } }));
    await expect(fixture.transport.readback('foundry-direct')).rejects.toMatchObject({ code: 'GATEWAY_UNAVAILABLE' });
    expect(fixture.fetchTransport).toHaveBeenCalledTimes(1);
    fixture.fetchTransport.mockClear();
    const original = fixture.fetchTransport.getMockImplementation()!;
    fixture.fetchTransport.mockImplementation(async (input, init) => String(input).includes('/responses')
      ? new Response('{"error":"SYNTHETIC_SECRET"}', { status: 500, headers: { 'content-type': 'application/json' } }) : original(input, init));
    const fingerprint = verifyFoundryReadback(fixture.config, 'foundry-direct', fixture.readbacks['foundry-direct']).fingerprint;
    await expect(fixture.transport.invoke('foundry-direct', RequestInputSchema.parse({ routeId: 'foundry-direct', question: 'SYNTHETIC' }), fingerprint)).rejects.toThrow();
    expect(fixture.fetchTransport.mock.calls.filter(([input]) => String(input).includes('/responses'))).toHaveLength(1);
  });

  it.each(['redirect', 'oversized', 'not-json', 'private-error'] as const)('rejects %s metadata without returning its raw body', async variant => {
    const fixture = syntheticTransportFixture();
    const response = variant === 'redirect' ? new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/' } })
      : new Response(variant === 'oversized' ? 'S'.repeat(MAX_PROVIDER_BYTES + 1) : 'SYNTHETIC_PRIVATE_ERROR', {
        status: variant === 'private-error' ? 403 : 200, headers: { 'content-type': variant === 'not-json' ? 'text/html' : 'application/json' },
      });
    fixture.fetchTransport.mockResolvedValueOnce(response);
    const failure: unknown = await fixture.transport.readback('harness-web').catch(error => error);
    expect(failure).toMatchObject({ code: 'GATEWAY_UNAVAILABLE' });
    expect(String(failure)).not.toContain('SYNTHETIC_PRIVATE_ERROR');
    expect(fixture.fetchTransport).toHaveBeenCalledTimes(1);
  });
});

describe('SYNTHETIC provider payloads through real search normalizers', () => {
  it('extracts returned toolbox document Markdown citations without retaining grounding passages', () => {
    const config = parseOperatorConfig(syntheticOperatorConfig());
    const payload = syntheticSearchResponse('foundry-toolbox');
    Object.assign(payload.output[0], { agent_reference: { type: 'agent_reference', name: 'wgw-toolbox-search', version: '2' },
      response_id: payload.id, output: JSON.stringify({ documents: [{ id: 'SYNTHETIC_DOCUMENT', title: 'about:web-search-answer',
        url: 'about:web-search-answer', content: 'SYNTHETIC_RAW_GROUNDING_DO_NOT_RETAIN [Official][source]\n\n[source]: https://learn.microsoft.com/azure/foundry/',
        metadata: '', knowledgeSourceIndex: 0 }] }) });
    Object.assign(payload, { tools: [{ type: 'mcp', server_label: 'toolbox', server_url: `${config.projectEndpoint}/toolboxes/wgw-web-search/versions/4/mcp?api-version=v1`,
      project_connection_id: 'wgw-web-search-toolbox', allowed_tools: { tool_names: ['web_search'], read_only: null }, require_approval: 'never' }] });
    const record = normalizeFoundryResponse('foundry-toolbox', payload, config);
    expect(record.status).toBe('completed');
    expect(record.citations[0]).toMatchObject({ title: 'Official', url: 'https://learn.microsoft.com/azure/foundry/' });
    expect(record.events[0].name).toBe('toolbox/web_search');
    expect(JSON.stringify(record)).not.toContain('SYNTHETIC_RAW_GROUNDING_DO_NOT_RETAIN');
  });

  it('accepts paired native web_fetch evidence for the exact URL and keeps only the final summary', () => {
    const config = parseOperatorConfig({ ...syntheticOperatorConfig(), nativeFetchMode: 'managed-egress-demo' });
    const url = 'https://learn.microsoft.com/azure/foundry/';
    const agent_reference = { type: 'agent_reference', name: 'wgw-harness-reader', version: '3' };
    const response_id = 'caresp_SYNTHETIC_NATIVE_WEB';
    const binding = { agent_reference, response_id };
    const payload = { id: response_id, status: 'completed', agent_reference, response_id, agent_session_id: 'SYNTHETIC_SESSION', output: [
      { type: 'message', id: 'SYNTHETIC_COMMENTARY', role: 'assistant', status: 'completed', ...binding,
        content: [{ type: 'output_text', text: 'SYNTHETIC progress, not the answer.', annotations: [] }] },
      { type: 'function_call', id: 'SYNTHETIC_FETCH', call_id: 'SYNTHETIC_CALL', name: 'web_fetch', status: 'completed',
        arguments: JSON.stringify({ url, max_length: 20000 }), ...binding },
      { type: 'function_call_output', id: 'SYNTHETIC_OUTPUT', call_id: 'SYNTHETIC_CALL', status: 'completed',
        output: '# SYNTHETIC_RAW_FETCH_CONTENT_NOT_RETAINED', ...binding },
      { type: 'message', id: 'SYNTHETIC_FINAL', role: 'assistant', status: 'completed', ...binding,
        content: [{ type: 'output_text', text: 'SYNTHETIC final page summary.', annotations: [] }] },
    ] };
    const request = RequestInputSchema.parse({ routeId: 'harness-web', question: 'SYNTHETIC read this page', url });
    const result = normalizeFoundryResponse('harness-web', payload, config, request);
    expect(result).toMatchObject({ status: 'completed', stage: 'fetch', text: 'SYNTHETIC final page summary.', observedEngine: null });
    expect(result.events).toEqual([{ id: 'SYNTHETIC_FETCH', name: 'web_fetch', status: 'completed', reportedAt: null }]);
    expect(result.citations[0].url).toBe(url);
    expect(JSON.stringify(result)).not.toContain('SYNTHETIC_RAW_FETCH_CONTENT_NOT_RETAINED');
    const chunked = structuredClone(payload);
    chunked.output.splice(3, 0,
      { ...payload.output[1], id: 'SYNTHETIC_FETCH_NEXT', call_id: 'SYNTHETIC_CALL_NEXT',
        arguments: JSON.stringify({ url, start_index: 8000, max_length: 8000 }) },
      { ...payload.output[2], id: 'SYNTHETIC_OUTPUT_NEXT', call_id: 'SYNTHETIC_CALL_NEXT' });
    expect(normalizeFoundryResponse('harness-web', chunked, config, request).events).toHaveLength(2);
    const changed = structuredClone(payload);
    Object.assign(changed.output[1], { arguments: JSON.stringify({ url: 'https://github.com/SYNTHETIC/unselected' }) });
    expect(() => normalizeFoundryResponse('harness-web', changed, config, request)).toThrowError();
    const missingOutput = { ...payload, output: payload.output.filter(item => item.type !== 'function_call_output') };
    expect(() => normalizeFoundryResponse('harness-web', missingOutput, config, request)).toThrowError();
  });

  it('accepts observed Azure response metadata while binding the returned agent and discarding reasoning', () => {
    const config = parseOperatorConfig(syntheticOperatorConfig());
    const original = syntheticSearchResponse();
    const agent_reference = { type: 'agent_reference', name: 'wgw-direct-search', version: '1' };
    const payload = { ...original, top_logprobs: 0, prompt_cache_retention: 'in_memory', agent_reference,
      tools: [{ type: 'web_search', return_token_budget: 'default', search_content_types: ['text'], user_location: null, search_context_size: 'medium' }],
      reasoning: { effort: 'medium', context: 'SYNTHETIC_HIDDEN_REASONING_CONTEXT', mode: 'SYNTHETIC_METADATA' },
      usage: { input_tokens: 10, output_tokens: 5, input_tokens_details: { cached_tokens: 2, cache_write_tokens: 0 } },
      content_filters: [{ blocked: false, source_type: 'prompt', content_filter_results: { hate: { filtered: false, severity: 'safe' } },
        content_filter_raw: [], content_filter_offsets: { start_offset: 0, end_offset: 10, check_offset: 10 } }],
      output: original.output.map(item => ({ ...item, agent_reference, response_id: original.id })),
    };
    const record = normalizeFoundryResponse('foundry-direct', payload, config);
    expect(record.status).toBe('completed');
    expect(record.events).toHaveLength(1);
    expect(record.usage).toEqual({ inputTokens: 10, outputTokens: 5 });
    expect(JSON.stringify(record)).not.toContain('SYNTHETIC_HIDDEN_REASONING_CONTEXT');
    expect(() => normalizeFoundryResponse('foundry-direct', { ...payload, agent_reference: { ...agent_reference, version: '99' } }, config)).toThrowError();
    expect(() => normalizeFoundryResponse('foundry-direct', { ...payload, content_filters: [{ ...payload.content_filters[0], blocked: true }] }, config)).toThrowError();
    expect(() => normalizeFoundryResponse('foundry-direct', { ...payload, tools: [{ ...payload.tools[0], search_content_types: ['image'] }] }, config)).toThrowError();
  });

  it('reports schema field diagnostics without logging provider text, reasoning or credentials', () => {
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const config = parseOperatorConfig(syntheticOperatorConfig());
    const payload = { ...syntheticSearchResponse(), privatePayload: 'SYNTHETIC_PRIVATE_RESPONSE_SECRET' };
    expect(() => normalizeFoundryResponse('foundry-direct', payload, config)).toThrowError();
    const output = stderr.mock.calls.map(([value]) => String(value)).join('');
    expect(output).toContain('foundry_evidence_rejected');
    expect(output).not.toContain('SYNTHETIC_PRIVATE_RESPONSE_SECRET');
    expect(output).not.toContain('SYNTHETIC assistant summary');
  });

  it('distinguishes content-filtered output from a completed answer with no web evidence without displaying either as grounded success', () => {
    const config = parseOperatorConfig(syntheticOperatorConfig());
    const complete = syntheticSearchResponse();
    const blocked = { ...complete, status: 'incomplete', incomplete_details: { reason: 'content_filter' },
      content_filters: [{ blocked: true, source_type: 'completion', content_filter_results: { sexual: { filtered: true } } }] };
    try { normalizeFoundryResponse('foundry-direct', blocked, config); throw new Error('Expected content filtering'); }
    catch (error) { expect(error).toMatchObject({ code: 'CONTENT_FILTERED' }); }
    const noSearch = { ...complete, output: complete.output.filter(item => item.type === 'message') };
    try { normalizeFoundryResponse('foundry-direct', noSearch, config); throw new Error('Expected missing search evidence'); }
    catch (error) { expect(error).toMatchObject({ code: 'WEB_EVIDENCE_MISSING' }); }
  });

  it('accepts a completed native web_search open_page follow-up without confusing it with the managed reader or accepting private URLs', () => {
    const config = parseOperatorConfig(syntheticOperatorConfig());
    const original = syntheticSearchResponse();
    const opened = { ...original.output[0], id: 'SYNTHETIC_OPEN_PAGE',
      action: { type: 'open_page', url: 'https://www.ibm.com/new/announcements/synthetic' } };
    const payload = { ...original, tool_choice: 'required', output: [original.output[0], opened, original.output[1]] };
    const result = normalizeFoundryResponse('foundry-direct', payload, config);
    expect(result.status).toBe('completed');
    expect(result.events).toHaveLength(2);
    expect(result.events.every(event => event.name === 'web_search')).toBe(true);
    expect(result.citations).toHaveLength(1);
    expect(() => normalizeFoundryResponse('foundry-direct', { ...payload, output: [original.output[0],
      { ...opened, action: { type: 'open_page', url: 'http://127.0.0.1/' } }, original.output[1]] }, config)).toThrowError();
  });

  it('accepts separately completed toolbox results that cite overlapping sources while deduplicating displayed citations', () => {
    const config = parseOperatorConfig(syntheticOperatorConfig());
    const original = syntheticSearchResponse('foundry-toolbox');
    const repeated = { ...structuredClone(original.output[0]), id: 'SYNTHETIC_SECOND_MCP_RESULT' };
    const record = normalizeFoundryResponse('foundry-toolbox', { ...original,
      output: [original.output[0], repeated, original.output[1]] }, config);
    expect(record.status).toBe('completed');
    expect(record.events).toHaveLength(2);
    expect(record.citations).toHaveLength(1);
  });

  it.each(['foundry-direct', 'foundry-toolbox'] as const)('normalizes %s summaries, actual URL annotations and completed native calls only', route => {
    const config = parseOperatorConfig(syntheticOperatorConfig());
    const payload = syntheticSearchResponse(route);
    const record = normalizeFoundryResponse(route, payload, config);
    expect(record).toMatchObject({ status: 'completed', stage: 'search', observedEngine: null, sourceDate: null,
      usage: null, startedAt: null, completedAt: null, text: 'SYNTHETIC assistant summary, not live proof.' });
    expect(record.citations).toHaveLength(1);
    expect(record.events).toHaveLength(1);
    expect(record.events[0].name).toBe(route === 'foundry-direct' ? 'web_search' : 'toolbox/web_search');
    expect(JSON.stringify(record)).not.toContain('SYNTHETIC_RAW_GROUNDING_DO_NOT_RETAIN');
  });

  it('discards all recognized reasoning content and retains only reported partial token usage', () => {
    const config = parseOperatorConfig(syntheticOperatorConfig());
    const payload = syntheticSearchResponse();
    payload.output.push({ id: 'SYNTHETIC_REASONING', type: 'reasoning', summary: [{ text: 'SYNTHETIC_HIDDEN_REASONING' }], encrypted_content: 'SYNTHETIC_ENCRYPTED' } as unknown as typeof payload.output[number]);
    const record = normalizeFoundryResponse('foundry-direct', { ...payload, usage: { output_tokens: 7 }, model: 'SYNTHETIC_MODEL_NOT_ENGINE' }, config);
    expect(record.usage).toEqual({ inputTokens: null, outputTokens: 7 });
    expect(JSON.stringify(record)).not.toMatch(/SYNTHETIC_HIDDEN_REASONING|SYNTHETIC_ENCRYPTED|SYNTHETIC_MODEL_NOT_ENGINE/);
  });

  it.each(['narration-only', 'failed-native', 'unexpected-tool', 'unsafe-citation', 'unknown-field', 'oversized', 'private-error', 'duplicate-event'] as const)('rejects %s instead of fabricating success or falling back', variant => {
    const config = parseOperatorConfig(syntheticOperatorConfig());
    const payload = syntheticSearchResponse();
    if (variant === 'narration-only') payload.output.shift();
    if (variant === 'failed-native') Object.assign(payload.output[0], { status: 'failed' });
    if (variant === 'unexpected-tool') Object.assign(payload.output[0], { type: 'function_call', name: 'shell', arguments: '{}', call_id: 'SYNTHETIC_CALL' });
    if (variant === 'unsafe-citation') Object.assign(payload.output[1], { content: [{ type: 'output_text', text: 'SYNTHETIC', annotations: [{ type: 'url_citation', url: 'http://127.0.0.1/', title: 'SYNTHETIC' }] }] });
    if (variant === 'unknown-field') Object.assign(payload, { privatePayload: 'SYNTHETIC_PRIVATE' });
    if (variant === 'oversized') Object.assign(payload, { output_text: 'S'.repeat(MAX_PROVIDER_BYTES + 1) });
    if (variant === 'private-error') Object.assign(payload, { status: 'failed', error: { message: 'SYNTHETIC_PRIVATE_ERROR' } });
    if (variant === 'duplicate-event') payload.output.push(structuredClone(payload.output[0]));
    expect(() => normalizeFoundryResponse('foundry-direct', payload, config)).toThrowError(variant === 'narration-only'
      ? 'The provider returned no verifiable searched and cited answer. No grounded result is available.'
      : 'The provider did not return valid, permitted execution evidence. Live execution has stopped.');
  });

  it.each(['wrong-server', 'wrong-tool', 'missing-output', 'failed-result', 'missing-tool-citations', 'unmatched-assistant-citation', 'extra-discovered-tool'] as const)('requires matched toolbox result evidence: %s', variant => {
    const config = parseOperatorConfig(syntheticOperatorConfig());
    const payload = syntheticSearchResponse('foundry-toolbox');
    const call = payload.output[0];
    if (variant === 'wrong-server') Object.assign(call, { server_label: 'SYNTHETIC_OTHER' });
    if (variant === 'wrong-tool') Object.assign(call, { name: 'shell' });
    if (variant === 'missing-output') Object.assign(call, { output: null });
    if (variant === 'failed-result') Object.assign(call, { output: '{"isError":true}' });
    if (variant === 'missing-tool-citations') Object.assign(call, { output: JSON.stringify({ isError: false, _meta: { tool_configuration: { type: 'web_search' } }, content: [{ type: 'resource', resource: { uri: 'about:web-search-answer', mimeType: 'text/plain', text: 'SYNTHETIC' } }] }) });
    if (variant === 'unmatched-assistant-citation') Object.assign(payload.output[1], { content: [{ type: 'output_text', text: 'SYNTHETIC', annotations: [{ type: 'url_citation', url: 'https://github.com/SYNTHETIC/other', title: 'SYNTHETIC' }] }] });
    if (variant === 'extra-discovered-tool') payload.output.push({ id: 'SYNTHETIC_LIST', type: 'mcp_list_tools', server_label: 'toolbox', tools: [{ name: 'web_search', input_schema: {} }, { name: 'shell', input_schema: {} }] } as unknown as typeof payload.output[number]);
    expect(() => normalizeFoundryResponse('foundry-toolbox', payload, config)).toThrowError();
  });

  it('never promotes synthetic native-Web narration or unknown redirect evidence to reader completion', () => {
    expect(() => normalizeFoundryResponse('harness-web', syntheticSearchResponse(), parseOperatorConfig(syntheticOperatorConfig())))
      .toThrowError('This execution path is unavailable pending separately reviewed safety evidence.');
  });

  it.each(['unknown-auth-field', 'altered-server', 'extra-tool'] as const)('rejects %s echoed MCP capabilities', variant => {
    const config = parseOperatorConfig(syntheticOperatorConfig());
    const tool = syntheticReadback(config, 'foundry-toolbox').agentVersion.definition.tools[0];
    const tools = [structuredClone(tool)];
    if (variant === 'unknown-auth-field') Object.assign(tools[0], { authorization: 'SYNTHETIC_PRIVATE' });
    if (variant === 'altered-server') Object.assign(tools[0], { server_url: 'https://evil.example/' });
    if (variant === 'extra-tool') tools.push({ type: 'shell' });
    expect(() => normalizeFoundryResponse('foundry-toolbox', { ...syntheticSearchResponse('foundry-toolbox'), tools }, config)).toThrowError();
  });
});

describe('SYNTHETIC DNS preflight, no actual resolver calls', () => {
  it.each([
    ['127.0.0.1', 4], ['10.0.0.1', 4], ['100.64.0.1', 4], ['169.254.169.254', 4], ['172.16.0.1', 4],
    ['192.0.0.1', 4], ['192.0.2.1', 4], ['192.168.1.1', 4], ['198.18.0.1', 4], ['198.51.100.1', 4], ['203.0.113.1', 4],
    ['224.0.0.1', 4], ['255.255.255.255', 4], ['::1', 6], ['::ffff:8.8.8.8', 6], ['fe80::1', 6], ['fc00::1', 6],
    ['2001:db8::1', 6], ['2001::1', 6], ['2002:808:808::1', 6], ['3fff::1', 6], ['8.8.8.8', 6], ['not-an-address', 4],
  ] as const)('rejects non-public, translated, reserved or mismatched address %s/%s', (address, family) => {
    expect(isPublicAddress(address, family)).toBe(false);
  });

  it('requires every injected DNS answer to be public, with no silent mixed-answer acceptance', async () => {
    const lookup = vi.fn(async () => [{ address: '8.8.8.8', family: 4 }, { address: '10.0.0.1', family: 4 }]);
    await expect(assertPublicDestinations(['https://learn.microsoft.com/azure/foundry/'], lookup)).rejects.toMatchObject({ code: 'GATEWAY_UNAVAILABLE' });
    lookup.mockResolvedValue([{ address: '8.8.8.8', family: 4 }, { address: '2606:4700:4700::1111', family: 6 }]);
    await expect(assertPublicDestinations(['https://learn.microsoft.com/azure/foundry/'], lookup)).resolves.toEqual(['https://learn.microsoft.com/azure/foundry/']);
    expect(lookup).toHaveBeenCalledTimes(2);
  });

  it.each(['http://learn.microsoft.com/', 'https://learn.microsoft.com.evil.example/', 'https://evil.example/', 'https://user:secret@github.com/', 'https://github.com:8443/', 'https://github.com/?access_token=SYNTHETIC_SECRET'])('rejects disallowed reader destination %s before DNS', async url => {
    const lookup = vi.fn(async () => [{ address: '8.8.8.8', family: 4 }]);
    await expect(assertPublicDestinations([url], lookup)).rejects.toThrow();
    expect(lookup).not.toHaveBeenCalled();
  });

  it('rejects more than five selected sources, duplicate URLs and empty resolver answers', async () => {
    expect(() => approvedReaderUrls(Array.from({ length: 6 }, (_value, index) => `https://github.com/SYNTHETIC/${index}`))).toThrowError();
    expect(() => approvedReaderUrls(['https://github.com/', 'https://github.com/'])).toThrowError();
    await expect(assertPublicDestinations(['https://github.com/'], async () => [])).rejects.toThrowError();
  });
});