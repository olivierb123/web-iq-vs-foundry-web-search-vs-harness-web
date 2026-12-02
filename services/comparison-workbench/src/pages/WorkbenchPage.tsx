import { useRef } from 'react';
import type { FormEvent } from 'react';
import { Badge, Button, Checkbox, Dropdown, Field, Input, MessageBar, MessageBarBody, Option, Radio, RadioGroup, Switch, Tab, TabList, Textarea, Toolbar } from '@fluentui/react-components';
import { DocumentRegular, SearchRegular, SettingsRegular, ShieldRegular, WarningRegular } from '@fluentui/react-icons';
import type { RequestInput, RouteId, SearchRouteId } from '@app/shared';
import { api } from '../api';
import { DataState } from '../components/DataState';
import { GatewayControls, SourceSelection } from '../components/GatewayControls';
import { JsonPreview } from '../components/JsonPreview';
import { PageHeading, SectionHeading } from '../components/PageHeading';
import { activateDraft, attachPreview, changeSourceMode, currentPreview, editRequest } from '../editorState';
import type { SourceMode } from '../editorState';
import { requestErrors } from '../validation';
import { useWorkbench } from '../workbenchContext';

const sourceModes: { value: SourceMode; label: string }[] = [
  { value: 'scope', label: 'Saved Scope' },
  { value: 'sites', label: 'Include / exclude' },
  { value: 'none', label: 'No source filter' },
];

