import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { z as schema } from 'zod';
import {
  buildPlan, ConfigurationReviewRequestSchema, ConfigurationReviewResponseSchema, ExecutionRecordSchema, executionStages,
  FiniteApprovalSnapshotSchema, GatewayHealthResponseSchema, GatewayReferenceSchema, LiveExecutionRequestSchema, RequestInputSchema, RouteIdSchema, SourceCandidateSetSchema,
} from '@app/shared';
import type {
  Citation, ConfigurationReviewResponse, ExecutionApprovalSnapshot, FiniteApprovalSnapshot, GatewayHealthResponse, LiveExecutionResponse,
  NormalizedRequestInput, RequestPreview, RouteId,
} from '@app/shared';
import type { FiniteApprovalInput } from './executionGate.ts';
import { GatewayError } from './errors.ts';
import { FoundryTransport } from './foundryTransport.ts';
import type { FoundryTransportOptions } from './foundryTransport.ts';
import { verifyFoundryReadback } from './foundryReview.ts';
import { normalizeFoundryResponse } from './foundryEvidence.ts';
import { freezeSnapshot, MAX_AUTHORITY_TTL_MS, MAX_SELECTED_SOURCES, parseOperatorConfig } from './operatorConfig.ts';
import type { FoundryRoute, OperatorConfig } from './operatorConfig.ts';
import { approvedReaderUrls, safeCitationUrl } from './publicEgress.ts';
import { WebIqTransport } from './webIqTransport.ts';
import type { WebIqTransportOptions } from './webIqTransport.ts';

const MAX_CANDIDATE_SETS = 100;
type ProviderRoute = FoundryRoute | 'web-iq';
export interface RealGatewayOptions extends FoundryTransportOptions { readonly webIq?: WebIqTransportOptions }
const allowanceInput = schema.object({
  route: RouteIdSchema, configurationReviewRef: GatewayReferenceSchema,
  maxAttempts: schema.number().int().min(1).max(1000), expiresAt: schema.number().int().positive(),
}).strict();
interface Review {
  readonly route: RouteId;
  readonly reference: string;
  readonly revision: string;
  readonly expiresAt: number;
  readonly fingerprints: ReadonlyMap<ProviderRoute, string>;
}
interface Allowance {
  readonly reference: string;
  readonly review: Review;
  readonly expiresAt: number;
  remainingAttempts: number | null;
  running: boolean;
  stopped: boolean;
}
interface CandidateReceipt {
  readonly reference: string;
  readonly review: Review;
  readonly expiresAt: number;
  readonly request: Readonly<NormalizedRequestInput>;
  readonly citations: readonly Citation[];
}

export interface RealGatewayController {
  health(): GatewayHealthResponse;
  reviewConfiguration(input: unknown): Promise<ConfigurationReviewResponse>;
  execute(input?: unknown): Promise<LiveExecutionResponse>;
  recoverCompletedExecution(): Promise<LiveExecutionResponse>;
}
export interface LocalOperatorAuthority {
  issueFiniteApproval(input: FiniteApprovalInput): FiniteApprovalSnapshot;
  resumeManualTesting(): { manualTestingEnabled: true; stopped: false };
  stop(): void;
}
export interface RealGatewayComposition {
  readonly controller: RealGatewayController;
  readonly operator: LocalOperatorAuthority;
}

export function handleOperatorCommand(input: unknown, operator: LocalOperatorAuthority): FiniteApprovalSnapshot | { stopped: true } | { manualTestingEnabled: true; stopped: false } {
  const parsed = schema.discriminatedUnion('command', [
    allowanceInput.extend({ command: schema.literal('approve') }).strict(),
    schema.object({ command: schema.literal('stop') }).strict(),
    schema.object({ command: schema.literal('resume-manual') }).strict(),
  ]).safeParse(input);
  if (!parsed.success) throw new GatewayError('VALIDATION_ERROR');
  if (parsed.data.command === 'stop') { operator.stop(); return { stopped: true }; }
  if (parsed.data.command === 'resume-manual') return operator.resumeManualTesting();
  const { command: ignoredCommand, ...allowance } = parsed.data;
  if (ignoredCommand !== 'approve') throw new GatewayError('VALIDATION_ERROR');
  return operator.issueFiniteApproval(allowance);
}

function baseRequest(request: NormalizedRequestInput): Readonly<NormalizedRequestInput> {
  const snapshot = RequestInputSchema.parse(request);
  snapshot.selectedUrls = [];
  snapshot.returnedUrls = [];
  delete snapshot.sourceSetRef;
  return freezeSnapshot(snapshot);
}

