# Runtime Validation Report

## README and Screenshot Walkthrough

The root README was rewritten around four audience-facing sections: What We Are Demonstrating, Workbench Walkthrough, Architecture and Setup. Historical operation/approval chronology stays in this report rather than the introduction. The walkthrough follows the unified scenario-dependent UI, explains exact consent and separate search/fetch stages, and links three repository-owned PNG screenshots. Architecture includes a Mermaid diagram and the actual thin-API/shared-contract/provider boundaries. Setup distinguishes cloud-free UI exploration from the deliberately pinned live environment and explains private configuration, two-terminal startup, proxy connectivity, costs, Scope requirements and in-memory retention.

Final screenshots were captured at 1440 by 900 in isolated headless Windows Edge using temporary Playwright 1.65.2 tooling, reduced motion and disabled screenshot animations. The overview and unchecked confirmation are actual UI captures without submission. The populated search/fetch image uses two browser-intercepted SYNTHETIC responses, labelled both in the image and its README caption; it is not new live provider evidence. Both stages were intercepted, unexpected API attempts were zero, and actual provider calls were zero. Capture contexts were closed afterward. Existing user browser sessions, application processes, credentials and provider policies were unchanged.

Documentation verification covers the four-section Markdown structure, relative links and heading anchors, all three PNG assets, actual CLI option parsing and CRLF-aware diff checks. No application source or dependency manifest changed, so the prior 553-test/lint/build gate remains the latest code gate rather than a newly claimed run. The original article and its date remain preserved. No cloud operation, paid inference, commit or push was performed for this documentation update.

## Unified Scenario-Aware Workbench

Request configuration and evidence now share one responsive view. Desktop places a compact request panel beside the results; smaller screens stack them. Separate Workbench/Evidence navigation was removed, and /evidence remains an alias for the combined view. Source settings expand on demand with active filter counts; source selection appears only after a returned receipt. Empty results use one compact state. A first returned record fills the evidence area, subsequent records select the latest two for comparison, and record metadata/request snapshots remain under Request details. All records stay available in their independent selectors.

The curated UI route matrix is banking/FSI to standalone Web IQ, partner briefings to Foundry direct or toolbox search, known-page migration reads to Native Harness Web, and documentation discovery/reading to Search then fetch. The combined search-stage selector offers direct/toolbox search, not regulator-filtered Web IQ defaults. Unsupported or stale scenario-route pairings cannot open or send consent. Scenario/provider changes invalidate consent and source selections and clear stale status messages without rewriting earlier evidence. These are demo-fit UI rules, not new authorization or universal provider-capability claims. Native policy, provider pins and source access are unchanged.

Validation passed 553 application tests (27 Node plus 526 Vitest across ten files), all 126 focused frontend tests, the frontend TypeScript check, npm run lint and the complete npm run build. The first focused run exposed two obsolete two-page/empty-slot assertions and a validation-map type-inference error; these were corrected and the same checks rerun successfully. Existing Fluent SSRProvider and bundle warnings remain; JavaScript is 826.95 kB, 235.70 kB gzip. Infrastructure is unchanged from the prior twelve-test pass.

Browser verification used a fresh page at http://127.0.0.1:34417/?build=unified-workbench while preserving all older tabs and their in-memory evidence. All four scenarios exposed only their intended routes; each consent dialog started unchecked with confirmation disabled. Switching presets and cancelling made zero API requests. Desktop 1440-pixel and mobile 390/320-pixel checks passed with no horizontal overflow or clipped controls. Configuration and evidence are both visible in the first viewport; the banking request panel measured 444 pixels tall on desktop. Desktop/mobile screenshots were inspected.

Two browser-intercepted, explicitly SYNTHETIC responses verified search then fetch without contacting the API/provider. Search appeared automatically as a single full-width record, returned-source selection opened separate fetch-only consent, fetch produced side-by-side search/fetch evidence, completion cleared consumed selection and offered a new search, and both request details remained collapsed initially. Results, Citations and Tool Events fit all three widths. Changing to the partner/toolbox scenario preserved earlier records' original documentation question and cleared the source-selection controls. These are UI tests, not fresh provider execution evidence. Both route interceptors and all synthetic records were removed before hand-off; the clean page has zero API resources and is ready for manual use.

No paid request, API-process restart, cloud/permission/policy change, credential change, sibling change, commit or push occurred. The earlier live outcomes below remain unchanged and do not certify every query or arbitrary scenario/route combination.

## Simplified Dark Workbench

The requested presentation update is complete. Navigation now contains only Workbench and Evidence. Source Guide and Blog Draft are no longer mounted, but the original article and safe Markdown renderer remain preserved. The request preview, policy-status panels, redundant evidence summaries and development validation example were removed. The primary Run action is now in the Request configuration header, with an explicit non-submit button type. Request snapshots remain available under collapsed Request details in Evidence. UI badges, hints, fixture states and fallback messages no longer use local wording.

Fluent UI and application CSS share a dark charcoal palette, light text, mint primary actions and a distinct warning accent. The original source date remains in the footer. Source controls, separate combined-stage source selection, exact-request consent, duplicate-request protection, returned evidence and Unknown metadata are unchanged; actual evidence is independent of development-only example states.

Validation: 549 application tests passed (27 Node plus 522 Vitest across ten files), npm run lint passed and the complete npm run build passed. The focused frontend suite passed 122 tests. Existing Fluent SSRProvider warnings and the bundle advisory remain; the current JavaScript bundle is 825.98 kB, 235.48 kB gzip.

The built preview at http://127.0.0.1:34417/?build=dark-workbench was checked in a separate browser tab, preserving older tabs and their in-memory results. Workbench and Evidence passed layout checks at 1440, 390 and 320 pixels with no horizontal overflow or clipped controls. Run stays near the top and inside its configuration header. Desktop/mobile screenshots and the 320-pixel consent dialog were inspected; menus, fields and dialogs use dark surfaces. All four scenario presets opened initially unchecked consent, kept confirmation disabled until checked, and cancelled without submitting. Temporary API guards recorded zero attempted requests, and browser resource timing contained no API resources. The guards were removed after the checks.

This update made no paid provider request, API-process restart, cloud change, source-policy relaxation, credential change, sibling change, commit or push. Earlier live verification below remains historical execution evidence, not a new inference run for this UI change.

## All Scenarios: Fresh Live Verification

The user requested that every scenario work and explicitly approved up to twelve paid checks: at most two per standalone route and four combined calls, with at most two search and two fetch stages. No cloud changes, safety-policy weakening, automatic retry loop or sibling changes were authorized. Seven calls were used. Verification stopped after every final route/stage passed; five unused calls were not spent for reassurance. UTC evidence timestamps are 2026-12-03, which was December 2 in the local Windows time zone. The original source/draft date remains December 1.

Two concrete causes were corrected. Ordinary Foundry direct/toolbox requests had left tool use automatic; they now send the documented tool_choice required while keeping the pinned agent reference. The Microsoft Copilot reader receives no tool_choice/model/tool override. The first corrected direct request actually completed with four native web actions and two citations, but the application decoder rejected a valid web_search open_page action. A read-only GET, pinned-agent verification and original-conversation question check established that shape without another inference. The parser now accepts that action with public-URL validation. The original HTTP 502 remains preserved; the same completed response was decoded read-only, then the route's final allowed fresh check returned HTTP 200. A related local regression now allows separately completed toolbox results to cite overlapping URLs while deduplicating displayed citations; every tool result still needs valid source evidence.

| Check | Scenario / Route | HTTP | Actual Result |
| --- | --- | --- | --- |
| 2 | Partner briefing / Foundry direct | 200 | resp_0661d2fd45b2c23e006b10bc51337c8190ad9649d9dbffb281; two citations; five completed web_search events; 24,625 input / 2,060 output tokens |
| 3 | Banking / standalone Web IQ | 200 | webiq_6b10bcf73eb14df382cffc7d9d603415; five returned citations, all on the approved bis.org/eba.europa.eu domains; usage unreported |
| 4 | Partner query / Foundry toolbox | 200 | resp_0fc352ee6cd6386f006b10bd059b908190b4d5ea07cdd7242e; five citations; mcp_list_tools and toolbox/web_search; 1,743 / 716 tokens |
| 5 | Migration read / Native Harness Web | 200 | caresp_0e3e98a7db13916500olbAgPP13W9dpc3AgEzJqBYjKCgyDv04; exact requested URL; one citation and completed web_fetch; 9,077 / 1,215 tokens |
| 6 | Combined search / Foundry direct | 200 | resp_0c2032e3e140bc43006b10bdebf42081908726b4972d51e16b; five candidates and two web_search events; 13,013 / 1,971 tokens |
| 7 | Combined selected-source fetch / native Web | 200 | caresp_02856e55bd8d36dd00QyYfCuHNmIJE2L1qzFLg0tlrW4oG0Wqy; selected Learn page; one citation and two web_fetch events; 22,152 / 857 tokens |

The four scenario presets were inspected in the browser with initially unchecked consent and zero pre-confirmation API calls. The combined workflow was then submitted in that browser: search-only consent returned source receipt sources_6e73b9d3-ebba-45d0-8cd0-5b399b4db697, an actual returned migration page was selected, and fetch-only consent read https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/migrate-hosted-agent-preview without repeating search. Results, citations and tool events were inspected side by side in Evidence. The completed-workflow UI was subsequently corrected locally to clear a consumed fetch selection, retain the actual finished record and offer a new search rather than a rejected replay; its state/rendering regressions pass without another paid run.

Content-safety blocks remain blocks and now return CONTENT_FILTERED without displaying blocked text. Completed answers missing actual search/citation evidence return WEB_EVIDENCE_MISSING. These outcomes are not reclassified as successful grounded answers, and policy thresholds were not reduced. Passing these public presets does not promise that arbitrary prompts, provider outages or safety-filtered requests always succeed. Returned source dates and missing metadata remain as provided; native redirect hops/HTTP details remain Unknown under the approved demo boundary. The original Microsoft Copilot managed harness, signed-in identity, provider pins and source receipt rules are preserved.

Final local gates: 547 application tests passed (27 Node plus 520 Vitest across ten files), lint passed and the complete build passed. Focused provider tests passed 77 and UI state/rendering tests passed 70. Infrastructure is unchanged from the prior twelve-test pass. Existing SSRProvider and bundle warnings remain; JavaScript is 1,022.36 kB, 292.79 kB gzip. Only the local API was reloaded; no agent/resource deployment, permission change, new allocation, credential rewrite, commit or push occurred.

Private evidence: .azure/all-scenarios-verification-2026-12-03T00-38-53.960Z-87186b50/, including approval-and-budget.json, live-route-matrix.json, per-check results, the read-only response shape/recovery, and final-local-checks.json. Check 1's initial failure is not erased or relabelled; check 2 is the fresh direct success. Original approval ledgers remain consumed and unchanged. These fresh outcomes supersede earlier unverified/scenario-failure statements below only for the tested requests and current implementation.

