import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { z as schema } from 'zod';
import {
  buildPlan, ConfigurationReviewRequestSchema, ConfigurationReviewResponseSchema, ExecutionRecordSchema, executionStages,
  GatewayHealthResponseSchema, GatewayReferenceSchema, getRoute, LiveExecutionRequestSchema,
  RequestInputSchema, RouteIdSchema, validatePublicUrl,
} from '@app/shared';
import type {
  ConfigurationReviewResponse, FiniteApprovalSnapshot, GatewayHealthResponse, LiveExecutionResponse,
  NormalizedRequestInput, RequestPreview, RouteId,
} from '@app/shared';
import { GatewayError } from './errors.ts';

const MAX_AUTHORITY_TTL_MS = 15 * 60 * 1000;
const identitySchema = schema.object({
  routeId: RouteIdSchema, configurationRef: GatewayReferenceSchema,
  identity: GatewayReferenceSchema, revision: GatewayReferenceSchema,
}).strict();
const verificationSchema = schema.object({
  kind: schema.literal('SYNTHETIC_TEST_VERIFICATION'), verified: schema.boolean(), configuration: identitySchema,
  expectedEngine: schema.string().min(1).max(128), engineIdentity: GatewayReferenceSchema,
  harnessIdentity: schema.literal('microsoft_copilot_preview').nullable(),
  supportedCapabilities: schema.array(schema.string().min(1).max(128)).max(50),
  allowedEventNames: schema.array(schema.string().min(1).max(128)).max(50),
}).strict();
const readinessSchema = schema.object({
  kind: schema.literal('SYNTHETIC_TEST_READINESS'), ready: schema.boolean(), configuration: identitySchema,
  configurationReviewRef: GatewayReferenceSchema, outboundStages: schema.array(schema.enum(['search', 'fetch'])).min(1).max(2),
  publicEgressVerified: schema.boolean(), sourcePolicyVerified: schema.boolean(),
}).strict();
const approvalInputSchema = schema.object({
  route: RouteIdSchema, configurationReviewRef: GatewayReferenceSchema,
  maxAttempts: schema.number().int().min(1).max(1000), expiresAt: schema.number().int().positive(),
}).strict();

export type SyntheticConfigurationIdentity = schema.infer<typeof identitySchema>;
export type SyntheticVerification = schema.infer<typeof verificationSchema>;
export type SyntheticReadiness = schema.infer<typeof readinessSchema>;
export type FiniteApprovalInput = schema.infer<typeof approvalInputSchema>;
export interface SyntheticExecutionContext {
  readonly configuration: Readonly<SyntheticConfigurationIdentity>;
  readonly configurationReviewRef: string;
  readonly request: NormalizedRequestInput;
  readonly plan: RequestPreview;
}
export interface SyntheticProviderAdapter {
  readonly kind: 'SYNTHETIC_TEST_PROVIDER';
  review(configuration: Readonly<SyntheticConfigurationIdentity>, expectation: Readonly<{
    expectedEngine: string; harnessIdentity: 'microsoft_copilot_preview' | null;
  }>): Promise<unknown>;
  readiness(context: SyntheticExecutionContext): unknown;
  execute(context: SyntheticExecutionContext): Promise<unknown>;
}
export type SyntheticConfiguration = SyntheticConfigurationIdentity & { readonly provider: SyntheticProviderAdapter };
export interface SyntheticControllerOptions {
  readonly liveEnabled?: boolean;
  readonly configurations?: readonly SyntheticConfiguration[];
  readonly now?: () => number;
  readonly reviewTtlMs?: number;
}

interface BoundConfiguration {
  readonly identity: Readonly<SyntheticConfigurationIdentity>;
  readonly provider: Readonly<SyntheticProviderAdapter>;
}
interface ReviewedConfiguration {
  readonly reference: string;
  readonly expiresAt: number;
  readonly configuration: BoundConfiguration;
  readonly verification: SyntheticVerification;
}
interface FiniteApproval {
  readonly reference: string;
  readonly review: ReviewedConfiguration;
  readonly expiresAt: number;
  remainingAttempts: number;
  stopped: boolean;
  running: boolean;
}

function freezeSnapshot<Value>(value: Value): Value {
  if (value !== null && typeof value === 'object') {
    for (const nested of Object.values(value)) freezeSnapshot(nested);
    Object.freeze(value);
  }
  return value;
}

