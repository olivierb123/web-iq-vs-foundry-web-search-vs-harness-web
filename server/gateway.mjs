import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { AS_OF, buildPlan, ROUTES } from '../src/domain.mjs';

export class GatewayError extends Error {
  constructor(message, status = 400, code = 'request_rejected') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function configuration(env = process.env) {
  const bindings = {
    'foundry-direct': 'FOUNDRY_DIRECT', 'foundry-toolbox': 'FOUNDRY_TOOLBOX',
    'harness-web': 'HARNESS_WEB', 'search-then-fetch': 'COMBINED',
  };
  const endpoint = env.FOUNDRY_PROJECT_ENDPOINT ?? '';
  const validEndpoint = /^https:\/\/[a-z\d-]+\.(?:services\.)?ai\.azure\.com\/api\/projects\/[a-z\d_-]+\/?$/i.test(endpoint);
  return {
    liveEnabled: env.LIVE_ENABLED === 'true', approvalFile: env.LIVE_APPROVAL_FILE ?? '',
    endpoint, tenantId: env.AZURE_TENANT_ID || undefined, webiqKey: env.WEBIQ_API_KEY ?? '',
    agents: Object.fromEntries(Object.entries(bindings).map(([routeId, prefix]) => [routeId, {
      name: env[`${prefix}_AGENT_NAME`] ?? '', version: env[`${prefix}_AGENT_VERSION`] ?? '',
    }])),
    routes: ROUTES.map((route) => {
      const configured = route.id === 'web-iq' ? Boolean(env.WEBIQ_API_KEY)
        : validEndpoint && Boolean(env[`${bindings[route.id]}_AGENT_NAME`]) && /^\d+$/.test(env[`${bindings[route.id]}_AGENT_VERSION`] ?? '');
      return { id: route.id, configured, reason: configured ? 'Configured locally; provider definition is checked only on an approved run.'
        : route.id === 'web-iq' ? 'A server-side Web IQ key is required.' : 'An explicit Foundry project endpoint, agent name, and version are required.' };
    }),
  };
}

export function createGate(root, config) {
  let busy = false;
  let releaseLock;
  const stateRoot = path.resolve(root, '.state');
  const filename = path.resolve(root, config.approvalFile || '.state/missing-approval.json');
  function readApproval() {
    if (!filename.startsWith(`${stateRoot}${path.sep}`) || !fs.existsSync(filename)
      || fs.lstatSync(filename).isSymbolicLink() || !fs.realpathSync(filename).startsWith(`${fs.realpathSync(root)}${path.sep}.state${path.sep}`)) {
      throw new GatewayError('A reviewed approval file inside this repository\'s .state folder is required.', 403, 'approval_required');
    }
    const approval = JSON.parse(fs.readFileSync(filename, 'utf8'));
    if (approval.schemaVersion !== 1 || typeof approval.id !== 'string'
      || approval.allowPaidCalls !== true || approval.publicInputsOnly !== true
      || !Number.isSafeInteger(approval.maxAttempts) || approval.maxAttempts < 1 || approval.maxAttempts > 20
      || !Array.isArray(approval.attempts) || approval.attempts.length > approval.maxAttempts
      || !Array.isArray(approval.routes) || !approval.routes.length || approval.routes.some((id) => !ROUTES.some((route) => route.id === id))
      || typeof approval.stopped !== 'boolean' || !Number.isFinite(Date.parse(approval.expiresAt))
      || Date.parse(approval.expiresAt) <= Date.now()) {
      throw new GatewayError('The finite live approval is invalid or expired.', 403, 'approval_invalid');
    }
    return approval;
  }
  function writeApproval(approval) {
    const temporary = `${filename}.${randomUUID()}.tmp`;
    fs.writeFileSync(temporary, `${JSON.stringify(approval, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    fs.renameSync(temporary, filename);
  }
  return {
    status() {
      if (!config.liveEnabled) return { limit: 0, remaining: 0, busy: false, allowedRoutes: [], reason: 'Live calls are disabled.' };
      try {
        const approval = readApproval();
        const stopped = approval.stopped || approval.attempts.some((attempt) => attempt.status !== 'completed') || fs.existsSync(`${filename}.lock`);
        return { limit: approval.maxAttempts, remaining: stopped ? 0 : approval.maxAttempts - approval.attempts.length,
          busy, allowedRoutes: approval.routes, reason: stopped ? 'The approval is stopped or has an unresolved attempt; do not retry.' : '' };
      } catch {
        return { limit: 0, remaining: 0, busy, allowedRoutes: [], reason: 'A valid finite live approval is required.' };
      }
    },
    reserve(routeId) {
      if (!config.liveEnabled) throw new GatewayError('Live calls are disabled.', 403, 'live_disabled');
      if (busy) throw new GatewayError('One provider request is already in progress.', 409, 'busy');
      let descriptor;
      try {
        readApproval();
        descriptor = fs.openSync(`${filename}.lock`, 'wx', 0o600);
        const approval = readApproval();
        if (approval.stopped || approval.attempts.some((attempt) => attempt.status !== 'completed')
          || approval.attempts.length >= approval.maxAttempts || !approval.routes.includes(routeId)) {
          throw new GatewayError('This route has no remaining approved live attempts.', 409, 'approval_closed');
        }
        const attempt = { id: randomUUID(), routeId, startedAt: new Date().toISOString(), status: 'reserved' };
        approval.attempts.push(attempt);
        writeApproval(approval);
        busy = true;
        releaseLock = () => { fs.closeSync(descriptor); fs.unlinkSync(`${filename}.lock`); };
        return attempt;
      } catch (error) {
        if (descriptor !== undefined) { fs.closeSync(descriptor); fs.unlinkSync(`${filename}.lock`); }
        if (error.code === 'EEXIST') throw new GatewayError('An unresolved live-run lock exists. Review it before any new approval.', 409, 'approval_locked');
        if (error instanceof GatewayError) throw error;
        throw new GatewayError('The live approval could not be reserved safely.', 403, 'approval_unavailable');
      }
    },
    finish(attempt, succeeded) {
      try {
        const approval = readApproval();
        const receipt = approval.attempts.find((entry) => entry.id === attempt.id);
        if (!receipt || receipt.status !== 'reserved') throw new Error('Missing reservation');
        receipt.status = succeeded ? 'completed' : 'failed';
        receipt.finishedAt = new Date().toISOString();
        if (!succeeded) approval.stopped = true;
        writeApproval(approval);
      } finally {
        busy = false;
        releaseLock?.();
        releaseLock = undefined;
      }
    },
  };
}

export function createGateway({ root, env = process.env, invoke }) {
  const config = configuration(env);
  const gate = createGate(root, config);
  const app = express();
  app.disable('x-powered-by');
  app.use('/api', (request, response, next) => {
    response.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
    const port = request.socket.localPort;
    const allowed = [`127.0.0.1:${port}`, `localhost:${port}`];
    const host = request.get('host');
    if (!allowed.includes(host) || (request.get('origin') && request.get('origin') !== `http://${host}`)
      || (request.method === 'POST' && request.get('origin') !== `http://${host}`)) {
      return response.status(403).json({ error: 'Only same-origin loopback requests are accepted.', code: 'origin_rejected' });
    }
    next();
  });
  app.use('/api', express.json({ limit: '16kb' }));
  app.get('/api/status', (request, response) => {
    const status = gate.status();
    response.json({ asOf: AS_OF, liveEnabled: config.liveEnabled, ...status,
      routes: config.routes.map((route) => ({ ...route,
        configured: route.configured && (!config.liveEnabled || status.allowedRoutes.includes(route.id)),
        reason: status.reason || route.reason,
      })),
    });
  });
  app.post('/api/run', async (request, response, next) => {
    let attempt;
    let settled = false;
    try {
      if (request.body?.consent !== true) throw new GatewayError('Explicit consent to send this public input is required.', 403, 'consent_required');
      const input = request.body.input;
      let plan;
      try { plan = buildPlan(input ?? {}); } catch (error) { throw new GatewayError(error.message); }
      if (!config.liveEnabled) throw new GatewayError('Live calls are disabled.', 403, 'live_disabled');
      if (!config.routes.find((route) => route.id === plan.routeId)?.configured) {
        throw new GatewayError('The selected route is not configured.', 409, 'route_unconfigured');
      }
      attempt = gate.reserve(plan.routeId);
      const result = await invoke(input, plan, config);
      gate.finish(attempt, result.status === 'completed' && result.evidenceVerified === true);
      settled = true;
      response.json(result);
    } catch (error) {
      if (attempt && !settled) {
        try { gate.finish(attempt, false); } catch { /* The durable reservation remains closed on an uncertain outcome. */ }
      }
      next(error instanceof GatewayError ? error
        : new GatewayError('The provider run failed or could not be verified. The attempt is preserved and approval stopped; no retry was sent.', 502, 'provider_failed'));
    }
  });
  app.use('/api', (request, response) => response.status(404).json({ error: 'Unknown local API route.' }));
  app.use((error, request, response, next) => {
    if (response.headersSent) return next(error);
    response.status(error instanceof GatewayError ? error.status : 400).json({
      error: error instanceof GatewayError ? error.message : 'Invalid local API request.',
      code: error instanceof GatewayError ? error.code : 'invalid_request',
    });
  });
  return { app, gate, config };
}