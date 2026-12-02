import { Badge, Button, Dropdown, Field, MessageBar, MessageBarBody, Option, Tab, TabList } from '@fluentui/react-components';
import { DocumentRegular, SearchRegular } from '@fluentui/react-icons';
import { useNavigate } from 'react-router';
import type { ExecutionRecord } from '@app/shared';
import { api } from '../api';
import { DataState } from '../components/DataState';
import { JsonPreview } from '../components/JsonPreview';
import { PageHeading, SectionHeading } from '../components/PageHeading';
import { currentPreview } from '../editorState';
import { useWorkbench } from '../workbenchContext';

function citationHref(value: string): string | undefined {
  try { return api.validatePublicUrl(value); } catch { return undefined; }
}

function recordStage(record: ExecutionRecord): string {
  return record.stage === 'search' ? 'Search stage' : record.stage === 'fetch' ? 'Fetch stage' : 'Stage Unknown';
}

function RecordContent({ record, tab }: { record: ExecutionRecord; tab: 'results' | 'citations' | 'events' }) {
  if (tab === 'results') return <div className="content-stack">
    <Badge appearance="outline" color={record.status === 'failed' ? 'danger' : 'informative'}>{record.routeId === 'search-then-fetch' ? `${recordStage(record)} ${record.status}` : record.status}</Badge>
    {record.routeId === 'search-then-fetch' && record.status !== 'completed' && <p className="muted">Workflow incomplete.</p>}
    <pre className="result-text">{record.text || 'No result text returned.'}</pre>
    {record.candidateSet && <div className="content-stack section-divider">
      <h3>Returned search candidates</h3>
      <ul className="guide-list">{record.candidateSet.candidates.map(candidate => <li className="content-stack compact-stack" key={`${candidate.id}/${candidate.url}`}>
        <strong>{candidate.title || 'Untitled returned source'}</strong>
        <p className="source-candidate-url">{candidate.url}</p>
        <p className="muted">Source date: {candidate.sourceDate ?? 'Unknown'}</p>
      </li>)}</ul>
    </div>}
  </div>;
  if (tab === 'citations') return record.citations.length ? <ul className="guide-list">
    {record.citations.map(citation => {
      const href = citationHref(citation.url);
      return <li key={citation.id} className="content-stack"><strong>{href ? <a href={href} target="_blank" rel="noopener noreferrer">{citation.title || citation.url}</a> : citation.title || 'Untitled source'}</strong><p className="muted">{href ?? 'URL unavailable: not a public HTTP(S) destination.'}</p><p className="muted">Source date: {citation.sourceDate ?? 'Unknown'} / Returned provider citation</p></li>;
    })}
  </ul> : <p className="muted">No citations returned. A successful fetch alone does not establish citations.</p>;
  return record.events.length ? <ul className="guide-list">
    {record.events.map(event => <li key={event.id}><div className="split-row"><strong>{event.name}</strong><Badge appearance="outline" color="informative">{event.status}</Badge></div><p className="muted">Reported time: {event.reportedAt ?? 'Unknown'}</p></li>)}
  </ul> : <p className="muted">No exposed native tool events returned. Assistant narration is not tool evidence.</p>;
}

function EvidenceSide({ side }: { side: 'left' | 'right' }) {
  const { catalog, records, comparison, setComparison, evidenceTab } = useWorkbench();
  const navigate = useNavigate();
  const label = side === 'left' ? 'Side A' : 'Side B';
  const record = records.find(candidate => candidate.id === comparison[side]);
  const recordLabel = record ? `${catalog.routes.find(route => route.id === record.routeId)?.name ?? record.routeId} / ${recordStage(record)} / ${record.id}` : '';

  return (
    <section className="content-stack" aria-label={`${label} actual evidence`}>
      <div className="split-row"><SectionHeading icon={<DocumentRegular />}>{label}</SectionHeading><Badge appearance="outline" color="informative">{record ? 'Actual provider record' : 'Not run'}</Badge></div>
      <Field label={`${label} execution`} hint={records.length ? undefined : 'No actual execution records available.'}>
        <Dropdown disabled={records.length === 0} placeholder="No execution selected" value={recordLabel} selectedOptions={record ? [record.id] : []} onOptionSelect={(_event, data) => {
          const selected = records.find(candidate => candidate.id === data.optionValue);
          if (selected || data.optionValue === '') setComparison(previous => ({ ...previous, [side]: selected?.id ?? '' }));
        }}>
          <Option value="" text="No execution selected">No execution selected</Option>
          {records.map(candidate => <Option key={candidate.id} value={candidate.id} text={`${candidate.routeId} / ${recordStage(candidate)} / ${candidate.id}`}>{candidate.routeId} / {recordStage(candidate)} / {candidate.id} / {candidate.status}</Option>)}
        </Dropdown>
      </Field>
      <div className="tool-panel evidence-content">
        {record ? <RecordContent record={record} tab={evidenceTab} /> : <div className="empty-state">
          <DocumentRegular className="empty-icon" aria-hidden />
          <h3>No execution selected</h3>
          <p className="muted">Not run. No provider results, citations or tool events.</p>
          <Button appearance="primary" icon={<SearchRegular />} onClick={() => { void navigate('/'); }}>Inspect request</Button>
        </div>}
      </div>
      <dl className="record-fields">
        <dt>Requested route</dt><dd>{record?.routeId ?? 'Unknown'}</dd>
        <dt>Execution stage</dt><dd>{record?.stage ?? 'Unknown'}</dd>
        <dt>Observed engine</dt><dd>{record?.observedEngine ?? 'Unknown'}</dd>
        <dt>Input / output tokens</dt><dd>{record?.usage?.inputTokens ?? 'Unknown'} / {record?.usage?.outputTokens ?? 'Unknown'}</dd>
        <dt>Source date</dt><dd>{record?.sourceDate ?? 'Unknown'}</dd>
        <dt>Started / completed</dt><dd>{record?.startedAt ?? 'Unknown'} / {record?.completedAt ?? 'Unknown'}</dd>
        {record?.sourcePolicyResult && <>
          <dt>Requested source policy</dt><dd>{record.sourcePolicyResult.requestedMode}</dd>
          <dt>Scope name</dt><dd>{record.sourcePolicyResult.scopeName ?? 'Not requested'}</dd>
          <dt>Returned scopeApplied</dt><dd>{record.sourcePolicyResult.scopeApplied === null ? 'Unknown' : String(record.sourcePolicyResult.scopeApplied)}</dd>
        </>}
        {record?.stage === 'fetch' && <><dt>Redirect chain</dt><dd>Unknown</dd><dt>Native HTTP status</dt><dd>Unknown</dd></>}
        {record?.routeId === 'search-then-fetch' && <>
          <dt>Source receipt</dt><dd>{record.candidateSet?.reference ?? record.request?.sourceSetRef ?? 'Unknown / unavailable'}</dd>
          <dt>Receipt expiry</dt><dd>{record.candidateSet?.expiresAt ?? 'Unknown'}</dd>
        </>}
      </dl>
      {record && <div className="content-stack section-divider">
        <h3>Recorded request snapshot</h3>
        {record.request ? <JsonPreview value={record.request} label={`${label} recorded request snapshot`} /> : <p className="muted">Unknown. This record has no request snapshot.</p>}
      </div>}
    </section>
  );
}

