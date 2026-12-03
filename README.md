# Web Grounding Workbench

A dark request-and-results workbench for comparing five web-grounding paths, based on the original [December 1, 2026 draft](Web-IQ-vs-Foundry-Web-Search-vs-Harness-Web.md). Configure a request, confirm its exact outbound content, and compare actual results, citations and tool events.

The usable application is the TypeScript/React/Fluent UI workspace in [services/comparison-workbench](services/comparison-workbench), with a thin server API implemented in [services/comparison-gateway/src/demoApi.ts](services/comparison-gateway/src/demoApi.ts). The folder retains its historical name, but the active demo no longer uses the gateway review/allowance controller. Offline inspection needs no accounts, credentials, Azure resources, server or database. UI drafts, consent and selected records are in memory. Private provider configuration and credentials remain server-side and ignored by Git.

## Current Demo

All four shipped scenario presets and all five routes now have fresh successful live checks through the app API. The combined scenario also passed the actual browser search, returned-source selection and separate fetch-confirmation flow. Foundry search routes now require their attached search tool; the decoder accepts valid native page-opening actions and overlapping toolbox citations without inventing evidence. Earlier failures and preview limitations remain in the runtime report; this is not a guarantee that every arbitrary query will bypass provider errors or content-safety controls.

| Route / Stage | Latest Live Result |
| --- | --- |
| Standalone Web IQ / banking | HTTP 200, five citations on the approved BIS/EBA domains |
| Foundry direct / partner briefing | HTTP 200, two citations and five completed web actions |
| Foundry toolbox / partner query | HTTP 200, five citations and a completed toolbox search |
| Native Harness Web / migration read | HTTP 200, one fetched URL and completed native web_fetch |
| Combined search | HTTP 200, five returned source candidates |
| Combined selected-source fetch | HTTP 200, the selected page read after separate fetch-only consent |

This verification used seven of the separately approved twelve calls, including one initial direct-search decoder failure preserved in the report. No further live calls were needed. The completed combined results remain available in the existing Evidence tab; the latest frontend also marks a fetch workflow finished and clears its consumed selection so it cannot offer a misleading replay.