## Named-Scope Rejection and Approved Default Correction

The user supplied the actual safe diagnostic: HTTP 400, HandlerInvalidInput, parameter scopeName, trace 6b10691c7e2a4a1c9731b311ac2ccec9. The API log independently records it at 2026-12-02T18:53:16.527Z. This identifies a rejected named-Scope request, not a credential failure or a generic gateway problem. The official named-scope contract documents HTTP 400/HandlerInvalidInput for a confirmed missing scope when failOnMissingScope is true. The original submitted Scope value was not retained, so this report does not claim that its exact name was observed. Local inspection did establish a demo defect: both the banking preset and fresh Web IQ draft prefilled ApprovedRegulators, an example Scope never provisioned for this copy.

The user explicitly selected Use website filters after review of the proposed replacement: Web only, include bis.org and eba.europa.eu. Those are now the banking and standalone defaults, with scopeName empty. The actual request builder omits both scopeName and failOnMissingScope for that new site-filtered request. News is off because inline site filters do not constrain News. No submitted scoped request is retried or silently broadened; named-Scope mode still sends failOnMissingScope true and requires an actual existing Scope. New Scope selection starts empty; documented 1-128 ASCII name syntax is validated locally and server-side. Scope-specific errors now explain that the user should check the real Scope or explicitly choose site filters.

Validation passed 543 application tests (27 Node plus 516 Vitest), lint and the complete build. The focused changed-domain/transport/frontend slice passed 151 tests. The browser reused the empty diagnostic tab, preserving all older tabs with results, and navigated to http://127.0.0.1:34417/?build=regulator-sites. It verified the default Web-only BIS/EBA filters, an empty new Scope field after switching modes, restoration of the site draft, exact unchecked consent and Cancel with zero API calls. Only this project's local API was restarted with the same private provider configuration. No paid request, Scope creation, permission/source-policy relaxation, cloud change, commit or push occurred. Runtime retrieval of this new regulator query remains unverified; this check proves the corrected request composition, not new source freshness or completeness.

Private approval/evidence is .azure/webiq-scope-default-fix-2026-12-02T19-01-31.640Z-db8028a2/. The earlier consumed two-check assistant budget remains unchanged and exhausted. Existing SSRProvider and bundle warnings remain; JavaScript is 1,021.47 kB, 292.61 kB gzip. Older generic-cause descriptions below are historical and superseded only for this specifically traced Scope rejection.

## Web IQ Rejection Diagnostics: Cause Still Unconfirmed

The user reported the generic Web IQ HTTP 400 again after the successful thin-API verification. The server log confirms a provider rejection, but the old implementation cancelled its error body and recorded no provider errorCode, parameter or trace. That old diagnostic information cannot be reconstructed. At 2026-12-02T18:37:23.280Z the newest shared page still showed the completed Microsoft Learn request; read-only inspection of the other shared pages showed older builds and no newer failed execution entries. This does not disprove the reported rejection or establish which other browser/request produced it.

The official Auto and error-handling references were checked: https://learn.microsoft.com/en-us/web-iq/reference/auto and https://learn.microsoft.com/en-us/web-iq/reference/error-handling. The current successful request's query length, lite mode, responseFilter, maxResponseLength, maxCitations and site-filter shape match that contract. A generic HTTP 400 is not enough to conclude that the query/source settings are wrong: documented codes also include RequestBlockedHeader and application-identity failures. No source-policy fallback, authentication change or speculative parameter rewrite was introduced.

The API now reads at most 32 KiB of a failed Web IQ response and emits only a closed allowlist of documented provider error codes, one recognized parameter name, HTTP status and a format-checked trace ID that does not contain the credential. Raw userMessage, technicalDetails, query echoes, error bodies and credentials are not retained or returned. Server rejection logs include an observation timestamp. The client preserves that diagnostic object and displays the safe code/parameter/trace instead of replacing it with the previous generic query-or-source assertion.

Validation passed 540 application tests (27 Node plus 513 Vitest), lint and the complete build. Focused transport/client checks passed 38 tests, including secret-like error bodies and trace redaction; infrastructure remains unchanged from its prior 12-test pass. Existing SSRProvider and bundle warnings remain; JavaScript is 1,021.06 kB, 292.44 kB gzip. A browser-intercepted SYNTHETIC error verified that RequestBlockedHeader and SYNTHETIC_trace_123 render, arbitrary provider message text does not, and Run remains enabled. That intercepted HTTP 502 never reached the server/provider and is not evidence of an actual provider failure. Its test message was cleared, the route interception removed, and the page reloaded before hand-off.

The current diagnostic page is http://127.0.0.1:34417/?build=webiq-errors. Older pages and their in-memory successful records were preserved. Only this project's local API was restarted. No paid request was sent for this update; the previous two-check assistant approval remains exhausted. Reproducing the actual failure with its new provider code/trace remains necessary before a root cause or provider fix can be claimed. The old server's final log also showed a separate user-driven Foundry direct response incomplete with blocked content-filter metadata; that is not the Web IQ 400, was not bypassed, and has not been re-tested.

Private local checks are .azure/webiq-error-diagnostics-2026-12-02T18-44-35.823Z-3c269609/. No cloud changes, source-policy weakening, sibling restarts, commit or push occurred.

## Thin API Replaces the Active Gateway

After the user again reported an execution failure and requested removal of the gateway for the educational demo, the active app was moved to a separate thin API in services/comparison-gateway/src/demoApi.ts. The old gateway controller is no longer the active manual composition; its review and finite-execution endpoints are disabled there. Historical implementation files remain as compatibility/reference code. The current UI has no gateway region, degraded state, configuration review, allowance session or expiry lock. Opening the exact-request pop-up is entirely local; only confirming sends POST /api/run with request and exact consent.

The thin API retains server-only credentials, configured identity and actual provider-metadata checks, selected native source validation, evidence normalization, a global in-flight lock and explicit Stop. These are execution checks, not a browser review/approval workflow. The combined route still has a bounded one-use receipt for selecting actual returned sources, requires separate search/fetch consent, and rechecks provider fingerprints before reading. Requests fail individually, never silently fall back or automatically retry. This is still a trusted-local demo, not production authentication or proof of a human client.

The user explicitly approved at most two standalone Web IQ diagnostic/verification requests using the same public Microsoft Learn query and site filter. Request 1 called the current Web IQ API directly: HTTP 200, normalized successfully, five citations. Request 2 used the actual new UI consent and POST /api/run: HTTP 200 at 2026-12-02T18:24:39.688Z, completed record webiq_6b106267792b452da2dc43c80b2cf03c, five Microsoft Learn citations with their exact returned dates. Both checks are consumed and no third request was sent. The old Web IQ HTTP 400 was not reproduced; its original cause remains unknown rather than being relabelled as a proven request-body defect.

The browser observed zero API calls before confirmation and exactly one POST /api/run HTTP 200 after it. There were no /api/health, /api/configuration/review or allowance requests on the new page. The consent checkbox started unchecked, Confirm and run was disabled until checked, the success message appeared, and the five citations were inspected in Evidence. The popup/request had no gateway references. Missing usage and record-level dates remain Unknown; timezone-less citation date strings were preserved without inventing UTC. The existing older browser tabs were preserved, and only this project's idle local server was restarted. Desktop 1440px/mobile 390px/320px had no horizontal overflow or out-of-bounds controls; screenshots were inspected.

Local verification: 537 application tests passed (27 Node plus 510 Vitest across ten files), lint passed and the complete build passed. Focused controller tests passed 137, HTTP/client tests 106, and UI state/rendering tests 68. The initial lint run caught a Fast Refresh export rule; the pure request builder was moved to the existing state module and lint/build rerun successfully. Infrastructure is unchanged from the prior 12-test pass. Existing Fluent SSRProvider and bundle warnings remain; JavaScript is 1,019.94 kB, 291.99 kB gzip.

Private scope/budget/normalized evidence is .azure/thin-demo-api-2026-12-02T18-04-20.664Z-b8f31586/, particularly approval-and-budget.json, webiq-diagnostic-1.json and thin-api-ui-verification-2.json. Neither credentials nor raw provider grounding/error bodies were retained. No cloud changes, source-policy weakening, sibling changes, commit or push were performed. The older finite/manual gateway sections below are historical and superseded where they differ from the active thin API.

## Simple Consent-Only Manual Flow

The user explicitly requested an always-available gateway with no manual configuration review while retaining the send-consent pop-up. Manual service availability now remains healthy without an active review; Ready describes the local backend, not provider verification. The page checks local availability automatically. Run reuses a current review or performs read-only validation automatically, then shows the exact-request pop-up. No manual review, status-expiry or allowance controls remain in the manual panel. Server identity, pinned metadata fingerprints, source restrictions, concurrency, exact stage consent and one-use receipts remain enforced; finite mode is unchanged.

A failed uncapped manual request now fails only that request, without automatic retry or a gateway-wide stop. Explicit operator Stop and finite-mode failure latching remain. The previous gateway's terminal contained a real Web IQ HTTP 400; its error body/cause was not retained, and this UI change does not claim to resolve that provider rejection. No paid retry or fresh provider execution was performed by the assistant. The prior successful Web IQ record and earlier failures remain separate historical evidence.

Validation passed 523 application tests (27 Node plus 496 Vitest), lint and the complete build. The focused real-controller slice passed 128 tests, including malformed output and HTTP 400 isolation. The UI slice passed 67 state/rendering tests, including automatic read-only preparation, reuse of a valid combined-stage review, expired-review readiness and an unchecked consent checkbox. Infrastructure is unchanged from its prior 12-test pass. Existing Fluent SSRProvider and bundle warnings remain; JavaScript is 1,037.13 kB, 296.87 kB gzip.

Only this project's idle gateway was restarted with the same private manual configuration, on loopback port 46137. It reported healthy before any review or provider probe. The previous browser tabs were preserved; the updated tab at http://127.0.0.1:34417/ connected automatically. At 2026-12-02T17:49:10.518Z, the browser verified Ready and enabled Run without Check/Review buttons. Run automatically made read-only preparation calls and opened exact Web-only/learn.microsoft.com consent. The checkbox was unchecked, Confirm and run was disabled, and Cancel returned to Ready with Run still enabled. The browser observed zero POST /api/live/execute requests. Desktop 1440px and mobile 390px/320px had no horizontal overflow or out-of-bounds controls; screenshots were inspected.

Private scope/check evidence is .azure/simple-manual-flow-2026-12-02T17-46-29.364Z-0feda6bc/. No credential values, paid calls, cloud changes, sibling restarts, commits or pushes were involved. The local process must remain running; no operating-system startup service was installed. Older sections below describe prior UI/authority behavior and are superseded by this explicit simpler manual flow where different.

## Manual Review Expiry UI Fix

