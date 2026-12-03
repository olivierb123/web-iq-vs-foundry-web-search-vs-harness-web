import type { ClaimReview, ConfigurationReviewRequest, ConfigurationReviewResponse, DemoRunRequest, DemoStatusResponse, ExecutionRecord, GatewayHealthResponse, LiveExecutionRequest, LiveExecutionResponse, RequestInput, RequestPreview, RouteCapability, RouteId, Scenario, SOURCE_GUIDE } from '@app/shared';

export interface WorkbenchCatalog {
  asOf: string;
  routes: readonly RouteCapability[];
  scenarios: readonly Scenario[];
  sourceGuide: typeof SOURCE_GUIDE;
  claims: readonly ClaimReview[];
}

export interface OfflineClient {
  getCatalog(): WorkbenchCatalog;
  getDraft(): string;
  createInput(routeId: RouteId, question?: string): RequestInput;
  buildPreview(input: RequestInput): RequestPreview;
  listExecutions(): readonly ExecutionRecord[];
  validatePublicUrl(value: string): string;
}

export interface GatewayClient {
  getDemoStatus(): Promise<DemoStatusResponse>;
  runDemo(request: DemoRunRequest): Promise<LiveExecutionResponse>;
  getGatewayHealth(): Promise<GatewayHealthResponse>;
  reviewConfiguration(request: ConfigurationReviewRequest): Promise<ConfigurationReviewResponse>;
  executeLive(request: LiveExecutionRequest): Promise<LiveExecutionResponse>;
  recoverCompletedExecution?(): Promise<LiveExecutionResponse>;
}

export interface ApiClient extends OfflineClient, GatewayClient {}