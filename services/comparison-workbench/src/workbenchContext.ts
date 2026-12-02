import { createContext, useContext } from 'react';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import { LiveExecutionResponseSchema } from '@app/shared';
import type { ExecutionRecord, LiveExecutionResponse } from '@app/shared';
import type { WorkbenchCatalog } from './api';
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

export function upsertExecution(records: readonly ExecutionRecord[], response: LiveExecutionResponse): readonly ExecutionRecord[] {
  const { executionRecord } = LiveExecutionResponseSchema.parse(response);
  return [...records.filter(record => record.id !== executionRecord.id), executionRecord];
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