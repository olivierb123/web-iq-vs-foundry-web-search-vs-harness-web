import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPlan, SCENARIOS } from '../src/domain.mjs';
import { checkPublicDns, normalizeFoundry, normalizeWebIq, verifyDefinition } from '../server/providers.mjs';

const toolset = { type: 'microsoft_copilot_toolset_preview', default_config: { enabled: false }, configs: [{ name: 'web', enabled: true }] };
const harness = (tools = [toolset]) => ({ definition: { kind: 'prompt', harness: { type: 'microsoft_copilot_preview' }, tools } });
const ordinary = (tools) => ({ definition: { kind: 'prompt', tools } });
const citation = { type: 'url_citation', url: 'https://learn.microsoft.com/azure/', title: 'SYNTHETIC source' };
const message = { type: 'message', content: [{ type: 'output_text', text: 'SYNTHETIC TEST ONLY', annotations: [citation] }] };

test('route checks preserve the exact Microsoft Copilot harness and explicit read-only tools', () => {
  verifyDefinition('harness-web', harness());
  verifyDefinition('search-then-fetch', harness([toolset, { type: 'web_search' }]));
  verifyDefinition('foundry-direct', ordinary([{ type: 'web_search' }]));
  assert.throws(() => verifyDefinition('harness-web', ordinary([{ type: 'web_search' }])), /does not match/);
  assert.throws(() => verifyDefinition('foundry-direct', harness()), /does not match/);
  assert.throws(() => verifyDefinition('harness-web', harness([{ ...toolset, default_config: { enabled: true } }])), /does not match/);
  assert.throws(() => verifyDefinition('harness-web', harness([{ ...toolset, configs: [...toolset.configs, { name: 'shell', enabled: true }] }])), /does not match/);
  const legacy = harness(); legacy.definition.harness.type = 'github_copilot_preview';
  assert.throws(() => verifyDefinition('harness-web', legacy), /does not match/);
});

test('toolbox route requires a search-only toolbox and rejects custom-search substitution', () => {
  assert.deepEqual(verifyDefinition('foundry-toolbox', ordinary([{ type: 'mcp', server_label: 'test-search' }]), { tools: [{ type: 'web_search' }] }), { serverLabel: 'test-search' });
  assert.throws(() => verifyDefinition('foundry-toolbox', ordinary([{ type: 'mcp' }]), { tools: [{ type: 'web_search' }, { type: 'shell' }] }), /does not match/);
  assert.throws(() => verifyDefinition('foundry-direct', ordinary([{ type: 'web_search', custom_search_configuration: {} }])), /does not accept/);
});

test('assistant narration alone cannot verify search or fetch execution', () => {
  for (const scenario of SCENARIOS.slice(1)) {
    const result = normalizeFoundry({ status: 'completed', output: [message] }, buildPlan(scenario));
    assert.equal(result.evidenceVerified, false);
    assert.equal(result.status, 'partial');
  }
});

test('direct search needs completed native search evidence plus real citation annotations', () => {
  const plan = buildPlan(SCENARIOS[1]);
  const result = normalizeFoundry({ status: 'completed', output: [message, { type: 'web_search_call', status: 'completed' }, { type: 'reasoning', summary: [{ text: 'HIDDEN TEST DETAIL' }] }],
    usage: { input_tokens: 20, output_tokens: 5, secret: 'DO NOT RETURN' } }, plan);
  assert.equal(result.evidenceVerified, true);
  assert.equal(result.citations[0].url, citation.url);
  assert.doesNotMatch(JSON.stringify(result), /HIDDEN TEST DETAIL|DO NOT RETURN/);
});

test('native fetch evidence needs a paired successful result for the requested URL', () => {
  const scenario = SCENARIOS[2];
  const plan = buildPlan(scenario);
  const call = { type: 'function_call', name: 'web', call_id: 'synthetic-call', arguments: JSON.stringify({ url: scenario.url }) };
  const output = [message, call, { type: 'function_call_output', call_id: call.call_id, output: 'SYNTHETIC PAGE CONTENT' }];
  assert.equal(normalizeFoundry({ status: 'completed', output }, plan, { expectedUrl: scenario.url }).evidenceVerified, true);
  assert.equal(normalizeFoundry({ status: 'completed', output }, plan, { expectedUrl: 'https://example.com/other' }).evidenceVerified, false);
  assert.equal(normalizeFoundry({ status: 'completed', output: [message, call] }, plan).evidenceVerified, false);
});

test('combined route needs both successful search and native page read', () => {
  const plan = buildPlan(SCENARIOS[3]);
  const output = [message, { type: 'web_search_call', status: 'completed' }];
  assert.equal(normalizeFoundry({ status: 'completed', output }, plan).evidenceVerified, false);
  output.push({ type: 'function_call', name: 'web', call_id: 'combined-test', arguments: JSON.stringify({ url: citation.url }) },
    { type: 'function_call_output', call_id: 'combined-test', output: 'SYNTHETIC PAGE' });
  assert.equal(normalizeFoundry({ status: 'completed', output }, plan).evidenceVerified, true);
  assert.equal(normalizeFoundry({ status: 'completed', output: [output[2], output[3], output[0], output[1]] }, plan).evidenceVerified, false);
  output[2] = { ...output[2], arguments: JSON.stringify({ url: 'https://example.com/not-discovered' }) };
  assert.equal(normalizeFoundry({ status: 'completed', output }, plan).evidenceVerified, false);
});

test('Web IQ preserves missing dates, returns passages not fake synthesis, and fails closed on Scope outcome', () => {
  const plan = buildPlan({ ...SCENARIOS[0], sourceMode: 'scope', scopeName: 'regulators' });
  const payload = { webResults: [{ title: 'SYNTHETIC regulator', url: 'https://bis.org/', content: 'SYNTHETIC PASSAGE' }] };
  assert.equal(normalizeWebIq(payload, plan).evidenceVerified, false);
  const result = normalizeWebIq({ ...payload, scopeApplied: true }, plan);
  assert.equal(result.evidenceVerified, true);
  assert.match(result.outputText, /Publication date: not established/);
  assert.equal(result.usage, null);
  assert.equal(result.citations.length, 1);
});

test('public DNS check rejects mixed public/private answers without fetching any page', async () => {
  await assert.rejects(checkPublicDns('https://example.com/', async () => [{ address: '93.184.216.34' }, { address: '10.0.0.5' }]), /public addresses/);
  assert.equal(await checkPublicDns('https://example.com/', async () => [{ address: '93.184.216.34' }]), 'https://example.com/');
  await assert.rejects(checkPublicDns('https://example.com/', async () => [{ address: '::ffff:127.0.0.1' }]), /public addresses/);
});

test('returned Web IQ URLs must satisfy inclusion, path-boundary, and exclusion rules', () => {
  const plan = buildPlan({ ...SCENARIOS[0], includeSites: 'example.com/approved', excludeSites: 'example.com/approved/excluded' });
  for (const url of ['https://other.com/approved', 'https://example.com/approved-old', 'https://example.com/approved/excluded']) {
    const result = normalizeWebIq({ webResults: [{ url, content: 'SYNTHETIC' }] }, plan);
    assert.equal(result.evidenceVerified, false, url);
    assert.equal(result.citations.length, 1);
  }
  assert.equal(normalizeWebIq({ webResults: [{ url: 'https://docs.example.com/approved/guide', content: 'SYNTHETIC' }] }, plan).evidenceVerified, true);
});