import { useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine, ArrowRight, ArrowUpRight, BookOpen, Check, CheckCheck,
  CircleAlert, Code2, Columns2, Copy, ExternalLink, FileText, Globe2,
  ImageOff, LayoutDashboard, Link2, ListFilter, LoaderCircle, LockKeyhole,
  RefreshCw, RotateCcw, ScanSearch, Search, Send, ShieldCheck, Terminal,
  Trash2, Wrench, X,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import blogDraft from '../Web-IQ-vs-Foundry-Web-Search-vs-Harness-Web.md?raw';
import { AS_OF, buildPlan, ROUTES, SCENARIOS, SOURCE_GUIDE } from './domain.mjs';
import { fetchStatus, postRun, publicLink, toRunInput } from './client.mjs';

const ROUTE_ICONS = { scan: ScanSearch, search: Search, toolbox: Wrench, link: Link2 };
const VIEWS = [
  { id: 'workbench', name: 'Workbench', icon: LayoutDashboard },
  { id: 'guide', name: 'Source guide', icon: BookOpen },
  { id: 'blog', name: 'Blog draft', icon: FileText },
];
const BUNDLE_DATE = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC',
}).format(new Date(`${AS_OF}T00:00:00Z`));

function dateTime(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.valueOf()) ? `${date.toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, '')} UTC` : 'Not returned';
}

function previewFor(input) {
  try { return { plan: buildPlan(toRunInput(input)), error: '' }; } catch (error) {
    return { plan: null, error: error.message };
  }
}

function RouteIcon({ route, size = 20 }) {
  const Icon = ROUTE_ICONS[route.icon];
  return <Icon size={size} aria-hidden="true" />;
}

function IconButton({ icon: Icon, title, onClick, disabled = false, className = '' }) {
  return <button type="button" className={`icon-button ${className}`} title={title}
    aria-label={title} onClick={onClick} disabled={disabled}><Icon size={17} aria-hidden="true" /></button>;
}

function Segmented({ label, items, value, onChange, disabled = false }) {
  return <div className="segmented" role="group" aria-label={label}>
    {items.map((item) => <button type="button" key={item.id} aria-pressed={value === item.id}
      disabled={disabled || item.disabled} onClick={() => onChange(item.id)}>
      {item.icon && <item.icon size={15} aria-hidden="true" />}{item.name}
    </button>)}
  </div>;
}

function MarkdownLink({ href, children }) {
  if (href?.startsWith('#')) return <a href={href}>{children}</a>;
  const safe = publicLink(href);
  return safe ? <a href={safe} target="_blank" rel="noopener noreferrer">{children}</a>
    : <span title="Link not opened: a public HTTPS URL is required.">{children}</span>;
}

function MarkdownImage({ alt }) {
  return <span className="omitted-image"><ImageOff size={16} aria-hidden="true" />{alt || 'Remote image omitted'}</span>;
}

function Markdown({ children }) {
  return <div className="markdown"><ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml
    components={{ a: MarkdownLink, img: MarkdownImage }}>{children}</ReactMarkdown></div>;
}

function downloadText(filename, content, type = 'application/json') {
  const objectUrl = URL.createObjectURL(new Blob([content], { type: `${type};charset=utf-8` }));
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
}

function recordJson(record) {
  return JSON.stringify({
    attemptedAt: record.attemptedAt,
    submittedInput: record.input,
    requestPreview: record.plan,
    returnedResult: record.result,
    gatewayError: record.error || null,
    gatewayErrorCode: record.code || null,
  }, null, 2);
}