The user's disabled-Run screenshot showed authority from a review that expired at 2026-12-02T17:18:14.096Z, not evidence of a provider failure. The UI also applied its default sixty-second health timeout to manual mode and labelled expired authority Stopped. Manual UI status now uses a fifteen-minute maximum while still expiring at the review's earlier deadline; finite mode retains the sixty-second limit. Expired manual authority is labelled Review expired with an explicit instruction to review again. This changes client readiness presentation only: server authority expiry, metadata fingerprint checks, identity, exact consent and latched operator/provider stops are unchanged.

Validation: 519 application tests passed (27 Node plus 492 Vitest), lint passed, and the complete build passed after correcting one optional approval access. The focused UI state/rendering recheck passed 65 tests. Infrastructure is unchanged from the prior 12-test pass. Existing SSRProvider and bundle warnings remain; the JavaScript bundle is 1,034.55 kB, 296.42 kB gzip.

At 2026-12-02T17:34:22.193Z, the updated active browser page retained the user's query, Web-only response type and learn.microsoft.com inclusion, completed read-only configuration review with HTTP 200, and showed Run live enabled with Uncapped authority. The new review expires at 17:49:20.137Z. No resume command or paid request was necessary. The assistant left execution to the user and observed zero execution POSTs during restoration. Private checks are expired-review-ui-fix-checks.json and expired-review-ui-fix-build-recheck.json in .azure/manual-testing-mode-2026-12-02T16-55-36.520Z-4e14132c/. No gateway restart, cloud change, commit or push was needed for this UI fix.

## Explicit Local Manual Testing

The user explicitly selected Enable uncapped manual testing, with assistant-run paid requests still separately capped. A server-only manualTestingEnabled option now defaults false. The private active configuration enables it without changing provider pins, identities, model allocation, native policy or credential files. The gateway remains the backend for credential isolation, Azure authentication, provider dispatch, evidence normalization and combined source receipts; only the manual request-count requirement changed.

Successful review in this mode creates ephemeral route-bound authority with mode manual and remainingAttempts null. There is no large replacement counter, environment opt-in or HTTP enable/grant endpoint. Reviews still expire; exact request/stage consent, metadata fingerprints, source restrictions, concurrency and one-use receipts remain enforced. Provider errors and operator stop remain latched across reviews until the private resume-manual command; default finite behavior remains covered. Manual mode is trusted-local consent, not technical proof of a human client, and does not authorize assistant-driven paid tests or cloud changes.

Offline validation: npm test passed 517 (27 Node plus 490 Vitest across ten files), npm run test:infra passed 12, and lint passed. The first build exposed a UI union-narrowing error; it was corrected and the build passed. Subsequent focused checks passed 78 CLI/HTTP tests and 63 UI state/rendering tests, with gateway/frontend builds passing after the startup message and read-only review/status refresh changes. Existing Fluent SSRProvider warnings remain; the current JavaScript bundle is 1,034.11 kB, 296.33 kB gzip. Earlier raw check outcomes are retained, not rewritten.

Only this project's idle gateway was restarted, now on the same loopback port 46137 with the private manual-testing-4e14132c.json configuration. The existing browser page was left open, and an updated page was opened at http://127.0.0.1:34417/. At 2026-12-02T17:03:17.727Z a real read-only Web IQ metadata review completed HTTP 200; the UI refreshed health, showed Uncapped and enabled Run live after local request inspection. The browser observed no POST /api/live/execute during these checks. Desktop 1440px and mobile 320px/390px checks showed no horizontal overflow or out-of-bounds control buttons; desktop/mobile control screenshots were inspected. No paid request was sent by the assistant to validate this mode.

Private approval and check receipts are in .azure/manual-testing-mode-2026-12-02T16-55-36.520Z-4e14132c/. The original bounded-check ledgers, failed native/UI receipts and successful corrected-key Web IQ record remain unchanged. No cloud changes, sibling restarts, commit or push were performed for this update. The historical checkpoints below describe their original authority state, not the current separately approved manual mode.

## Public GitHub Publication Preflight

At 2026-12-02T15:47:45.278Z, the offline pre-publication gates passed: npm test 498 (27 Node plus 471 Vitest), npm run test:infra 12, npm run lint and npm run build. Existing Fluent SSRProvider warnings and the 1,032.98 kB JavaScript bundle advisory remain visible. No live tests or provider requests were added for publication.

The user explicitly approved a new public repository under olivierb123, including the source's non-secret Azure resource identifiers. The candidate scan found no copy of the current private credential; seven literal findings were reviewed as synthetic unit-test fixtures. Repository-owned ignore rules exclude server operator credentials/configuration, environment files, private cloud/runtime state, dependencies, build output and Zone.Identifier sidecars. Publication does not restore any inference allowance or authorize cloud changes. The private preflight receipt is .azure/github-publication-preflight-2026-12-02T15-47-29.101Z-eb5b064c/checks.json.

## Full Demo Completion: Corrected Web IQ Verified

The user's subsequent request to complete the whole demo was followed by explicit approval of the remaining named cloud resources, at most ten additional automated checks with at most two per route, and a disclosed native-fetch demo boundary: actual Microsoft Copilot Web under the enforced three-host allowlist, with unexposed redirect-chain and HTTP-status details labelled Unknown. This is separate from all earlier consumed direct-demo/manual allowances.

**Latest standalone outcome:** the user identified a duplicate key paste and corrected the ignored 0600 file privately. After separate explicit approval for one additional Web IQ request with no retries, the real UI completed gateway POST /api/live/execute with HTTP 200 at 2026-12-02T15:27:51.359Z. Its completed record, webiq_6b1038f793e14202a6a6881805157062, contains five Microsoft Learn citations. This verifies acceptance of the corrected credential for this request, not independent portal-profile ownership or every source-control mode. Exactly one supplemental request was used; execution was explicitly stopped afterward.

**Preserved failures:** private no-echo entry originally completed at 14:59:58.901Z. The first bounded UI failure's provider-or-decoding cause remains unknown; the second produced a native HTTP 401 at 15:07:19.892Z. Those receipts remain unchanged. The successful third Web IQ check used the newly approved one-request exception, not an automatic retry or a borrowed route allowance. No key, native response body or grounding passage was retained.

**Evidence limits:** all five returned URLs are on learn.microsoft.com, including one Italian-language result. Citation lastUpdatedAt strings are preserved exactly, including missing timezone suffixes; they are provider-returned dates, not independently verified freshness. Token usage and record-level source/start/completion dates remain Unknown. The completion time above is browser-observed gateway timing, not a provider timestamp. A browser helper initially watched /api/execute instead of the actual /api/live/execute and timed out after the successful response; read-only browser resource timing, the completed record and its citations established the result without resubmission. An earlier consent-freshness timeout occurred before dispatch.

### Deployed And Verified Resources

- Search toolbox wgw-web-search version 1 and delegated UserEntraToken connection wgw-web-search-toolbox target the same project's versioned MCP endpoint, audience https://ai.azure.com. Ordinary agent wgw-toolbox-search version 1 has only that named connection and web_search selection.
- After showing its actual principal and receiving explicit confirmation, assigned Foundry User (53ca6127-db72-4b80-b1b0-d745d6d5456d) only to toolbox principal 3eb279a6-fb61-465a-b0a7-551bb01dc678 at the exact web-grounding-workbench project scope. Assignment: 81bb13ff-a76f-4490-8d6a-88d7772a5aac. No subscription/resource-group grant or authentication fallback.
- New reader wgw-harness-reader version 1 uses the exact microsoft_copilot_preview harness, native Web only, existing BLOCKING/default-Deny policy and existing gpt-5-mini deployment. Its endpoint was pinned through the installed SDK's merge-patch contract to FixedRatio 100% version 1; definition and Entra authorization were unchanged. Reader principal b410cd43-933a-45c0-ace7-59444fca5e47 received no role grant.
- The first reader create returned a real ServiceError/HTTP 500; its request file was absent. It was not silently retried. After partial-state readback confirmed absence, the user explicitly approved one corrected inline-JSON create, which succeeded. A local toolbox serializer stop happened before any toolbox write; all original failures remain preserved.
- Registered Microsoft.WebIQ and created webiq-webgrounding-20261201, global / WebIQ.Grounding / G3 / statisticsEnabled false, provisioning Succeeded. Its internalId is not an AppID. Portal resource binding/terms remain user attestations. After the private duplicate-paste correction, the separately approved single runtime request completed with five returned citations. Authentication is verified for that request; profile ownership is not independently established by ARM metadata. No credential value is included in validation output or this report.

### Actual Route Verification

| Route / Stage | Actual outcome | Evidence |
| --- | --- | --- |
| Foundry direct | UI HTTP 200, completed after decoder fixes | resp_0668422e71d40695006b1028b3c4a881909c95aa61faa81593; two citations; completed web_search; 8,540 / 831 tokens |
| Foundry toolbox | Corrected UI check HTTP 200, completed | resp_0e9a263853e9b285006b10266b56708190b21e97b04a11b44b; twelve returned source URLs; mcp_list_tools and toolbox/web_search; 2,299 / 811 tokens |
| Native Harness Web | Both native provider responses completed; second UI check returned 502 before pagination fix; same response validates read-only after correction | caresp_0b66305e54411f1e003tv2HKK8r4OimZvHFte0Nez52GWRntH9; exact selected URL; two paired web_fetch chunks; 16,299 / 1,112 tokens. No third harness check was sent |
| Combined search | UI HTTP 200, completed search only | resp_0a43847f26c0e207006b10292728648190bde883680d2bb7eb; returned source receipt sources_11e03ab9-85ad-457b-aff9-aa18412bab4a; 8,803 / 1,079 tokens |
| Combined fetch | UI HTTP 200, completed native fetch after separate exact-URL consent | caresp_0f0651ff000fc06c00OMZl8xZGD6qVXIRU9pfKbw5mhG1vXkOH; completed web_fetch, not a repeated search; 7,966 / 756 tokens |
| Standalone Web IQ | Corrected-key UI request completed; gateway HTTP 200; five returned citations | Record webiq_6b1038f793e14202a6a6881805157062. One separately approved supplemental check consumed after the two preserved failures; no retry or Foundry fallback; execution stopped |

The browser shows combined search and fetch side by side, with the same server-owned receipt, selected Microsoft Learn URL, separate returned events and actual token counts. Results/Citations/Tool Events checks passed. Settled viewport widths 1440/390/320 had scrollWidth equal to clientWidth; no query was submitted by display checks. The original preview 32895 and all sibling demos were untouched. Only the approved target gateway/page were activated/refreshed.

The original completion ledger remains unchanged at nine checks: direct 1, toolbox 2, standalone harness 2, combined 2, Web IQ 2. A separate explicit one-request approval then authorized the corrected-key Web IQ check, now consumed: ten checks overall and three Web IQ checks under the original two plus the approved one-check exception. Neither ledger was reset and no other route was authorized. Any further live execution needs new finite authority. Native standalone's parser correction remains verified against its existing GET response and the successful combined native-fetch UI path, not a third standalone harness call. Earlier failures are not relabelled as successes.

