import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { WorkbenchProvider } from '../src/WorkbenchProvider';
import { WorkbenchContext, useWorkbench } from '../src/workbenchContext';
import type { WorkbenchContextValue } from '../src/workbenchContext';
import type { ReactNode } from 'react';
import { ExecutionRecordSchema, GatewayHealthResponseSchema, LiveExecutionResponseSchema, ROUTES } from '@app/shared';
import { DataState } from '../src/components/DataState';
import { DraftDocument } from '../src/components/DraftDocument';
import { GatewayControls, LiveConsentDetails, SourceSelection } from '../src/components/GatewayControls';
import { DemoConsentDetails } from '../src/components/RunControls';
import { api } from '../src/api';
import { attachPreview, attachSourceReceipt, clearSourceReceipt, createDemoRequest, createEditorState, createLiveConsent, editRequest, executionNotice, expireSourceSelection, selectSourceUrl } from '../src/editorState';
import type { GatewayHealthCheck, GatewayReview } from '../src/editorState';
import { fieldErrors, requestErrors } from '../src/validation';
import { theme } from '../src/theme';
import { comparisonAfterExecution, prepareManualGateway, runGatewayAction, upsertExecution } from '../src/workbenchContext';

function ContextOverrides({ values, children }: { values: Partial<WorkbenchContextValue>; children: ReactNode }) {
  const context = useWorkbench();
  return <WorkbenchContext.Provider value={{ ...context, ...values }}>{children}</WorkbenchContext.Provider>;
}

function renderPage(path: string, values: Partial<WorkbenchContextValue> = {}) {
  return renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><WorkbenchProvider><ContextOverrides values={values}><App /></ContextOverrides></WorkbenchProvider></MemoryRouter>);
}

function renderLegacyControls(values: Partial<WorkbenchContextValue>) {
  return renderToStaticMarkup(<MemoryRouter><WorkbenchProvider><ContextOverrides values={values}><SourceSelection /><GatewayControls /></ContextOverrides></WorkbenchProvider></MemoryRouter>);
}