The [runtime report](docs/runtime-validation-report.md) records actual direct/toolbox results and the separately consented search/fetch workflow. The local [Evidence view](http://127.0.0.1:34417/evidence) shows records retained in the current browser tab, not a persistent result store. Missing engine identity, dates, native HTTP status and redirect-chain details remain Unknown. Native fetching is confined to the reviewed three-host enforced policy; this demo does not claim independent redirect-hop or production certification.

The historical completion ledger remains at nine checks, plus the separately approved single corrected-key Web IQ request: ten checks overall. Neither ledger was reset. The user subsequently approved uncapped local manual testing, described below; assistant-run paid checks still require separate finite approval. Enter any replacement key only in the ignored server-side credential file or a private terminal prompt, never in chat.

## Manual Testing

The current local demo explicitly selects the thin API through the private server configuration's `manualTestingEnabled: true`. Manual requests have no count cap; provider charges still apply. A no-config server still refuses execution, and an environment variable cannot enable this mode.

The app sends one exact-consent request to `POST /api/run`. There are no configuration-review IDs, allowance IDs, gateway sessions or health/preparation calls in this browser flow. The thin API keeps the Web IQ key and Azure credential handling server-side, validates identities and pinned provider metadata for the submitted request, dispatches the selected route and normalizes returned evidence. Combined search/fetch still uses a one-use returned source receipt because the user must choose actual returned sources.

In the updated [workbench](http://127.0.0.1:34417/?build=unified-workbench), choose a scenario and one of its supported routes, enter the public request, and use **Run live** at the top of Request configuration. Opening or cancelling its pop-up makes no network request. Only checking consent and pressing **Confirm and run** sends the API request. Results appear automatically in the adjacent evidence area; later runs select the latest two records for comparison. Combined search and selected-source fetch need separate confirmations.

The banking and fresh standalone Web IQ defaults now use explicit Web-only site filters for `bis.org` and `eba.europa.eu`, with no saved Scope name. News is off because per-call site filters do not constrain News. The user explicitly approved this replacement for the uncreated `ApprovedRegulators` example; it is not an automatic fallback from a rejected scoped request. Saved Scope remains available for an actual Scope in the selected Web IQ AppID's billing-account collection. Selecting it starts with an empty name and validates the documented 1-128 ASCII letters/digits/dot/underscore/hyphen format. Missing or rejected named Scopes still fail closed.

The active page has a Run request control, not a gateway panel, Ready/degraded state, expiring review or allowance management. A failed request reports a fixed provider/server error without disabling later requests or automatically retrying. Web IQ HTTP 400 is reported explicitly rather than as a gateway-management problem. The private operator Stop/resume commands still provide an emergency pause. This is a trusted-local demo, not technical proof of a human click or production multi-user authorization; assistant-run paid requests still require their own finite approval. Keep the local server terminal running; no operating-system startup service is installed.

Latest live check: the complete UI-to-API-to-Web-IQ flow returned HTTP 200 and five Microsoft Learn citations on December 2, 2026. Both separately approved diagnostic checks succeeded; the earlier HTTP 400 was not reproduced, and its original cause is not claimed to be proven. See [the runtime report](docs/runtime-validation-report.md).

If Web IQ rejects a later request, the workbench shows its recognized provider error code, a recognized parameter name when supplied, and a safe trace ID, never raw provider messages or credentials. The latest reported rejection was `HandlerInvalidInput` with parameter `scopeName`; this identified a named-Scope rejection and led to the explicitly approved default correction above. It does not establish that every older HTTP 400 had the same cause. The [official error reference](https://learn.microsoft.com/en-us/web-iq/reference/error-handling) also distinguishes blocked-header and application-identity errors. No new paid request was sent for the default correction.

## Run Locally

Use Node.js 22.12 or newer within the tested Node 22 line. Validation used Node.js 22.22.1 and npm 9.2.0 in Ubuntu WSL.

To view the offline demo in the current Windows editor window, run these commands from this repository root in Ubuntu WSL and open the printed loopback URL in the editor's browser:

```sh
npm run build
npm --prefix services/comparison-workbench run preview -- --host 127.0.0.1 --port 0
```

This serves built static files, not a source-watching dev server. Keep that terminal running while reviewing the app. It requires no preview extension, Windows Node installation, or window switch. It does not provide or complete the scaffold extension's separate UI-approval gate, and it does not enable provider calls.

For the separate native approval panel, the scaffold's Frontend Preview must run in a WSL-hosted VS Code window with Azure Resources installed and activated in WSL. Opening a `\\wsl.localhost\...` folder in a Windows-hosted window does not move its preview launcher into Linux: Windows CMD rejects that working directory and cannot use Ubuntu's npm. That extension issue is not required to view the offline app above. Azure Resources 0.13.3 deliberately hides its internal preview command from the Command Palette; do not search for it there. Its Copilot tool is `open_frontend_preview_view`, with `frontendFolder` set to `services/comparison-workbench`; discovery and approval remain separate from this static preview.

For source-watching development, from this repository root:

```sh
npm install
npm run build
npm run dev
```

Use the local URL printed by Vite. When the scaffold UI-approval preview is open, it owns the development server; do not start a second one. The build compiles the shared package before the frontend. `npm start` serves the built frontend instead.

## Historical Gateway Setup

The following describes the earlier gateway/default-disabled setup. The current educational demo uses the thin consent-only API above; its browser does not call the review or allowance workflow.

From a fresh local session, after `npm run build`, run the gateway in one Ubuntu WSL terminal:

```sh
npm run gateway
```

It binds only to `127.0.0.1:8787`. In another terminal, start the production frontend:

```sh
npm --prefix services/comparison-workbench run preview -- --host 127.0.0.1 --port 0
```

The frontend defaults to the matching loopback API target. If port 8787 is occupied, `npm run gateway -- --port 0` chooses a free port; set server-only `COMPARISON_GATEWAY_URL` to its printed HTTP origin when launching the frontend. Only literal `127.0.0.1` targets are accepted, and the value is not bundled for the browser. Do not restart an active review session or start duplicate servers merely to follow these fresh-session examples.

The workbench checks loopback gateway availability when it opens. That local health request is not a provider probe or inference call. In manual mode, Run handles further read-only preparation automatically; there is no provider polling or automatic paid request. The no-config executable still reports `liveEnabled: false`, `configurationStatus: unconfigured`, no reviewed routes and no finite approvals, so live execution remains disabled there. A missing gateway does not block offline request inspection.

| Method | Path | Default behavior |
| --- | --- | --- |
| GET | `/api/health` | Local status only; `providersProbed: false` |
| GET | `/api/executions/completed` | Unavailable without registered evidence and verified original conversation; no arbitrary IDs or inference |
| POST | `/api/configuration/review` | Accepts opaque server-owned references; reports unconfigured with the empty production registry |
| POST | `/api/live/execute` | Refuses with `409 LIVE_DISABLED` |

The no-config server cannot be enabled with `LIVE_EXECUTION_ENABLED=true`. It registers no real adapters and loads no credentials; there is no browser configuration-write or manual-mode enable endpoint, and authority is not persisted. Synthetic tests cover expiring reviews, exact-request consent, finite and explicitly uncapped authority, concurrency, latched stop/resume and one-use source receipts. A finite attempt count is not a hard token or dollar ceiling. Configured native fetching additionally requires the explicit managed-egress demo boundary and the pinned reader/policy checks; it is not enabled by removing a count cap.

The UI wiring validates typed responses, requires fresh matching review/approval state and explicit exact-request consent, prevents duplicate submissions, and performs no automatic retries. Evidence retains only decoded returned records, with each record's own request snapshot; missing historical snapshots remain Unknown. These paths are synthetic-test verified, not proof of actual provider behavior.

```sh
npm test
npm run test:infra
npm run lint
npm run build
```

## Azure AI Preparation History

The separately approved preparation includes [dedicated Bicep and definition plans](infra/README.md), a [Foundry gateway composition](services/comparison-gateway/README.md), and staged source-selection UI. Later approvals deployed the five-resource foundation, one direct agent and the existing policy correction. Synthetic gates and actual direct-response recovery are distinguished in the runtime report; no role was granted. No-config startup still makes no provider calls and grants no live authority.

The authoring plan refuses `--apply`; the toolbox connection is a review-blocked draft, and guarded resource authoring is not complete. Native Harness Web and combined fetch remain unavailable. Standalone Web IQ requires separate eligibility, onboarding and content-use review; direct Foundry search does not impersonate it. See the [exact proposal and approval stages](.azure/live-deployment-proposal.md) before any deployment or paid test. A passing local build is not deployment readiness or provider verification.

The initial foundation preflight rejected omitted `contentFilters`. The first correction passed Provider validation; actual deployment then exposed NONE-action defaults. A separately approved update now explicitly sets all eleven actions to BLOCKING and reads back exactly, preserving thresholds, enabled/blocking fields and egress. Earlier receipts remain unchanged; direct-response evidence does not certify other routes or production readiness.

## Application

| Page | Path | Content |
| --- | --- | --- |
| Workbench | `/` | Compact request configuration and inline actual results, citations and tool events; source settings and record details expand on demand |

The former `/evidence` URL opens the same combined workspace. There are no separate Workbench/Evidence navigation tabs. One returned record fills the evidence area; two or more enable side-by-side selection without discarding earlier records.

Scenario-dependent route choices keep the five implementations available through meaningful demo pairings:

| Scenario | Available Route |
| --- | --- |
| Banking / FSI regulator watch | Standalone Web IQ, retaining its explicit source filters |
| IBM + Microsoft quarterly partner briefing | Foundry direct or toolbox Web search |
| Coding / migration source read | Native Harness Web for the known documentation URL |
| Search, then read primary sources | Search then fetch, with direct or toolbox search followed by separately confirmed native reading |

These are curated UI choices, not claims that a provider can only serve one scenario. Unsupported or stale pairings cannot open or send consent. Changing a scenario or search provider invalidates previous consent and source selections; returned records retain their own original request snapshots. The native reader's existing source policy is unchanged.

Source Guide, Blog Draft, request-preview and policy-status panels are no longer part of the UI. The original article remains preserved in the repository. The dark theme applies to both the workbench and Fluent UI controls, including menus and the consent dialog.

[services/shared](services/shared) contains the canonical Zod contracts, catalogs and pure request builder. [The API seam](services/comparison-workbench/src/api/index.ts) composes the intended bundled offline client with a same-origin HTTP client, not fake provider responses. Development-only synthetic UI states are explicitly labeled and never populate actual evidence; production hides their controls.

## Boundaries

All capability statements remain draft-derived until verified. The disputed source-selector limits are preserved as unverified, not enforced as established service facts. Source controls are not security or compliance boundaries; URL validation does not establish DNS/redirect or managed-sandbox egress enforcement.

The gateway, deployed resources, narrowly scoped toolbox role, bounded provider checks and initial public GitHub publication were separately approved; their historical outcomes are in the runtime report. The later manual-testing approval changes only local user-driven request limits, not Azure permissions, source policy or assistant inference authority. New cloud changes or assistant-run paid checks require separate approval. Native Harness Web continues to use the actual Microsoft Copilot `microsoft_copilot_preview` managed sandbox, never an application HTTP fetch labeled as harness execution.

Existing root-level JavaScript prototype files remain separate and unwired. Their synthetic tests do not certify provider behavior. Use the TypeScript gateway workspace, not that prototype.

See the [runtime validation report](docs/runtime-validation-report.md) for passed gates, observed browser checks and remaining limitations, and the [integration hand-off](.azure/integration-plan.md) for the restricted next phase.