### Implemented Contracts And Limits

Native fetch requires the explicit managed-egress-demo mode, current pinned reader/policy metadata, public HTTPS/DNS preflight, exact selected URLs, completed web_fetch/function_call_output pairs matched by call_id, and a final assistant message after tool outputs. Pagination start_index is accepted only for the same selected URL. Raw tool bodies, arguments and reasoning are discarded. Native HTTP status and redirect chain remain Unknown; allowed-host configuration is not independent hop-by-hop certification.

Combined source receipts are server-owned, expiring, bound to the exact original question/settings/review, and consumed synchronously before fetch awaits. Source selection is at most five returned URLs with a separate fetch-only consent. The completed combined preview still contains both planned stages; dispatch selects only the consented stage. Synthetic replay tests passed; no extra live replay request was sent beyond the route's two-stage cap.

Actual toolbox responses use the documents/about:web-search-answer envelope. mdast-util-from-markdown 2.1.0, already installed for the frontend and now an exact gateway dependency, extracts only returned Markdown link references. Raw grounding is not retained. The decoder also handles actual MCP item bindings, content-filter tool_call_id and null read_only metadata, while keeping single-tool selection, delegated connection, scoped role and unsafe-URL checks strict. Package installation reported zero vulnerabilities.

Standalone Web IQ uses only https://api.microsoft.ai/v3/auto with a private no-follow 0600 credential file, explicit resource/terms-binding confirmation, bounded JSON, no redirects and no retry. It never uses Foundry as fallback. It records titles/URLs, returned lastUpdatedAt and reported scopeApplied, never grounding passages. A named Scope must report applied true; there is no silent unscoped fallback. Inline site filters with News are rejected because those filters do not constrain News. Runtime profile ownership is user attestation, not independently verified by the ARM resource readback.

Local verification: npm test PASS 498 (27 Node plus 471 Vitest across ten files); lint PASS; all workspace builds PASS at 2026-12-02T15:05:58.907Z. Infrastructure contracts remain PASS 12 from the unchanged infrastructure slice. Existing Fluent SSRProvider and bundle advisories remain visible. Credential privacy, nullable metadata, bounded diagnostics, native pairing/pagination, one-use combined stages and actual toolbox envelopes have focused regressions. No commit/push, sibling change, extra model allocation or policy weakening occurred.

Private historical evidence remains in .azure/full-completion-2026-12-02T06-28-16.878Z-a9e130be/ (0700/0600), including the original approvals, unchanged check-budget.json, Foundry success receipts, recovered native record and both Web IQ failure receipts. New explicit authority and successful UI evidence are in .azure/webiq-corrected-key-verification-2026-12-02T15-23-40.122Z-969974f9/, including approval.json, check-budget.json, review-and-finite-allowance.json and webiq-corrected-key-ui-success.json. Active config: services/comparison-gateway/operator/full-completion-a9e130be.json. Private credential: services/comparison-gateway/operator/webiq-credentials.json. All five adapters now have actual provider evidence, subject to the native UI history and preview limits above; this is not production certification. All paid execution is stopped. The credential-only correction changed no application code; the previously recorded code gates remain the latest gates. Keep credential values out of chat, browser bundles, logs and source control.

## Historical Direct Search: Real Response Recovered And Displayed

On 2026-12-02 the user requested a usable demo and explicitly approved one direct-search agent, the existing policy correction, target-only gateway replacement/page refresh and bounded paid testing. Renewed/resumed windows were explicitly confirmed; no failed test was automatically retried and the original three-attempt maximum was not increased.

### Actual Outcome

**Later manual-only approval:** after the original three attempts were exhausted and the real result was recovered, the user explicitly selected Approve 2 manual demo attempts. This separately permits at most two additional user-driven direct searches in one 15-minute window after fresh review/private activation, with exact request consent, stop on first failure and no automatic retry. It grants zero further assistant-driven queries, evaluations or cloud-resource/role/policy writes. Approval is in manual-demo-approval.json under the private evidence directory; actual activation time, expiry and remaining count belong in manual-demo-activation.json and the gateway UI. Recovery remains available independently of a paid allowance.

- One existing-policy update set all eleven wgw-public-docs actions to explicit BLOCKING and read back exactly. Enabled/blocking fields, Medium core thresholds, Microsoft.DefaultV2/Blocking mode and three-host Enforced/default-Deny egress were unchanged. The earlier NONE-action blocker is resolved without relaxing the policy verifier.
- Ordinary prompt agent wgw-direct-search version 1 was created once with only direct web_search and the existing pinned wgw-gpt-5-mini deployment. Its service-returned instance principal is 5192ea70-ac60-42d4-97f2-9c88bc137d3a. No role, toolbox, connection, harness, Web IQ resource, infrastructure or sibling change was made.
- Three reserved UI attempts returned HTTP 502 and stopped their allowances. The first two provider outcomes/usage are unknown. The final native response is proven completed: the app rejected additional Azure metadata during normalization, not an unsuccessful native search. One separately approved empty diagnostic conversation was created without inference.
- Final response resp_04c8428cc74d52fc006b0f7ed73ba08190bbd13077b228d51f started at 02:13:43Z and completed at 02:13:59Z. It contains completed native web_search event ws_04c8428cc74d52fc006b0f7ed93f0c8190973b6c36f9f1efa7 and four URL annotations resolving to two distinct Microsoft Learn citations. Reported usage is 8,580 input / 2,155 output tokens. Observed engine and source dates remain Unknown; native search evidence does not independently establish backend-engine identity or freshness.
- Authenticated GET recovery verified that exact response, pinned agent/version, conversation conv_04c8428cc74d52fc00raBWbfKNbSNQ57hhn9LbPeMG4vV9nAKo and its sole original public user question. No new inference or conversation write was used for recovery. No provider-history deletion/retention guarantee is claimed.
- The actual record is loaded at http://127.0.0.1:34417/evidence. Side A displays the returned answer and 8,580 / 2,155 token counts; Side B stays Not run. Browser response matching observed GET /api/executions/completed returning HTTP 200; performance entries showed only that recovery API resource after refresh. A Playwright request-event listener returned no events and was not treated as proof of zero network activity.

### Corrections And Gates

Direct-only operator configuration no longer requires undeployed toolbox/reader placeholders, and omitted routes advertise no configuration reference. Identity acquisition selects the exact Azure CLI subscription and retains tenant/caller/audience/issuer/expiry checks; this installed CLI rejects tenant plus subscription arguments together. Actual Azure identity/Entra endpoint/capacity metadata is explicitly supported. Ordinary direct search uses the documented pinned-agent REST path; managed-harness dispatch is unchanged and remains blocked.

The parser now explicitly handles observed cache-write counts, reasoning metadata, top_logprobs, in-memory cache retention, agent/response bindings, unblocked content-filter results and text-search defaults including return_token_budget = default. Unknown tools, image settings, blocked content, mismatched pins, unsafe citations and narration without completed native search evidence still fail. The recovered record retains only final text, citations, exposed native events and reported usage, never reasoning, raw grounding passages, provider payloads or credentials. Local failure diagnostics contain bounded status/code, schema field paths and response identifiers only.

The frontend retains an unexpired review across health refresh and successful execution while still requiring fresh matching server health and separate exact-request consent. An expired allowance no longer immediately clears fresh health. Live requests have a 90-second client deadline instead of the ten-second health deadline. Header badges say Local, not Offline. None of these fixes restores a stopped allowance.

Explicit Load completed result performs a fixed same-origin GET, not a resubmitted query. Only an operator-registered response can be loaded; caller-supplied IDs/query strings, POSTs and cross-origin calls are rejected. Current pinned metadata and original conversation input are checked before normalization; only the standard record is cached in memory. Loading it grants no authority and does not restore a native workspace.

| Check | Observed outcome |
| --- | --- |
| Application tests | PASS: 485, 27 Node plus 458 Vitest across nine files |
| Infrastructure contracts | PASS: 12, exact BLOCKING actions and unchanged egress/resources |
| Lint / all builds | PASS at 02:31:11.930Z; later label-only focused rendering check passed 24 tests |
| Real recovery composition | PASS: five metadata/response/conversation GETs; second load used cache; no inference authority |
| Browser recovery | PASS: registered native record returned with HTTP 200 and retained in Evidence; no new query |

Private ignored evidence: .azure/direct-demo-2026-12-02T01-16-11.436Z-89f8201a/ (0700/0600), especially approval.json, cloud-authoring-outcome.json, three-attempts-and-recovery-outcome.json, recovered-actual-execution.json, completed-conversation-request-proof.json, read-only-recovery-composition-outcome.json and recovery-final-gate-*.json. Initial preflight spelling/CLI-compatibility errors and every UI 502 outcome remain preserved, not rewritten as successful UI executions.

All three original attempts were exhausted at recovery activation; operator execution is explicitly disabled and no allowance is restored. A later manual window requires its own recorded finite approval. No post-fix paid re-run is claimed by recovery. Standalone Web IQ, toolbox search, native Harness Web and combined execution remain unavailable/unverified: this is one connected direct route, not a complete five-route or production certification. Native UI approval, source terms/entitlements, sandbox redirect proof and provider retention remain separate limits. Existing bundle/SSRProvider advisories remain. No commit/push or sibling restart occurred; preview 32895 was not refreshed or restarted.

## Historical Foundation Deployment: Policy-Action Verification Blocked

On 2026-12-02 the user requested **Deploy the approved foundation using the saved parent review; zero inference. Do not replan.** The existing five-create parent review was used without replanning, source changes, recompilation, alternate deployment methods or additional resources. All four source hashes, both compiled artifact hashes and the saved actual what-if hash matched before creation. Fresh exact identity, absent-target-group, account-domain availability, provider-registration and quota checks passed. The CLI context and authentication were not changed.

**ARM creation Succeeded. Postdeployment policy verification did not pass.** These are separate outcomes: exactly one create command completed successfully, then a local assertion stopped on a service-returned filter action. No create was retried and no policy or validator was modified to hide the discrepancy.

| Actual deployment | Observed value |
| --- | --- |
| Name | `wgw-foundation-20261202004639-0000b9c2` |
| Scope | Subscription `b7fdcea6-b30a-43fc-b3a1-7f2e30b31e7e`, region `westus3` |
| UTC create start / completion | 2026-12-02T00:46:39.000Z / 2026-12-02T00:48:18.568Z |
| ARM state / CLI exit | Succeeded / 0 |
| Correlation ID | `919980cf-5e7c-464f-a8ba-b2dc85dce461` |
| Create commands / approved foundation resources created | One / five |
| Inference / explicit role grants / runtime changes | Zero / zero / zero |