describe('content and fixture boundaries', () => {
  it('combines compact request configuration and inline evidence without page navigation', () => {
    for (const path of ['/', '/evidence']) {
      const html = renderPage(path);
      expect(html).toContain('workbench-layout');
      expect(html).toContain('Request configuration');
      expect(html).toContain('aria-labelledby="evidence-heading"');
      expect(html).toContain('No results yet');
      expect(html).not.toContain('Primary pages');
      expect(html).not.toContain('app-nav');
      expect(html).toContain('<details class="source-options section-divider">');
    }
  });

  it('selects the latest returned records for inline comparison without duplicating an updated record', () => {
    const first = comparisonAfterExecution({ left: '', right: '' }, 'SYNTHETIC_first');
    expect(first).toEqual({ left: 'SYNTHETIC_first', right: '' });
    const second = comparisonAfterExecution(first, 'SYNTHETIC_second');
    expect(second).toEqual({ left: 'SYNTHETIC_first', right: 'SYNTHETIC_second' });
    const third = comparisonAfterExecution(second, 'SYNTHETIC_third');
    expect(third).toEqual({ left: 'SYNTHETIC_second', right: 'SYNTHETIC_third' });
    expect(comparisonAfterExecution(third, 'SYNTHETIC_third')).toBe(third);
  });

  it('disables Run for stale scenario-route pairings while keeping each curated preset runnable', () => {
    const stale = createEditorState('fsi', api.createInput('search-then-fetch'));
    const html = renderPage('/', { editor: stale });
    const buttons = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
    expect(buttons.find(button => button[2].includes('Run search stage'))?.[1]).toContain('disabled');
    expect(html).toContain('Choose a route supported by this scenario.');
    for (const scenario of api.getCatalog().scenarios) {
      const preset = renderPage('/', { editor: createEditorState(scenario.id, scenario.input) });
      const run = [...preset.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].find(button => /Run live|Run search stage/.test(button[2]));
      expect(run).toBeDefined();
      expect(run?.[1]).not.toContain('disabled');
    }
  });

  it('renders only the two streamlined views and puts Run inside the request header without local or preview/status blocks', () => {
    const html = renderPage('/');
    expect(html).not.toContain('Source Guide');
    expect(html).not.toContain('Blog Draft');
    expect(html).not.toMatch(/\blocal\b/i);
    expect(html).not.toContain('Source policy status');
    expect(html).not.toContain('Normalized local request');
    expect(html).not.toContain('Inspect request</button>');
    expect(html.indexOf('<form')).toBeLessThan(html.indexOf('Run live'));
    expect(html.indexOf('Run live')).toBeLessThan(html.indexOf('</form>'));
    expect(html.indexOf('Run live')).toBeLessThan(html.indexOf('Public query'));
    expect(html).toContain('request-config-header');
    expect(html).toContain('Scope');
  });

  it('uses the shared dark workbench palette for surfaces, text and primary actions', () => {
    expect(theme.colorNeutralBackground1).toBe('#1D2220');
    expect(theme.colorNeutralBackground2).toBe('#141716');
    expect(theme.colorNeutralForeground1).toBe('#EEF2EF');
    expect(theme.colorBrandBackground).toBe('#7DD9B2');
    expect(theme.colorNeutralForegroundOnBrand).toBe('#112B20');
  });

  it('renders Markdown structure without raw HTML, executable links or remote images', () => {
    const html = renderToStaticMarkup(<DraftDocument markdown={'# Original heading\n\n<script>alert(1)</script>\n\n[unsafe](javascript:alert%281%29)\n\n![external](https://example.com/image.png)\n\n```python\nprint("article only")\n```\n\n| A | B |\n|---|---|\n| one | two |'} />);
    expect(html).toContain('<h1>Original heading</h1>');
    expect(html).toContain('language-python');
    expect(html).toContain('<table>');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('<img');
    expect(html).toContain('Image reference (not loaded): external');
  });

  it('labels every forced non-data state synthetic, never as provider evidence', () => {
    for (const state of ['loading', 'error', 'empty'] as const) {
      const html = renderToStaticMarkup(<DataState state={state} onReset={() => undefined}><span>Bundled content</span></DataState>);
      expect(html).toContain('SYNTHETIC UI FIXTURE');
      expect(html).not.toContain('Bundled content');
      expect(html).not.toContain('actual-provider-evidence');
    }
  });

  it('associates source and schema validation with their controls', () => {
    expect(fieldErrors(new Error('Include sites: use public DNS site selectors.'))).toHaveProperty('includeSites');
    expect(fieldErrors(new Error('Saved Scope and per-call site lists are alternate modes.'))).toHaveProperty('sourceMode');
    expect(fieldErrors({ issues: [{ path: ['question'], message: 'Enter a public query.' }] })).toEqual({ question: 'Enter a public query.' });
  });

  it('renders the educational request and consent-only Run control without network calls or gateway management', () => {
    const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network forbidden'));
    try {
      const html = renderToStaticMarkup(<MemoryRouter><WorkbenchProvider><App /></WorkbenchProvider></MemoryRouter>);
      expect(html).toContain('Web Grounding Workbench');
      expect(html).toContain('Banking / FSI regulator watch');
      expect(html).toContain('bis.org');
      expect(html).toContain('eba.europa.eu');
      expect(html).not.toContain('ApprovedRegulators');
      expect(html).toContain('What changed in EU AI Act enforcement timelines for banks?');
      expect(html).not.toContain('Normalized local request');
      expect(html).toContain('Include sites');
      expect(html).toContain('Run request');
      expect(html).not.toContain('Check gateway');
      expect(html).not.toContain('Local gateway');
      expect(html).not.toContain('Review configuration');
      const buttons = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
      expect(buttons.find(button => button[2].includes('Run live'))?.[1]).not.toContain('disabled');
      expect(html).not.toContain('actual-provider-evidence');
      expect(api.listExecutions()).toEqual([]);
      expect(network).not.toHaveBeenCalled();
    } finally {
      network.mockRestore();
    }
  });

  it('maps unsafe URLs and incompatible source modes to field errors using the shared builder', () => {
    expect(requestErrors({ ...api.createInput('harness-web'), url: 'http://127.0.0.1/' })).toHaveProperty('url');
    expect(requestErrors({ ...api.createInput('web-iq'), sourceMode: 'scope', scopeName: 'SYNTHETIC_Scope' })).toHaveProperty('sourceMode');
    expect(requestErrors({ ...api.createInput('web-iq'), sourceMode: 'scope', includeSites: '', scopeName: '' })).toHaveProperty('scopeName');
    expect(requestErrors({ ...api.createInput('web-iq'), sourceMode: 'sites', scopeName: '', includeSites: 'http://localhost/' })).toHaveProperty('includeSites');
    expect(requestErrors({ ...api.createInput('foundry-direct'), scopeName: 'WrongRoute' })).toHaveProperty('routeId');
  });

  it('renders the unified view and its legacy URL with example-content states without network or fabricated executions', () => {
    const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network forbidden'));
    try {
      for (const path of ['/', '/evidence']) {
        for (const fixture of ['data', 'loading', 'error', 'empty'] as const) {
          const html = renderPage(path, { fixture });
          expect(html).toContain('Web Grounding Workbench');
          expect(html).toContain('aria-labelledby="evidence-heading"');
          expect(html).not.toContain('Primary pages');
          expect(html).not.toContain('actual-provider-evidence');
          expect(html).not.toContain('<img');
          if (fixture !== 'data') expect(html).toContain('SYNTHETIC UI FIXTURE');
          expect(html).not.toMatch(/\blocal\b/i);
        }
      }
      expect(api.listExecutions()).toEqual([]);
      expect(network).not.toHaveBeenCalled();
    } finally {
      network.mockRestore();
    }
  });

  it('keeps the compact evidence area empty for every tab and synthetic state', () => {
    for (const evidenceTab of ['results', 'citations', 'events'] as const) {
      for (const fixture of ['data', 'loading', 'error', 'empty'] as const) {
        const html = renderPage('/evidence', { evidenceTab, fixture });
        expect(html).toContain('aria-labelledby="evidence-heading"');
        expect(html).not.toContain('Side A actual evidence');
        expect(html).not.toContain('Side B actual evidence');
        expect(html.match(/<h3>No results yet<\/h3>/g)).toHaveLength(1);
        expect(html).not.toContain('actual-provider-evidence');
        expect(html).toContain(`aria-labelledby="evidence-${evidenceTab}-tab"`);
      }
    }
  });

  it('does not expose the removed guide or draft pages through their former routes', () => {
    for (const path of ['/guide', '/draft']) {
      const html = renderPage(path);
      expect(html).toContain('Page not found');
      expect(html).not.toContain('Source Guide');
      expect(html).not.toContain('Blog Draft');
      expect(html).not.toContain('aria-label="Draft format"');
      expect(html).not.toContain('Search, Wrap, Fetch: Web IQ vs. Foundry Web Search');
    }
  });

  it('preserves the original draft and safe article renderer without restoring a draft page', () => {
    const markdown = api.getDraft();
    const html = renderToStaticMarkup(<DraftDocument markdown={markdown} />);
    expect(html).toContain('Search, Wrap, Fetch: Web IQ vs. Foundry Web Search');
    expect(html).toContain('language-python');
    expect(html).toContain('Comparison at a glance');
    expect(html).toContain('Preview APIs (Copilot harness, egress policies) may change');
    expect(markdown).toContain('Preview APIs (Copilot harness, egress policies) may change');
    expect(html).not.toContain('<script');
  });

  it('renders an edited request without restoring a previous preview panel', () => {
    const scenario = api.getCatalog().scenarios[0];
    const inspected = attachPreview(createEditorState(scenario.id, scenario.input), api.buildPreview(scenario.input));
    const editor = editRequest(inspected, { question: 'Changed public query' });
    const html = renderPage('/', { editor });
    expect(html).toContain('Changed public query');
    expect(html).toContain('Run live');
    expect(html).not.toContain('Request preview is not current');
    expect(html).not.toContain('aria-label="Normalized local request"');
    expect(html).not.toContain(scenario.input.question);
  });

  it('associates invalid public URL input with an inline error and never renders a current preview', () => {
    const editor = createEditorState('migration', { ...api.createInput('harness-web'), url: 'http://127.0.0.1/' });
    const html = renderPage('/', { editor });
    expect(html).toContain('Known public URL');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('Only public DNS hostnames are supported');
    expect(html).toContain('Check the request.');
    expect(html).not.toContain('aria-label="Normalized local request"');
  });

  it('renders only compatible route controls and leaves combined fetch awaiting actual source selection', () => {
    for (const route of api.getCatalog().routes) {
      const input = api.createInput(route.id);
      const editor = attachPreview(createEditorState('fsi', input), api.buildPreview(input));
      const html = renderPage('/', { editor });
      expect(html).not.toContain('aria-label="Normalized local request"');
      if (route.id === 'web-iq') expect(html).toContain('Source mode');
      else expect(html).not.toContain('Source mode');
      if (route.id === 'harness-web') expect(html).toContain('Known public URL');
      else expect(html).not.toContain('Known public URL');
      if (route.id === 'search-then-fetch') {
        expect(html).toContain('Search-stage route');
        expect(html).not.toContain('Returned sources: Unknown / unavailable.');
        expect(html).toContain('Run search stage');
      }
    }
  });

  it('keeps editable source controls without restoring the previous preview tabs', () => {
    const scenario = api.getCatalog().scenarios[0];
    const editor = attachPreview(createEditorState(scenario.id, scenario.input), api.buildPreview(scenario.input));
    const html = renderPage('/', { editor, requestTab: 'source-policy' });
    expect(html).not.toContain('aria-label="Normalized source policy"');
    expect(html).not.toContain('aria-label="Normalized local request"');
    expect(html).not.toContain('aria-label="Request detail sections"');
    expect(html).not.toContain('Source policy status');
    expect(html).toContain('Source mode');
    expect(html).toContain('Include sites');
  });

  it('retains only decoded actual responses and upserts records without treating previews as results', () => {
    const record = ExecutionRecordSchema.parse({ kind: 'actual-provider-evidence', id: 'SYNTHETIC_execution', routeId: 'foundry-direct',
      request: api.createInput('foundry-direct', 'SYNTHETIC captured request'), status: 'completed', text: 'SYNTHETIC injected output',
      observedEngine: null, startedAt: null, completedAt: null, sourceDate: null, usage: null, citations: [], events: [],
    });
    const response = LiveExecutionResponseSchema.parse({ executionRecord: record });
    const retained = upsertExecution([], response);
    expect(retained).toEqual([record]);
    expect(upsertExecution(retained, { executionRecord: { ...record, status: 'partial' } })).toEqual([{ ...record, status: 'partial' }]);
    expect(() => upsertExecution([], { executionRecord: api.buildPreview(api.createInput('foundry-direct')) } as unknown as typeof response)).toThrow();
    expect(api.listExecutions()).toEqual([]);
  });

  it('reserves the SYNTHETIC gateway action synchronously and drops duplicate attempts without retrying', async () => {
    const inFlight = { current: false };
    let finish: (() => void) | undefined;
    const action = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
    const pending = runGatewayAction(inFlight, action);
    expect(inFlight.current).toBe(true);
    await runGatewayAction(inFlight, action);
    expect(action).toHaveBeenCalledTimes(1);
    finish?.();
    await pending;
    expect(inFlight.current).toBe(false);
    const failure = vi.fn(async () => { throw new Error('SYNTHETIC failed action'); });
    await expect(runGatewayAction(inFlight, failure)).rejects.toThrow('SYNTHETIC failed action');
    expect(inFlight.current).toBe(false);
    expect(failure).toHaveBeenCalledTimes(1);
  });

  it('keeps request editing and consent available for SYNTHETIC disabled and unavailable gateway states without polling', () => {
    const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('SYNTHETIC network forbidden'));
    try {
      const health = GatewayHealthResponseSchema.parse({ status: 'healthy', liveEnabled: false, configurationStatus: 'unconfigured', providersProbed: false,
        routes: ROUTES.map(route => ({ routeId: route.id, configurationRef: null, review: null, approval: null })),
      });
      for (const gateway of [
        { health: { response: health, receivedAt: Date.now() }, review: null, pending: null, message: null },
        { health: null, review: null, pending: null, message: 'Gateway unavailable. Check gateway again before continuing.' },
      ]) {
        const html = renderPage('/', { gateway });
        const buttons = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
        expect(buttons.find(button => button[2].includes('Run live'))?.[1]).not.toContain('disabled');
        expect(html).not.toContain('Review configuration</button>');
        expect(html).not.toContain('Inspect request');
        expect(html).not.toContain('Normalized local request');
        expect(html).toContain('Public query');
        expect(html).toContain('bis.org');
        expect(html).not.toContain('ApprovedRegulators');
        expect(html).not.toContain('actual-provider-evidence');
        expect(html).toContain('Run request');
        expect(html).not.toContain('No finite approval');
      }
      expect(network).not.toHaveBeenCalled();
    } finally {
      network.mockRestore();
    }
  });

  it('renders independent SYNTHETIC returned records and each record own request, never the current draft as its snapshot', () => {
    const makeRecord = (id: string, question: string) => ExecutionRecordSchema.parse({ kind: 'actual-provider-evidence', id, routeId: 'foundry-direct',
      request: api.createInput('foundry-direct', question), status: 'completed', text: `SYNTHETIC returned ${id}`,
      observedEngine: null, startedAt: null, completedAt: null, sourceDate: null, usage: { inputTokens: null, outputTokens: 0 },
      citations: [{ id: 'SYNTHETIC_citation', title: 'SYNTHETIC returned citation', url: 'https://example.com/SYNTHETIC', sourceDate: null, origin: 'returned-provider-evidence' }],
      events: [{ id: 'SYNTHETIC_event', name: 'SYNTHETIC returned event', status: 'unknown', reportedAt: null }],
    });
    const left = makeRecord('SYNTHETIC_A', 'SYNTHETIC captured request A');
    const right = makeRecord('SYNTHETIC_B', 'SYNTHETIC captured request B');
    for (const evidenceTab of ['results', 'citations', 'events'] as const) {
      const html = renderPage('/evidence', { records: [left, right], comparison: { left: left.id, right: right.id }, evidenceTab });
      expect(html).toContain('Side A recorded request snapshot');
      expect(html).toContain('Side B recorded request snapshot');
      expect(html).toContain('SYNTHETIC captured request A');
      expect(html).toContain('SYNTHETIC captured request B');
      if (evidenceTab === 'results') expect(html).toContain('SYNTHETIC returned SYNTHETIC_A');
      if (evidenceTab === 'citations') expect(html).toContain('SYNTHETIC returned citation');
      if (evidenceTab === 'events') expect(html).toContain('SYNTHETIC returned event');
      expect(html).toContain('Unknown / 0');
      expect(html).toContain('<summary>Request details</summary>');
      expect(html).not.toContain('Record status');
      expect(html).not.toContain('configuration reference');
    }
    const legacyRecord = { ...left };
    delete legacyRecord.request;
    const html = renderPage('/evidence', { records: [legacyRecord], comparison: { left: left.id, right: '' } });
    expect(html).toContain('Unknown. This record has no request snapshot.');
    expect(html).not.toContain('SYNTHETIC captured request A');
    expect(html).not.toContain('aria-label="Side A recorded request snapshot"');
  });
});

