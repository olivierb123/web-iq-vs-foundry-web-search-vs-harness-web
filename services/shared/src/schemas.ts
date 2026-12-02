import { z } from 'zod';

export const RouteIdSchema = z.enum(['web-iq', 'foundry-direct', 'foundry-toolbox', 'harness-web', 'search-then-fetch']);
export const SearchRouteIdSchema = z.enum(['web-iq', 'foundry-direct', 'foundry-toolbox']);
export const GatewayReferenceSchema = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/);
export const RequestInputSchema = z.object({
  routeId: RouteIdSchema,
  question: z.string().trim().min(1, 'Enter a public query or reading task.').max(4000),
  url: z.string().default(''), sourceMode: z.enum(['none', 'sites', 'scope']).default('none'),
  includeSites: z.string().max(100000).default(''), excludeSites: z.string().max(100000).default(''),
  scopeName: z.string().default(''), resultTypes: z.array(z.enum(['Web', 'News'])).default([]),
  searchRouteId: SearchRouteIdSchema.default('foundry-direct'),
  selectedUrls: z.array(z.string()).default([]), returnedUrls: z.array(z.string()).default([]),
  sourceSetRef: GatewayReferenceSchema.optional(),
}).strict();
export const RouteCapabilitySchema = z.object({
  id: RouteIdSchema, name: z.string(), layer: z.string(), expectedEngine: z.string(),
  action: z.enum(['Search', 'Fetch', 'Search then fetch']), claimStatus: z.literal('draft-derived-unverified'),
});
export const ScenarioSchema = z.object({ id: z.string(), number: z.string(), name: z.string(), sector: z.string(), input: RequestInputSchema });
export const SourcePolicySchema = z.object({
  mode: z.enum(['none', 'sites', 'scope']), includeSites: z.array(z.string()), excludeSites: z.array(z.string()),
  effectiveIncludeSites: z.array(z.string()), scopeName: z.string().nullable(), failOnMissingScope: z.boolean(),
  precedence: z.literal('exclusion-wins'), scopeApplied: z.literal('unknown'), supportedLimits: z.literal('unverified'),
});
export const RequestPreviewSchema = z.object({
  kind: z.literal('request-preview'), routeId: RouteIdSchema, routeName: z.string(), expectedEngine: z.string(),
  observedEngine: z.literal('unknown'), claimStatus: z.literal('draft-derived-unverified'),
  operation: z.enum(['Search', 'Fetch', 'Search then fetch']), liveEnabled: z.literal(false), sourcePolicy: SourcePolicySchema,
  outboundSteps: z.array(z.object({
    stage: z.enum(['search', 'fetch']), routeId: RouteIdSchema, expectedEngine: z.string(),
    status: z.enum(['preview-only', 'awaiting-source-selection']),
    request: z.object({ method: z.literal('POST'), endpoint: z.string(), body: z.record(z.string(), z.unknown()) }).nullable(),
  })), controls: z.array(z.string()), notice: z.string(),
});
export const CitationSchema = z.object({
  id: z.string(), title: z.string(), url: z.string(), sourceDate: z.string().nullable(), origin: z.literal('returned-provider-evidence'),
}).strict();
export const SourceCandidateSetSchema = z.object({
  reference: GatewayReferenceSchema, expiresAt: z.iso.datetime(), candidates: z.array(CitationSchema).min(1).max(100),
}).strict();
export const NativeToolEventSchema = z.object({ id: z.string(), name: z.string(), status: z.enum(['completed', 'failed', 'unknown']), reportedAt: z.string().nullable() }).strict();
export const ExecutionRecordSchema = z.object({
  kind: z.literal('actual-provider-evidence'), id: z.string(), routeId: RouteIdSchema,
  request: RequestInputSchema.optional(),
  stage: z.enum(['search', 'fetch']).optional(), candidateSet: SourceCandidateSetSchema.optional(),
  sourcePolicyResult: z.object({ requestedMode: z.enum(['none', 'sites', 'scope']), scopeName: z.string().nullable(),
    scopeApplied: z.boolean().nullable() }).strict().optional(),
  status: z.enum(['completed', 'failed', 'partial', 'stopped']), text: z.string(), observedEngine: z.string().nullable(),
  startedAt: z.string().nullable(), completedAt: z.string().nullable(), sourceDate: z.string().nullable(),
  usage: z.object({ inputTokens: z.number().int().nonnegative().nullable(), outputTokens: z.number().int().nonnegative().nullable() }).nullable(),
  citations: z.array(CitationSchema), events: z.array(NativeToolEventSchema),
}).strict().refine(record => !record.request || record.request.routeId === record.routeId, 'Recorded request must match the executed route.')
  .refine(record => !record.candidateSet || (record.routeId === 'search-then-fetch' && record.stage === 'search' && record.status === 'completed'), 'Source candidates belong only to a completed combined search stage.');