### Actual Resources And Readback

All resource IDs below share prefix `/subscriptions/b7fdcea6-b30a-43fc-b3a1-7f2e30b31e7e/resourceGroups/rg-web-grounding-workbench-20261201`.

| Resource | ID suffix after the prefix | Management-plane observation |
| --- | --- | --- |
| Resource group | Empty suffix, the prefix itself | Succeeded, westus3 |
| AIServices account | `/providers/Microsoft.CognitiveServices/accounts/cog-webgrounding-20261201` | Succeeded; S0; local auth disabled; project management enabled; SystemAssigned identity |
| Project | `/providers/Microsoft.CognitiveServices/accounts/cog-webgrounding-20261201/projects/web-grounding-workbench` | Succeeded; separate SystemAssigned identity |
| Model deployment | `/providers/Microsoft.CognitiveServices/accounts/cog-webgrounding-20261201/deployments/wgw-gpt-5-mini` | Succeeded; OpenAI gpt-5-mini 2025-08-07; GlobalStandard capacity 100; NoAutoUpgrade; wgw-public-docs assigned |
| RAI policy | `/providers/Microsoft.CognitiveServices/accounts/cog-webgrounding-20261201/raiPolicies/wgw-public-docs` | Read succeeded; Microsoft.DefaultV2, Blocking; provisioning state not returned; action discrepancy below |

The service returned account principal `0fae0c28-d5ef-4b36-968c-b083753981e5` and project principal `d25836bf-aa53-4452-9aa0-1caa78e5b141`, both SystemAssigned in the approved tenant. No new role grant was issued to either principal. Project endpoint read back from the service: `https://cog-webgrounding-20261201.services.ai.azure.com/api/projects/web-grounding-workbench`. This endpoint was not configured in the running gateway or called for inference.

All eleven filter slots are present and unique, with enabled/blocking true and the exact declared Medium thresholds on the eight core slots. However, **every filter also returns `action: NONE`**. The first strict assertion failed with `'NONE' !== 'BLOCKING'`; it did not establish effective blocking or an Azure create failure. The existing readback verifier still rejects that action. No schema relaxation, safety-policy update, redeployment or inference-based moderation probe was performed. Whether this service-returned combination establishes effective protection remains unresolved; policy verification and live activation stay blocked.

Actual egress configuration matches Enforced/default Deny with exactly three Fqdn/Allow rules: learn.microsoft.com, github.com and raw.githubusercontent.com. This verifies management-plane configuration only, not sandbox execution, DNS/redirect handling or native-fetch enforcement. No source was fetched. Model readback reports 100 requests and 100,000 tokens per 60 seconds; these are service rate limits, not usage, paid-test authority or a spending ceiling.

### Immutable Evidence And Boundaries

Private ignored directory: `.azure/foundation-deployment-2026-12-02T00-46-31.513Z-0000b9c2/`, directory 0700 / files 0600. It contains the approval/source binding, fresh checks, a pre-create reservation, actual create stdout/stderr, all five management readbacks, the initial verification stop, exact-target read-only diagnostics and `final-foundation-outcome.json`. Final status: `foundation-deployment-succeeded-policy-action-verification-blocked`. Original approval, what-if, validation and helper-stop receipts remain unchanged. The single-create approval is consumed; these records are not permission to repeat creation or automatically repair policy.

Agents, toolboxes, connections, Web IQ registration/onboarding, hosting and explicit role grants were not created by this operation. No operator file, finite inference allowance, runtime activation, restart, browser refresh, sibling change, cleanup, rollback, commit or push occurred. Existing local processes were left untouched, not re-probed as proof of deployment. Foundation creation does not enable the five live routes or resolve native UI approval, native fetch, connection authoring or terms/entitlement gates.

No application or infrastructure source code changed in this deployment/documentation step, so the prior 476 application tests, 12 infra tests, lint and build results were not rerun or relabeled as deployment validation. A focused local check of the saved Azure readbacks verified source preservation, model, identity, eleven legacy filter settings and exact egress while explicitly retaining all eleven action discrepancies. The completed create and blocked verification are the current outcome; all no-create/execution-mode statements below describe earlier attempts only.

## Historical Deployment Permission: What-if Reviewed, Execution Blocked

The user explicitly reconfirmed **ok permission to deploy granted** for only the previously reviewed five-resource foundation, with zero inference. Source hashes matched the final Provider-validated version. No change to source templates, resources, permissions, runtime processes or allowed deployment method was made during this execution attempt.

### Actual Read-Only Results

- Exact subscription b7fdcea6-b30a-43fc-b3a1-7f2e30b31e7e, tenant f81ccca0-e708-41b0-9ad9-577672515a1a and caller ae08b288-5970-45e1-819c-1f49ae80724d matched. Target resource group was absent, account domain available, and CognitiveServices registered. Fresh quota was 2,000 limit, 200 used and 1,800 available for requested 100; it is not a reservation.
- An initial local case-sensitive catalog guard rejected Azure's successful `WestUS3` response. Parent verified the exact pinned format/model/version/SKU and normalized only the location's casing. That local script error was not an Azure denial, policy change or a failed deployment. The original stop receipt remains in `.azure/foundation-deploy-preflight-2026-12-02T00-05-53-144Z-872502d0/`.
- ARM what-if ran once from 2026-12-02T00:18:02.827Z to **00:18:21.572Z**, status Succeeded. Actual result: `.azure/foundation-whatif-2026-12-02T00-14-53-282Z-58012ebc/19-arm-whatif-actual-result.json`, SHA-256 `ef0eefc8d68cf76038613e33f19a46456a40e48aa577ef9073fda42bf8a182f6`.

| Actual resource | Actual change |
| --- | --- |
| Resource group rg-web-grounding-workbench-20261201 | Create |
| AIServices account cog-webgrounding-20261201 | Create |
| Project web-grounding-workbench | Create |
| Model deployment wgw-gpt-5-mini | Create |
| RAI policy wgw-public-docs | Create |

Every foundation payload was expanded and matched the approved identity, model/version/capacity, key-auth, eleven-filter and egress settings. There were no updates, extra resources, errors, diagnostics, potentialChanges, Ignore or Unsupported entries. What-if did not separately list the nested deployment record. This was not an unexpanded-module case: all four children were actually present. Parent reviewed the known hash-bound inline Incremental wrapper and accepted the five actual foundation creates; no sixth what-if Create was inferred. The child's stricter wrapper-coverage stop remains unchanged as historical evidence.

Independent parent review: `.azure/foundation-parent-review-2026-12-02T00-26-17.769Z-69549fb2/review.json`, private 0700/0600. It records exact actual changes, source hashes, the raw diff hash and compiled artifact bindings. Template artifact SHA is `d8e745b735b6f4f4519d048e07a2b839e34ca7fff24ecd36e2f49bb96cfa6570`; parameter artifact SHA is `5f45ca5cca382c42452a7e26f4738bf6f84c18b05a004ac1b2cb305f513348a8`. The template is structurally identical to the validated compiler output; its alternate pretty-print serialization is explicitly recorded, not source drift.

### Execution Outcome

**Zero resource-create commands were issued; zero resources were created.** The preset deployment helpers required azd or additional app-project helper pipelines inconsistent with the user's reviewed direct-CLI scope. Execution-only helpers also stopped locally before create, without usable Azure write results; no deployment success or provider error is inferred from those helper summaries. Parent full-output read-only identity/hash/group/provider/quota checks passed independently afterward. A Windows UNC artifact-path guard was also disambiguated: Linux file paths and hashes exist, and Windows File.Exists confirms the CLI UNC arguments exist. They must not be checked as Linux filenames.

The observed blocker is now execution context. No Azure permission denial or template rejection occurred during this attempt; actual create permission sufficiency is not certified without executing the operation. Continue in ordinary Agent mode in the **same window/project**, using the saved exact approval/review and fresh precreate checks, rather than broadening scope, editing custom-agent instructions, inventing an azd project or restarting demos. No additional inference, agent/connection, new role or runtime authority is granted by that change.

The running UI/gateway and original source artifacts were not restarted or modified by deployment helpers. Earlier 476 application / 12 infra / lint / build results remain the recorded code validation; they were not rerun or relabeled as deployment success. No commit, push, cleanup, rollback, role grant, operator allowance or paid call occurred. Actual deployment and postdeployment readback remain unperformed.

## Explicit Moderation Fix: Provider Validation Passes

The user requested **ok fix that** after ARM rejected the omitted contentFilters declaration. The correction was implemented and validated without deployment, inference or runtime activation. The original failed preflight is retained below as history, not rewritten as a success.