function ConnectionBar({ gateway, pending, onRefresh }) {
  const status = gateway.data;
  let label = 'Checking local gateway';
  if (gateway.error) label = 'Gateway unavailable';
  else if (status) label = status.busy ? 'Gateway busy' : status.liveEnabled ? 'Live calls enabled' : 'Live calls off';
  return <section className="connection-bar" aria-label="Local connection status">
    <div className="connection-inner">
      <div className="connection-state"><span className={`status-dot ${status?.liveEnabled ? 'enabled' : ''}`} />
        <strong role="status">{pending ? 'Request pending' : label}</strong><span className="connection-host">same-origin gateway</span>
      </div>
      <div className="connection-budget"><span className="mono">{status ? `${status.remaining} / ${status.limit}` : '-- / --'}</span> attempts remaining
        <IconButton icon={gateway.loading ? LoaderCircle : RefreshCw} title="Refresh connection status"
          disabled={pending || gateway.loading} className={gateway.loading ? 'spinning' : ''} onClick={onRefresh} />
      </div>
    </div>
    {gateway.error && <p className="connection-error" role="alert">{gateway.error} No automatic retry.</p>}
    {status?.asOf && status.asOf !== AS_OF && <p className="connection-error">Gateway reference date: {status.asOf}. Bundled reference date: {AS_OF}.</p>}
  </section>;
}

function ScenarioList({ selectedId, onSelect, disabled }) {
  const selected = SCENARIOS.find((scenario) => scenario.id === selectedId);
  return <aside className="scenario-sidebar" aria-label="GSI scenarios">
    <div className="sidebar-title"><span className="eyebrow">GSI scenarios</span><span className="mono muted">{selected.number} / {String(SCENARIOS.length).padStart(2, '0')}</span></div>
    <div className="scenario-list">{SCENARIOS.map((scenario) => <button type="button" key={scenario.id}
      className={`scenario-button ${selectedId === scenario.id ? 'selected' : ''}`} disabled={disabled}
      aria-pressed={selectedId === scenario.id} onClick={() => onSelect(scenario.id)}>
      <span className="scenario-number">{scenario.number}</span><span><strong>{scenario.name}</strong><small>{scenario.sector}</small></span>
      <ArrowUpRight size={15} aria-hidden="true" />
    </button>)}</div>
    <div className="scenario-note"><span className="eyebrow">In the field</span><p>{selected.takeaway}</p>
      <span className="eyebrow">Deliverable</span><p className="deliverable">{selected.deliverable}</p></div>
    <div className="sidebar-flow"><span><Search size={15} aria-hidden="true" />Find</span><ArrowRight size={13} aria-hidden="true" />
      <span><Link2 size={15} aria-hidden="true" />Review URL</span><ArrowRight size={13} aria-hidden="true" /><span><BookOpen size={15} aria-hidden="true" />Read</span></div>
  </aside>;
}

function RequestPreview({ preview, route, onCopy, onDownload, disabled }) {
  return <section className="request-preview" aria-label="Offline request preview">
    <div className="tool-heading"><h2><Code2 size={17} aria-hidden="true" />Request preview</h2>
      <div className="tool-actions"><span className="badge neutral">Offline</span>
        <IconButton icon={Copy} title="Copy request preview" onClick={onCopy} disabled={disabled || !preview.plan} />
        <IconButton icon={ArrowDownToLine} title="Download request preview JSON" onClick={onDownload} disabled={disabled || !preview.plan} /></div>
    </div>
    <div className="request-code" tabIndex={0} aria-label="Request JSON">
      {preview.plan ? <pre>{JSON.stringify(preview.plan.request, null, 2)}</pre>
        : <div className="code-empty"><CircleAlert size={23} aria-hidden="true" /><strong>Request needs attention</strong><p>{preview.error}</p></div>}
    </div>
    <dl className="preview-metadata"><div><dt>Operation</dt><dd>{route.action}</dd></div>
      <div><dt>Expected engine</dt><dd>{preview.plan?.expectedEngine || route.engine}</dd></div></dl>
    {preview.plan && <ul className="control-list">{preview.plan.controls.map((control) => <li key={control}><ListFilter size={14} aria-hidden="true" />{control}</li>)}</ul>}
    <p className="preview-notice"><LockKeyhole size={14} aria-hidden="true" />{preview.plan?.notice || 'Request preview only. No provider call or returned evidence.'}</p>
  </section>;
}

