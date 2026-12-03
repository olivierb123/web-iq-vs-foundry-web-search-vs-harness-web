import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { DemoRunRequestSchema, DemoStatusResponseSchema, ExecutionRecordSchema, RequestInputSchema, RouteIdSchema, SourceCandidateSetSchema, buildPlan } from '@app/shared';
import type { Citation, DemoStatusResponse, LiveExecutionResponse, NormalizedRequestInput, RouteId } from '@app/shared';
import { GatewayError } from './errors.ts';
import { createGatewayController } from './executionGate.ts';
import { FoundryTransport } from './foundryTransport.ts';
import { normalizeFoundryResponse } from './foundryEvidence.ts';
import { verifyFoundryReadback } from './foundryReview.ts';
import { MAX_SELECTED_SOURCES, freezeSnapshot, parseOperatorConfig } from './operatorConfig.ts';
import type { FoundryRoute, OperatorConfig } from './operatorConfig.ts';
import { approvedReaderUrls, safeCitationUrl } from './publicEgress.ts';
import type { LocalOperatorAuthority, RealGatewayOptions } from './realExecutionGate.ts';
import { WebIqTransport } from './webIqTransport.ts';

type ProviderRoute = FoundryRoute | 'web-iq';
interface Sources {
  reference: string;
  expiresAt: number;
  request: Readonly<NormalizedRequestInput>;
  citations: readonly Citation[];
  fingerprints: ReadonlyMap<ProviderRoute, string>;
}

function searchRequest(request: NormalizedRequestInput): Readonly<NormalizedRequestInput> {
  const snapshot = RequestInputSchema.parse(request);
  snapshot.selectedUrls = [];
  snapshot.returnedUrls = [];
  delete snapshot.sourceSetRef;
  return freezeSnapshot(snapshot);
}

class DemoApi {
  readonly #config: Readonly<OperatorConfig>;
  readonly #transport: FoundryTransport;
  readonly #webIq: WebIqTransport | undefined;
  readonly #clock: () => number;
  readonly #sources = new Map<string, Sources>();
  #running = false;
  #stopped = false;
  #generation = 0;

