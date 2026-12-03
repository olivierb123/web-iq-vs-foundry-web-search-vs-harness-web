import { useLayoutEffect, useRef, useState } from 'react';
import { Button, Checkbox, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle, MessageBar, MessageBarBody } from '@fluentui/react-components';
import { DismissRegular, DocumentRegular, PlayRegular, SearchRegular } from '@fluentui/react-icons';
import type { DemoRunRequest } from '@app/shared';
import { api } from '../api';
import { GatewayClientError } from '../api/gatewayClient';
import { attachPreview, attachSourceReceipt, clearSourceReceipt, createDemoRequest, scenarioRouteError } from '../editorState';
import { runGatewayAction, useWorkbench } from '../workbenchContext';
import { JsonPreview } from './JsonPreview';

export function DemoConsentDetails({ payload, checked, onCheckedChange }: {
  payload: DemoRunRequest; checked: boolean; onCheckedChange: (checked: boolean) => void;
}) {
  return <>
    <p><strong>Outbound stages: {payload.consent.outboundStages.join(', ')}</strong></p>
    <JsonPreview value={payload.request} label="Exact request for consent" />
    <p className="muted">Provider charges apply.</p>
    <Checkbox label="I consent to sending this exact request." checked={checked}
      onChange={(_event, data) => onCheckedChange(data.checked === true)} />
  </>;
}

export function RunControls() {
  const { editor, setEditor, gateway, setGateway, gatewayInFlightRef, recordExecution } = useWorkbench();
  const editorRef = useRef(editor);
  const runButtonRef = useRef<HTMLButtonElement>(null);
  const [captured, setCaptured] = useState<{ revision: number; payload: DemoRunRequest; checked: boolean } | null>(null);
  const routeError = scenarioRouteError(editor);
  const consent = captured?.revision === editor.revision && !routeError ? captured : null;
  const combined = editor.input.routeId === 'search-then-fetch';
  const fetchStage = combined && Boolean(editor.input.selectedUrls?.length);
  const label = combined ? fetchStage ? 'Read selected sources' : 'Run search stage' : 'Run live';

  useLayoutEffect(() => { editorRef.current = editor; }, [editor]);

  function close() {
    setCaptured(null);
    runButtonRef.current?.focus();
  }

  function open() {
    if (gatewayInFlightRef.current || routeError) return;
    try {
      const payload = createDemoRequest(editor.input);
      setEditor(previous => previous.revision === editor.revision ? attachPreview(previous, api.buildPreview(payload.request)) : previous);
      setGateway(previous => ({ ...previous, message: null }));
      setCaptured({ revision: editor.revision, payload, checked: false });
    } catch {
      setGateway(previous => ({ ...previous, message: 'Check the request fields before sending.' }));
    }
  }

  async function send() {
    if (!consent?.checked || editorRef.current.revision !== consent.revision || scenarioRouteError(editorRef.current)) { close(); return; }
    let expected: DemoRunRequest;
    try { expected = createDemoRequest(editorRef.current.input); }
    catch { close(); return; }
    if (JSON.stringify(expected) !== JSON.stringify(consent.payload)) { close(); return; }
    const snapshot = consent;
    await runGatewayAction(gatewayInFlightRef, async () => {
      close();
      setGateway(previous => ({ ...previous, pending: 'execute', message: null }));
      try {
        const response = await api.runDemo(snapshot.payload);
        recordExecution(response);
        if (snapshot.payload.request.routeId === 'search-then-fetch') setEditor(previous => {
          if (previous.revision !== snapshot.revision) return previous;
          if (snapshot.payload.consent.outboundStages[0] === 'search') return attachSourceReceipt({ ...previous, sourceReceipt: null }, response, snapshot.revision);
          const cleared = clearSourceReceipt(previous);
          return response.executionRecord.status === 'completed' ? { ...cleared, sourceReceipt: response.executionRecord } : cleared;
        });
        const record = response.executionRecord;
        const message = record.status !== 'completed' ? `Request ${record.status}.`
          : record.routeId === 'search-then-fetch' && record.stage === 'search' ? 'Search completed. Select sources to read.' : 'Request completed.';
        setGateway(previous => ({ ...previous, pending: null, message }));
      } catch (error) {
        if (snapshot.payload.request.routeId === 'search-then-fetch' && snapshot.payload.consent.outboundStages[0] === 'fetch') {
          setEditor(previous => previous.revision === snapshot.revision ? clearSourceReceipt(previous) : previous);
        }
        setGateway(previous => ({ ...previous, pending: null,
          message: error instanceof GatewayClientError ? error.message : 'The request could not be completed.' }));
      }
    });
  }

  return <div className="run-controls" role="group" aria-label="Run request" aria-busy={gateway.pending !== null}>
    <div className="inline-row">
      <Button ref={runButtonRef} appearance="primary" type="button" icon={combined ? fetchStage ? <DocumentRegular /> : <SearchRegular /> : <PlayRegular />}
        disabled={gateway.pending !== null || Boolean(routeError)} onClick={open}>{label}</Button>
      <span className="muted">Provider charges apply.</span>
    </div>
    {gateway.pending === 'execute' && <p role="status">Sending request.</p>}
    {gateway.message && <MessageBar intent={gateway.message.startsWith('Request completed') || gateway.message.startsWith('Search completed') ? 'success' : 'error'}>
      <MessageBarBody>{gateway.message}</MessageBarBody>
    </MessageBar>}
    <Dialog open={Boolean(consent && !gateway.pending)} onOpenChange={(_event, data) => { if (!data.open) close(); }}>
      <DialogSurface className="gateway-consent">
        <DialogBody>
          <DialogTitle>Confirm request</DialogTitle>
          <DialogContent className="content-stack">
            {consent && <DemoConsentDetails payload={consent.payload} checked={consent.checked}
              onCheckedChange={checked => setCaptured(previous => previous?.revision === editorRef.current.revision ? { ...previous, checked } : previous)} />}
          </DialogContent>
          <DialogActions>
            <Button icon={<DismissRegular />} onClick={close}>Cancel</Button>
            <Button appearance="primary" icon={<PlayRegular />} disabled={!consent?.checked || gateway.pending !== null} onClick={() => { void send(); }}>Confirm and run</Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  </div>;
}