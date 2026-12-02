import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { configuration, createGate, createGateway } from '../server/gateway.mjs';
import { SCENARIOS } from '../src/domain.mjs';

function fixture(context, changes = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'web-grounding-test-'));
  fs.mkdirSync(path.join(root, '.state'));
  const filename = path.join(root, '.state', 'approval.json');
  const approval = { schemaVersion: 1, id: 'synthetic-test-approval', allowPaidCalls: true,
    publicInputsOnly: true, routes: ['web-iq'], maxAttempts: 2, attempts: [], stopped: false,
    expiresAt: new Date(Date.now() + 60_000).toISOString(), ...changes };
  fs.writeFileSync(filename, JSON.stringify(approval));
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return { root, filename, env: { LIVE_ENABLED: 'true', LIVE_APPROVAL_FILE: '.state/approval.json', WEBIQ_API_KEY: 'synthetic-not-a-credential' } };
}

test('default configuration has all five routes and no live calls or credentials', () => {
  const config = configuration({});
  assert.equal(config.liveEnabled, false);
  assert.equal(config.routes.length, 5);
  assert.equal(config.routes.some((route) => route.configured), false);
  assert.deepEqual(createGate('/unread/path', config).status().remaining, 0);
});

test('approval reservations survive creating a new gate and failures stop remaining attempts', (context) => {
  const data = fixture(context);
  const config = configuration(data.env);
  const gate = createGate(data.root, config);
  const first = gate.reserve('web-iq');
  assert.equal(gate.status().busy, true);
  assert.throws(() => gate.reserve('web-iq'), /already in progress/);
  gate.finish(first, true);
  const restarted = createGate(data.root, config);
  assert.equal(restarted.status().remaining, 1);
  const second = restarted.reserve('web-iq');
  restarted.finish(second, false);
  assert.equal(restarted.status().remaining, 0);
  assert.equal(JSON.parse(fs.readFileSync(data.filename)).stopped, true);
});

test('unknown, expired, wrong-route, and unresolved approvals cannot run', (context) => {
  const data = fixture(context, { expiresAt: '2020-01-01T00:00:00Z' });
  assert.throws(() => createGate(data.root, configuration(data.env)).reserve('web-iq'), /expired/);
  const valid = fixture(context);
  const gate = createGate(valid.root, configuration(valid.env));
  assert.throws(() => gate.reserve('harness-web'), /no remaining approved/);
  gate.reserve('web-iq');
  const restarted = createGate(valid.root, configuration(valid.env));
  assert.equal(restarted.status().remaining, 0);
  assert.throws(() => restarted.reserve('web-iq'), /unresolved live-run lock/);
});

test('approval paths outside this repository state folder are not read', (context) => {
  const data = fixture(context);
  const gate = createGate(data.root, configuration({ ...data.env, LIVE_APPROVAL_FILE: '../private/approval.json' }));
  assert.equal(gate.status().remaining, 0);
  assert.throws(() => gate.reserve('web-iq'), /inside this repository/);
});

async function serve(context, options) {
  const gateway = createGateway(options);
  const server = gateway.app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  context.after(() => new Promise((resolve) => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  return { ...gateway, origin, post: (body, extra = {}) => fetch(`${origin}/api/run`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin, ...extra }, body: JSON.stringify(body),
  }) };
}

test('local status is provider-free and live-disabled runs never invoke the adapter', async (context) => {
  let calls = 0;
  const gateway = await serve(context, { root: '.', env: {}, invoke: () => { calls += 1; } });
  const status = await fetch(`${gateway.origin}/api/status`);
  assert.equal(status.headers.get('cache-control'), 'no-store');
  assert.equal((await status.json()).remaining, 0);
  const response = await gateway.post({ input: SCENARIOS[0], consent: true });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).code, 'live_disabled');
  assert.equal(calls, 0);
});

test('consent and same-origin checks reject requests before any adapter call', async (context) => {
  let calls = 0;
  const data = fixture(context);
  const gateway = await serve(context, { ...data, invoke: () => { calls += 1; } });
  assert.equal((await gateway.post({ input: SCENARIOS[0] })).status, 403);
  assert.equal((await gateway.post({ input: SCENARIOS[0], consent: true }, { Origin: 'https://untrusted.example' })).status, 403);
  assert.equal(calls, 0);
  assert.equal(gateway.gate.status().remaining, 2);
});

test('synthetic adapter success is recorded once, without saving public input or credentials', async (context) => {
  const data = fixture(context);
  let calls = 0;
  const gateway = await serve(context, { ...data, invoke: async () => {
    calls += 1;
    return { status: 'completed', evidenceVerified: true, outputText: 'SYNTHETIC TEST ONLY' };
  } });
  assert.equal((await gateway.post({ input: SCENARIOS[0], consent: true })).status, 200);
  assert.equal(calls, 1);
  const ledger = fs.readFileSync(data.filename, 'utf8');
  assert.doesNotMatch(ledger, /banking regulators|synthetic-not-a-credential/);
  assert.equal(JSON.parse(ledger).attempts[0].status, 'completed');
});

test('adapter errors and partial evidence stop the durable approval without retry', async (context) => {
  for (const partial of [false, true]) {
    const data = fixture(context);
    let calls = 0;
    const gateway = await serve(context, { ...data, invoke: async () => {
      calls += 1;
      if (!partial) throw new Error('SECRET DETAIL MUST NOT REACH CLIENT');
      return { status: 'partial', evidenceVerified: false };
    } });
    const response = await gateway.post({ input: SCENARIOS[0], consent: true });
    assert.equal(response.status, partial ? 200 : 502);
    assert.doesNotMatch(await response.text(), /SECRET DETAIL/);
    assert.equal((await gateway.post({ input: SCENARIOS[0], consent: true })).status, 409);
    assert.equal(calls, 1);
    assert.equal(gateway.gate.status().remaining, 0);
  }
});