function ResultPane({ record, records, route, onSelect, onRead, onCopy, disabled }) {
  const [detail, setDetail] = useState('answer');
  const result = record.result;
  const citations = result?.citations || [];
  const events = result?.events || [];
  const details = [
    { id: 'answer', name: 'Answer' }, { id: 'citations', name: `Citations (${citations.length})` },
    { id: 'events', name: `Tool events (${events.length})` }, { id: 'raw', name: 'Request & usage' },
  ];
  return <article className="result-pane" data-tone={route.color} aria-label={`${route.name} result`}>
    <div className="result-heading"><div className="route-label"><RouteIcon route={route} size={19} /><h3>{route.name}</h3></div>
      <div className="tool-actions"><IconButton icon={Copy} title={`Copy ${route.name} result JSON`} onClick={() => onCopy(recordJson(record))} disabled={disabled} />
        <IconButton icon={ArrowDownToLine} title={`Download ${route.name} result JSON`} disabled={disabled}
          onClick={() => downloadText(`${route.id}-${record.key}.json`, recordJson(record))} /></div></div>
    <label className="run-picker"><span className="eyebrow">Recorded attempt</span><select value={record.key} disabled={disabled} onChange={(event) => onSelect(event.target.value)}>
      {[...records].reverse().map((entry) => <option key={entry.key} value={entry.key}>
        {dateTime(entry.attemptedAt)} / {entry.result?.status || 'gateway error'}
      </option>)}</select></label>
    <div className="result-state"><span className={`badge ${record.error ? 'error' : result.status === 'partial' ? 'warning' : 'neutral'}`}>
      {record.error ? 'Gateway error' : result.status === 'partial' ? 'Partial' : 'Completed'}</span>
      <span className={`evidence-label ${result?.evidenceVerified ? 'verified' : ''}`}>
        {result?.evidenceVerified ? <ShieldCheck size={14} aria-hidden="true" /> : <CircleAlert size={14} aria-hidden="true" />}
        {result?.evidenceVerified ? 'Gateway evidence check passed' : 'Evidence not verified'}</span>
    </div>
    <dl className="run-metadata"><div><dt>Provider status</dt><dd>{result?.providerStatus || 'Not returned'}</dd></div>
      <div><dt>Elapsed, reported</dt><dd>{result?.elapsedMs == null ? 'Not returned' : `${(result.elapsedMs / 1000).toFixed(2)} s`}</dd></div>
      <div><dt>Started, provider</dt><dd>{dateTime(result?.startedAt)}</dd></div>
      <div><dt>Expected engine</dt><dd>{result?.expectedEngine || route.engine}</dd></div>
      {route.id === 'web-iq' && <div><dt>Scope applied</dt><dd>{result?.scopeApplied == null ? 'Not returned' : result.scopeApplied ? 'Yes, reported' : 'No, reported'}</dd></div>}
    </dl>
    {result && !result.evidenceVerified && <p className="result-caveat">A returned answer does not establish native tool execution or engine routing.</p>}
    {result?.warnings.length > 0 && <ul className="warning-list">{result.warnings.map((warning, index) => <li key={`${index}-${warning}`}>{warning}</li>)}</ul>}
    <Segmented label={`${route.name} result view`} items={details} value={detail} onChange={setDetail} disabled={disabled} />
    <div className="result-body" tabIndex={0}>
      {detail === 'answer' && (record.error ? <div className="inline-error" role="alert"><CircleAlert size={19} aria-hidden="true" /><div><strong>{record.error}</strong>
        {record.code && <p className="mono">{record.code}</p>}<p>No completed provider result was returned. An attempt may have reached the provider. No retry was sent.</p></div></div>
        : result.outputText ? <Markdown>{result.outputText}</Markdown> : <p className="empty-detail">No answer text returned.</p>)}
      {detail === 'citations' && (citations.length ? <ol className="citations">{citations.map((citation, index) => {
        const href = publicLink(citation.url);
        return <li key={`${index}-${citation.url}`}><span className="citation-number mono">{String(index + 1).padStart(2, '0')}</span><div className="citation-content">
          {href ? <a href={href} target="_blank" rel="noopener noreferrer">{citation.title || citation.url}<ExternalLink size={13} aria-hidden="true" /></a>
            : <strong>{citation.title || 'Unsupported citation URL'}</strong>}
          <p className="citation-url mono">{citation.url}</p>
          {href ? <button type="button" className="text-action" disabled={disabled} onClick={() => onRead(href)}><BookOpen size={15} aria-hidden="true" />Read with Harness<ArrowUpRight size={13} aria-hidden="true" /></button>
            : <p className="muted">Not a supported public HTTPS URL. Handoff disabled.</p>}
        </div></li>;
      })}</ol> : <p className="empty-detail">No citations returned. Source provenance is missing.</p>)}
      {detail === 'events' && (events.length ? <ol className="event-list">{events.map((event, index) => <li key={`${index}-${event.type}-${event.name}`}>
        <Terminal size={16} aria-hidden="true" /><div><div className="event-name"><strong>{event.name}</strong><span className="badge neutral">{event.status}</span></div>
          <p className="mono muted">{event.type}</p>{event.detail !== undefined && <details><summary>Returned detail</summary><pre>{typeof event.detail === 'string' ? event.detail : JSON.stringify(event.detail, null, 2)}</pre></details>}</div>
      </li>)}</ol> : <p className="empty-detail">No native tool events returned. Assistant narration is not execution evidence.</p>)}
      {detail === 'raw' && <div className="raw-details"><h4>Reported usage</h4>{result?.usage ? <pre>{JSON.stringify(result.usage, null, 2)}</pre>
        : <p className="muted">Usage not returned. No token or cost estimate is inferred.</p>}<h4>Submitted request and returned record</h4><pre>{recordJson(record)}</pre></div>}
    </div>
  </article>;
}

