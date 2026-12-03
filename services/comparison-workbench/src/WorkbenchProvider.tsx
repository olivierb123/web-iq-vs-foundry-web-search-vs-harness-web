import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { LiveExecutionResponseSchema } from '@app/shared';
import { api } from './api';
import { readPreviewState } from './api/previewState';
import type { PreviewDataState } from './api/previewState';
import { attachPreview, createEditorState } from './editorState';
import { WorkbenchContext, comparisonAfterExecution, upsertExecution } from './workbenchContext';
import type { GatewayState } from './workbenchContext';

export function WorkbenchProvider({ children }: { children: ReactNode }) {
  const [catalog] = useState(() => api.getCatalog());
  const [records, setRecords] = useState(() => api.listExecutions());
  const [gateway, setGateway] = useState<GatewayState>({ health: null, review: null, pending: null, message: null });
  const gatewayInFlightRef = useRef(false);
  const [editor, setEditor] = useState(() => {
    const scenario = catalog.scenarios[0];
    return attachPreview(createEditorState(scenario.id, scenario.input), api.buildPreview(scenario.input));
  });
  const [fixture, setFixture] = useState<PreviewDataState>(() => readPreviewState(
    typeof window === 'undefined' ? '' : window.location.search, import.meta.env.DEV,
  ));
  const [requestTab, setRequestTab] = useState<'request' | 'source-policy'>('request');
  const [evidenceTab, setEvidenceTab] = useState<'results' | 'citations' | 'events'>('results');
  const [comparison, setComparison] = useState({ left: '', right: '' });

  return (
    <WorkbenchContext.Provider value={{ catalog, editor, setEditor, records, recordExecution: response => {
      const decoded = LiveExecutionResponseSchema.parse(response);
      setRecords(previous => upsertExecution(previous, decoded));
      setComparison(previous => comparisonAfterExecution(previous, decoded.executionRecord.id));
      setEvidenceTab('results');
    }, gateway, setGateway, gatewayInFlightRef, fixture, setFixture, requestTab, setRequestTab, evidenceTab, setEvidenceTab, comparison, setComparison }}>
      {children}
    </WorkbenchContext.Provider>
  );
}