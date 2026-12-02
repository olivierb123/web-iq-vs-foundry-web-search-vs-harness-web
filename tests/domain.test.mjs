import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPlan, parseSelectors, ROUTES, SCENARIOS, validatePublicUrl } from '../src/domain.mjs';

test('all four GSI scenarios have distinct, valid initial request plans', () => {
  assert.deepEqual(SCENARIOS.map((scenario) => scenario.id), ['fsi', 'briefing', 'migration', 'combined']);
  for (const scenario of SCENARIOS) assert.equal(buildPlan(scenario).routeId, scenario.routeId);
});

test('FSI search carries source controls; exclusions are not silently dropped', () => {
  const plan = buildPlan(SCENARIOS[0]);
  assert.deepEqual(plan.request.body.includeSites, ['bis.org', 'eba.europa.eu', 'bankofengland.co.uk']);
  assert.deepEqual(plan.request.body.excludeSites, ['reddit.com', 'x.com']);
  assert.match(plan.notice, /preview only/);
});

test('saved Scopes fail on missing Scope and do not silently become site filters', () => {
  const plan = buildPlan({ ...SCENARIOS[0], sourceMode: 'scope', scopeName: 'approved-regulators' });
  assert.equal(plan.request.body.scopeName, 'approved-regulators');
  assert.equal(plan.request.body.failOnMissingScope, true);
  assert.equal(plan.request.body.includeSites, undefined);
  assert.throws(() => buildPlan({ ...SCENARIOS[0], sourceMode: 'scope' }), /existing saved Scope/);
});

test('Foundry direct and toolbox remain distinct without claiming wrapper source controls', () => {
  const direct = buildPlan({ ...SCENARIOS[0], routeId: 'foundry-direct' });
  const toolbox = buildPlan({ ...SCENARIOS[0], routeId: 'foundry-toolbox' });
  assert.equal(direct.expectedEngine, 'Web IQ');
  assert.equal(toolbox.expectedEngine, 'Grounding with Bing');
  assert.equal(direct.request.body.includeSites, undefined);
  assert.equal(toolbox.request.body.scopeName, undefined);
});

test('Harness Web requires a known URL and explicit conversation, without tool_choice override', () => {
  const plan = buildPlan(SCENARIOS[2]);
  assert.equal(plan.operation, 'Fetch');
  assert.match(plan.request.body.input, /native Web tool: https:/);
  assert.equal(plan.request.body.conversation, '<new explicit conversation>');
  assert.equal(plan.request.body.tool_choice, undefined);
  assert.throws(() => buildPlan({ ...SCENARIOS[2], url: '' }), /public HTTPS URL/);
});

test('selectors are deduplicated and bounded at 250 per list', () => {
  assert.deepEqual(parseSelectors('bis.org\n bis.org\n\neba.europa.eu', 'Include'), ['bis.org', 'eba.europa.eu']);
  const selectors = Array.from({ length: 251 }, (_, index) => `source${index}.com`);
  assert.throws(() => parseSelectors(selectors.join('\n'), 'Include'), /250/);
});

test('public URL validation rejects credentials, private hosts, IP tricks, and unsafe schemes', () => {
  for (const url of [
    'file:///etc/passwd', 'http://example.com', 'https://user:secret@example.com',
    'https://localhost', 'https://api.local', 'https://api.internal', 'https://127.0.0.1',
    'https://2130706433', 'https://[::1]', 'https://example.com:8443',
  ]) assert.throws(() => validatePublicUrl(url), undefined, url);
  assert.equal(validatePublicUrl('https://learn.microsoft.com/azure/#section'), 'https://learn.microsoft.com/azure/');
});

test('unsupported routes and empty or oversized questions are rejected', () => {
  assert.equal(ROUTES.length, 5);
  assert.throws(() => buildPlan({ routeId: 'app-fetch' }), /supported route/);
  assert.throws(() => buildPlan({ routeId: 'web-iq', question: ' ' }), /Enter a research/);
  assert.throws(() => buildPlan({ routeId: 'web-iq', question: 'query'.repeat(1000) }), /4,001/);
});

test('combined route requests both native search and fetch in an explicit harness conversation', () => {
  const plan = buildPlan(SCENARIOS[3]);
  assert.equal(plan.routeId, 'search-then-fetch');
  assert.match(plan.request.body.input, /direct Web search/);
  assert.match(plan.request.body.input, /native Web tool/);
  assert.equal(plan.request.body.conversation, '<new explicit conversation>');
});

test('documented Web IQ query, selector path, and Scope-name limits fail locally', () => {
  assert.throws(() => buildPlan({ ...SCENARIOS[0], question: 'x'.repeat(1001) }), /1,000/);
  assert.throws(() => parseSelectors('example.com/a/b/c', 'Include'), /two segments/);
  assert.throws(() => parseSelectors('example.com?token=private', 'Include'), /without wildcards/);
  assert.throws(() => buildPlan({ ...SCENARIOS[0], sourceMode: 'scope', scopeName: 'unsafe scope' }), /ASCII/);
});