function Results({ history, selectedKeys, activeRoute, layout, onLayout, onRoute, onSelect, onRead, onCopy, onClear, pending }) {
  const presentRoutes = ROUTES.filter((route) => history.some((record) => record.routeId === route.id));
  const visibleRoutes = layout === 'compare' ? presentRoutes : presentRoutes.filter((route) => route.id === activeRoute);
  return <section className="results-section" aria-labelledby="results-title" aria-busy={pending}>
    <div className="section-heading"><div><span className="eyebrow">Returned evidence</span><h2 id="results-title">Run records <span className="count">{history.length}</span></h2></div>
      <div className="results-tools"><Segmented label="Result layout" value={layout} onChange={onLayout} disabled={pending}
        items={[{ id: 'route', name: 'By route', icon: LayoutDashboard }, { id: 'compare', name: 'Side by side', icon: Columns2, disabled: presentRoutes.length < 2 }]} />
        <IconButton icon={Trash2} title="Clear browser-memory run history" onClick={onClear} disabled={pending || history.length === 0} /></div>
    </div>
    {history.length === 0 ? <div className="empty-results"><div className="empty-route-icons">{ROUTES.map((route) => <span key={route.id} data-tone={route.color}><RouteIcon route={route} size={21} /></span>)}</div>
      <div><h3>{pending ? 'Waiting for the local gateway' : 'No provider run'}</h3><p>{pending ? 'One request pending. No returned evidence yet.' : 'No answer, citations, native tool events, or usage recorded.'}</p></div>
      <span className="badge neutral">{pending ? 'Pending' : 'Empty'}</span></div>
      : <><div className="result-route-nav" role="group" aria-label="Recorded routes">{ROUTES.map((route) => {
        const count = history.filter((record) => record.routeId === route.id).length;
        return <button type="button" key={route.id} data-tone={route.color} aria-pressed={layout === 'compare' ? count > 0 : activeRoute === route.id}
          disabled={pending || count === 0} onClick={() => onRoute(route.id)}><RouteIcon route={route} size={15} />{route.name}<span className="mono">{count}</span></button>;
      })}</div><div className={`results-grid ${layout === 'compare' ? 'comparison' : ''}`}>{visibleRoutes.map((route) => {
        const records = history.filter((record) => record.routeId === route.id);
        const record = records.find((entry) => entry.key === selectedKeys[route.id]) || records.at(-1);
        return <ResultPane key={record.key} record={record} records={records} route={route} disabled={pending}
          onSelect={(key) => onSelect(route.id, key)} onRead={onRead} onCopy={onCopy} />;
      })}</div></>}
    <p className="section-footnote">Browser memory only. Clearing records does not restore the gateway allowance. Different tasks and runs are not a benchmark.</p>
  </section>;
}

