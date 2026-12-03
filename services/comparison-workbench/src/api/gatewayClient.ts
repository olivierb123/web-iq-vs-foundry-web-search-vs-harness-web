import { ConfigurationReviewRequestSchema, ConfigurationReviewResponseSchema, DemoRunRequestSchema, DemoStatusResponseSchema, GatewayErrorResponseSchema, GatewayHealthResponseSchema, LiveExecutionRequestSchema, LiveExecutionResponseSchema, buildPlan, executionStages, validatePublicUrl } from '@app/shared';
import type { GatewayErrorCode, LiveExecutionRequest, ProviderDiagnostic } from '@app/shared';
import type { GatewayClient } from './types';

const errorMessages: Record<GatewayErrorCode, string> = {
  LIVE_DISABLED: 'Live execution is disabled.',
  CONFIGURATION_UNVERIFIED: 'Configuration is not reviewed.',
  CONSENT_REQUIRED: 'Exact request consent is required.',
  APPROVAL_EXHAUSTED: 'Finite approval is unavailable or exhausted.',
  EXECUTION_IN_PROGRESS: 'An execution is already in progress.',
  VALIDATION_ERROR: 'Invalid gateway request.',
  PROVIDER_FAILURE: 'Execution failed. Check gateway before continuing.',
  CONTENT_FILTERED: 'The provider blocked this response under its content-safety policy. No blocked content is displayed.',
  WEB_EVIDENCE_MISSING: 'The provider did not return web-search evidence and citations for this request.',
  WEB_IQ_BAD_REQUEST: 'Web IQ rejected the request (HTTP 400). The query or source options were not accepted.',
  GATEWAY_UNAVAILABLE: 'Gateway unavailable.',
  ORIGIN_FORBIDDEN: 'Gateway access is not allowed.',
  NOT_FOUND: 'Gateway unavailable.',
  METHOD_NOT_ALLOWED: 'Gateway unavailable.',
  UNSUPPORTED_MEDIA_TYPE: 'Invalid gateway request.',
  INTERNAL_ERROR: 'Gateway unavailable.',
};

export class GatewayClientError extends Error {
  readonly code: GatewayErrorCode;
  readonly diagnostic: ProviderDiagnostic | null;

  constructor(code: GatewayErrorCode, message = errorMessages[code], diagnostic: ProviderDiagnostic | null = null) {
    super(message);
    this.name = 'GatewayClientError';
    this.code = code;
    this.diagnostic = diagnostic;
  }
}

function providerErrorMessage(diagnostic: ProviderDiagnostic): string {
  const reason = diagnostic.code === 'Unknown' ? 'No recognized provider error code is available' : diagnostic.code;
  const parameter = diagnostic.parameter ? ` Parameter: ${diagnostic.parameter}.` : '';
  const scope = diagnostic.code === 'HandlerInvalidInput' && diagnostic.parameter === 'scopeName'
    ? ' The saved Scope was rejected. Check that it exists for this Web IQ AppID, or explicitly choose website filters.' : '';
  const trace = diagnostic.traceId ? ` Trace: ${diagnostic.traceId}.` : '';
  return `Web IQ returned HTTP ${diagnostic.httpStatus}: ${reason}.${parameter}${scope}${trace}`;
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
    const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? (path === '/api/live/execute' || path === '/api/run' ? 90000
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
        if (error.success) {
          const diagnostic = error.data.error.details;
          throw new GatewayClientError(error.data.error.code, diagnostic ? providerErrorMessage(diagnostic) : undefined, diagnostic);
        }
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
    getDemoStatus: () => send('/api/status', DemoStatusResponseSchema),
    runDemo: async request => {
      const body = parseRequest(DemoRunRequestSchema, request);
      try { buildPlan(body.request); } catch { throw new GatewayClientError('VALIDATION_ERROR'); }
      const response = await send('/api/run', LiveExecutionResponseSchema, body).catch((error: unknown) => {
        if (error instanceof GatewayClientError) {
          if (error.diagnostic) throw error;
          const messages: Partial<Record<GatewayErrorCode, string>> = {
            PROVIDER_FAILURE: 'The provider request failed. No automatic retry was made.',
            GATEWAY_UNAVAILABLE: 'The server or provider is unavailable.',
            CONFIGURATION_UNVERIFIED: 'The server could not validate the provider settings.',
            LIVE_DISABLED: 'The demo server is not enabled.',
          };
          if (messages[error.code]) throw new GatewayClientError(error.code, messages[error.code]);
        }
        throw error;
      });
      const record = response.executionRecord;
      if (record.routeId !== body.request.routeId || (record.stage && record.stage !== body.consent.outboundStages[0])
        || !record.request || JSON.stringify(record.request) !== JSON.stringify(body.request)) {
        throw new GatewayClientError('GATEWAY_UNAVAILABLE', 'The server returned a mismatched request result.');
      }
      return response;
    },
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