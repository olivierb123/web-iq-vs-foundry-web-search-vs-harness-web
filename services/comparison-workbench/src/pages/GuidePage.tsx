import { Badge, Button, MessageBar, MessageBarBody, Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '@fluentui/react-components';
import { ArrowRightRegular, BookOpenRegular, DocumentRegular, SearchRegular, ShieldRegular, WarningRegular } from '@fluentui/react-icons';
import { useNavigate } from 'react-router';
import { DataState, LoadingFixture } from '../components/DataState';
import { PageHeading, SectionHeading } from '../components/PageHeading';
import { activateDraft } from '../editorState';
import { useWorkbench } from '../workbenchContext';

export function GuidePage() {
  const { catalog, setEditor, fixture, setFixture } = useWorkbench();
  const navigate = useNavigate();

  return (
    <>
      <PageHeading title="Source Guide"><Badge appearance="outline" color="warning">Draft claims / Unverified</Badge></PageHeading>
      <MessageBar intent="warning"><MessageBarBody>Claim verification: not performed. Verification date: Unknown. The December 1, 2026 source context is not a new verification date. All capability, engine, availability and terms statements below are draft-derived.</MessageBarBody></MessageBar>
      <DataState state={fixture} onReset={() => setFixture('data')}>
        <section className="content-stack" aria-labelledby="route-fits-heading">
          <SectionHeading id="route-fits-heading" icon={<SearchRegular />}>Route fits and boundaries</SectionHeading>
          <div className="table-scroll" role="region" aria-label="Best and poor fit comparison" tabIndex={0}>
            <Table className="guide-table" size="small" aria-label="Draft-derived route comparison">
              <TableHeader><TableRow><TableHeaderCell scope="col">Route</TableHeaderCell><TableHeaderCell scope="col">Best fit</TableHeaderCell><TableHeaderCell scope="col">Poor fit / boundary</TableHeaderCell><TableHeaderCell scope="col">Draft caveat</TableHeaderCell></TableRow></TableHeader>
              <TableBody>{catalog.sourceGuide.map(route => <TableRow key={route.routeId}>
                <TableCell><strong>{route.name}</strong><p className="claim-state">Unverified</p></TableCell>
                <TableCell>{route.best}</TableCell><TableCell>{route.poor}</TableCell><TableCell>{route.caveat}</TableCell>
              </TableRow>)}</TableBody>
            </Table>
          </div>
        </section>

        <section className="content-stack section-divider" aria-labelledby="gsi-heading">
          <SectionHeading id="gsi-heading" icon={<DocumentRegular />}>GSI examples</SectionHeading>
          <p className="muted">Illustrative public inputs, not customer outcomes. ApprovedRegulators is an example Scope, not a created policy or an approved list of regulator hosts.</p>
          <ul className="guide-list">{catalog.scenarios.map(scenario => <li key={scenario.id}>
            <div className="guide-scenario"><div className="content-stack compact-stack"><h3><span className="scenario-number">{scenario.number}</span>{scenario.name}</h3><p className="muted">{scenario.input.question}</p>{scenario.input.url && <code>{scenario.input.url}</code>}<p className="muted">{catalog.routes.find(route => route.id === scenario.input.routeId)?.name} / Not run</p></div><Button appearance="subtle" icon={<ArrowRightRegular />} onClick={() => {
              setEditor(previous => activateDraft(previous, scenario.input, scenario.id));
              void navigate('/');
            }}>Inspect scenario</Button></div>
          </li>)}</ul>
        </section>

        <section className="content-stack section-divider" aria-labelledby="claim-review-heading">
          <SectionHeading id="claim-review-heading" icon={<WarningRegular />}>Claim review queue</SectionHeading>
          <ul className="guide-list">{catalog.claims.map(claim => <li key={claim.id}><div className="split-row"><h3>{claim.claim}</h3><Badge appearance="outline" color="warning">{claim.status}</Badge></div><p>{claim.detail}</p><p className="muted">Verification date: Unknown</p></li>)}</ul>
        </section>

        <section className="content-stack section-divider" aria-labelledby="draft-distinctions-heading">
          <SectionHeading id="draft-distinctions-heading" icon={<BookOpenRegular />}>Draft distinctions</SectionHeading>
          <ul className="guide-list">
            <li className="content-stack compact-stack"><h3>Standalone Web IQ: passages, typed answers and Auto</h3><p>The draft describes ranked passages with citations, Web, News, Images, Videos, Places, Weather, Browse, Auto / Auto Advanced and private-preview Commerce. It describes lite versus advanced server-side research, typed evidence objects, SDK coverage for Web / News / Images / Videos / Browse, and Auto as REST-only. None of these support or availability claims has been reverified here.</p><p>Premium publishers and licensed content require reviewed entitlement, never paywall bypass. Health-aware ranking is not a BAA or permission to submit PHI. The draft's Zero Query Logging claim is by request; billing and operational telemetry remain. Neither Scopes nor logging options establish a compliance boundary.</p></li>
            <li className="content-stack compact-stack"><h3>Foundry direct versus toolbox attachment</h3><p>The draft attributes direct Web search to Web IQ and toolbox Web search to Grounding with Bing Search. A declaration named web_search, a model response or an attachment label does not prove the configured or observed engine. Direct user_location and search_context_size require route / model / API documentation; Scopes, Auto Advanced and standalone typed-source controls do not imply wrapper support.</p><p>The draft describes direct-path image results in exposed web_search_call.results and direct-path / model-specific deep research, including o3-deep-research. Assistant text is not image evidence, and direct support does not establish toolbox parity. Toolbox reuse, versioned MCP attachment and centralized configuration are draft expectations, not resources configured here.</p><p>Direct Web IQ may also send data outside Azure. Toolbox Grounding with Bing has additional terms; the draft's DPA, Geo-boundary and GCC statements require current legal and official-source review. Bing Custom Search is a separate domain-restricted attachment / connection distinction, not a sixth executable route. A future custom Web IQ MCP attachment needs its own review, not assumed equivalence.</p></li>
            <li className="content-stack compact-stack"><h3>Native Harness Web and egress</h3><p>The intended runtime is Microsoft Copilot microsoft_copilot_preview, with agent-scoped APIs and explicit conversation semantics. Known-URL reads of README, raw GitHub, Learn, API, changelog, RSS, JSON and pricing pages require actual native managed-sandbox evidence; a search snippet is not a complete page, and successful fetch does not manufacture citations.</p><p>The draft describes Web, Shell, file read / write and Subagents toolset defaults. Disabling Web alone does not block Shell network access. Review every exposed tool and the managed egress policy before live use. Draft egress rules concern direct harness-sandbox traffic, not declared Foundry search-service traffic; policy preview behavior and new-conversation requirements remain unverified. Application URL checks cannot substitute for managed egress enforcement.</p></li>
            <li className="content-stack compact-stack"><h3>Search then fetch: separate stages and evidence</h3><p>Discover public candidates, select only returned public URLs, then read the selected originals with native Harness Web. Consent covers exact inputs, the chosen search route and both stages. Retain search / fetch engine attribution independently; failures stop progression. No silent retries, engine fallback, private-source handoff or application HTTP fetch labeled as Harness Web.</p></li>
            <li className="content-stack compact-stack"><h3>Availability, administration and dates</h3><p>The draft's GA / preview labels, proposed 2027 integration timing, subscription-wide Web search on/off control and code samples are historical claims, not configuration performed by this workbench. Source dates remain original or Unknown. No quality, freshness, latency, cost, compliance or routing success is established by these examples.</p></li>
          </ul>
        </section>

        <section className="content-stack section-divider" aria-labelledby="reference-review-heading">
          <SectionHeading id="reference-review-heading" icon={<ShieldRegular />}>Reference review</SectionHeading>
          <p className="muted">Official-source checks: not performed. Verification date: Unknown.</p>
          {import.meta.env.DEV && <LoadingFixture />}
        </section>
        <MessageBar intent="warning"><MessageBarBody>Terms, API support, entitlement, DNS / redirects, native tool configuration and managed egress require separate review before any live consent. No provider calls, URL fetches or claim verification occur here.</MessageBarBody></MessageBar>
      </DataState>
    </>
  );
}