function SourceGuide({ onScenario }) {
  return <div className="content-view guide-view"><header className="view-heading"><div><span className="eyebrow">Source selection</span><h1>Different jobs. Different boundaries.</h1></div><span className="reference-date">Reference as of {BUNDLE_DATE}</span></header>
    <div className="engine-index">{ROUTES.map((route) => <div key={route.id} data-tone={route.color}><RouteIcon route={route} size={20} /><div><strong>{route.name}</strong><span>{route.layer} / {route.engine}</span></div></div>)}</div>
    <table className="guide-table"><caption className="sr-only">Best fits, poor fits, and caveats for public web grounding</caption><thead><tr><th>Source</th><th>Best fit</th><th>Poor fit</th><th>Boundary to keep</th></tr></thead>
      <tbody>{SOURCE_GUIDE.map((source) => <tr key={source.name} data-tone={source.color}><th scope="row"><span className="source-guide-name">{source.name}</span><small>{source.layer}</small></th>
        <td data-label="Best fit"><ul>{source.best.map((best) => <li key={best}>{best}</li>)}</ul></td><td data-label="Poor fit">{source.poor}</td><td data-label="Boundary to keep">{source.caveat}</td></tr>)}</tbody>
    </table>
    <section className="search-fetch-flow" aria-labelledby="flow-title"><div><span className="eyebrow">Combined pattern</span><h2 id="flow-title">Search, review the URL, then fetch.</h2></div>
      <ol><li><Search size={21} aria-hidden="true" /><strong>Search</strong><span>Discover cited candidates</span></li><li className="flow-arrow" aria-hidden="true"><ArrowRight size={21} /></li>
        <li><Link2 size={21} aria-hidden="true" /><strong>Review URL</strong><span>Check source and public access</span></li><li className="flow-arrow" aria-hidden="true"><ArrowRight size={21} /></li>
        <li><BookOpen size={21} aria-hidden="true" /><strong>Fetch</strong><span>Read the exact public page</span></li></ol>
      <p>The fetcher is the native Microsoft Copilot harness Web tool. An application-side HTTP fetch is not equivalent execution.</p>
    </section>
    <section className="gsi-notes"><div className="section-heading"><div><span className="eyebrow">GSI field notes</span><h2>Four delivery scenarios</h2></div></div>
      <ol>{SCENARIOS.map((scenario) => <li key={scenario.id}><span className="scenario-number">{scenario.number}</span><div><span className="eyebrow">{scenario.sector}</span><h3>{scenario.name}</h3><p className="scenario-question">{scenario.question}</p><p>{scenario.takeaway}</p><p className="deliverable">{scenario.deliverable}</p>
        <button type="button" className="text-action" onClick={() => onScenario(scenario.id)}>Open scenario<ArrowUpRight size={15} aria-hidden="true" /></button></div></li>)}</ol>
    </section>
    <div className="domain-caveats"><CircleAlert size={19} aria-hidden="true" /><div><strong>Public input, explicit boundaries</strong><p>No route here establishes regulatory compliance. Direct Web IQ is not automatically inside Azure's compliance boundary; toolbox grounding has separate Bing terms. Premium entitlement does not grant arbitrary paywall access. Bundled guidance is dated {BUNDLE_DATE}; source publication dates may be missing.</p></div></div>
  </div>;
}

function BlogView() {
  return <section className="content-view blog-view"><header className="view-heading"><div><span className="eyebrow">Original source</span><h1>Blog draft</h1></div><div className="blog-tools"><span className="badge neutral">December 2026</span>
    <IconButton icon={ArrowDownToLine} title="Download original Markdown draft" onClick={() => downloadText('Web-IQ-vs-Foundry-Web-Search-vs-Harness-Web.md', blogDraft, 'text/markdown')} /></div></header>
    <article className="blog-article"><Markdown>{blogDraft}</Markdown></article></section>;
}