function syntheticCombinedView() {
  const now = Date.now();
  const expiresAt = new Date(now + 300000).toISOString();
  const input = api.createInput('search-then-fetch', 'SYNTHETIC recorded search query');
  const editor = attachPreview(createEditorState('combined', input), api.buildPreview(input));
  const response = LiveExecutionResponseSchema.parse({ executionRecord: {
    kind: 'actual-provider-evidence', id: 'SYNTHETIC_search', routeId: 'search-then-fetch', request: input, stage: 'search',
    status: 'completed', text: 'SYNTHETIC returned search text', observedEngine: null, startedAt: null, completedAt: null,
    sourceDate: null, usage: null, citations: [], events: [], candidateSet: { reference: 'SYNTHETIC_sources', expiresAt,
      candidates: Array.from({ length: 6 }, (_value, index) => ({ id: `SYNTHETIC_source_${index}`, title: `SYNTHETIC source ${index}`,
        url: `https://example.com/SYNTHETIC/${index}`, sourceDate: null, origin: 'returned-provider-evidence' })),
    },
  } });
  const health: GatewayHealthCheck = { receivedAt: now, response: GatewayHealthResponseSchema.parse({
    status: 'healthy', liveEnabled: true, configurationStatus: 'reviewed', providersProbed: false,
    routes: ROUTES.map(route => ({ routeId: route.id, configurationRef: 'SYNTHETIC_config', review: { reference: 'SYNTHETIC_review', expiresAt },
      approval: { reference: 'SYNTHETIC_approval', expiresAt, remainingAttempts: 1, stopped: false, running: false } })),
  }) };
  const review: GatewayReview = { configurationRef: 'SYNTHETIC_config', response: {
    route: 'search-then-fetch', matches: true, supportedCapabilities: ['search', 'fetch'], evidenceStatus: 'reviewed', checkedAt: null,
    review: { reference: 'SYNTHETIC_review', expiresAt },
  } };
  return { now, editor, response, health, review, gateway: { health, review, pending: null, message: null } };
}