class ConfiguredGateway {
  readonly #config: Readonly<OperatorConfig>;
  readonly #transport: FoundryTransport;
  readonly #webIq: WebIqTransport | undefined;
  readonly #clock: () => number;
  readonly #references = new Map<RouteId, string>();
  readonly #reviews = new Map<RouteId, Review>();
  readonly #allowances = new Map<RouteId, Allowance>();
  readonly #candidates = new Map<string, CandidateReceipt>();
  #running = false;
  #reviewing = false;
  #generation = 0;
  #stopped = false;
  #completedExecution?: Readonly<LiveExecutionResponse>;

  constructor(config: Readonly<OperatorConfig>, options: RealGatewayOptions) {
    this.#config = config;
    this.#clock = options.now ?? Date.now;
    this.#transport = new FoundryTransport(config, options);
    this.#webIq = config.webIq ? new WebIqTransport(config, () => this.#transport.readWebIqResource(),
      { ...options.webIq, fetch: options.webIq?.fetch ?? options.fetch }) : undefined;
    if (this.#webIq) this.#references.set('web-iq', `config_${randomUUID()}`);
    this.#references.set('foundry-direct', `config_${randomUUID()}`);
    if (config.agents.toolbox) this.#references.set('foundry-toolbox', `config_${randomUUID()}`);
    if (config.agents.reader) {
      this.#references.set('harness-web', `config_${randomUUID()}`);
      this.#references.set('search-then-fetch', `config_${randomUUID()}`);
    }
  }

