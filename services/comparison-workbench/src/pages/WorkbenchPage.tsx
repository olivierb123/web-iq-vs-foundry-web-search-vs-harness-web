import { Checkbox, Dropdown, Field, Input, MessageBar, MessageBarBody, Option, Radio, RadioGroup, Switch, Textarea } from '@fluentui/react-components';
import { SettingsRegular, ShieldRegular } from '@fluentui/react-icons';
import type { RequestInput, RouteId, SearchRouteId } from '@app/shared';
import { api } from '../api';
import { DataState } from '../components/DataState';
import { SourceSelection } from '../components/GatewayControls';
import { RunControls } from '../components/RunControls';
import { SectionHeading } from '../components/PageHeading';
import { EvidencePage } from './EvidencePage';
import { activateDraft, changeSourceMode, editRequest, scenarioRouteError, scenarioRouteIds } from '../editorState';
import type { SourceMode } from '../editorState';
import { requestErrors } from '../validation';
import { useWorkbench } from '../workbenchContext';

const sourceModes: { value: SourceMode; label: string }[] = [
  { value: 'scope', label: 'Saved Scope' },
  { value: 'sites', label: 'Include / exclude' },
  { value: 'none', label: 'No source filter' },
];

export function WorkbenchPage() {
  const { catalog, editor, setEditor, fixture, setFixture, setGateway } = useWorkbench();
  const input = editor.input;
  const routeError = scenarioRouteError(editor);
  const errors = requestErrors(input);
  if (routeError) errors.routeId = routeError;
  const scenario = catalog.scenarios.find(candidate => candidate.id === editor.scenarioId);
  const routes = catalog.routes.filter(candidate => scenarioRouteIds(editor.scenarioId).includes(candidate.id));
  const route = routes.find(candidate => candidate.id === input.routeId);
  const searchRouteId = input.searchRouteId ?? 'foundry-direct';
  const searchRoute = catalog.routes.find(candidate => candidate.id === searchRouteId);
  const webIqControls = input.routeId === 'web-iq' || (input.routeId === 'search-then-fetch' && searchRouteId === 'web-iq');
  const sourceMode = input.sourceMode ?? 'none';
  const includedCount = (input.includeSites ?? '').split(/\r?\n/).filter(site => site.trim()).length;
  const excludedCount = (input.excludeSites ?? '').split(/\r?\n/).filter(site => site.trim()).length;

  function edit(patch: Partial<Omit<RequestInput, 'routeId' | 'sourceMode' | 'searchRouteId'>>) {
    setEditor(previous => editRequest(previous, patch));
  }

  function selectRoute(routeId: RouteId) {
    if (!scenarioRouteIds(editor.scenarioId).includes(routeId)) return;
    setEditor(previous => activateDraft(previous, api.createInput(routeId, previous.input.question)));
    setGateway(previous => ({ ...previous, message: null }));
  }

  function selectSearchRoute(selected: SearchRouteId) {
    if (selected !== 'foundry-direct' && selected !== 'foundry-toolbox') return;
    setEditor(previous => activateDraft(previous, {
      ...api.createInput(selected, previous.input.question),
      routeId: 'search-then-fetch', searchRouteId: selected, url: '',
    }));
    setGateway(previous => ({ ...previous, message: null }));
  }

  return (
    <>
      <h1 className="visually-hidden" tabIndex={-1} data-page-title>Workbench</h1>
      <div className="workbench-layout">
        <DataState state={fixture} onReset={() => setFixture('data')}>
        <div className="request-layout">
          <form id="request-editor" className="tool-panel content-stack request-panel" onSubmit={event => event.preventDefault()} noValidate autoComplete="off" aria-labelledby="configuration-heading">
            <div className="request-config-header">
              <SectionHeading id="configuration-heading" icon={<SettingsRegular />}>Request configuration</SectionHeading>
              <RunControls />
            </div>
            <div className="request-selectors">
              <Field label="Scenario">
              <Dropdown value={scenario?.name ?? ''} selectedOptions={[editor.scenarioId]} onOptionSelect={(_event, data) => {
                const selected = catalog.scenarios.find(candidate => candidate.id === data.optionValue);
                if (selected) {
                  setEditor(previous => activateDraft(previous, selected.input, selected.id));
                  setGateway(previous => ({ ...previous, message: null }));
                }
              }}>
                {catalog.scenarios.map(candidate => <Option key={candidate.id} value={candidate.id} text={candidate.name}>{candidate.name}</Option>)}
              </Dropdown>
              </Field>
              <Field label="Route" validationState={errors.routeId ? 'error' : 'none'} validationMessage={errors.routeId}>
              <Dropdown disabled={routes.length === 1 && Boolean(route)} value={route?.name ?? ''} placeholder="Choose a supported route" selectedOptions={route ? [input.routeId] : []} onOptionSelect={(_event, data) => {
                const selected = routes.find(candidate => candidate.id === data.optionValue);
                if (selected) selectRoute(selected.id);
              }}>
                {routes.map(candidate => <Option key={candidate.id} value={candidate.id} text={candidate.name}>{candidate.name}</Option>)}
              </Dropdown>
              </Field>
            </div>
            <Field label={input.routeId === 'harness-web' ? 'Public reading task' : 'Public query'} required validationState={errors.question ? 'error' : 'none'} validationMessage={errors.question}>
              <Textarea rows={3} resize="vertical" maxLength={4000} value={input.question} onChange={(_event, data) => edit({ question: data.value })} />
            </Field>

            {input.routeId === 'search-then-fetch' && <>
              <Field label="Search-stage route">
                <Dropdown value={searchRoute?.name ?? ''} selectedOptions={[searchRouteId]} onOptionSelect={(_event, data) => {
                  const selected = catalog.routes.find(candidate => candidate.id === data.optionValue);
                  if (selected && (selected.id === 'foundry-direct' || selected.id === 'foundry-toolbox')) selectSearchRoute(selected.id);
                }}>
                  {catalog.routes.filter(candidate => candidate.id === 'foundry-direct' || candidate.id === 'foundry-toolbox').map(candidate => <Option key={candidate.id} value={candidate.id} text={candidate.name}>{candidate.name}</Option>)}
                </Dropdown>
              </Field>
              {editor.sourceReceipt && <SourceSelection />}
            </>}

            {input.routeId === 'harness-web' && <Field label="Known public URL" required validationState={errors.url ? 'error' : 'none'} validationMessage={errors.url} hint="Native managed-sandbox read. Redirect chain / HTTP status: Unknown.">
              <Input type="url" maxLength={8000} value={input.url ?? ''} onChange={(_event, data) => edit({ url: data.value })} />
            </Field>}

            {webIqControls && <details className="source-options section-divider" open={Boolean(errors.scopeName || errors.includeSites || errors.excludeSites || errors.sourceMode || errors.resultTypes)}>
              <summary><ShieldRegular aria-hidden />Web IQ sources<span className="muted">{sourceMode === 'scope' ? input.scopeName || 'Saved Scope' : sourceMode === 'sites' ? `${includedCount} included / ${excludedCount} excluded` : 'No source filter'}</span></summary>
              <div className="content-stack source-options-content">
              <Field label="Source mode" validationState={errors.sourceMode ? 'error' : 'none'} validationMessage={errors.sourceMode}>
                <RadioGroup layout="horizontal" value={sourceMode} onChange={(_event, data) => {
                  const selected = sourceModes.find(mode => mode.value === data.value);
                  if (selected) setEditor(previous => changeSourceMode(previous, selected.value));
                }}>
                  {sourceModes.map(mode => <Radio key={mode.value} value={mode.value} label={mode.label} />)}
                </RadioGroup>
              </Field>
              {sourceMode === 'scope' && <>
                <Field label="Scope name" required validationState={errors.scopeName ? 'error' : 'warning'} validationMessage={errors.scopeName ?? 'Must already exist in your Web IQ billing account.'}>
                  <Input maxLength={128} placeholder="Existing Web IQ Scope name" value={input.scopeName ?? ''} onChange={(_event, data) => edit({ scopeName: data.value })} />
                </Field>
                <Switch checked disabled label="failOnMissingScope: true (required)" />
              </>}
              {sourceMode === 'sites' && <div className="source-filter-grid">
                <Field label="Include sites" validationState={errors.includeSites ? 'error' : 'none'} validationMessage={errors.includeSites} hint="Public DNS domains, path prefixes or HTTP(S) URLs, one per line.">
                  <Textarea rows={3} resize="vertical" maxLength={100000} value={input.includeSites ?? ''} onChange={(_event, data) => edit({ includeSites: data.value })} />
                </Field>
                <Field label="Exclude sites" validationState={errors.excludeSites ? 'error' : 'none'} validationMessage={errors.excludeSites} hint="Exclusion wins, including matching subdomains and paths.">
                  <Textarea rows={3} resize="vertical" maxLength={100000} value={input.excludeSites ?? ''} onChange={(_event, data) => edit({ excludeSites: data.value })} />
                </Field>
              </div>}
              <fieldset className="plain-fieldset">
                <legend>Response types</legend>
                <div className="inline-row">
                  {(['Web', 'News'] as const).map(resultType => <Checkbox key={resultType} label={resultType} checked={(input.resultTypes ?? []).includes(resultType)} onChange={(_event, data) => {
                    const selected = input.resultTypes ?? [];
                    edit({ resultTypes: data.checked === true ? [...selected.filter(candidate => candidate !== resultType), resultType] : selected.filter(candidate => candidate !== resultType) });
                  }} />)}
                </div>
              </fieldset>
              <p className="muted">Source filters do not change access permissions.</p>
              </div>
            </details>}

            {Object.keys(errors).length > 0 && <MessageBar intent="error"><MessageBarBody><strong>Check the request.</strong><ul className="validation-list">{Object.entries(errors).map(([field, message]) => <li key={field}>{message}</li>)}</ul>No provider request was submitted.</MessageBarBody></MessageBar>}
          </form>
        </div>
        </DataState>
        <EvidencePage />
      </div>
    </>
  );
}