function unverifiedReview(route: RouteId, configured: boolean, checkedAt: string | null = null): ConfigurationReviewResponse {
  return {
    route, matches: false, supportedCapabilities: [], evidenceStatus: configured ? 'unverified' : 'unconfigured',
    checkedAt, review: null,
  };
}

class LocalGatewayController {
  readonly #testOnly: boolean;
  readonly #enabled: boolean;
  readonly #clock: () => number;
  readonly #reviewTtlMs: number;
  readonly #configurations = new Map<RouteId, BoundConfiguration>();
  readonly #reviews = new Map<RouteId, ReviewedConfiguration>();
  readonly #reviewVersions = new Map<RouteId, number>();
  readonly #approvals = new Map<RouteId, FiniteApproval>();
  #running: string | null = null;
  #stopped = false;

  constructor(options: SyntheticControllerOptions = {}, testOnly = false) {
    this.#testOnly = testOnly;
    this.#enabled = testOnly && options.liveEnabled === true;
    this.#clock = options.now ?? Date.now;
    this.#reviewTtlMs = options.reviewTtlMs ?? 5 * 60 * 1000;
    if (!Number.isSafeInteger(this.#reviewTtlMs) || this.#reviewTtlMs <= 0 || this.#reviewTtlMs > MAX_AUTHORITY_TTL_MS) {
      throw new GatewayError('VALIDATION_ERROR');
    }
    for (const configuration of options.configurations ?? []) this.replaceSyntheticConfiguration(configuration);
  }

  #now(): number {
    const now = this.#clock();
    if (!Number.isSafeInteger(now) || now < 0 || now > 8_640_000_000_000_000 - MAX_AUTHORITY_TTL_MS) {
      throw new GatewayError('INTERNAL_ERROR');
    }
    return now;
  }

