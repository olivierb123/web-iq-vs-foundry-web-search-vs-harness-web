import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Badge, Button, Checkbox, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle, MessageBar, MessageBarBody, Tooltip } from '@fluentui/react-components';
import { CheckmarkCircleRegular, DismissRegular, DocumentRegular, PlugConnectedRegular, PlayRegular, SearchRegular, ShieldRegular } from '@fluentui/react-icons';
import { api } from '../api';
import { GatewayClientError } from '../api/gatewayClient';
import { MAX_SELECTED_SOURCES, attachPreview, attachSourceReceipt, clearSourceReceipt, consentedExecution, createLiveConsent, executionNotice, expireSourceSelection, gatewayHealthMaxAge, liveBlockReason, selectSourceUrl, sourceSelectionBlockReason } from '../editorState';
import type { LiveConsent } from '../editorState';
import { clearGatewayHealth, prepareManualGateway, runGatewayAction, useWorkbench } from '../workbenchContext';
import { JsonPreview } from './JsonPreview';
import { SectionHeading } from './PageHeading';

export function SourceSelection() {
  const { editor, setEditor, gateway } = useWorkbench();
  const [now, setNow] = useState(() => Date.now());
  const receipt = editor.sourceReceipt;
  const blockReason = sourceSelectionBlockReason(editor, now);
  const selectedUrls = editor.input.selectedUrls ?? [];
  const selectedCount = blockReason ? 0 : selectedUrls.length;

  useEffect(() => {
    if (!receipt?.candidateSet) return;
    const expiresAt = Date.parse(receipt.candidateSet.expiresAt);
    if (!Number.isFinite(expiresAt)) return;
    const timer = setTimeout(() => {
      const expiredAt = Date.now();
      setNow(expiredAt);
      setEditor(previous => previous.sourceReceipt === receipt ? expireSourceSelection(previous, expiredAt) : previous);
    }, Math.max(0, Math.min(2147483647, expiresAt - Date.now())));
    return () => clearTimeout(timer);
  }, [receipt, setEditor]);

  if (editor.input.routeId !== 'search-then-fetch') return null;

  if (receipt?.stage === 'fetch' && receipt.status === 'completed') return <fieldset className="plain-fieldset content-stack source-selection" aria-describedby="source-selection-status">
    <legend>Returned search sources</legend>
    <p id="source-selection-status" role="status"><strong>Workflow completed</strong> / Selected sources read</p>
    <ul className="source-candidate-list">{receipt.request?.selectedUrls.map(url => <li className="source-candidate-url" key={url}>{url}</li>)}</ul>
  </fieldset>;

  return <fieldset className="plain-fieldset content-stack source-selection" aria-describedby="source-selection-status">
    <legend>Returned search sources</legend>
    <p id="source-selection-status" role="status">
      {receipt?.stage === 'search' && receipt.status === 'completed' ? <><strong>Search stage completed</strong> / {blockReason ? 'Source selection unavailable' : selectedCount ? 'Awaiting fetch consent' : 'Awaiting source selection'}</> : receipt ? <><strong>Search stage {receipt.status}</strong> / Workflow incomplete</> : 'Awaiting search stage. Returned sources: Unknown / unavailable.'}
    </p>
    {receipt && <dl className="record-fields">
      <dt>Search request</dt><dd>{receipt.request?.question ?? 'Unknown'}</dd>
      <dt>Search route</dt><dd>{receipt.request?.searchRouteId ?? 'Unknown'}</dd>
      <dt>Source receipt</dt><dd>{receipt.candidateSet?.reference ?? 'Unknown / unavailable'}</dd>
      <dt>Receipt expiry</dt><dd>{receipt.candidateSet?.expiresAt ?? 'Unknown'}</dd>
    </dl>}
    {blockReason && <MessageBar intent={receipt ? 'warning' : 'info'}><MessageBarBody>{blockReason}</MessageBarBody></MessageBar>}
    {receipt?.candidateSet && <>
      <p className="muted">{selectedCount} / {MAX_SELECTED_SOURCES} sources selected. Separate fetch consent required.</p>
      <ul className="source-candidate-list">
        {receipt.candidateSet.candidates.map(candidate => <li className="source-candidate" key={`${candidate.id}/${candidate.url}`}>
          <Checkbox checked={!blockReason && selectedUrls.includes(candidate.url)} disabled={gateway.pending !== null || blockReason !== null || (selectedCount >= MAX_SELECTED_SOURCES && !selectedUrls.includes(candidate.url))}
            label={<span className="source-candidate-label"><strong>{candidate.title || 'Untitled returned source'}</strong><span className="source-candidate-url">{candidate.url}</span><span className="muted">Source date: {candidate.sourceDate ?? 'Unknown'}</span></span>}
            onChange={(_event, data) => {
              const selectedAt = Date.now();
              setNow(selectedAt);
              setEditor(previous => selectSourceUrl(previous, candidate.url, data.checked === true, selectedAt));
            }} />
        </li>)}
      </ul>
    </>}
  </fieldset>;
}

