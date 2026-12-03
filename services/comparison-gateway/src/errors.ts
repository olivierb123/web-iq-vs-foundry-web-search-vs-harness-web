import { ProviderDiagnosticSchema } from '@app/shared';
import type { GatewayErrorCode, GatewayErrorResponse, ProviderDiagnostic } from '@app/shared';

const errors: Record<GatewayErrorCode, { status: number; message: string }> = {
  LIVE_DISABLED: { status: 409, message: 'Live execution is disabled.' },
  CONFIGURATION_UNVERIFIED: { status: 409, message: 'The route requires a current, independently reviewed configuration.' },
  CONSENT_REQUIRED: { status: 403, message: 'Consent must match the exact request, review, approval, and outbound stages.' },
  APPROVAL_EXHAUSTED: { status: 403, message: 'A current, unused finite approval is required.' },
  EXECUTION_IN_PROGRESS: { status: 409, message: 'An execution is already in progress.' },
  VALIDATION_ERROR: { status: 422, message: 'The request is invalid or contains unsupported controls.' },
  PROVIDER_FAILURE: { status: 502, message: 'The provider did not return valid, permitted execution evidence. Live execution has stopped.' },
  CONTENT_FILTERED: { status: 422, message: 'The provider blocked this response under its content-safety policy. No blocked content is displayed.' },
  WEB_EVIDENCE_MISSING: { status: 502, message: 'The provider returned no verifiable searched and cited answer. No grounded result is available.' },
  WEB_IQ_BAD_REQUEST: { status: 502, message: 'Web IQ rejected the request (HTTP 400). The provider did not accept the query or source options.' },
  GATEWAY_UNAVAILABLE: { status: 503, message: 'This execution path is unavailable pending separately reviewed safety evidence.' },
  ORIGIN_FORBIDDEN: { status: 403, message: 'Only same-origin requests using a literal loopback or localhost authority are permitted.' },
  NOT_FOUND: { status: 404, message: 'The requested API route does not exist.' },
  METHOD_NOT_ALLOWED: { status: 405, message: 'The HTTP method is not supported for this route.' },
  UNSUPPORTED_MEDIA_TYPE: { status: 415, message: 'Use application/json with UTF-8 encoding.' },
  INTERNAL_ERROR: { status: 500, message: 'The local gateway could not complete the request.' },
};

export class GatewayError extends Error {
  readonly code: GatewayErrorCode;
  readonly status: number;
  readonly details: ProviderDiagnostic | null;

  constructor(code: GatewayErrorCode, status = errors[code].status, details: ProviderDiagnostic | null = null) {
    super(errors[code].message);
    this.name = 'GatewayError';
    this.code = code;
    this.status = status;
    this.details = details ? ProviderDiagnosticSchema.parse(details) : null;
  }
}

export function sanitizeError(error: unknown): { status: number; body: GatewayErrorResponse } {
  const code = error instanceof GatewayError ? error.code : 'INTERNAL_ERROR';
  return {
    status: error instanceof GatewayError ? error.status : errors.INTERNAL_ERROR.status,
    body: { error: { code, message: errors[code].message, details: error instanceof GatewayError ? error.details : null } },
  };
}