  constructor(config: Readonly<OperatorConfig>, options: RealGatewayOptions) {
    this.#config = config;
    this.#clock = options.now ?? Date.now;
    this.#transport = new FoundryTransport(config, options);
    this.#webIq = config.webIq ? new WebIqTransport(config, () => this.#transport.readWebIqResource(),
      { ...options.webIq, fetch: options.webIq?.fetch ?? options.fetch }) : undefined;
  }

  #configured(route: RouteId): boolean {
    if (route === 'web-iq') return Boolean(this.#webIq);
    if (route === 'foundry-toolbox') return Boolean(this.#config.agents.toolbox);
    if (route === 'harness-web' || route === 'search-then-fetch') return Boolean(this.#config.agents.reader && this.#config.nativeFetchMode);
    return true;
  }

  status(): DemoStatusResponse {
    return DemoStatusResponseSchema.parse({ ready: this.#config.manualTestingEnabled && this.#config.operatorExecutionEnabled && !this.#stopped,
      routes: RouteIdSchema.options.map(routeId => ({ routeId, configured: this.#configured(routeId) })) });
  }

  stop(): void {
    this.#stopped = true;
    this.#generation += 1;
    this.#sources.clear();
  }

  resume(): { manualTestingEnabled: true; stopped: false } {
    if (!this.#config.manualTestingEnabled || !this.#config.operatorExecutionEnabled) throw new GatewayError('LIVE_DISABLED');
    if (this.#running) throw new GatewayError('EXECUTION_IN_PROGRESS');
    this.stop();
    this.#stopped = false;
    return { manualTestingEnabled: true, stopped: false };
  }

  async #fingerprints(route: RouteId): Promise<ReadonlyMap<ProviderRoute, string>> {
    const required: ProviderRoute[] = route === 'search-then-fetch' ? [this.#config.combinedSearchRoute, 'harness-web'] : [route];
    const fingerprints = new Map<ProviderRoute, string>();
    for (const provider of required) {
      if (provider === 'web-iq') {
        if (!this.#webIq) throw new GatewayError('CONFIGURATION_UNVERIFIED');
        fingerprints.set(provider, (await this.#webIq.review()).fingerprint);
      } else {
        const returned = await this.#transport.readback(provider);
        fingerprints.set(provider, verifyFoundryReadback(this.#config, provider, returned).fingerprint);
      }
    }
    return fingerprints;
  }

  #selectedSources(request: NormalizedRequestInput): Sources {
    const sources = request.sourceSetRef ? this.#sources.get(request.sourceSetRef) : undefined;
    if (!sources || sources.expiresAt <= this.#clock() || !isDeepStrictEqual(searchRequest(request), sources.request)
      || request.selectedUrls.length > MAX_SELECTED_SOURCES) throw new GatewayError('VALIDATION_ERROR');
    const returned = sources.citations.map(citation => citation.url);
    const selected = request.selectedUrls.map(safeCitationUrl);
    if (new Set(selected).size !== selected.length || selected.some(url => !returned.includes(url))
      || (request.returnedUrls.length && !isDeepStrictEqual(request.returnedUrls.map(safeCitationUrl), returned))) throw new GatewayError('VALIDATION_ERROR');
    approvedReaderUrls(selected);
    return sources;
  }

  async run(input: unknown): Promise<LiveExecutionResponse> {
    if (!this.status().ready) throw new GatewayError('LIVE_DISABLED');
    const parsed = DemoRunRequestSchema.safeParse(input);
    if (!parsed.success) throw new GatewayError(parsed.error.issues.every(issue => issue.path[0] === 'consent') ? 'CONSENT_REQUIRED' : 'VALIDATION_ERROR');
    if (this.#running) throw new GatewayError('EXECUTION_IN_PROGRESS');
    const { request, consent } = parsed.data;
    if (!this.#configured(request.routeId) || (request.routeId === 'search-then-fetch' && request.searchRouteId !== this.#config.combinedSearchRoute)) {
      throw new GatewayError('GATEWAY_UNAVAILABLE');
    }
    const stage = consent.outboundStages[0];
    let sources: Sources | undefined;
    if (request.routeId === 'search-then-fetch') {
      if (stage === 'fetch') sources = this.#selectedSources(request);
      else if (request.sourceSetRef || request.returnedUrls.length) throw new GatewayError('VALIDATION_ERROR');
    }
    const plan = buildPlan(sources ? { ...request, returnedUrls: sources.citations.map(citation => citation.url) } : request);
    if (!plan.outboundSteps.some(step => step.stage === stage)) throw new GatewayError('VALIDATION_ERROR');
    for (const [reference, candidate] of this.#sources) if (candidate.expiresAt <= this.#clock()) this.#sources.delete(reference);
    if (request.routeId === 'search-then-fetch' && stage === 'search' && this.#sources.size >= 100) throw new GatewayError('GATEWAY_UNAVAILABLE');
    if (sources) this.#sources.delete(sources.reference);
    const generation = this.#generation;
    const snapshot = freezeSnapshot(RequestInputSchema.parse(request));
    this.#running = true;
    try {
      const fingerprints = await this.#fingerprints(request.routeId);
      if (sources && !isDeepStrictEqual(fingerprints, sources.fingerprints)) throw new GatewayError('CONFIGURATION_UNVERIFIED');
      if (generation !== this.#generation || this.#stopped) throw new GatewayError('LIVE_DISABLED');
      const provider: ProviderRoute = stage === 'fetch' ? 'harness-web'
        : request.routeId === 'search-then-fetch' ? this.#config.combinedSearchRoute : request.routeId;
      const fingerprint = fingerprints.get(provider);
      if (!fingerprint) throw new GatewayError('CONFIGURATION_UNVERIFIED');
      const returned = provider === 'web-iq' ? await this.#webIq!.invoke(snapshot, fingerprint)
        : await this.#transport.invoke(provider, snapshot, fingerprint);
      if (generation !== this.#generation || this.#stopped) throw new GatewayError('LIVE_DISABLED');
      const normalized = provider === 'web-iq' ? ExecutionRecordSchema.parse(returned)
        : normalizeFoundryResponse(provider, returned, this.#config, snapshot);
      const executionRecord = ExecutionRecordSchema.parse({ ...normalized, request: snapshot, routeId: request.routeId, stage });
      if (request.routeId === 'search-then-fetch' && stage === 'search') {
        const candidate: Sources = { reference: `sources_${randomUUID()}`, expiresAt: this.#clock() + this.#config.candidateTtlMs,
          request: searchRequest(snapshot), citations: normalized.citations.map(citation => ({ ...citation })), fingerprints };
        executionRecord.candidateSet = SourceCandidateSetSchema.parse({ reference: candidate.reference,
          expiresAt: new Date(candidate.expiresAt).toISOString(), candidates: candidate.citations });
        this.#sources.set(candidate.reference, candidate);
      }
      return { executionRecord };
    } catch (error) {
      process.stderr.write(`${JSON.stringify({ kind: 'demo_request_failed', route: request.routeId, stage,
        code: error instanceof GatewayError ? error.code : 'INTERNAL_ERROR' })}\n`);
      throw error instanceof GatewayError ? error : new GatewayError('PROVIDER_FAILURE');
    } finally { this.#running = false; }
  }
}

export function createDemoApi(input: unknown, options: RealGatewayOptions = {}) {
  const api = new DemoApi(parseOperatorConfig(input), options);
  const disabled = createGatewayController();
  const operator: LocalOperatorAuthority = Object.freeze({ stop: api.stop.bind(api), resumeManualTesting: api.resume.bind(api),
    issueFiniteApproval: () => { throw new GatewayError('LIVE_DISABLED'); } });
  return Object.freeze({ controller: Object.freeze({ health: disabled.health.bind(disabled),
    reviewConfiguration: disabled.reviewConfiguration.bind(disabled), execute: disabled.execute.bind(disabled),
    demoStatus: api.status.bind(api), runDemo: api.run.bind(api) }), operator });
}