export const ConsentEnvelopeSchema = z.object({
  confirmed: z.literal(true), routeId: RouteIdSchema, exactRequest: RequestInputSchema,
  configurationReviewRef: GatewayReferenceSchema, finiteApprovalRef: GatewayReferenceSchema,
  outboundStages: z.array(z.enum(['search', 'fetch'])).min(1).max(2),
}).strict();
export const GatewayErrorCodeSchema = z.enum([
  'LIVE_DISABLED', 'CONFIGURATION_UNVERIFIED', 'CONSENT_REQUIRED', 'APPROVAL_EXHAUSTED',
  'EXECUTION_IN_PROGRESS', 'VALIDATION_ERROR', 'PROVIDER_FAILURE', 'GATEWAY_UNAVAILABLE',
  'ORIGIN_FORBIDDEN', 'NOT_FOUND', 'METHOD_NOT_ALLOWED', 'UNSUPPORTED_MEDIA_TYPE', 'INTERNAL_ERROR',
]);
export const GatewayErrorResponseSchema = z.object({ error: z.object({
  code: GatewayErrorCodeSchema, message: z.string().min(1).max(500), details: z.null(),
}).strict() }).strict();
export const ConfigurationReviewSnapshotSchema = z.object({
  reference: GatewayReferenceSchema, expiresAt: z.iso.datetime(),
}).strict();
export const FiniteApprovalSnapshotSchema = z.object({
  reference: GatewayReferenceSchema, expiresAt: z.iso.datetime(),
  remainingAttempts: z.number().int().nonnegative(), stopped: z.boolean(), running: z.boolean(),
}).strict();
export const GatewayRouteStateSchema = z.object({
  routeId: RouteIdSchema, configurationRef: GatewayReferenceSchema.nullable(),
  review: ConfigurationReviewSnapshotSchema.nullable(), approval: FiniteApprovalSnapshotSchema.nullable(),
}).strict();
export const GatewayHealthResponseSchema = z.object({
  status: z.enum(['healthy', 'degraded']), liveEnabled: z.boolean(),
  configurationStatus: z.enum(['unconfigured', 'unverified', 'reviewed']), providersProbed: z.literal(false),
  routes: z.array(GatewayRouteStateSchema).length(5).refine(routes => new Set(routes.map(route => route.routeId)).size === 5, 'Each route must appear once.'),
}).strict();
export const ConfigurationReviewRequestSchema = z.object({
  route: RouteIdSchema, configurationRef: GatewayReferenceSchema,
}).strict();
export const ConfigurationReviewResponseSchema = z.object({
  route: RouteIdSchema, matches: z.boolean(), supportedCapabilities: z.array(z.string().min(1).max(128)).max(50),
  evidenceStatus: z.enum(['unconfigured', 'unverified', 'reviewed']), checkedAt: z.iso.datetime().nullable(),
  review: ConfigurationReviewSnapshotSchema.nullable(),
}).strict();
export const LiveExecutionRequestSchema = z.object({
  request: RequestInputSchema, approvalRef: GatewayReferenceSchema, consentEnvelope: ConsentEnvelopeSchema,
}).strict();
export const LiveExecutionResponseSchema = z.object({ executionRecord: ExecutionRecordSchema }).strict();
export const ClaimReviewSchema = z.object({ id: z.string(), claim: z.string(), detail: z.string(), status: z.enum(['unverified', 'unresolved']), checkedAt: z.null() });

export type RouteId = z.infer<typeof RouteIdSchema>;
export type SearchRouteId = z.infer<typeof SearchRouteIdSchema>;
export type RequestInput = z.input<typeof RequestInputSchema>;
export type NormalizedRequestInput = z.infer<typeof RequestInputSchema>;
export type RouteCapability = z.infer<typeof RouteCapabilitySchema>;
export type Scenario = z.infer<typeof ScenarioSchema>;
export type RequestPreview = z.infer<typeof RequestPreviewSchema>;
export type ExecutionRecord = z.infer<typeof ExecutionRecordSchema>;
export type Citation = z.infer<typeof CitationSchema>;
export type SourceCandidateSet = z.infer<typeof SourceCandidateSetSchema>;
export type NativeToolEvent = z.infer<typeof NativeToolEventSchema>;
export type ConsentEnvelope = z.infer<typeof ConsentEnvelopeSchema>;
export type GatewayErrorCode = z.infer<typeof GatewayErrorCodeSchema>;
export type GatewayErrorResponse = z.infer<typeof GatewayErrorResponseSchema>;
export type ConfigurationReviewSnapshot = z.infer<typeof ConfigurationReviewSnapshotSchema>;
export type FiniteApprovalSnapshot = z.infer<typeof FiniteApprovalSnapshotSchema>;
export type GatewayRouteState = z.infer<typeof GatewayRouteStateSchema>;
export type GatewayHealthResponse = z.infer<typeof GatewayHealthResponseSchema>;
export type ConfigurationReviewRequest = z.infer<typeof ConfigurationReviewRequestSchema>;
export type ConfigurationReviewResponse = z.infer<typeof ConfigurationReviewResponseSchema>;
export type LiveExecutionRequest = z.infer<typeof LiveExecutionRequestSchema>;
export type LiveExecutionResponse = z.infer<typeof LiveExecutionResponseSchema>;
export type ClaimReview = z.infer<typeof ClaimReviewSchema>;