export function LiveConsentDetails({ consent, onCheckedChange, manualTesting = false }: { consent: LiveConsent; onCheckedChange: (checked: boolean) => void; manualTesting?: boolean }) {
  return <>
    <p><strong>Outbound stages: {consent.value.consentEnvelope.outboundStages.join(', ')}</strong>. Exact stage consent required.</p>
    {consent.value.request.routeId === 'search-then-fetch' && consent.value.request.selectedUrls.length > 0 && <div className="content-stack compact-stack">
      <h3>Fetch destinations</h3>
      <ul className="source-candidate-list">{consent.value.request.selectedUrls.map(url => <li className="source-candidate-url" key={url}>{url}</li>)}</ul>
      <p className="muted">Source receipt: {consent.value.request.sourceSetRef ?? 'Unknown'}</p>
    </div>}
    <JsonPreview value={consent.value.request} label="Exact normalized request for consent" />
    <p className="muted">{manualTesting ? 'Uncapped request. Provider charges apply.' : <>Configuration review: {consent.value.consentEnvelope.configurationReviewRef} / Finite approval: {consent.value.approvalRef}</>}</p>
    <Checkbox label="I consent to this exact public request and the listed outbound stages." checked={consent.checked} onChange={(_event, data) => onCheckedChange(data.checked === true)} />
  </>;
}

