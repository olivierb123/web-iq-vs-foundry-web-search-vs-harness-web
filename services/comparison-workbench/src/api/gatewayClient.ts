import { ConfigurationReviewRequestSchema, ConfigurationReviewResponseSchema, GatewayErrorResponseSchema, GatewayHealthResponseSchema, LiveExecutionRequestSchema, LiveExecutionResponseSchema, buildPlan, executionStages, validatePublicUrl } from '@app/shared';
import type { GatewayErrorCode, LiveExecutionRequest } from '@app/shared';
import type { GatewayClient } from './types';

const errorMessages: Record<GatewayErrorCode, string> = {
  LIVE_DISABLED: 'Live execution is disabled.',
  CONFIGURATION_UNVERIFIED: 'Configuration is not reviewed.',
  CONSENT_REQUIRED: 'Exact request consent is required.',
  APPROVAL_EXHAUSTED: 'Finite approval is unavailable or exhausted.',
  EXECUTION_IN_PROGRESS: 'An execution is already in progress.',
  VALIDATION_ERROR: 'Invalid gateway request.',
  PROVIDER_FAILURE: 'Execution failed. Check gateway before continuing.',
  GATEWAY_UNAVAILABLE: 'Gateway unavailable.',
  ORIGIN_FORBIDDEN: 'Gateway access is not allowed.',
  NOT_FOUND: 'Gateway unavailable.',
  METHOD_NOT_ALLOWED: 'Gateway unavailable.',
  UNSUPPORTED_MEDIA_TYPE: 'Invalid gateway request.',
  INTERNAL_ERROR: 'Gateway unavailable.',
};

export class GatewayClientError extends Error {
  readonly code: GatewayErrorCode;

  constructor(code: GatewayErrorCode, message = errorMessages[code]) {
    super(message);
    this.name = 'GatewayClientError';
    this.code = code;
  }
}

function parseRequest<Output>(schema: { parse(value: unknown): Output }, value: unknown): Output {
  try {
    return schema.parse(value);
  } catch {
    throw new GatewayClientError('VALIDATION_ERROR');
  }
}

function parseLiveRequest(value: unknown): LiveExecutionRequest {
  const body = parseRequest(LiveExecutionRequestSchema, value);
  try {
    buildPlan(body.request);
    const request = body.request;
    const consent = body.consentEnvelope;
    if (consent.routeId !== request.routeId || consent.finiteApprovalRef !== body.approvalRef || JSON.stringify(consent.exactRequest) !== JSON.stringify(request) || JSON.stringify(consent.outboundStages) !== JSON.stringify(executionStages(request))) throw new Error('Invalid consent binding.');
    if (request.routeId === 'search-then-fetch') {
      if (request.selectedUrls.length) {
        if (!request.sourceSetRef || request.selectedUrls.length > 5 || request.returnedUrls.length > 100 || request.selectedUrls.some(url => !request.returnedUrls.includes(url))) throw new Error('Invalid source selection.');
        if (new Set(request.selectedUrls.map(validatePublicUrl)).size !== request.selectedUrls.length || new Set(request.returnedUrls.map(validatePublicUrl)).size !== request.returnedUrls.length) throw new Error('Duplicate source selection.');
      } else if (request.sourceSetRef || request.returnedUrls.length) throw new Error('Search cannot reuse a source set.');
    }
  } catch {
    throw new GatewayClientError('VALIDATION_ERROR');
  }
  return body;
}

export function createGatewayClient(options: { fetch?: typeof globalThis.fetch; timeoutMs?: number } = {}): GatewayClient {
  const fetchRequest: typeof globalThis.fetch = options.fetch ?? ((input, init) => globalThis.fetch(input, init));

  async function send<Output>(path: string, schema: { parse(value: unknown): Output }, body?: unknown): Promise<Output> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? (path === '/api/live/execute' ? 90000
      : path === '/api/executions/completed' ? 30000 : 10000));
    try {
      const response = await fetchRequest(path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: body === undefined ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: 'no-store',
        credentials: 'omit',
        mode: 'same-origin',
        redirect: 'error',
        signal: controller.signal,
      });
      const contentType = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
      if (contentType !== 'application/json') throw new GatewayClientError('GATEWAY_UNAVAILABLE', 'Gateway returned an invalid response.');
      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        throw new GatewayClientError('GATEWAY_UNAVAILABLE', 'Gateway returned an invalid response.');
      }
      if (!response.ok) {
        const error = GatewayErrorResponseSchema.safeParse(payload);
        if (error.success) throw new GatewayClientError(error.data.error.code);
        throw new GatewayClientError('GATEWAY_UNAVAILABLE', 'Gateway returned an invalid response.');
      }
      try {
        return schema.parse(payload);
      } catch {
        throw new GatewayClientError('GATEWAY_UNAVAILABLE', 'Gateway returned an invalid response.');
      }
    } catch (error) {
      if (error instanceof GatewayClientError) throw error;
      throw new GatewayClientError('GATEWAY_UNAVAILABLE');
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    getGatewayHealth: () => send('/api/health', GatewayHealthResponseSchema),
    recoverCompletedExecution: () => send('/api/executions/completed', LiveExecutionResponseSchema),
    reviewConfiguration: async request => {
      const body = parseRequest(ConfigurationReviewRequestSchema, request);
      const response = await send('/api/configuration/review', ConfigurationReviewResponseSchema, body);
      if (response.route !== body.route) throw new GatewayClientError('GATEWAY_UNAVAILABLE', 'Gateway returned an invalid response.');
      return response;
    },
    executeLive: async request => {
      const body = parseLiveRequest(request);
      const response = await send('/api/live/execute', LiveExecutionResponseSchema, body);
      const record = response.executionRecord;
      if (record.routeId !== body.request.routeId || (record.stage && record.stage !== executionStages(body.request)[0]) || (record.request && JSON.stringify(record.request) !== JSON.stringify(body.request))) throw new GatewayClientError('GATEWAY_UNAVAILABLE', 'Gateway returned an invalid response.');
      if (record.candidateSet) {
        try {
          const urls = record.candidateSet.candidates.map(candidate => validatePublicUrl(candidate.url));
          if (new Set(urls).size !== urls.length) throw new Error('Duplicate candidate URLs.');
        } catch {
          throw new GatewayClientError('GATEWAY_UNAVAILABLE', 'Gateway returned an invalid response.');
        }
      }
      return response;
    },
  };
}