export function WorkbenchPage() {
  const { catalog, editor, setEditor, fixture, setFixture, requestTab, setRequestTab, gateway } = useWorkbench();
  const formRef = useRef<HTMLFormElement>(null);
  const previewRef = useRef<HTMLElement>(null);
  const input = editor.input;
  const preview = currentPreview(editor);
  const errors = requestErrors(input);
  const scenario = catalog.scenarios.find(candidate => candidate.id === editor.scenarioId);
  const route = catalog.routes.find(candidate => candidate.id === input.routeId);
  const searchRouteId = input.searchRouteId ?? 'foundry-direct';
  const searchRoute = catalog.routes.find(candidate => candidate.id === searchRouteId);
  const webIqControls = input.routeId === 'web-iq' || (input.routeId === 'search-then-fetch' && searchRouteId === 'web-iq');
  const sourceMode = input.sourceMode ?? 'none';

  function edit(patch: Partial<Omit<RequestInput, 'routeId' | 'sourceMode' | 'searchRouteId'>>) {
    setEditor(previous => editRequest(previous, patch));
  }

  function selectRoute(routeId: RouteId) {
    setEditor(previous => activateDraft(previous, api.createInput(routeId, previous.input.question)));
  }

  function selectSearchRoute(selected: SearchRouteId) {
    setEditor(previous => activateDraft(previous, {
      ...api.createInput(selected, previous.input.question),
      routeId: 'search-then-fetch', searchRouteId: selected, url: '',
    }));
  }

  function inspectRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (Object.keys(errors).length) {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    const value = api.buildPreview(input);
    setEditor(previous => attachPreview(previous, value, editor.revision));
    previewRef.current?.focus();
  }

  return (
    <>
      <PageHeading title="Workbench"><Badge appearance="outline" color="informative">{gateway.health?.response.liveEnabled ? 'Live execution gated' : 'Live execution Off'}</Badge></PageHeading>
      <DataState state={fixture} onReset={() => setFixture('data')}>
        <div className="workbench-grid">
          <form id="request-editor" className="tool-panel content-stack" ref={formRef} onSubmit={inspectRequest} noValidate autoComplete="off" aria-labelledby="configuration-heading">
            <SectionHeading id="configuration-heading" icon={<SettingsRegular />}>Request configuration</SectionHeading>
            <Field label="Scenario">
              <Dropdown value={scenario?.name ?? ''} selectedOptions={[editor.scenarioId]} onOptionSelect={(_event, data) => {
                const selected = catalog.scenarios.find(candidate => candidate.id === data.optionValue);
                if (selected) setEditor(previous => activateDraft(previous, selected.input, selected.id));
              }}>
                {catalog.scenarios.map(candidate => <Option key={candidate.id} value={candidate.id} text={candidate.name}>{candidate.name}</Option>)}
              </Dropdown>
            </Field>
            <Field label={input.routeId === 'harness-web' ? 'Public reading task' : 'Public query'} required validationState={errors.question ? 'error' : 'none'} validationMessage={errors.question}>
              <Textarea rows={3} resize="vertical" maxLength={4000} value={input.question} onChange={(_event, data) => edit({ question: data.value })} />
            </Field>
            <Field label="Route" validationState={errors.routeId ? 'error' : 'none'} validationMessage={errors.routeId} hint="Independent local drafts; inactive route settings are retained, not merged.">
              <Dropdown value={route?.name ?? input.routeId} selectedOptions={[input.routeId]} onOptionSelect={(_event, data) => {
                const selected = catalog.routes.find(candidate => candidate.id === data.optionValue);
                if (selected) selectRoute(selected.id);
              }}>
                {catalog.routes.map(candidate => <Option key={candidate.id} value={candidate.id} text={candidate.name}>{candidate.name}</Option>)}
              </Dropdown>
            </Field>
            <p className="muted">Expected: {route?.expectedEngine ?? 'Unknown'} (draft-derived / unverified). Observed engine: Unknown.</p>

            {input.routeId === 'search-then-fetch' && <>
              <Field label="Search-stage route">
                <Dropdown value={searchRoute?.name ?? ''} selectedOptions={[searchRouteId]} onOptionSelect={(_event, data) => {
                  const selected = catalog.routes.find(candidate => candidate.id === data.optionValue);
                  if (selected && (selected.id === 'web-iq' || selected.id === 'foundry-direct' || selected.id === 'foundry-toolbox')) selectSearchRoute(selected.id);
                }}>
                  {catalog.routes.filter(candidate => candidate.action === 'Search').map(candidate => <Option key={candidate.id} value={candidate.id} text={candidate.name}>{candidate.name}</Option>)}
                </Dropdown>
              </Field>
              <SourceSelection />
            </>}

            {input.routeId === 'harness-web' && <Field label="Known public URL" required validationState={errors.url ? 'error' : 'none'} validationMessage={errors.url} hint="Native managed-sandbox read. Redirect chain / HTTP status: Unknown.">
              <Input type="url" maxLength={8000} value={input.url ?? ''} onChange={(_event, data) => edit({ url: data.value })} />
            </Field>}

            {webIqControls ? <section className="content-stack section-divider" aria-labelledby="source-controls-heading">
              <SectionHeading id="source-controls-heading" icon={<ShieldRegular />}>Web IQ source controls</SectionHeading>
              <Field label="Source mode" validationState={errors.sourceMode ? 'error' : 'warning'} validationMessage={errors.sourceMode ?? 'Source controls are not security or compliance boundaries.'}>
                <RadioGroup layout="horizontal" value={sourceMode} onChange={(_event, data) => {
                  const selected = sourceModes.find(mode => mode.value === data.value);
                  if (selected) setEditor(previous => changeSourceMode(previous, selected.value));
                }}>
                  {sourceModes.map(mode => <Radio key={mode.value} value={mode.value} label={mode.label} />)}
                </RadioGroup>
              </Field>
              {sourceMode === 'scope' && <>
                <Field label="Scope name" required validationState={errors.scopeName ? 'error' : 'warning'} validationMessage={errors.scopeName ?? 'Example Scope; not created or verified.'}>
                  <Input maxLength={4000} value={input.scopeName ?? ''} onChange={(_event, data) => edit({ scopeName: data.value })} />
                </Field>
                <Switch checked disabled label="failOnMissingScope: true (required)" />
              </>}
              {sourceMode === 'sites' && <>
                <Field label="Include sites" validationState={errors.includeSites ? 'error' : 'none'} validationMessage={errors.includeSites} hint="Public DNS domains, path prefixes or HTTP(S) URLs, one per line.">
                  <Textarea rows={3} resize="vertical" maxLength={100000} value={input.includeSites ?? ''} onChange={(_event, data) => edit({ includeSites: data.value })} />
                </Field>
                <Field label="Exclude sites" validationState={errors.excludeSites ? 'error' : 'none'} validationMessage={errors.excludeSites} hint="Exclusion wins, including matching subdomains and paths.">
                  <Textarea rows={3} resize="vertical" maxLength={100000} value={input.excludeSites ?? ''} onChange={(_event, data) => edit({ excludeSites: data.value })} />
                </Field>
                <p className="muted">Provider selector limits are unverified, not enforced as fact. Input length bounds are local editor safeguards only.</p>
              </>}
              <fieldset className="plain-fieldset">
                <legend>Response types</legend>
                <div className="inline-row">
                  {(['Web', 'News'] as const).map(resultType => <Checkbox key={resultType} label={resultType} checked={(input.resultTypes ?? []).includes(resultType)} onChange={(_event, data) => {
                    const selected = input.resultTypes ?? [];
                    edit({ resultTypes: data.checked === true ? [...selected.filter(candidate => candidate !== resultType), resultType] : selected.filter(candidate => candidate !== resultType) });
                  }} />)}
                </div>
                <p className="muted">Auto, other typed answers, location and context are unavailable pending route-specific support review.</p>
              </fieldset>
            </section> : <MessageBar intent="info"><MessageBarBody>Standalone Web IQ source controls are unavailable on this attachment. Location/context, images and deep research remain unverified; no feature parity is assumed.</MessageBarBody></MessageBar>}

            {Object.keys(errors).length > 0 && <MessageBar intent="error"><MessageBarBody><strong>Local request is invalid.</strong><ul className="validation-list">{Object.entries(errors).map(([field, message]) => <li key={field}>{message}</li>)}</ul>No provider request was submitted.</MessageBarBody></MessageBar>}
          </form>

          <div className="content-stack">
            <section className="tool-panel content-stack preview-panel" ref={previewRef} tabIndex={-1} aria-labelledby="local-request-heading">
              <div className="split-row"><SectionHeading id="local-request-heading" icon={<DocumentRegular />}>Local request</SectionHeading><Badge appearance="outline" color="informative">Not run</Badge></div>
              <TabList aria-label="Request detail sections" selectedValue={requestTab} onTabSelect={(_event, data) => {
                if (data.value === 'request' || data.value === 'source-policy') setRequestTab(data.value);
              }}>
                <Tab id="request-tab" value="request" aria-controls="request-panel">Request</Tab>
                <Tab id="source-policy-tab" value="source-policy" aria-controls="source-policy-panel">Source Policy</Tab>
              </TabList>
              <div role="tabpanel" id={requestTab === 'request' ? 'request-panel' : 'source-policy-panel'} aria-labelledby={requestTab === 'request' ? 'request-tab' : 'source-policy-tab'} className="content-stack" tabIndex={0}>
                <p className="muted">Normalized local configuration, not a verified provider API schema or returned evidence.</p>
                {preview ? <JsonPreview value={requestTab === 'request' ? preview : preview.sourcePolicy} label={requestTab === 'request' ? 'Normalized local request' : 'Normalized source policy'} /> : <div className="stale-preview" role="status"><DocumentRegular aria-hidden /><strong>Request preview is not current</strong><p>Configuration changed. No current preview or provider result is available.</p></div>}
              </div>
            </section>
            <section className="content-stack section-divider" aria-labelledby="policy-status-heading">
              <SectionHeading id="policy-status-heading" icon={<ShieldRegular />}>Source policy status</SectionHeading>
              <dl className="record-fields">
                <dt>scopeApplied</dt><dd>Unknown</dd>
                <dt>Scope existence</dt><dd>{webIqControls && sourceMode === 'scope' ? 'Unverified' : 'Not requested'}</dd>
                <dt>Observed engine</dt><dd>Unknown</dd>
                <dt>Usage / source date</dt><dd>Unknown / Unknown</dd>
                <dt>Live execution</dt><dd>{gateway.health?.response.liveEnabled ? 'Exact request consent required' : 'Off'}</dd>
              </dl>
              <p className="muted">Exclusion wins; a missing saved Scope fails closed. Returned scopeApplied must be inspected, never inferred. Auto Scopes cover Web/News only.</p>
              <p className="muted">Claimed 250-per-list limits and conflicting 10,000-selectors-total versus 10,000-of-each Scope limits remain unverified.</p>
            </section>
          </div>
        </div>

        <GatewayControls />

        {import.meta.env.DEV && <section className="synthetic-example content-stack section-divider" aria-labelledby="validation-fixture-heading">
          <SectionHeading id="validation-fixture-heading" icon={<WarningRegular />}>Synthetic validation example</SectionHeading>
          <p className="fixture-label">SYNTHETIC UI FIXTURE / NOT A PROVIDER FAILURE</p>
          <Field label="Example source URL" validationState="error" validationMessage="Non-public URL rejected. This example is not part of the selected request.">
            <Input type="url" value="http://127.0.0.1/" readOnly />
          </Field>
        </section>}

        <Toolbar aria-label="Request actions" className="action-bar">
          <span className="muted">Local request preview only; not execution evidence.</span>
          <Button type="submit" form="request-editor" appearance="primary" icon={<SearchRegular />}>Inspect request</Button>
        </Toolbar>
      </DataState>
    </>
  );
}