- Added `infra/content-filters.json`, imported by the inert authoring plan and matched exactly by final literal Bicep entries. It contains eleven unique enabled/blocking entries: Hate/Sexual/Violence/Selfharm at Medium on both Prompt and Completion, Jailbreak on Prompt, and Protected Material Text/Code on Completion. No severity is invented for binary detectors. Protected-code blocking is conservative; equivalence to every portal default action is not claimed.
- Retained `Microsoft.DefaultV2`, Blocking mode, the pinned model and identities, and unchanged egress: Enforced/default Deny, only learn.microsoft.com/github.com/raw.githubusercontent.com. The resource set is unchanged.
- Fixed a related readback gap: an empty or partial filter list had been accepted by its previous max-length-only schema. Readback now requires all eleven unique slots with enabled/blocking true, core Low or Medium thresholds, and only an optional BLOCKING action. Missing, duplicate, disabled, annotate-only, weaker-threshold or unknown-field variants fail closed. Native fetch remains blocked.
- Official references checked: [DefaultV2 protections](https://learn.microsoft.com/azure/foundry/guardrails/default-safety-policies), [default-on controls and configurability](https://learn.microsoft.com/azure/foundry-classic/openai/how-to/content-filters), [ARM filter names/binary sources](https://learn.microsoft.com/rest/api/aiservices/accountmanagement/rai-content-filters/list?view=rest-aiservices-accountmanagement-2024-10-01), and [the exact preview policy schema](https://learn.microsoft.com/azure/templates/microsoft.cognitiveservices/2026-05-15-preview/accounts/raipolicies). A moved legacy URL returned 404 before the current documentation was used; no undocumented sample or empty-array workaround was substituted.

| Correction gate | Observed outcome |
| --- | --- |
| `npm run test:infra` | PASS: 12 tests, exact filter/resource/egress/authoring comparisons and local Bicep/parameter compilation |
| Focused readback/controller tests | PASS: 106 synthetic tests, including 14 new completeness/strength cases |
| `npm test -- --reporter=dot` | PASS: 476 application tests, 27 Node plus 449 Vitest across nine files |
| `npm run lint` | PASS: zero errors or warnings |
| `npm run build` | PASS: shared, gateway and frontend builds |
| ARM Provider validation | PASS: one fresh validation for each value-identical representation; final inline source exit 0, no provider error or retry |
| Resource creation / what-if / inference / runtime changes | Zero / zero / zero / zero |

Local full gates completed at **2026-12-01T23:39:15.159Z**. The unchanged bundle advisory remains 1,031.39 kB JavaScript / 295.63 kB gzip and 11.44 kB CSS. The 21 existing Fluent UI SSRProvider warnings remain in passing static-render tests; neither warning was hidden in source or treated as a policy validation result.

The initial compiler regression assumed loaded JSON would be emitted inline. Bicep instead emitted a static `$fxv#0` variable; that interim test resolved only its exact owning-template reference and passed. Although that representation passed actual Provider validation, the Windows editor still reported a JSON-load diagnostic. Direct Windows and Linux parsing showed the same valid eleven-entry JSON hash. A PowerShell diagnostic first wrapped the decoded array in an extra pipeline array; direct parsing corrected that diagnostic-script assumption. To keep editor support clean without restarting shared tooling, final Bicep declares the same eleven literal entries. The final test requires a literal compiled array and exact parity with the JSON, independent expected list and authoring plan; the editor diagnostic is now clear. No safety value changed between representations.

### Azure Evidence

Final inline ARM validation ran **2026-12-01T23:57:08.824Z to 23:57:14.070Z**, validation name `wgw-inline-val-20261201t235430892z-1dd9cd2d`, correlation **752811ef-52da-452e-bd4f-8a887de62835**. The exact approved tenant/subscription/caller matched, target RG was still absent, and the account domain was available. No name collision or source change occurred during validation. The first JSON-load representation's earlier success at 23:45:22.149Z, correlation df886261-1565-49d4-a204-93944f5772f3, is retained as a distinct historical result, not reused as evidence for the final source hash.

Final private evidence: `.azure/foundation-filter-inline-validation-2026-12-01T23-54-30-892Z-dfcb930e/`, directory 0700 / files 0600. Its `11-final-validation-report.json` records actual commands/results, compiled hashes and preservation proof. The final compiled proof confirms five foundation resources plus one wrapper, two system identities, the pinned GlobalStandard-100 model, eleven literal filters matching the source JSON, and unchanged egress. The earlier `.azure/foundation-filter-validation-2026-12-01T23-42-22-632Z-10660ba0/` and original failed-preflight directories remain unchanged.

| Validated source | SHA-256 |
| --- | --- |
| infra/main.bicep | `6a0ef84daa74637919a6d9c5c19461d1e29e5ba04123039f016df3075ba69cff` |
| infra/foundry.bicep | `3711ccb5029c679d7e975619b61636db220fb466a875768967b4fe92683c8a23` |
| infra/prepared.bicepparam | `de2b17d93e22be968f7be12c631995470716f72ffa2167f8671384ea05dc9773` |
| infra/content-filters.json | `3b484d923f6b2e735c46319d4b175d3e64233b9d00ab4f2eb17fff1aec557a34` |

**Boundary:** this is provider validation, not resource creation, a create-only what-if result, actual policy readback/enforcement, native fetch verification or a live-readiness certification. No resource, role, allowance or operator file was created; no inference, model safety probe, runtime restart or browser refresh occurred. The existing conditional foundation approval and excluded agent/connection/identity/live-test gates are unchanged. What-if and creation remain separate pending steps.

## Foundation Preflight: Historical Validation Failure

On 2026-12-01 the user selected **Approve foundation deployment only; zero inference** after reviewing the exact five-resource scope. This authorized preflight and conditional creation of only the new RG/account/project/model/RAI foundation. Agents, toolboxes, connections, new role grants, Web IQ onboarding, app hosting, paid testing, runtime restarts and sibling changes were excluded.

The delegated deployment specialist ran **preflight only**. Parent review of the saved ARM receipt confirms this outcome:

| Check | Observed outcome |
| --- | --- |
| Exact subscription/tenant/caller | PASS: approved subscription b7fdcea6-b30a-43fc-b3a1-7f2e30b31e7e, tenant f81ccca0-e708-41b0-9ad9-577672515a1a, caller ae08b288-5970-45e1-819c-1f49ae80724d |
| New resource names | Target RG absent; exact account domain available; no broad sibling inventory |
| Provider | Microsoft.CognitiveServices Registered; no registration or feature change |
| Region/model/quota | West US 3 gpt-5-mini 2025-08-07 / GlobalStandard present; quota 2,000 limit, 200 used, 1,800 available; requested 100 fits at observation time |
| Local Bicep/parameters | PASS: five approved resource types plus one nested wrapper; source hashes unchanged |
| ARM Provider validation | **FAIL** at 2026-12-01T23:09:18.834Z: `InvalidTemplateDeployment`; inner error `Resource requires content filters property.` / `Content filters cannot be null for policy wgw-public-docs.` |
| What-if | Not run after the validation failure; exact expected creates are not established |
| Resource-create commands / resources created | Zero / zero |
| Inference, new role/policy writes, runtime changes | Zero |

Tracking ID: `bf8df9b5-ef22-42d8-bfb0-d85c8fe044d3`. Actual command arguments, timestamps, failure and compiled artifacts are in the new ignored private directory `.azure/foundation-preflight-2026-12-01T23-04-55-513Z-17ba017f/` (directory 0700, files 0600). Key receipts: `22-arm-validation.json`, `commands.json`, `final-preflight-report.json`. The local CLI availability helper was unavailable; the allowed ARM domain-availability read succeeded, and the original local error was preserved.

The three unchanged deployment-source hashes were:

| File | SHA-256 |
| --- | --- |
| infra/main.bicep | `6a0ef84daa74637919a6d9c5c19461d1e29e5ba04123039f016df3075ba69cff` |
| infra/foundry.bicep | `f5f013266d94116667782b9aa649d0243716fb5cc96be7b1d2426ca2659bc4e0` |
| infra/prepared.bicepparam | `de2b17d93e22be968f7be12c631995470716f72ffa2167f8671384ea05dc9773` |

Execution stopped at the first essential service validation failure. No create, cleanup, retry, permission repair, login/context change, runtime restart or source-template edit was performed. Availability/quota checks are not reservations; successful local compilation is not provider acceptance or permission sufficiency.

**Required next correction:** review an explicit non-null contentFilters configuration that preserves the documented moderation baseline, along with corresponding local/readback tests, before altering the approved template or revalidating. An empty array, omitted categories guessed as defaults, disabled blocking/filtering, weaker severities or suppression of the provider error is not an acceptable fix. No equivalent baseline has yet been established by this failed preflight. Conditional foundation approval is recorded but not permission to bypass its stop-on-failure condition. Other creation, identity, live-testing and native UI gates remain pending.

## Azure AI Preparation: Local Validation Complete

Resumed the recorded preparation approval on 2026-12-01. The user had selected **Yes - prepare this code and infrastructure scope**; this authorizes local generation and synthetic validation, not resource creation, new role grants, provider requests, paid inference or activation of the changed runtime. The current prepared code has not been deployed or verified against actual provider results.

| Resumed gate | Observed outcome |
| --- | --- |
| Existing Linux Foundry prerequisites | PASS: azd and the installed microsoft.foundry extension; no installation or Azure resource command |
| `npm run test:infra` | PASS: 12 Node tests, including inert plan/apply refusal, SDK JSON serialization and local Bicep/parameter compilation |
| `npm test -- --reporter=dot` | PASS: 462 application tests, 27 existing Node tests plus 435 Vitest tests in nine files |
| `npm run lint` | PASS: zero errors or warnings |
| `npm run build` | PASS: shared contracts, gateway ESM/declarations, frontend typecheck and production bundle |
| Workspace dependency metadata | PASS: gateway runtime dependency declarations match the lockfile, including the two pinned Azure SDKs |
| Compiled operator loader | PASS: rejects source-only, sibling and URL paths without loading configuration |
| Existing runtimes | PASS: local previews HTTP200; gateway/proxy live false, unconfigured, providersProbed false and no route authority |
| Protected source files | PASS: original draft, Zone.Identifier sidecar and confirmed requirements match their recorded SHA-256 values |

The full application gates completed at **2026-12-01T22:32:28.175Z**. Runtime/hash checks completed at **2026-12-01T22:34:41.149Z**. No runtime or browser was restarted/reloaded. Build advisory: JavaScript **1,031.39 kB** minified / **295.63 kB** gzip; CSS **11.44 kB**. Static-render tests emitted **21 Fluent UI SSRProvider warnings**; the tests passed, and the warnings remain. Neither advisory is provider or production-readiness certification.

### Infrastructure Evidence

The current user-edited `infra/main.bicep`, `infra/foundry.bicep` and `infra/prepared.bicepparam` were read and compiled without being rewritten by this resume. The disposable connection-schema probe was absent on disk at validation; it is not part of the compiled deployment. The exact emitted foundation set is a new resource group, AIServices account, project, pinned gpt-5-mini deployment and RAI policy, plus one ARM nested-deployment wrapper. No role assignment, hosted app, customer storage/database, Web IQ, Search or Fabric resource is emitted.

The compile checks pin the proposed subscription/tenant, West US 3, GlobalStandard capacity 100, model version 2025-08-07, NoAutoUpgrade, two distinct system identities, disabled local-key authentication and the inherited Microsoft.DefaultV2 moderation baseline. The RAI policy is Enforced/default Deny with only the three proposed documentation hosts. Local compilation was diagnostic-free for the deployed template set; it is not ARM provider validation, an availability/reservation check, an Azure what-if, service acceptance or a deployed-resource diff.

`infra/author.mjs` constructs a definition plan only, without credentials or clients. Its `--apply` refuses. The toolbox connection JSON remains an explicitly review-blocked draft outside compiled Bicep. The installed SDK lacks connection creation; the ARM type-schema warning for UserEntraToken is not evidence that the actual service rejects it. A guarded create-only authoring path and reviewed connection creation/readback remain unfinished. No auth type, egress rule, role, tool or model was weakened to make validation pass.

The proposed toolbox setting `allowed_tools: ['web_search']` / `require_approval: 'never'` is for separate deployment-gate review of a new search-only definition. It grants no actual tool approval now and does not replace exact application query consent or finite operator authority. No automatic authoring, guessed version pin or new principal grant was attempted.

### Prepared Application And Limits

- The no-config composition remains disabled/unconfigured. A separate explicitly configured real composition is prepared with exact delegated identity, model/agent/toolbox/version/policy readback checks, bounded transports, no automatic retries and private transient finite authority. It is not configured or running in the preserved local demo.
- Direct and toolbox result handling is synthetic-transport tested; missing engine/date/usage stays Unknown, and assistant narration alone is not successful tool evidence. The code does not retain raw grounding/tool payloads or hidden reasoning. Actual provider terms/display/retention clearance remains separate.
- Combined stage one requires search-only consent and can issue an expiring server-owned receipt only after a completed search with actual returned candidate citations. Browser-invented returnedUrls is rejected. Stage two requires a bound subset and separate fetch consent; its dispatch remains blocked before reservation, DNS or provider work.
- Reader-definition review is not native execution/redirect proof. **Native Harness Web and combined fetch are unavailable**, including when only the reader definition has been verified. The UI requires the requested stage capability before offering consent. No guessed native result schema, model-only harness or application fetch substitutes for that missing evidence.
- Standalone Web IQ remains unconfigured pending paid-subscription eligibility, portal/profile/AppID/credential onboarding, scope entitlement and applicable content-use terms. A Foundry direct attachment is not a substitute. Its billing, display and retention review is not completed by these tests.
- No actual Azure metadata/token/credential, DNS, provider/source or inference call occurred during this resume. Only local compiler/dependency inspection, synthetic tests and existing loopback health/page requests were used. No resource, role, onboarding, operator file, finite live allowance, deployment, runtime activation, commit or push was performed.

**Remaining gates:** complete/review guarded connection/agent authoring, obtain separate exact resource/cost/permission deployment approval, validate actual name availability/quota/service support before creation, review service-returned versions/principals before any grant, and approve a finite route-specific paid-test allowance separately. Direct-search and harness incremental meters remain unconfirmed. The full five-route demo is not deploy-ready or live-verified. Native UI approval remains unresolved; nothing here bypasses it.

## Azure AI Discovery: Historical Checkpoint

On 2026-12-01 the user requested real Run live support and deployment of the required Azure resources, then chose to keep the UI/gateway local. A read-only resource/capability/cost proposal is in `.azure/live-deployment-proposal.md`. This is not a deployment result or a live-readiness claim.

- Existing CLI authentication identified the enabled subscription `b7fdcea6-b30a-43fc-b3a1-7f2e30b31e7e`, caller `ae08b288-5970-45e1-819c-1f49ae80724d`, inherited Owner and Foundry User roles, Cognitive Services provider Registered, and the subscription web-search block flag NotRegistered. No context, role or feature setting changed.
- West US 3 catalog confirmed gpt-5-mini 2025-08-07 / GlobalStandard; usage reported 2,000 quota units, 200 allocated and 1,800 unallocated. This is not reserved deployment capacity. The initial unfiltered catalog command exceeded its local output buffer; a filtered bounded retry returned the proposed model metadata successfully.
- Microsoft.WebIQ provider was NotRegistered. Official standalone documentation establishes its distinct resource/onboarding; paid-subscription eligibility, AppID, credentials, scope-management entitlement and applicable content-use terms remain unresolved. No provider registration or account creation was attempted.
- Official current documentation confirms `microsoft_copilot_preview`, direct versus toolbox engine distinctions, and RAI egress configuration. Generic bundled skill examples describing a different harness type were not copied over this project's exact harness requirement.
- The Windows Foundry prerequisite check did not find azd. The existing Linux azd 1.37.1 plus microsoft.foundry extension passed the required script with a process-local binary binding; no tooling installation was needed. A version-only probe ended with a diagnostic-script error after the az/azd versions were already read; no resource command was involved.
- Public model/search pricing pages were reviewed. A public Retail Prices API literal-name query returned no model rows; the proposal labels that limitation and uses official website estimates rather than inventing a verified meter. Direct Foundry search and harness incremental meters remain to be confirmed.
- At this discovery checkpoint no infrastructure had been generated; no resources/agents/models/toolboxes/policies/connections were deployed, no roles or Entra applications were created, and no provider/source/DNS/live inference request was sent. The later approved local preparation and current gate results are recorded above; no earlier result is relabeled as deployment validation.

The preparation scope was subsequently approved. Deployment, identity/onboarding and paid inference remain separate pending gates. No credentials should be sent through chat.

## Local Gateway Extension: Current Checkpoint

Validation date: 2026-12-01. Final required gates completed at **2026-12-01T20:06:12.263Z** using Ubuntu WSL Node.js 22.22.1 and npm 9.2.0. The user's subsequent "ok do that" approved implementing the local gateway, safety controls and frontend wiring with live execution disabled. The older offline-only checkpoints below are historical, not evidence of provider readiness.

| Final gate | Observed outcome |
| --- | --- |
| `npm test -- --reporter=dot` | PASS: 255 tests, 27 existing Node tests plus 228 Vitest tests in seven files |
| Vitest breakdown | 16 shared contracts, 68 frontend/client/state/rendering, 144 gateway/controller/HTTP tests |
| `npm run lint` | PASS: zero errors or warnings |
| `npm run build` | PASS: emitted shared and gateway ESM/declarations, frontend typecheck and production bundle |
| Workspace metadata | Updated offline with lifecycle scripts disabled; new workspace link/version validated |
| Actual provider, DNS, source or paid inference calls | Not performed or configured |

Current build advisory: JavaScript 1,011.76 kB minified / 290.56 kB gzip; CSS 10.83 kB. The existing chunk warning remains nonblocking and was not suppressed. No performance target or cost advantage was certified.

### Implemented Boundaries

- `services/comparison-gateway` implements the three planned Node HTTP routes and binds only to 127.0.0.1. Imports do not start listeners; absent provider configuration does not prevent startup.
- The shipped CLI always uses an empty production controller with live execution false. `LIVE_EXECUTION_ENABLED=true` cannot enable it. There are no SDK adapters, credential/environment loaders, browser grant-creation endpoint, approval files or persisted authority.
- Strict shared schemas cover health/review/consent/execution/errors. Browser input carries opaque server references, not provider endpoints or tokens. Records are stamped with the actual consented request snapshot; earlier records without snapshots display Unknown rather than current editor settings.
- Explicitly test-only synthetic controllers cover expiring identity/revision-bound configuration reviews, private finite approvals, exact normalized request and outbound-stage consent, synchronous reservation before dispatch, concurrency exclusion, exhaustion, restart invalidation, stop-on-failure/partial/unexpected-event behavior, and sanitized failures. These are local code tests, not verification of actual provider engines or capabilities. A finite attempt allowance is not a hard token or dollar ceiling.
- Harness Web and combined execution deliberately refuse dispatch. Managed public egress and server-owned returned-source provenance/stage hand-off are not implemented by lexical URL validation or browser-supplied returnedUrls.
- Frontend API calls occur only on explicit actions. Health is not polled on startup, route/scenario changes, local inspection, or expiry. Expired status clears locally after 60 seconds and requires another explicit check. Request edits invalidate consent; duplicate submissions and automatic retries are blocked.
- Same-origin requests traverse the loopback proxy with Host/Origin preserved. The production preview defaults to 127.0.0.1; proxy target validation rejects nonliteral/nonloopback targets, credentials, paths, query strings, fragments and unsafe ports. Node HTTP checks body/media limits, methods, local Host/Origin and same-origin access, with no permissive CORS.

### Runtime And Browser Checks

Active API-connected preview: **http://127.0.0.1:34417/**. Active disabled gateway: **http://127.0.0.1:46137/**. The original preview at **http://127.0.0.1:32895/** was preserved and still responded HTTP200. No existing browser conversation was refreshed or restarted.

| Check | Observed outcome |
| --- | --- |
| Compiled default gateway | PASS: real emitted ESM starts and closes on an ephemeral loopback port; environment enable flag is ineffective |
| Provider-free health | PASS: healthy local process, live false, unconfigured, providersProbed false, five routes with no refs/reviews/approvals |
| Unconfigured review | PASS: explicit opaque-reference request returns matches false, unconfigured, no review grant |
| Disabled execution | PASS: real default server and frontend proxy return `409 LIVE_DISABLED` |
| Foreign origin / grant endpoint | PASS: `403 ORIGIN_FORBIDDEN`; no browser grant route (`404`) |
| Initial browser / navigation / inspection | PASS: zero API requests across local editing and all four pages |
| Explicit Check gateway | PASS: one browser GET to same-origin `/api/health`; UI shows healthy/unconfigured/zero finite approval and disables review/run |
| Synthetic connection failure | PASS: one intercepted failed health request, no retry; local Inspect still works; explicit Check recovers against the real default gateway |
| Evidence | PASS: both actual-evidence slots remain empty; no request preview or fixture became an actual result |
| Geometry | PASS: all four pages at 1440x1000, 390x844 and 320x740; no global horizontal overflow or out-of-viewport controls |
| Visual checks | PASS: desktop and mobile gateway controls inspected; status and disabled actions remain readable |
| Network / errors | No external or provider requests; initial successful checks had zero page errors. The synthetic health abort intentionally generated a local ERR_CONNECTION_REFUSED event, then its route was removed |

The original preview was not stopped. Vite initially refused a second production preview because of its per-project process coordination lock; the isolated API-connected preview was then started with Vite's supported `--bypass-lock` option and an OS-selected different port. This bypassed only that preview-process coordination check, not an application policy, authentication or approval gate. No source-watching dev server was started. The gateway and both production previews are intentionally left running for review.

One validation script initially expected npm to repeat the package name in a workspace lock entry. Actual npm metadata stores the version/dependencies there and the name in the linked package; the corrected version/link-target check passed. No implementation was changed to satisfy that mistaken assertion.

**Still pending**: actual provider adapters and configuration review, official API/terms/entitlement verification, managed egress and combined-flow source provenance, separately approved finite paid live tests, and native UI-approval/integration sign-off. No cloud changes, database, deployment, permission changes, publication, commit or push occurred. The local gateway implementation does not complete or bypass the unresolved native approval panel. Plan status remains Awaiting Integration.

## Scope And Checkpoint

Historical offline scaffold validation: 2026-12-01. Its gates completed at 2026-12-01T18:26:42.849Z using Ubuntu WSL Node.js v22.22.1 and npm 9.2.0. The current local-gateway gates above supersede those counts for the current implementation.

Resumed the approved **In Progress** scaffold without restarting the project or gathering requirements again. Retained the existing shared TypeScript contracts, editor state, offline API seam and component tests. Completed the application entry point, shell, four pages and responsive styling. Plan status is **Awaiting Integration**; manual UI approval is pending.

This verifies the local offline workbench, not provider integrations or cloud deployments. The article's December 1, 2026 context is its original as-of date, not independent source verification or a freshness claim.

## Required Gates

| Check | Outcome |
| --- | --- |
| `npm test` | PASS: 60 tests; 27 existing JavaScript/Node prototype tests and 33 TypeScript/Vitest tests |
| TypeScript/Vitest breakdown | PASS: 12 shared domain, 4 editor state, 4 offline client, 13 rendering/content tests |
| `npm run lint` | PASS: zero errors or warnings |
| `npm run build` | PASS: shared JavaScript/declarations and frontend typecheck/production bundle |
| Frontend-specific build | PASS: `npm --prefix services/comparison-workbench run build` |
| Live/provider tests | Not run; no live execution was enabled or approved |

Build advisory: minified JavaScript is 961.74 kB, 276.39 kB gzip, above Vite's 500 kB chunk warning threshold. CSS is 10.40 kB. This is nonblocking; startup/performance targets were not benchmarked.

The root prototype tests use injected fake provider outputs, synthetic approvals in OS temporary directories and temporary loopback HTTP listeners. They do not prove the planned deferred API, provider schemas, source-selector limits or actual engine behavior. Only the TypeScript workspaces back the approved frontend.

## Browser Evidence

Used an isolated browser page and a temporary loopback-only production static preview at `http://127.0.0.1:38345/`. No gateway or development server was started for these checks. The temporary server was stopped and the browser page cleared afterward; it is not the final UI-approval URL.

| Behavior | Observed outcome |
| --- | --- |
| All five routes | PASS: each produced the corresponding local request preview; live execution remained false and the observed engine remained unknown |
| Four named GSI scenarios | PASS: each selected its approved route and produced a local preview |
| Editing and explicit inspection | PASS: edits invalidated the previous preview; Inspect request rebuilt it locally |
| Unsafe URL | PASS: `http://127.0.0.1/` was rejected, the field was marked invalid and focused, and no current preview remained |
| Evidence Results, Citations, Tool Events | PASS: both actual-evidence slots stayed empty with execution selectors disabled; no synthetic provider record appeared |
| Keyboard navigation | PASS: arrow moved tab focus, Enter activated the selected page, and heading focus was restored |
| Original Markdown reader | PASS: displayed all 22,916 UTF-8 bytes with the same SHA-256 as the original source |
| Desktop and mobile geometry | PASS: all four pages at 1440x1000, 390x844 and 320x740; no settled global horizontal overflow or out-of-viewport controls |
| Visual review | PASS: desktop and mobile Workbench screenshots inspected; compact Fluent UI, wrapped navigation, readable inputs and status badges |
| Neutral status badge contrast | PASS: measured 5.85:1 minimum against actual light backgrounds; not a full accessibility audit |
| Network boundary | PASS: initial page loaded only local HTML, JavaScript, CSS and bundled fonts; route/scenario/page interactions generated zero requests, including zero API or external requests |

The browser route guard blocked nonlocal destinations, non-GET requests and `/api/` paths during testing; none were attempted in the successful checks. No provider credentials or accounts were configured or accessed.

## Failures Found And Repaired

- Initial frontend build failed because `InboxRegular` was not exported by the installed Fluent icon package. Replaced it with `DocumentRegular`; typecheck passed.
- The next build exposed the interrupted scaffold's missing `src/main.tsx`. Completed the entry point, shell and pages using existing local state/client abstractions; build and focused tests passed.
- Initial root lint found an unnecessary regex escape and a redundant initial assignment in the existing normalizer. Applied behavior-preserving changes; affected tests and full lint passed.
- Narrow-viewport browser check found nonwrapping primary navigation. Increased the wrapping rule's specificity and constrained its width; repeated geometry passed.
- Native dropdown interaction exposed a full-height Fluent portal intercepting clicks. Limited the root layout class to nonportal provider nodes; real clicks then opened and selected all route/scenario options.
- Screenshot/computed-style checks found white-on-light neutral outline badges. Switched them to Fluent's informative neutral treatment; measured contrast and visual review passed.

Test-harness observations: a reload invalidated temporary tool-side result bookkeeping, so subsequent checks were self-contained. A Source Guide measurement taken during rendering briefly showed overflow; after fonts/styles settled, repeated checks were clean at all three viewport sizes without another code change. Primary tabs use manual activation, so the correct keyboard sequence is arrow plus Enter, not arrow alone.

## Current Window Preview

On 2026-12-01 the user requested that the demo run in the current editor window rather than continuing the separate WSL-window approval-tool troubleshooting. A process/listener check found no Vite frontend for this target. The complete `npm run build` passed again, with the same nonblocking 961.74 kB JavaScript chunk advisory.

Started the existing production static-preview command in Ubuntu WSL, bound to loopback with an OS-selected port:

```sh
npm --prefix services/comparison-workbench run preview -- --host 127.0.0.1 --port 0
```

Active review URL: `http://127.0.0.1:32895/`. This server is intentionally left running, unlike the earlier temporary verification server on port 38345. The obsolete test browser tab had closed; a new isolated tab in the current editor window was opened and left on Workbench.

| Current check | Observed outcome |
| --- | --- |
| HTML response | HTTP 200 |
| Workbench | Local query edit invalidated the preview; explicit Inspect request rebuilt it with the edited query |
| Page navigation | Workbench, Evidence, Source Guide and Blog Draft all rendered |
| Actual evidence | Both slots remained empty; no fabricated execution appeared |
| Live execution | Run live remained disabled and preview liveEnabled remained false |
| Mobile geometry | 390x844 viewport, 375px content width and 375px scroll width; no horizontal page overflow |
| Browser errors | Zero page errors |
| Browser requests | Six local static requests; zero API, non-GET or external requests |
| Visual review | Desktop Workbench screenshot inspected; readable status badges and populated local configuration |

Restored the original scenario query after testing and removed the temporary request guard. No application source or global editor configuration changed. No gateway, source-watching dev server, new extension workaround, provider calls or sibling restarts were involved. Prior full test/lint results remain the recorded scaffold results; only the full build and the focused current-window browser checks were repeated here.

This static preview makes the offline app usable in the current window. It does **not** repair or impersonate the extension-owned approval panel, approve the UI, or complete integration. The plan remains **Awaiting Integration**, and live provider execution remains disabled. The extension troubleshooting below is historical context, not a prerequisite for using this review URL.

## Preview Host Recovery

On 2026-12-01 the user supplied a screenshot of the approval preview failing before Vite started. The error explicitly reported that CMD could not use the UNC working directory and that `npm` was not recognized. This is separate from the successful WSL application build and temporary production browser checks above.

The installed Azure Resources 0.13.3 preview resolver also uses the first workspace folder, not the active target folder, and can report "Opened the Frontend Preview view" even when no frontend was resolved. An explicit target-relative path corrected that first issue, but it did not correct the Windows-hosted launcher. No application, extension-code, PATH, authentication or approval-state patch was used to mask either failure.

The user explicitly approved installing Microsoft's WSL support and opening a separate project-only window, including the Linux VS Code Server setup. Observed outcomes:

- Microsoft WSL extension 1.104.7 installed and verified on Windows.
- Separate target-only window requested for `wsl+Ubuntu`; the original multi-root window was not reused or reloaded.
- The new window's resolver reported a successful connection; Linux VS Code Server installation was subsequently verified on disk.
- Azure Resources 0.13.3 installed and listed by the actual Linux `code-server` CLI. The Windows `code --remote ... --list-extensions` output alone was not used as proof of remote registration.
- Linux Node.js 22.22.1 and npm 9.2.0 verified from `services/comparison-workbench`; no competing dev server started.

The subsequent Command Palette guidance was incorrect. Inspection of the actual Linux extension manifest confirmed that `copilotOnRails.openFrontendPreviewView` has `commandPalette.when: "never"`, so it is deliberately not offered there. The supported entry point is the `open_frontend_preview_view` Copilot tool.

Remaining action: in Copilot Chat Agent mode in the new window marked **WSL: Ubuntu**, call `open_frontend_preview_view` with `{ "frontendFolder": "services/comparison-workbench" }`. This existing chat's tools remain attached to the old Windows-hosted extension instance, so they cannot open the new window's preview directly. WSL preview startup and manual UI approval are still unverified. Remote installation was verified, but successful activation and preview-tool availability in the new chat have not been independently observed. Do not keep retrying the old Windows preview or infer readiness from its tool response. No application source changed during this recovery; the prior test/lint/build results were not rerun or relabeled as preview-host validation.

The user's WSL chat subsequently reported that `open_frontend_preview_view` was unavailable. The inspected Windows and Linux extension-host logs for the new window did not show Azure Resources activating. The Linux manifest does declare the MCP provider **Copilot Azure Resources Extension Tools**, and its installed `azure-project-scaffold` agent explicitly includes `copilot-azure-resources-extension-tools/*`. Installation alone therefore does not establish activation or tool availability in the selected session.

Next diagnostic step: reload **only the new WSL project window**, select `azure-project-scaffold` rather than the generic Agent, and inspect **MCP: List Servers** for **Copilot Azure Resources Extension Tools**. Start that specific server if offered, reviewing its trust request without disabling policy or approval checks. The agent should discover `open_frontend_preview_view` with an exact-name tool search before invoking it. If the provider is still absent or in error, inspect its server output rather than repeating the preview prompt or adding a duplicate MCP configuration. No MCP endpoint, authentication header, approval state, or extension source was copied or patched. Actual tool discovery, preview startup, and UI approval remain pending.

## Preservation

The following recorded planning hashes were checked against disk and remain unchanged. The draft hash also matched the complete browser Markdown readback.

| Protected file | SHA-256 |
| --- | --- |
| `Web-IQ-vs-Foundry-Web-Search-vs-Harness-Web.md` | `5ebac8ae572408e152d06ec574aed5ce5769f86630c2040118f0621c25d8c86e` |
| Original Zone.Identifier sidecar | `b952d24cf701bc4e7a7d21e1ae85c611824e80579a89836c0cb49b193446ccfe` |
| `.azure/requirements.json` | `ef5c756053723686d643eb7ab37bb120034b7944bc9a74e440dac8e4d28ac3ec` |

No sibling application, credentials, private documents, local sessions, environment files, connections, deployments or active demo processes were used or changed. No Git initialization, branch creation, commit, push or publication was performed. Existing Git metadata and ignore rules were retained.

## Earlier Offline Limits

These historical offline-stage limits are superseded only by the approved preparation described at the top. They do not authorize actual provider configuration, deployment or testing.

- The local gateway and UI are implemented and tested with live execution disabled. No actual provider endpoint, model, agent/version, toolbox, credentials, real approval budget or managed egress policy is configured. The older root JavaScript prototype remains unwired and must not be used as a live substitute.
- Provider APIs, actual engine/attachment identity, URLs' resolved publicness and redirects, current terms, premium-source entitlement, source dates, usage and source-selector limits remain unverified. Local URL validation is lexical only.
- Data/loading/error/empty fixtures and safe Markdown rendering have automated static-render coverage. The dev-only state switcher was not browser-exercised in the production preview; inspect it in the preview-owned dev UI during offline integration. Production excludes forced fixture controls.
- Browser checks cover Chromium-based desktop/mobile emulation, not real devices, every assistive technology or a complete WCAG/security/performance audit. Reduced-motion mode was used for deterministic interaction checks.
- Actual result comparisons remain empty by design. No benchmark answers, citations, execution events, quality improvements, latency/cost winners or production-readiness claims were fabricated.
- Native UI approval and subsequent integration sign-off remain unresolved. The local extension approval does not authorize actual provider wiring/configuration, provisioning, inference, database work, publication, commits or pushes.