export function EvidencePage() {
  const { catalog, editor, records, fixture, setFixture, evidenceTab, setEvidenceTab } = useWorkbench();
  const preview = currentPreview(editor);
  const route = catalog.routes.find(candidate => candidate.id === editor.input.routeId);

  return (
    <>
      <PageHeading title="Evidence"><Badge appearance="outline" color="informative">{records.length ? `${records.length} actual records` : 'Not run'}</Badge></PageHeading>
      <MessageBar intent="info"><MessageBarBody>Request configuration is not execution evidence. {records.length ? 'Only decoded returned records are shown; missing metadata stays Unknown.' : 'No actual execution records have been returned.'}</MessageBarBody></MessageBar>
      <TabList aria-label="Evidence records" selectedValue={evidenceTab} onTabSelect={(_event, data) => {
        if (data.value === 'results' || data.value === 'citations' || data.value === 'events') setEvidenceTab(data.value);
      }}>
        <Tab id="evidence-results-tab" value="results" aria-controls="evidence-panel">Results</Tab>
        <Tab id="evidence-citations-tab" value="citations" aria-controls="evidence-panel">Citations</Tab>
        <Tab id="evidence-events-tab" value="events" aria-controls="evidence-panel">Tool Events</Tab>
      </TabList>
      <div className="comparison-grid" id="evidence-panel" role="tabpanel" aria-labelledby={`evidence-${evidenceTab}-tab`} tabIndex={0}>
        <EvidenceSide side="left" /><EvidenceSide side="right" />
      </div>
      <section className="content-stack section-divider" aria-labelledby="record-status-heading">
        <SectionHeading id="record-status-heading" icon={<DocumentRegular />}>Record status</SectionHeading>
        <ul className="guide-list">
          <li><div className="split-row"><h3>Request preview</h3><Badge appearance="outline" color="informative">{preview ? 'Local configuration only' : 'Preview not current'}</Badge></div><p className="muted">{route?.name} / {editor.input.question}</p></li>
          <li><div className="split-row"><h3>Results and citations</h3><Badge appearance="outline" color="informative">{records.length ? 'Actual records only' : 'Not run'}</Badge></div><p className="muted">{records.length ? 'Select each side independently.' : 'No provider request submitted.'}</p></li>
          <li><div className="split-row"><h3>Native tool events</h3><Badge appearance="outline" color="informative">{records.length ? 'Returned events only' : 'Not run'}</Badge></div><p className="muted">No events are inferred from request previews or assistant narration.</p></li>
          <li><h3>Engine / usage / source date</h3><p className="muted">Missing returned values remain Unknown, not zero or a new verification date.</p></li>
        </ul>
      </section>
      <DataState state={fixture} onReset={() => setFixture('data')}>
        <section className="content-stack section-divider" aria-labelledby="configuration-reference-heading">
          <SectionHeading id="configuration-reference-heading" icon={<SearchRegular />}>Local configuration reference</SectionHeading>
          <p className="muted">{preview ? preview.notice : 'The editor changed; the previous preview is not current.'}</p>
          <p className="muted">{editor.input.scopeName ? `Scope ${editor.input.scopeName} is example configuration, not verified evidence. ` : ''}Synthetic UI states never populate the actual comparison slots.</p>
        </section>
      </DataState>
    </>
  );
}