function checkboxInputs(html: string): string[] {
  return [...html.matchAll(/<input\b([^>]*)>/g)].map(match => match[1]).filter(attributes => attributes.includes('type="checkbox"'));
}

describe('SYNTHETIC staged source-selection rendering', () => {
  it('marks a completed fetch as finished and offers a new search rather than replaying a consumed source receipt', () => {
    const view = syntheticCombinedView();
    let editor = attachSourceReceipt(view.editor, view.response);
    const url = view.response.executionRecord.candidateSet!.candidates[0].url;
    editor = selectSourceUrl(editor, url, true, view.now);
    const fetched = ExecutionRecordSchema.parse({ ...view.response.executionRecord, stage: 'fetch',
      request: editor.input, candidateSet: undefined });
    editor = { ...clearSourceReceipt(editor), sourceReceipt: fetched };
    expect(editor.input.selectedUrls).toEqual([]);
    expect(editor.input.sourceSetRef).toBeUndefined();
    const html = renderPage('/', { editor, gateway: view.gateway });
    expect(html).toContain('Workflow completed');
    expect(html).toContain('Selected sources read');
    expect(html).toContain(url);
    expect(html).toContain('Run search stage');
    expect(html).not.toContain('Read selected sources</button>');
    expect(checkboxInputs(html)).toHaveLength(0);
  });

  it('builds the thin request and unchecked send popup locally with no gateway references or network calls', () => {
    const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('SYNTHETIC forbidden network'));
    try {
      const payload = createDemoRequest(api.createInput('foundry-direct', 'SYNTHETIC exact thin request'));
      expect(Object.keys(payload)).toEqual(['request', 'consent']);
      const html = renderToStaticMarkup(<DemoConsentDetails payload={payload} checked={false} onCheckedChange={() => undefined} />);
      expect(html).toContain('SYNTHETIC exact thin request');
      expect(html).toContain('Outbound stages: search');
      expect(html).toContain('I consent to sending this exact request.');
      expect(html).not.toContain('Configuration review');
      expect(html).not.toContain('approvalRef');
      expect(checkboxInputs(html)[0]).not.toContain('checked=""');
      expect(network).not.toHaveBeenCalled();
    } finally { network.mockRestore(); }
  });

  it('prepares manual readiness automatically without execution and reuses a current review across combined stages', async () => {
    const view = syntheticCombinedView();
    const ready = GatewayHealthResponseSchema.parse({ ...view.health.response, manualTestingEnabled: true,
      routes: view.health.response.routes.map(route => ({ ...route, approval: { ...route.approval,
        mode: 'manual', remainingAttempts: null } })),
    });
    const unreviewed = GatewayHealthResponseSchema.parse({ ...ready, liveEnabled: false, configurationStatus: 'unverified',
      routes: ready.routes.map(route => ({ ...route, review: null, approval: null })),
    });
    const client = { getGatewayHealth: vi.fn().mockResolvedValueOnce(unreviewed).mockResolvedValue(ready),
      reviewConfiguration: vi.fn().mockResolvedValue(view.review.response), executeLive: vi.fn() };
    const prepared = await prepareManualGateway(client, 'search-then-fetch', null);
    expect(prepared.health.response).toEqual(ready);
    expect(client.reviewConfiguration).toHaveBeenCalledExactlyOnceWith({ route: 'search-then-fetch', configurationRef: 'SYNTHETIC_config' });
    await prepareManualGateway(client, 'search-then-fetch', prepared.review);
    expect(client.reviewConfiguration).toHaveBeenCalledTimes(1);
    expect(client.executeLive).not.toHaveBeenCalled();
  });

  it('does not prepare a disabled, unconfigured or invalid manual route and never dispatches inference', async () => {
    const view = syntheticCombinedView();
    const client = { getGatewayHealth: vi.fn().mockResolvedValue(view.health.response), reviewConfiguration: vi.fn(), executeLive: vi.fn() };
    await expect(prepareManualGateway(client, 'search-then-fetch', null)).rejects.toMatchObject({ code: 'LIVE_DISABLED' });
    client.getGatewayHealth.mockResolvedValue({ ...view.health.response, manualTestingEnabled: true, status: 'degraded' });
    await expect(prepareManualGateway(client, 'search-then-fetch', null)).rejects.toThrow('Gateway is paused by the operator.');
    client.getGatewayHealth.mockResolvedValue({ ...view.health.response, manualTestingEnabled: true,
      routes: view.health.response.routes.map(route => ({ ...route, configurationRef: null })) });
    await expect(prepareManualGateway(client, 'search-then-fetch', null)).rejects.toMatchObject({ code: 'GATEWAY_UNAVAILABLE' });
    expect(client.reviewConfiguration).not.toHaveBeenCalled();
    client.getGatewayHealth.mockResolvedValue({ ...view.health.response, manualTestingEnabled: true });
    client.reviewConfiguration.mockResolvedValue({ ...view.review.response, matches: false, review: null });
    await expect(prepareManualGateway(client, 'search-then-fetch', null)).rejects.toMatchObject({ code: 'CONFIGURATION_UNVERIFIED' });
    expect(client.executeLive).not.toHaveBeenCalled();
  });

  it('renders explicitly uncapped manual testing and cost consent without automatic requests', () => {
    const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('SYNTHETIC network forbidden'));
    try {
      const view = syntheticCombinedView();
      view.health.response = GatewayHealthResponseSchema.parse({ ...view.health.response, manualTestingEnabled: true,
        routes: view.health.response.routes.map(route => ({ ...route, approval: { ...route.approval,
          mode: 'manual', remainingAttempts: null } })),
      });
      const html = renderLegacyControls({ editor: view.editor, gateway: view.gateway });
      expect(html).toContain('Ready');
      expect(html).toContain('Uncapped manual requests.');
      expect(html).not.toContain('Live execution Off');
      expect(html).toContain('Provider charges apply.');
      expect(html).not.toContain('No finite approval');
      expect(html).not.toContain('Review configuration</button>');
      expect(html).not.toContain('Review expiry:');
      expect(html).not.toContain('Remaining attempts');
      const buttons = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
      expect(buttons.find(button => button[2].includes('Run search stage'))?.[1]).not.toContain('disabled');
      const consent = createLiveConsent(view.editor, view.health, view.review, view.now);
      if (!consent) throw new Error('SYNTHETIC manual consent missing');
      const consentHtml = renderToStaticMarkup(<LiveConsentDetails consent={consent} manualTesting onCheckedChange={() => undefined} />);
      expect(consentHtml).toContain('Uncapped request. Provider charges apply.');
      expect(consentHtml).not.toContain('Configuration review:');
      expect(checkboxInputs(consentHtml)[0]).not.toContain('checked=""');
      view.health.response.liveEnabled = false;
      view.health.response.status = 'healthy';
      for (const route of view.health.response.routes) {
        route.review = null;
        if (route.approval) {
          route.approval.expiresAt = new Date(view.now - 1).toISOString();
          route.approval.stopped = true;
        }
      }
      const expiredHtml = renderLegacyControls({ editor: view.editor, gateway: { ...view.gateway, review: null } });
      expect(expiredHtml).toContain('Ready');
      expect(expiredHtml).not.toContain('Review expired');
      const expiredButtons = [...expiredHtml.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
      expect(expiredButtons.find(button => button[2].includes('Run search stage'))?.[1]).not.toContain('disabled');
      expect(expiredHtml).not.toContain('>Stopped<');
      expect(network).not.toHaveBeenCalled();
    } finally {
      network.mockRestore();
    }
  });

  it('offers only the search-stage action before any returned receipt and makes no automatic calls', () => {
    const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('SYNTHETIC network forbidden'));
    try {
      const { editor, gateway } = syntheticCombinedView();
      const html = renderPage('/', { editor, gateway });
      expect(html).toContain('Run search stage');
      expect(html).not.toContain('Returned sources: Unknown / unavailable.');
      expect(html).not.toContain('Read selected sources');
      expect(checkboxInputs(html)).toHaveLength(0);
      const buttons = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
      expect(buttons.find(button => button[2].includes('Run search stage'))?.[1]).not.toContain('disabled');
      expect(network).not.toHaveBeenCalled();
    } finally {
      network.mockRestore();
    }
  });

  it('renders only actual receipt candidates, their dates and expiry with nothing preselected or auto-fetched', () => {
    const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('SYNTHETIC network forbidden'));
    try {
      const view = syntheticCombinedView();
      const editor = attachSourceReceipt(view.editor, view.response);
      const html = renderPage('/', { editor, gateway: view.gateway });
      expect(html).toContain('Search stage completed');
      expect(html).toContain('Awaiting source selection');
      expect(html).toContain('SYNTHETIC recorded search query');
      expect(html).toContain('SYNTHETIC_sources');
      expect(html).toContain(view.response.executionRecord.candidateSet?.expiresAt);
      expect(html).toContain('Source date: Unknown');
      expect(html).toContain('0 / 5 sources selected');
      for (const candidate of view.response.executionRecord.candidateSet?.candidates ?? []) {
        expect(html).toContain(candidate.title);
        expect(html).toContain(candidate.url);
      }
      const inputs = checkboxInputs(html);
      expect(inputs).toHaveLength(6);
      expect(inputs.every(attributes => !attributes.includes('checked=""'))).toBe(true);
      expect(inputs.every(attributes => !attributes.includes('disabled=""'))).toBe(true);
      expect(html).not.toContain('Workflow completed');
      expect(network).not.toHaveBeenCalled();
    } finally {
      network.mockRestore();
    }
  });

  it('renders bounded Fluent choices and the explicit fetch-stage action without altering returned records', () => {
    const view = syntheticCombinedView();
    let editor = attachSourceReceipt(view.editor, view.response);
    const original = JSON.stringify(editor.sourceReceipt);
    for (const candidate of view.response.executionRecord.candidateSet?.candidates.slice(0, 5) ?? []) editor = selectSourceUrl(editor, candidate.url, true, view.now);
    editor = attachPreview(editor, api.buildPreview(editor.input));
    const html = renderPage('/', { editor, gateway: view.gateway });
    expect(html).toContain('Read selected sources');
    expect(html).toContain('Awaiting fetch consent');
    expect(html).toContain('5 / 5 sources selected');
    const inputs = checkboxInputs(html);
    expect(inputs.filter(attributes => attributes.includes('checked=""'))).toHaveLength(5);
    expect(inputs.filter(attributes => attributes.includes('disabled=""'))).toHaveLength(1);
    expect(html).toContain('fui-Checkbox__label');
    expect(html).toContain('source-candidate-url');
    const buttons = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
    expect(buttons.find(button => button[2].includes('Read selected sources'))?.[1]).not.toContain('disabled');
    expect(JSON.stringify(editor.sourceReceipt)).toBe(original);
  });

  it('shows exact search-only or fetch-only consent and a separately unchecked consent checkbox', () => {
    const view = syntheticCombinedView();
    const search = createLiveConsent(view.editor, view.health, view.review, view.now);
    expect(search).not.toBeNull();
    if (!search) throw new Error('SYNTHETIC search consent missing');
    const searchHtml = renderToStaticMarkup(<LiveConsentDetails consent={search} onCheckedChange={() => undefined} />);
    expect(searchHtml).toContain('Outbound stages: search');
    expect(searchHtml).not.toContain('Fetch destinations');
    expect(checkboxInputs(searchHtml)[0]).not.toContain('checked=""');
    let editor = attachSourceReceipt(view.editor, view.response);
    const url = view.response.executionRecord.candidateSet?.candidates[2].url ?? '';
    editor = selectSourceUrl(editor, url, true, view.now);
    editor = attachPreview(editor, api.buildPreview(editor.input));
    const consent = createLiveConsent(editor, view.health, view.review, view.now);
    expect(consent).not.toBeNull();
    if (!consent) throw new Error('SYNTHETIC fetch consent missing');
    const fetchHtml = renderToStaticMarkup(<LiveConsentDetails consent={consent} onCheckedChange={() => undefined} />);
    expect(fetchHtml).toContain('Outbound stages: fetch');
    expect(fetchHtml).not.toContain('Outbound stages: search');
    expect(fetchHtml).toContain('Fetch destinations');
    expect(fetchHtml).toContain(url);
    expect(fetchHtml).toContain('Source receipt: SYNTHETIC_sources');
    expect(fetchHtml).toContain('I consent to this exact public request and the listed outbound stages.');
    expect(checkboxInputs(fetchHtml)[0]).not.toContain('checked=""');
  });

  it('disables expired or unavailable receipts and preserves offline rendering with no requests', () => {
    const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('SYNTHETIC network forbidden'));
    try {
      const view = syntheticCombinedView();
      const expiredResponse = structuredClone(view.response);
      if (expiredResponse.executionRecord.candidateSet) expiredResponse.executionRecord.candidateSet.expiresAt = new Date(view.now - 1).toISOString();
      const expired = expireSourceSelection(attachSourceReceipt(view.editor, expiredResponse), view.now);
      const html = renderPage('/', { editor: expired });
      expect(html).toContain('receipt expired');
      expect(html).toContain('Source selection unavailable');
      expect(checkboxInputs(html).every(attributes => attributes.includes('disabled=""'))).toBe(true);
      expect(html).toContain('Run search stage');
      const legacy = structuredClone(view.response);
      delete legacy.executionRecord.candidateSet;
      const unknownHtml = renderPage('/', { editor: attachSourceReceipt(view.editor, legacy) });
      expect(unknownHtml).toContain('Unknown / unavailable');
      expect(checkboxInputs(unknownHtml)).toHaveLength(0);
      for (const scenario of api.getCatalog().scenarios) for (const path of ['/', '/evidence']) renderPage(path, { editor: createEditorState(scenario.id, scenario.input) });
      expect(network).not.toHaveBeenCalled();
    } finally {
      network.mockRestore();
    }
  });

  it('never labels a completed search or a failed fetch as a completed workflow', () => {
    const { response, now } = syntheticCombinedView();
    expect(executionNotice(response.executionRecord, now)).toContain('Search stage completed. Awaiting source selection. No fetch was submitted.');
    for (const status of ['failed', 'partial', 'stopped'] as const) {
      const record = { ...response.executionRecord, candidateSet: undefined, stage: 'fetch' as const, status };
      expect(executionNotice(record, now)).toContain(`Fetch stage ${status}. Workflow incomplete.`);
      expect(executionNotice(record, now)).not.toContain('completed');
    }
    expect(executionNotice({ ...response.executionRecord, candidateSet: undefined }, now)).toContain('source receipt unavailable');
    expect(executionNotice({ ...response.executionRecord, candidateSet: undefined, stage: undefined }, now)).toContain('Returned stage: Unknown');
  });

  it('keeps search and fetch evidence separate with each run snapshot, source reference and explicit stage', () => {
    const view = syntheticCombinedView();
    const search = view.response.executionRecord;
    const selectedUrl = search.candidateSet?.candidates[1].url ?? '';
    const fetchRecord = ExecutionRecordSchema.parse({
      ...search, id: 'SYNTHETIC_fetch', stage: 'fetch', candidateSet: undefined, text: 'SYNTHETIC returned fetch text',
      request: { ...search.request, sourceSetRef: 'SYNTHETIC_sources', returnedUrls: search.candidateSet?.candidates.map(candidate => candidate.url), selectedUrls: [selectedUrl] },
      citations: [{ id: 'SYNTHETIC_fetch_citation', title: 'SYNTHETIC fetched citation only', url: selectedUrl, sourceDate: null, origin: 'returned-provider-evidence' }],
    });
    const records = upsertExecution(upsertExecution([], view.response), { executionRecord: fetchRecord });
    expect(records).toHaveLength(2);
    const editor = createEditorState('SYNTHETIC_unrelated', api.createInput('foundry-toolbox', 'SYNTHETIC unrelated current editor'));
    const html = renderPage('/evidence', { editor, records, comparison: { left: search.id, right: fetchRecord.id } });
    const left = html.match(/<section[^>]*aria-label="Side A actual evidence"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? '';
    const right = html.match(/<section[^>]*aria-label="Side B actual evidence"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? '';
    expect(left).toContain('Search stage completed');
    expect(left).toContain('Returned search candidates');
    expect(left).toContain('Side A recorded request snapshot');
    expect(left).toContain('SYNTHETIC recorded search query');
    expect(right).toContain('Fetch stage completed');
    expect(right).toContain('Side B recorded request snapshot');
    expect(right).toContain('SYNTHETIC returned fetch text');
    expect(right).toContain(selectedUrl);
    expect(right).not.toContain('Returned search candidates');
    for (const side of [left, right]) {
      expect(side).toContain('SYNTHETIC_sources');
      expect(side).not.toContain('SYNTHETIC unrelated current editor');
      expect(side).not.toContain('Workflow completed');
    }
    const failed = { ...fetchRecord, status: 'failed' as const };
    const failedHtml = renderPage('/evidence', { records: [search, failed], comparison: { left: failed.id, right: search.id } });
    expect(failedHtml).toContain('Fetch stage failed');
    expect(failedHtml).toContain('Workflow incomplete.');
    expect(failedHtml).toContain('Search stage completed');
    const citationsHtml = renderPage('/evidence', { records, comparison: { left: search.id, right: fetchRecord.id }, evidenceTab: 'citations' });
    expect(citationsHtml).toContain('SYNTHETIC fetched citation only');
    expect(citationsHtml).not.toContain('Returned search candidates');
    expect(search.request?.sourceSetRef).toBeUndefined();
    expect(search.request?.selectedUrls).toEqual([]);
    expect(api.listExecutions()).toEqual([]);
  });
});