  #now(): number {
    const now = this.#clock();
    if (!Number.isSafeInteger(now) || now < 0 || now > 8_640_000_000_000_000 - MAX_AUTHORITY_TTL_MS) throw new GatewayError('INTERNAL_ERROR');
    return now;
  }

  #currentReview(route: RouteId): Review | undefined {
    const review = this.#reviews.get(route);
    return review && review.expiresAt > this.#now() && review.revision === this.#config.revision ? review : undefined;
  }

  #invalidate(route: RouteId): void {
    this.#reviews.delete(route);
    const allowance = this.#allowances.get(route);
    if (allowance) allowance.stopped = true;
    if (route !== 'search-then-fetch') {
      this.#reviews.delete('search-then-fetch');
      const combined = this.#allowances.get('search-then-fetch');
      if (combined) combined.stopped = true;
    }
    this.#candidates.clear();
  }

  stop(): void {
    this.#generation += 1;
    this.#stopped = true;
    for (const route of RouteIdSchema.options) this.#invalidate(route);
  }

  resumeManualTesting(): { manualTestingEnabled: true; stopped: false } {
    if (!this.#config.manualTestingEnabled || !this.#config.operatorExecutionEnabled) throw new GatewayError('LIVE_DISABLED');
    if (this.#running || this.#reviewing) throw new GatewayError('EXECUTION_IN_PROGRESS');
    this.stop();
    this.#stopped = false;
    return { manualTestingEnabled: true, stopped: false };
  }

  #allowanceSnapshot(allowance: Allowance): ExecutionApprovalSnapshot {
    return {
      reference: allowance.reference, expiresAt: new Date(allowance.expiresAt).toISOString(),
      stopped: allowance.stopped || this.#stopped || allowance.expiresAt <= this.#now() || this.#currentReview(allowance.review.route) !== allowance.review,
      running: allowance.running,
      ...(allowance.remainingAttempts === null ? { mode: 'manual' as const, remainingAttempts: null }
        : { remainingAttempts: allowance.remainingAttempts }),
    };
  }

  health(): GatewayHealthResponse {
    const routes = RouteIdSchema.options.map(routeId => {
      const review = this.#currentReview(routeId);
      const allowance = this.#allowances.get(routeId);
      return {
        routeId, configurationRef: this.#references.get(routeId) ?? null,
        review: review ? { reference: review.reference, expiresAt: new Date(review.expiresAt).toISOString() } : null,
        approval: allowance ? this.#allowanceSnapshot(allowance) : null,
      };
    });
    const configurationStatus = routes.some(route => route.review !== null) ? 'reviewed' : 'unverified';
    return GatewayHealthResponseSchema.parse({
      status: this.#stopped || (!this.#config.manualTestingEnabled && configurationStatus !== 'reviewed') ? 'degraded' : 'healthy', configurationStatus,
      liveEnabled: this.#config.operatorExecutionEnabled && !this.#stopped
        && routes.some(route => route.review && route.approval && !route.approval.stopped
          && (route.approval.remainingAttempts === null || route.approval.remainingAttempts > 0)),
      ...(this.#config.manualTestingEnabled ? { manualTestingEnabled: true } : {}),
      providersProbed: false, routes,
    });
  }

  async reviewConfiguration(input: unknown): Promise<ConfigurationReviewResponse> {
    const parsed = ConfigurationReviewRequestSchema.safeParse(input);
    if (!parsed.success) throw new GatewayError('VALIDATION_ERROR');
    if (this.#running || this.#reviewing) throw new GatewayError('EXECUTION_IN_PROGRESS');
    const { route, configurationRef } = parsed.data;
    this.#invalidate(route);
    const configured = this.#references.has(route);
    const unverified = (checkedAt: string | null = null): ConfigurationReviewResponse => ({
      route, matches: false, supportedCapabilities: [], evidenceStatus: configured ? 'unverified' : 'unconfigured', checkedAt, review: null,
    });
    if (!configured || this.#references.get(route) !== configurationRef) return unverified();
    const generation = this.#generation;
    const expiresAt = this.#now() + this.#config.reviewTtlMs;
    const required: ProviderRoute[] = route === 'search-then-fetch' ? [this.#config.combinedSearchRoute, 'harness-web'] : [route];
    const fingerprints = new Map<ProviderRoute, string>();
    this.#reviewing = true;
    try {
      for (const providerRoute of required) {
        if (providerRoute === 'web-iq') {
          if (!this.#webIq) throw new GatewayError('CONFIGURATION_UNVERIFIED');
          fingerprints.set(providerRoute, (await this.#webIq.review()).fingerprint);
          continue;
        }
        const readback = await this.#transport.readback(providerRoute);
        fingerprints.set(providerRoute, verifyFoundryReadback(this.#config, providerRoute, readback).fingerprint);
      }
      if (generation !== this.#generation || expiresAt <= this.#now()) return unverified(new Date(this.#now()).toISOString());
      const review: Review = Object.freeze({ route, reference: `review_${randomUUID()}`, revision: this.#config.revision, expiresAt, fingerprints });
      this.#reviews.set(route, review);
      if (this.#config.manualTestingEnabled && this.#config.operatorExecutionEnabled && !this.#stopped
        && (route !== 'harness-web' || this.#config.nativeFetchMode)) {
        this.#allowances.set(route, { reference: `manual_${randomUUID()}`, review, expiresAt,
          remainingAttempts: null, running: false, stopped: false });
      }
      return ConfigurationReviewResponseSchema.parse({
        route, matches: true, evidenceStatus: 'reviewed', checkedAt: new Date(this.#now()).toISOString(),
        supportedCapabilities: route === 'web-iq' ? ['search', 'source-controls', 'standalone-api', 'operator-confirmed-resource-binding']
          : route === 'harness-web' ? this.#config.nativeFetchMode
          ? ['fetch', 'native-web-fetch', 'managed-egress-policy', 'redirect-chain-unknown', 'http-status-unknown']
          : ['reader-definition', 'managed-egress-policy']
          : route === 'search-then-fetch' ? this.#config.nativeFetchMode
            ? ['search', 'fetch', 'server-owned-candidates', 'native-web-fetch', 'redirect-chain-unknown', 'http-status-unknown']
            : ['search', 'server-owned-candidates', 'reader-definition'] : ['search'],
        review: { reference: review.reference, expiresAt: new Date(expiresAt).toISOString() },
      });
    } catch (error) {
      if (error instanceof GatewayError && error.code === 'CONFIGURATION_UNVERIFIED') return unverified(new Date(this.#now()).toISOString());
      throw new GatewayError('GATEWAY_UNAVAILABLE');
    } finally { this.#reviewing = false; }
  }

  issueFiniteApproval(input: FiniteApprovalInput): FiniteApprovalSnapshot {
    if (!this.#config.operatorExecutionEnabled) throw new GatewayError('LIVE_DISABLED');
    if (this.#running || this.#reviewing) throw new GatewayError('EXECUTION_IN_PROGRESS');
    const parsed = allowanceInput.safeParse(input);
    if (!parsed.success) throw new GatewayError('VALIDATION_ERROR');
    if (parsed.data.route === 'harness-web' && !this.#config.nativeFetchMode) throw new GatewayError('GATEWAY_UNAVAILABLE');
    const review = this.#currentReview(parsed.data.route);
    if (!review || review.reference !== parsed.data.configurationReviewRef) throw new GatewayError('CONFIGURATION_UNVERIFIED');
    const now = this.#now();
    if (parsed.data.expiresAt <= now || parsed.data.expiresAt > review.expiresAt || parsed.data.expiresAt > now + MAX_AUTHORITY_TTL_MS) {
      throw new GatewayError('APPROVAL_EXHAUSTED');
    }
    const previous = this.#allowances.get(parsed.data.route);
    if (previous) previous.stopped = true;
    const allowance: Allowance = {
      reference: `approval_${randomUUID()}`, review, expiresAt: parsed.data.expiresAt,
      remainingAttempts: parsed.data.maxAttempts, running: false, stopped: false,
    };
    this.#allowances.set(parsed.data.route, allowance);
    this.#stopped = false;
    return FiniteApprovalSnapshotSchema.parse(this.#allowanceSnapshot(allowance));
  }

  #candidateSelection(request: NormalizedRequestInput, review: Review): CandidateReceipt {
    const receipt = request.sourceSetRef ? this.#candidates.get(request.sourceSetRef) : undefined;
    if (!receipt || receipt.review !== review || receipt.expiresAt <= this.#now()
      || !isDeepStrictEqual(baseRequest(request), receipt.request) || request.selectedUrls.length > MAX_SELECTED_SOURCES) {
      throw new GatewayError('VALIDATION_ERROR');
    }
    const returned = receipt.citations.map(citation => citation.url);
    const selected = request.selectedUrls.map(safeCitationUrl);
    if (new Set(selected).size !== selected.length || selected.some(url => !returned.includes(url))
      || (request.returnedUrls.length && !isDeepStrictEqual(request.returnedUrls.map(safeCitationUrl), returned))) throw new GatewayError('VALIDATION_ERROR');
    approvedReaderUrls(selected);
    return receipt;
  }

  async recoverCompletedExecution(): Promise<LiveExecutionResponse> {
    if (this.#running || this.#reviewing) throw new GatewayError('EXECUTION_IN_PROGRESS');
    const registration = this.#config.completedResponse;
    if (!registration) throw new GatewayError('GATEWAY_UNAVAILABLE');
    if (this.#completedExecution) return this.#completedExecution;
    this.#reviewing = true;
    try {
      const returned = await this.#transport.readCompletedResponse();
      const executionRecord = ExecutionRecordSchema.parse({ ...normalizeFoundryResponse('foundry-direct', returned, this.#config),
        request: registration.request });
      this.#completedExecution = freezeSnapshot({ executionRecord });
      return this.#completedExecution;
    } finally { this.#reviewing = false; }
  }

  async execute(input?: unknown): Promise<LiveExecutionResponse> {
    if (!this.#config.operatorExecutionEnabled || this.#stopped) throw new GatewayError('LIVE_DISABLED');
    const parsed = LiveExecutionRequestSchema.safeParse(input);
    if (!parsed.success) throw new GatewayError(parsed.error.issues.every(issue => issue.path[0] === 'consentEnvelope') ? 'CONSENT_REQUIRED' : 'VALIDATION_ERROR');
    const { request, approvalRef, consentEnvelope } = parsed.data;
    if (request.routeId === 'search-then-fetch' && request.searchRouteId !== this.#config.combinedSearchRoute) {
      throw new GatewayError('GATEWAY_UNAVAILABLE');
    }
    const review = this.#currentReview(request.routeId);
    if (!review) throw new GatewayError('CONFIGURATION_UNVERIFIED');
    if (this.#running || this.#reviewing) throw new GatewayError('EXECUTION_IN_PROGRESS');
    const allowance = this.#allowances.get(request.routeId);
    if (!allowance || allowance.reference !== approvalRef || allowance.review !== review || allowance.stopped
      || allowance.expiresAt <= this.#now() || (allowance.remainingAttempts !== null && allowance.remainingAttempts <= 0)) throw new GatewayError('APPROVAL_EXHAUSTED');
    let plan: RequestPreview;
    const stages = executionStages(request);
    let receipt: CandidateReceipt | undefined;
    try {
      if (request.routeId === 'search-then-fetch') {
        if (stages[0] === 'search' && (request.sourceSetRef || request.returnedUrls.length)) throw new GatewayError('VALIDATION_ERROR');
        if (stages[0] === 'fetch') receipt = this.#candidateSelection(request, review);
      }
      plan = buildPlan(receipt ? { ...request, returnedUrls: receipt.citations.map(citation => citation.url) } : request);
    } catch (error) {
      if (error instanceof GatewayError) throw error;
      throw new GatewayError('VALIDATION_ERROR');
    }
    if (consentEnvelope.routeId !== request.routeId || consentEnvelope.configurationReviewRef !== review.reference
      || consentEnvelope.finiteApprovalRef !== allowance.reference || !isDeepStrictEqual(request, consentEnvelope.exactRequest)
      || !isDeepStrictEqual(stages, consentEnvelope.outboundStages)) throw new GatewayError('CONSENT_REQUIRED');
    if (stages[0] === 'fetch' && !this.#config.nativeFetchMode) throw new GatewayError('GATEWAY_UNAVAILABLE');
    if (!plan.outboundSteps.some(step => step.stage === stages[0])) throw new GatewayError('VALIDATION_ERROR');
    for (const [reference, candidate] of this.#candidates) if (candidate.expiresAt <= this.#now()) this.#candidates.delete(reference);
    if (request.routeId === 'search-then-fetch' && stages[0] === 'search' && this.#candidates.size >= MAX_CANDIDATE_SETS) throw new GatewayError('GATEWAY_UNAVAILABLE');
    const providerRoute = stages[0] === 'fetch' ? 'harness-web'
      : request.routeId === 'search-then-fetch' ? this.#config.combinedSearchRoute : request.routeId;
    const fingerprint = review.fingerprints.get(providerRoute);
    if (!fingerprint) throw new GatewayError('CONFIGURATION_UNVERIFIED');
    const snapshot = freezeSnapshot(RequestInputSchema.parse(request));
    if (allowance.remainingAttempts !== null) allowance.remainingAttempts -= 1;
    if (receipt) this.#candidates.delete(receipt.reference);
    allowance.running = true;
    this.#running = true;
    let phase: 'dispatch' | 'normalization' = 'dispatch';
    try {
      let returned: unknown;
      if (providerRoute === 'web-iq') {
        if (!this.#webIq) throw new GatewayError('GATEWAY_UNAVAILABLE');
        returned = await this.#webIq.invoke(snapshot, fingerprint);
      } else returned = await this.#transport.invoke(providerRoute, snapshot, fingerprint);
      if (this.#currentReview(request.routeId) !== review || this.#stopped || allowance.stopped) throw new GatewayError('PROVIDER_FAILURE');
      phase = 'normalization';
      const normalized = providerRoute === 'web-iq' ? ExecutionRecordSchema.parse(returned)
        : normalizeFoundryResponse(providerRoute, returned, this.#config, snapshot);
      const executionRecord = ExecutionRecordSchema.parse({ ...normalized, routeId: request.routeId, stage: stages[0], request: snapshot });
      if (request.routeId === 'search-then-fetch' && stages[0] === 'search') {
        const expiresAt = Math.min(review.expiresAt, this.#now() + this.#config.candidateTtlMs);
        const candidate: CandidateReceipt = freezeSnapshot({ reference: `sources_${randomUUID()}`, review, expiresAt,
          request: baseRequest(snapshot), citations: normalized.citations.map(citation => ({ ...citation })) });
        executionRecord.candidateSet = SourceCandidateSetSchema.parse({ reference: candidate.reference,
          expiresAt: new Date(expiresAt).toISOString(), candidates: candidate.citations });
        this.#candidates.set(candidate.reference, candidate);
      }
      return { executionRecord: ExecutionRecordSchema.parse(executionRecord) };
    } catch (error) {
      if (this.#config.manualTestingEnabled && allowance.remainingAttempts === null) this.#invalidate(request.routeId);
      else this.stop();
      process.stderr.write(`${JSON.stringify({ kind: 'foundry_execution_stopped', phase,
        code: error instanceof GatewayError ? error.code : 'INTERNAL_ERROR' })}\n`);
      throw new GatewayError('PROVIDER_FAILURE');
    } finally { allowance.running = false; this.#running = false; }
  }
}

export function createRealGatewayController(input: unknown, options: RealGatewayOptions = {}): RealGatewayComposition {
  const configured = new ConfiguredGateway(parseOperatorConfig(input), options);
  return Object.freeze({
    controller: Object.freeze({ health: configured.health.bind(configured), reviewConfiguration: configured.reviewConfiguration.bind(configured), execute: configured.execute.bind(configured),
      recoverCompletedExecution: configured.recoverCompletedExecution.bind(configured) }),
    operator: Object.freeze({ issueFiniteApproval: configured.issueFiniteApproval.bind(configured),
      resumeManualTesting: configured.resumeManualTesting.bind(configured), stop: configured.stop.bind(configured) }),
  });
}