export function GatewayControls() {
  const { editor, setEditor, gateway, setGateway, gatewayInFlightRef, recordExecution } = useWorkbench();
  const editorRef = useRef(editor);
  const mountedRef = useRef(true);
  const [now, setNow] = useState(() => Date.now());
  const runButtonRef = useRef<HTMLButtonElement>(null);
  const health = gateway.health;
  const route = health?.response.routes.find(candidate => candidate.routeId === editor.input.routeId);
  const manualMode = health?.response.manualTestingEnabled === true;
  const manualApproval = route?.approval?.remainingAttempts === null;
  const review = gateway.review?.response.route === editor.input.routeId && gateway.review.configurationRef === route?.configurationRef ? gateway.review : null;
  const blockReason = liveBlockReason(editor, health, review, now);
  const consent = editor.consent?.revision === editor.revision ? editor.consent : null;
  const dialogOpen = Boolean(consent && !blockReason && !gateway.pending);
  const fresh = health !== null && now >= health.receivedAt && now - health.receivedAt < gatewayHealthMaxAge(health);
  const combined = editor.input.routeId === 'search-then-fetch';
  const fetchStage = combined && Boolean(editor.input.selectedUrls?.length);
  const runLabel = combined ? fetchStage ? 'Read selected sources' : 'Run search stage' : 'Run live';

  useLayoutEffect(() => { editorRef.current = editor; }, [editor]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      setEditor(previous => previous.consent ? { ...previous, consent: null } : previous);
    };
  }, [setEditor]);

  useEffect(() => {
    void runGatewayAction(gatewayInFlightRef, async () => {
      setGateway(previous => ({ ...previous, pending: 'health', message: null }));
      try {
        const response = await api.getGatewayHealth();
        const receivedAt = Date.now();
        if (mountedRef.current) setNow(receivedAt);
        setGateway(previous => ({ ...previous, health: { response, receivedAt }, pending: null, message: null }));
      } catch (error) {
        setGateway(previous => ({ ...previous, pending: null,
          message: error instanceof GatewayClientError ? error.message : 'Gateway unavailable.' }));
      }
    });
  }, [gatewayInFlightRef, setGateway]);

  useEffect(() => {
    if (!health || manualMode) return;
    const expiries = [route?.review?.expiresAt, route?.approval?.expiresAt]
      .map(value => typeof value === 'string' ? Date.parse(value) : value)
      .filter((value): value is number => value !== undefined && Number.isFinite(value) && value > Date.now());
    const timer = setTimeout(() => {
      const expiredAt = Date.now();
      setNow(expiredAt);
      setGateway(previous => previous.health === health ? { ...clearGatewayHealth(previous, expiredAt), message: 'Gateway status or approval expired. Check gateway again.' } : previous);
      setEditor(previous => previous.consent ? { ...previous, consent: null } : previous);
    }, Math.max(0, Math.min(health.receivedAt + gatewayHealthMaxAge(health), ...expiries) - Date.now()));
    return () => clearTimeout(timer);
  }, [health, manualMode, route, setEditor, setGateway]);

  function closeConsent() {
    setEditor(previous => previous.consent ? { ...previous, consent: null } : previous);
    if (editorRef.current.consent) runButtonRef.current?.focus();
  }

  function invalidate(error: unknown, stage?: 'search' | 'fetch') {
    const stageNotice = stage ? `${stage === 'search' ? 'Search' : 'Fetch'} stage rejected or unavailable. Workflow incomplete. ` : '';
    setGateway(previous => ({ health: manualMode ? previous.health : null, review: null, pending: null,
      message: `${stageNotice}${error instanceof GatewayClientError ? error.message : 'Gateway unavailable.'}${manualMode ? ' No automatic retry.' : ' Check gateway again before continuing.'}` }));
    setEditor(previous => previous.consent ? { ...previous, consent: null } : previous);
  }

  async function checkGateway() {
    await runGatewayAction(gatewayInFlightRef, async () => {
      closeConsent();
      setGateway(previous => ({ ...clearGatewayHealth(previous, Date.now()), pending: 'health', message: null }));
      try {
        const response = await api.getGatewayHealth();
        const receivedAt = Date.now();
        setNow(receivedAt);
        setGateway(previous => ({ ...previous, health: { response, receivedAt }, pending: null, message: null }));
      } catch (error) {
        invalidate(error);
      }
    });
  }

  async function reviewConfiguration() {
    if (!fresh || !route?.configurationRef) return;
    const configurationRef = route.configurationRef;
    const revision = editor.revision;
    await runGatewayAction(gatewayInFlightRef, async () => {
      closeConsent();
      setGateway(previous => ({ ...previous, review: null, pending: 'review', message: null }));
      try {
        const response = await api.reviewConfiguration({ route: route.routeId, configurationRef });
        const refreshedHealth = manualMode && response.matches ? await api.getGatewayHealth() : null;
        const receivedAt = Date.now();
        setNow(receivedAt);
        setGateway(previous => ({ ...previous, ...(refreshedHealth ? { health: { response: refreshedHealth, receivedAt } } : {}),
          pending: null, review: editorRef.current.revision === revision ? { configurationRef, response } : null, message: null }));
      } catch (error) {
        invalidate(error);
      }
    });
  }

  async function loadCompletedResult() {
    const recover = api.recoverCompletedExecution;
    if (!recover) return;
    await runGatewayAction(gatewayInFlightRef, async () => {
      closeConsent();
      setGateway(previous => ({ ...previous, pending: 'recovery', message: null }));
      try {
        const response = await recover();
        recordExecution(response);
        setGateway(previous => ({ ...previous, pending: null, message: executionNotice(response.executionRecord) }));
      } catch (error) { invalidate(error); }
    });
  }

  function openConsent() {
    if (gatewayInFlightRef.current) return;
    const capturedAt = Date.now();
    setNow(capturedAt);
    setEditor(previous => ({ ...previous, consent: createLiveConsent(previous, health, review, capturedAt) }));
  }

  async function prepareManualConsent() {
    await runGatewayAction(gatewayInFlightRef, async () => {
      const current = editorRef.current;
      setGateway(previous => ({ ...previous, pending: 'review', message: null }));
      try {
        const preview = api.buildPreview(current.input);
        const prepared = await prepareManualGateway(api, current.input.routeId, gateway.review);
        setGateway(previous => ({ ...previous, ...prepared, pending: null, message: null }));
        if (!mountedRef.current || editorRef.current.revision !== current.revision) return;
        const capturedAt = Date.now();
        const inspected = attachPreview(current, preview);
        const consent = createLiveConsent(inspected, prepared.health, prepared.review, capturedAt);
        if (!consent) throw new GatewayClientError('VALIDATION_ERROR', liveBlockReason(inspected, prepared.health, prepared.review, capturedAt) ?? 'The request could not be prepared.');
        setNow(capturedAt);
        setEditor(previous => previous.revision === current.revision ? { ...inspected, consent } : previous);
      } catch (error) {
        invalidate(error);
      }
    });
  }

  async function executeLive() {
    const revision = editorRef.current.revision;
    const request = consentedExecution(editorRef.current, health, review, Date.now());
    if (!request) {
      closeConsent();
      return;
    }
    await runGatewayAction(gatewayInFlightRef, async () => {
      closeConsent();
      setGateway(previous => ({ ...(manualMode ? previous : clearGatewayHealth(previous, Date.now())), pending: 'execute', message: null }));
      try {
        const response = await api.executeLive(request);
        recordExecution(response);
        if (request.request.routeId === 'search-then-fetch') setEditor(previous => {
          if (previous.revision !== revision) return previous;
          if (request.consentEnvelope.outboundStages[0] === 'search') return attachSourceReceipt({ ...previous, sourceReceipt: null }, response, revision);
          return response.executionRecord.stage === 'fetch' && response.executionRecord.status === 'completed' ? previous : clearSourceReceipt(previous);
        });
        const record = response.executionRecord;
        const message = manualMode ? record.status !== 'completed' ? `Request ${record.status}. No automatic retry.`
          : record.routeId === 'search-then-fetch' ? record.stage === 'search' ? 'Search completed. Select sources to read.' : 'Selected sources read.'
            : 'Request completed.' : executionNotice(record);
        setGateway(previous => ({ ...(manualMode ? previous : clearGatewayHealth(previous, Date.now())), pending: null, message }));
      } catch (error) {
        if (request.request.routeId === 'search-then-fetch' && request.consentEnvelope.outboundStages[0] === 'fetch') setEditor(previous => previous.revision === revision ? clearSourceReceipt(previous) : previous);
        invalidate(error, request.request.routeId === 'search-then-fetch' ? request.consentEnvelope.outboundStages[0] : undefined);
      }
    });
  }

  return <section className="content-stack section-divider gateway-controls" aria-labelledby="gateway-heading" aria-busy={gateway.pending !== null}>
    <div className="split-row">
      <SectionHeading id="gateway-heading" icon={<PlugConnectedRegular />}>Connection</SectionHeading>
      <Badge appearance="outline" color="informative">{manualMode ? health?.response.status === 'healthy' ? 'Ready' : 'Paused' : health ? health.response.status : gateway.pending === 'health' ? 'Connecting' : gateway.message ? 'Unavailable' : 'Not checked'}</Badge>
    </div>
    {!manualMode && <dl className="gateway-status">
      <div><dt>Live execution</dt><dd>{health?.response.liveEnabled ? 'Gated' : 'Off'}</dd></div>
      <div><dt>Configuration</dt><dd>{review?.response.evidenceStatus ?? (health ? route?.configurationRef ? 'unverified' : 'unconfigured' : 'Unknown')}</dd></div>
      <div><dt>Remaining attempts</dt><dd>{health ? route?.approval?.remainingAttempts ?? '0 / No finite approval' : 'Unknown'}</dd></div>
      <div><dt>Review date</dt><dd>{review?.response.checkedAt ?? 'Unknown'}</dd></div>
      <div><dt>Finite approval</dt><dd>{route?.approval ? route.approval.stopped ? 'Stopped' : route.approval.running ? 'Busy' : `Expires ${route.approval.expiresAt}` : 'None reported'}</dd></div>
      <div><dt>Providers probed</dt><dd>No</dd></div>
    </dl>}
    <p className="muted">{manualMode ? 'Uncapped manual requests. Provider charges apply.' : 'Connection availability only; not provider readiness or execution evidence. Configuration review does not authorize inference.'}</p>
    {!manualMode && review && <p className="muted">Configuration match: {review.response.matches ? 'Reported match' : 'Not established'} / Supported capabilities: {review.response.supportedCapabilities.join(', ') || 'None reported'} / Review expiry: {review.response.review?.expiresAt ?? 'Unknown'}</p>}
    <div className="inline-row">
      {!manualMode && <><Button icon={<PlugConnectedRegular />} disabled={gateway.pending !== null} onClick={() => { void checkGateway(); }}>Check gateway</Button>
        <Button icon={<ShieldRegular />} disabled={gateway.pending !== null || !fresh || !route?.configurationRef} onClick={() => { void reviewConfiguration(); }}>Review configuration</Button></>}
      {api.recoverCompletedExecution && editor.input.routeId === 'foundry-direct' && <Button icon={<DocumentRegular />}
        disabled={gateway.pending !== null} onClick={() => { void loadCompletedResult(); }}>Load completed result</Button>}
      <Tooltip content={`${runLabel}. Exact request consent required.`} relationship="description">
        <Button ref={runButtonRef} icon={combined ? fetchStage ? <DocumentRegular /> : <SearchRegular /> : <PlayRegular />} disabled={gateway.pending !== null || (manualMode ? !route?.configurationRef : blockReason !== null)} aria-describedby="live-execution-note" onClick={() => { if (manualMode) void prepareManualConsent(); else openConsent(); }}>{runLabel}</Button>
      </Tooltip>
    </div>
    <p className="muted" id="live-execution-note">{gateway.pending === 'execute' ? 'Awaiting the submitted execution. No automatic retry.' : manualMode ? gateway.pending ? 'Preparing request.' : 'Request confirmation required.' : blockReason ?? 'Exact request consent required. No provider request submitted for this revision.'}</p>
    {gateway.message && <MessageBar intent="info"><MessageBarBody>{gateway.message}</MessageBarBody></MessageBar>}
    <Dialog open={dialogOpen} onOpenChange={(_event, data) => { if (!data.open) closeConsent(); }}>
      <DialogSurface className="gateway-consent">
        <DialogBody>
          <DialogTitle>Confirm exact outbound request</DialogTitle>
          <DialogContent className="content-stack">
            {consent && <LiveConsentDetails consent={consent} manualTesting={manualApproval} onCheckedChange={checked => {
              setEditor(previous => previous.consent && previous.consent.revision === previous.revision ? { ...previous, consent: { ...previous.consent, checked } } : previous);
            }} />}
          </DialogContent>
          <DialogActions>
            <Button icon={<DismissRegular />} onClick={closeConsent}>Cancel</Button>
            <Button appearance="primary" icon={<CheckmarkCircleRegular />} disabled={!consent?.checked || gateway.pending !== null || blockReason !== null} onClick={() => { void executeLive(); }}>Confirm and run</Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  </section>;
}