export default function App() {
  const [view, setView] = useState('workbench');
  const [scenarioId, setScenarioId] = useState(SCENARIOS[0].id);
  const [input, setInput] = useState(() => toRunInput(SCENARIOS[0]));
  const [gateway, setGateway] = useState({ data: null, loading: true, error: '' });
  const [consent, setConsent] = useState(false);
  const [pending, setPending] = useState(false);
  const [history, setHistory] = useState([]);
  const [selectedKeys, setSelectedKeys] = useState({});
  const [activeResultRoute, setActiveResultRoute] = useState('web-iq');
  const [resultLayout, setResultLayout] = useState('route');
  const [runError, setRunError] = useState('');
  const [feedback, setFeedback] = useState('');
  const requestInFlight = useRef(false);
  const questionRef = useRef(null);
  const route = ROUTES.find((entry) => entry.id === input.routeId);
  const preview = previewFor(input);
  const routeStatus = gateway.data?.routes.find((entry) => entry.id === input.routeId);
  const locked = pending || gateway.data?.busy === true;
  const liveReady = Boolean(gateway.data?.liveEnabled && routeStatus?.configured
    && gateway.data.remaining > 0 && !gateway.data.busy && !gateway.loading && !gateway.error);
  const canRun = liveReady && consent && Boolean(preview.plan) && !pending;
  let liveReason = 'Checking local gateway.';
  if (gateway.error) liveReason = 'Gateway unavailable. Live requests locked.';
  else if (gateway.data) {
    if (!gateway.data.liveEnabled) liveReason = 'Live calls disabled on the local gateway.';
    else if (gateway.data.busy) liveReason = 'The local gateway is busy.';
    else if (!routeStatus?.configured) liveReason = routeStatus?.reason || 'This route is not configured.';
    else if (gateway.data.remaining === 0) liveReason = 'The finite attempt allowance is exhausted.';
    else liveReason = 'Configured. Each request consumes one attempt; token and dollar costs are not capped by this count.';
  }

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    fetchStatus(controller.signal).then((data) => {
      if (active) setGateway({ data, loading: false, error: '' });
    }).catch((error) => {
      if (active) setGateway({ data: null, loading: false, error: error.message || 'Local gateway could not be reached.' });
    });
    return () => { active = false; controller.abort(); };
  }, []);

  async function refreshGateway() {
    setConsent(false);
    setGateway((current) => ({ ...current, loading: true, error: '' }));
    try { setGateway({ data: await fetchStatus(), loading: false, error: '' }); } catch (error) {
      setGateway({ data: null, loading: false, error: error.message || 'Local gateway could not be reached.' });
    }
  }

  function editInput(field, value) {
    setInput((current) => ({ ...current, [field]: value }));
    setConsent(false);
    setRunError('');
  }

  function selectRoute(routeId) {
    setInput((current) => toRunInput({ ...current, routeId }));
    setConsent(false);
    setRunError('');
  }

  function selectScenario(id) {
    const scenario = SCENARIOS.find((entry) => entry.id === id);
    setScenarioId(id);
    setInput(toRunInput(scenario));
    setConsent(false);
    setRunError('');
    setView('workbench');
  }

  function clearDraft() {
    setInput(toRunInput({ routeId: input.routeId, question: '', sourceMode: 'sites' }));
    setConsent(false);
    setRunError('');
    questionRef.current?.focus();
  }

  async function copyText(text) {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(text);
      setFeedback('Copied to clipboard.');
    } catch { setFeedback('Clipboard unavailable. The displayed text remains selectable.'); }
  }

  function readCitation(url) {
    const safe = publicLink(url);
    if (!safe || pending) return;
    setInput(toRunInput({ ...SCENARIOS[2], url: safe }));
    setScenarioId('combined');
    setConsent(false);
    setRunError('');
    setView('workbench');
    setFeedback('Harness draft prepared from the returned citation. No request sent.');
    requestAnimationFrame(() => { questionRef.current?.focus(); questionRef.current?.scrollIntoView({ block: 'center', behavior: 'instant' }); });
  }

  async function handleRun(event) {
    event.preventDefault();
    if (!canRun || requestInFlight.current) return;
    const submittedInput = toRunInput(input);
    const record = {
      key: crypto.randomUUID(), routeId: submittedInput.routeId, input: submittedInput,
      plan: buildPlan(submittedInput), attemptedAt: new Date().toISOString(), result: null, error: '', code: null,
    };
    requestInFlight.current = true;
    setPending(true);
    setConsent(false);
    setRunError('');
    setFeedback('');
    try { record.result = await postRun(submittedInput); } catch (error) {
      record.error = error.message || 'The local gateway could not be reached. Provider outcome is unknown.';
      record.code = error.code || null;
      setRunError(record.error);
    }
    setHistory((current) => [...current, record]);
    setSelectedKeys((current) => ({ ...current, [record.routeId]: record.key }));
    setActiveResultRoute(record.routeId);
    await refreshGateway();
    requestInFlight.current = false;
    setPending(false);
  }

  return <div className="app-shell"><a className="skip-link" href="#main">Skip to workspace</a>
    <header className="app-header"><div className="brand"><div className="brand-symbol" aria-hidden="true"><Search size={21} /></div><div><strong>Search <span>/</span> Wrap <span>/</span> Fetch</strong><small>WEB GROUNDING WORKBENCH</small></div></div>
      <nav className="primary-nav" aria-label="Primary navigation">{VIEWS.map((item) => <button type="button" key={item.id} aria-current={view === item.id ? 'page' : undefined}
        disabled={pending} onClick={() => setView(item.id)}><item.icon size={16} aria-hidden="true" />{item.name}</button>)}</nav>
      <div className="edition"><Globe2 size={15} aria-hidden="true" /><span>Local edition<small>{BUNDLE_DATE}</small></span></div>
    </header>
    <ConnectionBar gateway={gateway} pending={pending} onRefresh={refreshGateway} />
    {feedback && <div className="utility-feedback" role="status"><CheckCheck size={16} aria-hidden="true" />{feedback}<IconButton icon={X} title="Dismiss status message" onClick={() => setFeedback('')} /></div>}
    <main id="main" className="main-shell" tabIndex={-1}>
      {view === 'workbench' && <div className="workbench-layout"><ScenarioList selectedId={scenarioId} onSelect={selectScenario} disabled={locked} />
        <div className="workspace-content"><section aria-labelledby="request-title"><div className="section-heading request-section-heading"><div><span className="eyebrow">Request desk</span><h1 id="request-title">Public web request</h1></div>
          <IconButton icon={RotateCcw} title="Clear request draft" onClick={clearDraft} disabled={locked} /></div>
          <div className="request-grid"><form className="request-form" onSubmit={handleRun} noValidate aria-busy={pending}>
            <fieldset className="route-picker" disabled={locked}><legend className="field-label">Route <span className="muted">/ {route.layer}</span></legend>
              <div className="route-options">{ROUTES.map((candidate) => <label key={candidate.id} data-tone={candidate.color} className={`route-option ${input.routeId === candidate.id ? 'active' : ''}`}>
                <input type="radio" name="route" value={candidate.id} checked={input.routeId === candidate.id} onChange={() => selectRoute(candidate.id)} />
                <RouteIcon route={candidate} /><span><strong>{candidate.name}</strong><small>{candidate.action} / {candidate.layer}</small></span><Check className="route-check" size={14} aria-hidden="true" />
              </label>)}</div>
            </fieldset>
            <div className="engine-line" data-tone={route.color}><span>Expected engine</span><strong>{route.engine}</strong></div>
            <label className="input-label" htmlFor="question">{route.id === 'harness-web' ? 'Reading task' : 'Research question'}<span className="mono muted">{input.question.length.toLocaleString()} / {route.id === 'web-iq' ? '1,000' : '4,000'}</span></label>
            <textarea id="question" ref={questionRef} className="question-input" value={input.question} rows={5} maxLength={route.id === 'web-iq' ? 1000 : 4000} disabled={locked}
              aria-describedby={preview.error ? 'request-error' : 'reference-caveat'} onChange={(event) => editInput('question', event.target.value)} />
            {route.id === 'harness-web' && <div className="input-group"><label htmlFor="public-url" className="field-label">Public HTTPS URL</label><input id="public-url" type="url" inputMode="url" autoComplete="off" spellCheck={false}
              value={input.url} placeholder="https://learn.microsoft.com/..." disabled={locked} onChange={(event) => editInput('url', event.target.value)} /></div>}
            {route.id === 'web-iq' && <fieldset className="source-controls" disabled={locked}><legend className="field-label"><ListFilter size={15} aria-hidden="true" />Source controls</legend>
              <label htmlFor="source-mode" className="sr-only">Source mode</label><select id="source-mode" value={input.sourceMode} onChange={(event) => editInput('sourceMode', event.target.value)}><option value="sites">Per-call sites</option><option value="scope">Saved Scope</option></select>
              {input.sourceMode === 'sites' ? <div className="selector-grid"><label>Include sites<textarea rows={3} value={input.includeSites} spellCheck={false} onChange={(event) => editInput('includeSites', event.target.value)} /></label>
                <label>Exclude sites<textarea rows={3} value={input.excludeSites} spellCheck={false} onChange={(event) => editInput('excludeSites', event.target.value)} /></label></div>
                : <label className="scope-input">Existing saved Scope<input value={input.scopeName} maxLength={128} autoComplete="off" spellCheck={false} placeholder="approved-source-set" onChange={(event) => editInput('scopeName', event.target.value)} /></label>}
            </fieldset>}
            {preview.error && <p className="validation-error" role="alert" id="request-error"><CircleAlert size={16} aria-hidden="true" />{preview.error}</p>}
            <p className="reference-caveat" id="reference-caveat">Bundled guidance as of {BUNDLE_DATE}. Source dates are not implied; freshness must be verified from returned evidence.</p>
            <div className="live-controls"><div className="live-readiness"><span className={`badge ${routeStatus?.configured ? 'configured' : 'neutral'}`}>{routeStatus?.configured ? 'Configured' : 'Not configured'}</span><span>{liveReason}</span></div>
              <label className="consent-label"><input type="checkbox" checked={consent} disabled={locked || !liveReady} onChange={(event) => setConsent(event.target.checked)} />
                <span>I approve sending this public input to the selected provider</span></label>
              <button type="submit" className="primary-button" disabled={!canRun} data-tone={route.color}>
                {pending ? <LoaderCircle size={16} className="spin" aria-hidden="true" /> : route.id === 'harness-web' ? <BookOpen size={16} aria-hidden="true" /> : <Send size={16} aria-hidden="true" />}
                {pending ? 'Request pending' : route.id === 'harness-web' ? 'Fetch page' : route.id === 'search-then-fetch' ? 'Search and fetch' : 'Run search'}<ArrowRight size={15} aria-hidden="true" /></button>
            </div>
            {runError && <p className="validation-error" role="alert"><CircleAlert size={16} aria-hidden="true" />{runError}</p>}
          </form>
          <RequestPreview preview={preview} route={route} disabled={locked} onCopy={() => copyText(JSON.stringify(preview.plan, null, 2))}
            onDownload={() => downloadText(`${route.id}-request-preview.json`, JSON.stringify(preview.plan, null, 2))} />
          </div>
        </section>
        <Results history={history} selectedKeys={selectedKeys} activeRoute={activeResultRoute} layout={resultLayout} onLayout={setResultLayout} pending={pending}
          onRoute={(id) => { setActiveResultRoute(id); setResultLayout('route'); }} onSelect={(id, key) => setSelectedKeys((current) => ({ ...current, [id]: key }))}
          onRead={readCitation} onCopy={copyText} onClear={() => { setHistory([]); setSelectedKeys({}); setResultLayout('route'); setRunError(''); }} />
        </div>
      </div>}
      {view === 'guide' && <SourceGuide onScenario={selectScenario} />}
      {view === 'blog' && <BlogView />}
    </main>
    <footer className="app-footer"><span><LockKeyhole size={13} aria-hidden="true" />Public sources only. No browser-held provider secrets.</span><span className="mono">REFERENCE {AS_OF}</span></footer>
  </div>;
}