import { createContext, useContext } from 'react';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import { LiveExecutionResponseSchema } from '@app/shared';
import type { ExecutionRecord, LiveExecutionResponse, RouteId } from '@app/shared';
import type { WorkbenchCatalog } from './api';
import type { GatewayClient } from './api/types';
import { GatewayClientError } from './api/gatewayClient';
import type { PreviewDataState } from './api/previewState';
import type { EditorState, GatewayHealthCheck, GatewayReview } from './editorState';

export interface GatewayState {
  health: GatewayHealthCheck | null;
  review: GatewayReview | null;
  pending: 'health' | 'review' | 'execute' | 'recovery' | null;
  message: string | null;
}

export function clearGatewayHealth(state: GatewayState, now: number): GatewayState {
  const review = state.review;
  const expiresAt = Date.parse(review?.response.review?.expiresAt ?? '');
  return { ...state, health: null, review: review?.response.matches && review.response.evidenceStatus === 'reviewed'
    && Number.isFinite(now) && Number.isFinite(expiresAt) && expiresAt > now ? review : null };
}

export async function runGatewayAction(inFlight: RefObject<boolean>, action: () => Promise<void>): Promise<void> {
  if (inFlight.current) return;
  inFlight.current = true;
  try {
    await action();
  } finally {
    inFlight.current = false;
  }
}

export async function prepareManualGateway(client: Pick<GatewayClient, 'getGatewayHealth' | 'reviewConfiguration'>,
  routeId: RouteId, previousReview: GatewayReview | null): Promise<{ health: GatewayHealthCheck; review: GatewayReview }> {
  let response = await client.getGatewayHealth();
  if (!response.manualTestingEnabled) throw new GatewayClientError('LIVE_DISABLED');
  if (response.status !== 'healthy') throw new GatewayClientError('LIVE_DISABLED', 'Gateway is paused by the operator.');
  const route = response.routes.find(candidate => candidate.routeId === routeId);
  if (!route?.configurationRef) throw new GatewayClientError('GATEWAY_UNAVAILABLE', 'This route is not configured.');
  let review = previousReview;
  if (!review || review.configurationRef !== route.configurationRef || review.response.route !== routeId
    || !review.response.matches || review.response.evidenceStatus !== 'reviewed'
    || !route.review || review.response.review?.reference !== route.review.reference
    || Date.parse(route.review.expiresAt) <= Date.now() || route.approval?.stopped
    || route.approval?.remainingAttempts !== null) {
    const reviewed = await client.reviewConfiguration({ route: routeId, configurationRef: route.configurationRef });
    if (!reviewed.matches || reviewed.evidenceStatus !== 'reviewed' || !reviewed.review) {
      throw new GatewayClientError('CONFIGURATION_UNVERIFIED', 'The server could not validate this route.');
    }
    review = { configurationRef: route.configurationRef, response: reviewed };
    response = await client.getGatewayHealth();
  }
  const current = response.routes.find(candidate => candidate.routeId === routeId);
  if (!response.manualTestingEnabled || !response.liveEnabled || response.status !== 'healthy'
    || !current?.approval || current.approval.stopped || current.approval.running
    || current.approval.remainingAttempts !== null || !current.review
    || current.review.reference !== review.response.review?.reference
    || Date.parse(current.review.expiresAt) <= Date.now() || Date.parse(current.approval.expiresAt) <= Date.now()) {
    throw new GatewayClientError('CONFIGURATION_UNVERIFIED', 'The server could not prepare this request.');
  }
  return { health: { response, receivedAt: Date.now() }, review };
}

export function upsertExecution(records: readonly ExecutionRecord[], response: LiveExecutionResponse): readonly ExecutionRecord[] {
  const { executionRecord } = LiveExecutionResponseSchema.parse(response);
  return [...records.filter(record => record.id !== executionRecord.id), executionRecord];
}

export function comparisonAfterExecution(previous: { left: string; right: string }, executionId: string): { left: string; right: string } {
  if (previous.left === executionId || previous.right === executionId) return previous;
  return previous.left || previous.right
    ? { left: previous.right || previous.left, right: executionId }
    : { left: executionId, right: '' };
}

export interface WorkbenchContextValue {
  catalog: WorkbenchCatalog;
  editor: EditorState;
  setEditor: Dispatch<SetStateAction<EditorState>>;
  records: readonly ExecutionRecord[];
  recordExecution: (response: LiveExecutionResponse) => void;
  gateway: GatewayState;
  setGateway: Dispatch<SetStateAction<GatewayState>>;
  gatewayInFlightRef: RefObject<boolean>;
  fixture: PreviewDataState;
  setFixture: Dispatch<SetStateAction<PreviewDataState>>;
  requestTab: 'request' | 'source-policy';
  setRequestTab: Dispatch<SetStateAction<'request' | 'source-policy'>>;
  evidenceTab: 'results' | 'citations' | 'events';
  setEvidenceTab: Dispatch<SetStateAction<'results' | 'citations' | 'events'>>;
  comparison: { left: string; right: string };
  setComparison: Dispatch<SetStateAction<{ left: string; right: string }>>;
}

export const WorkbenchContext = createContext<WorkbenchContextValue | null>(null);

export function useWorkbench(): WorkbenchContextValue {
  const context = useContext(WorkbenchContext);
  if (!context) throw new Error('Workbench context is required.');
  return context;
}