  #currentReview(route: RouteId): ReviewedConfiguration | undefined {
    const review = this.#reviews.get(route);
    return review && review.expiresAt > this.#now() && review.configuration === this.#configurations.get(route) ? review : undefined;
  }

  #invalidateRoute(route: RouteId): void {
    this.#reviewVersions.set(route, (this.#reviewVersions.get(route) ?? 0) + 1);
    this.#reviews.delete(route);
    const approval = this.#approvals.get(route);
    if (approval) approval.stopped = true;
  }

  #stopAll(): void {
    this.#stopped = true;
    for (const route of RouteIdSchema.options) this.#invalidateRoute(route);
  }

  #approvalSnapshot(approval: FiniteApproval, now: number): FiniteApprovalSnapshot {
    return {
      reference: approval.reference, expiresAt: new Date(approval.expiresAt).toISOString(),
      remainingAttempts: approval.remainingAttempts, running: approval.running,
      stopped: approval.stopped || this.#stopped || approval.expiresAt <= now
        || this.#currentReview(approval.review.configuration.identity.routeId) !== approval.review,
    };
  }

  health(): GatewayHealthResponse {
    const now = this.#now();
    const routes = RouteIdSchema.options.map(routeId => {
      const configuration = this.#configurations.get(routeId);
      const review = this.#currentReview(routeId);
      const approval = this.#approvals.get(routeId);
      return {
        routeId, configurationRef: configuration?.identity.configurationRef ?? null,
        review: review ? { reference: review.reference, expiresAt: new Date(review.expiresAt).toISOString() } : null,
        approval: approval ? this.#approvalSnapshot(approval, now) : null,
      };
    });
    const configurationStatus = this.#configurations.size === 0 ? 'unconfigured'
      : routes.every(route => route.configurationRef === null || route.review !== null) ? 'reviewed' : 'unverified';
    return GatewayHealthResponseSchema.parse({
      status: this.#stopped || configurationStatus === 'unverified' ? 'degraded' : 'healthy',
      liveEnabled: this.#enabled && !this.#stopped, configurationStatus, providersProbed: false, routes,
    });
  }

  replaceSyntheticConfiguration(configuration: SyntheticConfiguration): void {
    if (!this.#testOnly) throw new GatewayError('LIVE_DISABLED');
    if (this.#running) throw new GatewayError('EXECUTION_IN_PROGRESS');
    const { provider, ...identity } = configuration;
    const parsed = identitySchema.safeParse(identity);
    if (!parsed.success || provider?.kind !== 'SYNTHETIC_TEST_PROVIDER'
      || typeof provider.review !== 'function' || typeof provider.readiness !== 'function' || typeof provider.execute !== 'function') {
      throw new GatewayError('VALIDATION_ERROR');
    }
    this.#invalidateRoute(parsed.data.routeId);
    this.#configurations.set(parsed.data.routeId, Object.freeze({
      identity: freezeSnapshot(parsed.data),
      provider: Object.freeze({
        kind: provider.kind, review: provider.review.bind(provider),
        readiness: provider.readiness.bind(provider), execute: provider.execute.bind(provider),
      }),
    }));
  }

  async reviewConfiguration(rawInput: unknown): Promise<ConfigurationReviewResponse> {
    const parsed = ConfigurationReviewRequestSchema.safeParse(rawInput);
    if (!parsed.success) throw new GatewayError('VALIDATION_ERROR');
    if (this.#running) throw new GatewayError('EXECUTION_IN_PROGRESS');
    const { route, configurationRef } = parsed.data;
    this.#invalidateRoute(route);
    const version = this.#reviewVersions.get(route);
    const configuration = this.#configurations.get(route);
    if (!configuration || configuration.identity.configurationRef !== configurationRef) return unverifiedReview(route, Boolean(configuration));
    const expectation = Object.freeze({
      expectedEngine: getRoute(route).expectedEngine,
      harnessIdentity: route === 'harness-web' || route === 'search-then-fetch' ? 'microsoft_copilot_preview' as const : null,
    });
    let returned: unknown;
    try { returned = await configuration.provider.review(configuration.identity, expectation); }
    catch { throw new GatewayError('GATEWAY_UNAVAILABLE'); }
    const checkedAt = new Date(this.#now()).toISOString();
    const verified = verificationSchema.safeParse(returned);
    const stages = route === 'search-then-fetch' ? ['search', 'fetch'] : [route === 'harness-web' ? 'fetch' : 'search'];
    if (this.#reviewVersions.get(route) !== version || this.#configurations.get(route) !== configuration
      || !verified.success || !verified.data.verified || !isDeepStrictEqual(verified.data.configuration, configuration.identity)
      || verified.data.expectedEngine !== expectation.expectedEngine || verified.data.harnessIdentity !== expectation.harnessIdentity
      || !stages.every(stage => verified.data.supportedCapabilities.includes(stage))) {
      return unverifiedReview(route, this.#configurations.has(route), checkedAt);
    }
    const review: ReviewedConfiguration = {
      reference: `review_${randomUUID()}`, expiresAt: this.#now() + this.#reviewTtlMs,
      configuration, verification: freezeSnapshot(verified.data),
    };
    this.#reviews.set(route, review);
    return ConfigurationReviewResponseSchema.parse({
      route, matches: true, supportedCapabilities: review.verification.supportedCapabilities,
      evidenceStatus: 'reviewed', checkedAt, review: { reference: review.reference, expiresAt: new Date(review.expiresAt).toISOString() },
    });
  }

  issueFiniteApproval(rawInput: FiniteApprovalInput): FiniteApprovalSnapshot {
    if (!this.#testOnly || !this.#enabled) throw new GatewayError('LIVE_DISABLED');
    if (this.#running) throw new GatewayError('EXECUTION_IN_PROGRESS');
    const parsed = approvalInputSchema.safeParse(rawInput);
    if (!parsed.success) throw new GatewayError('VALIDATION_ERROR');
    const input = parsed.data;
    const review = this.#currentReview(input.route);
    if (!review || review.reference !== input.configurationReviewRef) throw new GatewayError('CONFIGURATION_UNVERIFIED');
    const now = this.#now();
    if (input.expiresAt <= now || input.expiresAt > review.expiresAt || input.expiresAt > now + MAX_AUTHORITY_TTL_MS) {
      throw new GatewayError('APPROVAL_EXHAUSTED');
    }
    const previous = this.#approvals.get(input.route);
    if (previous) previous.stopped = true;
    const approval: FiniteApproval = {
      reference: `approval_${randomUUID()}`, review, expiresAt: input.expiresAt,
      remainingAttempts: input.maxAttempts, running: false, stopped: false,
    };
    this.#approvals.set(input.route, approval);
    this.#stopped = false;
    return this.#approvalSnapshot(approval, now);
  }

  async execute(rawInput?: unknown): Promise<LiveExecutionResponse> {
    if (!this.#enabled || this.#stopped) throw new GatewayError('LIVE_DISABLED');
    const parsed = LiveExecutionRequestSchema.safeParse(rawInput);
    if (!parsed.success) {
      const consentOnly = parsed.error.issues.every(issue => issue.path[0] === 'consentEnvelope');
      throw new GatewayError(consentOnly ? 'CONSENT_REQUIRED' : 'VALIDATION_ERROR');
    }
    const { request, approvalRef, consentEnvelope } = parsed.data;
    let plan: RequestPreview;
    try { plan = buildPlan(request); }
    catch { throw new GatewayError('VALIDATION_ERROR'); }
    const review = this.#currentReview(request.routeId);
    if (!review) throw new GatewayError('CONFIGURATION_UNVERIFIED');
    if (this.#running) throw new GatewayError('EXECUTION_IN_PROGRESS');
    const approval = this.#approvals.get(request.routeId);
    if (!approval || approval.reference !== approvalRef || approval.review !== review || approval.stopped
      || approval.expiresAt <= this.#now() || approval.remainingAttempts <= 0) throw new GatewayError('APPROVAL_EXHAUSTED');
    const stages = executionStages(request);
    if (consentEnvelope.routeId !== request.routeId || consentEnvelope.configurationReviewRef !== review.reference
      || consentEnvelope.finiteApprovalRef !== approval.reference || !isDeepStrictEqual(request, consentEnvelope.exactRequest)
      || !isDeepStrictEqual(stages, consentEnvelope.outboundStages)) throw new GatewayError('CONSENT_REQUIRED');
    if (request.routeId === 'search-then-fetch' || request.routeId === 'harness-web') throw new GatewayError('GATEWAY_UNAVAILABLE');
    const context = freezeSnapshot({
      configuration: review.configuration.identity, configurationReviewRef: review.reference,
      request: RequestInputSchema.parse(request), plan,
    });
    let readiness: unknown;
    try { readiness = review.configuration.provider.readiness(context); }
    catch {
      this.#invalidateRoute(request.routeId);
      throw new GatewayError('CONFIGURATION_UNVERIFIED');
    }
    const ready = readinessSchema.safeParse(readiness);
    if (!ready.success || !ready.data.ready || !ready.data.publicEgressVerified || !ready.data.sourcePolicyVerified
      || !isDeepStrictEqual(ready.data.configuration, review.configuration.identity)
      || ready.data.configurationReviewRef !== review.reference || !isDeepStrictEqual(ready.data.outboundStages, stages)
      || ((request.sourceMode !== 'none' || request.resultTypes.length > 0) && !review.verification.supportedCapabilities.includes('source-policy'))) {
      this.#invalidateRoute(request.routeId);
      throw new GatewayError('CONFIGURATION_UNVERIFIED');
    }
    if (this.#running) throw new GatewayError('EXECUTION_IN_PROGRESS');
    if (this.#currentReview(request.routeId) !== review) throw new GatewayError('CONFIGURATION_UNVERIFIED');
    if (this.#approvals.get(request.routeId) !== approval || approval.stopped || approval.expiresAt <= this.#now()
      || approval.remainingAttempts <= 0) throw new GatewayError('APPROVAL_EXHAUSTED');
    approval.remainingAttempts -= 1;
    approval.running = true;
    this.#running = approval.reference;
    try {
      const returned = await review.configuration.provider.execute(context);
      const record = ExecutionRecordSchema.safeParse(returned);
      if (!record.success || record.data.routeId !== request.routeId
        || (record.data.observedEngine !== null && record.data.observedEngine !== review.verification.engineIdentity)
        || record.data.events.some(event => !review.verification.allowedEventNames.includes(event.name))
        || (record.data.status === 'completed' && record.data.events.some(event => event.status !== 'completed'))) {
        throw new GatewayError('PROVIDER_FAILURE');
      }
      for (const citation of record.data.citations) validatePublicUrl(citation.url);
      const executionRecord = ExecutionRecordSchema.parse({ ...record.data, request: RequestInputSchema.parse(context.request) });
      if (executionRecord.status !== 'completed') this.#stopAll();
      return { executionRecord };
    } catch {
      this.#stopAll();
      throw new GatewayError('PROVIDER_FAILURE');
    } finally {
      approval.running = false;
      this.#running = null;
    }
  }
}

export type GatewayController = LocalGatewayController;

export function createGatewayController(): GatewayController {
  return new LocalGatewayController();
}

export function createSyntheticTestController(options: SyntheticControllerOptions): GatewayController {
  if (process.env.NODE_ENV !== 'test') throw new GatewayError('LIVE_DISABLED');
  return new LocalGatewayController(options, true);
}