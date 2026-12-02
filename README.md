# Web Grounding Workbench

A local-first companion to the original [December 1, 2026 draft](Web-IQ-vs-Foundry-Web-Search-vs-Harness-Web.md). Compare five draft-described grounding paths, inspect request configurations, review unresolved claims, and read the complete preserved article.

The usable application is the TypeScript/React/Fluent UI workspace in [services/comparison-workbench](services/comparison-workbench), with an optional local Node HTTP gateway in [services/comparison-gateway](services/comparison-gateway). Offline inspection requires no accounts, credentials, Azure resources, gateway or database. UI drafts, consent and selected records are in memory. No-config startup remains disabled/unconfigured; private operator metadata and ignored validation receipts are separate and do not restore inference authority.

## Current Demo

All five adapters are implemented and the dedicated resources are deployed. Direct search, toolbox search and both combined stages have completed through the real UI. Native Web has completed in the actual Microsoft Copilot sandbox; its pagination decoder is verified against the existing native response and the combined fetch succeeds through the same corrected path. After the user corrected a duplicate key paste privately, standalone Web IQ also completed through the real UI with five Microsoft Learn citations. Earlier failures and native preview limitations remain in the runtime report; this is not production certification.

The local [Evidence view](http://127.0.0.1:34417/evidence) contains actual direct/toolbox records and a side-by-side search/fetch workflow with its returned source receipt, citations and native events. Missing engine identity, dates, native HTTP status and redirect-chain details remain Unknown. Native fetching is confined to the reviewed three-host enforced policy; this demo does not claim independent redirect-hop or production certification.

The original completion ledger remains at nine checks under its ten-total/two-per-route scope. The user separately approved exactly one additional corrected-key Web IQ request, which succeeded without retry: ten checks overall, with Web IQ's third check explicitly authorized outside its original two-check cap. Both ledgers and the earlier failures are preserved. Execution is stopped again; no old manual lease is restored and any further paid work needs new finite authority and exact request consent. See [the runtime report](docs/runtime-validation-report.md) for outcomes and limitations. Enter any replacement key only in the ignored server-side credential file or a private terminal prompt, never in chat.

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

## Local Gateway

From a fresh local session, after `npm run build`, run the gateway in one Ubuntu WSL terminal:

```sh
npm run gateway
```

It binds only to `127.0.0.1:8787`. In another terminal, start the production frontend:

```sh
npm --prefix services/comparison-workbench run preview -- --host 127.0.0.1 --port 0
```

The frontend defaults to the matching loopback API target. If port 8787 is occupied, `npm run gateway -- --port 0` chooses a free port; set server-only `COMPARISON_GATEWAY_URL` to its printed HTTP origin when launching the frontend. Only literal `127.0.0.1` targets are accepted, and the value is not bundled for the browser. Do not restart an active review session or start duplicate servers merely to follow these fresh-session examples.

**Check gateway** is an explicit local health request, not a provider probe. There are no startup, navigation or scenario-change health requests. In the default executable, health reports `liveEnabled: false`, `configurationStatus: unconfigured`, no reviewed routes and no finite approvals. Review configuration and Run live therefore remain disabled. A missing gateway does not block offline request inspection.

| Method | Path | Default behavior |
| --- | --- | --- |
| GET | `/api/health` | Local status only; `providersProbed: false` |
| GET | `/api/executions/completed` | Unavailable without registered evidence and verified original conversation; no arbitrary IDs or inference |
| POST | `/api/configuration/review` | Accepts opaque server-owned references; reports unconfigured with the empty production registry |
| POST | `/api/live/execute` | Refuses with `409 LIVE_DISABLED` |

The no-config server cannot be enabled with `LIVE_EXECUTION_ENABLED=true`. It registers no real adapters and loads no credentials; there is no browser approval-creation endpoint or persisted authority. Synthetic tests cover expiring configuration reviews, exact-request consent, finite attempts reserved before dispatch, concurrency and stop-on-failure behavior. A finite attempt count is not a hard token or dollar ceiling. Harness Web and combined search/fetch execution deliberately fail closed pending verified native fetch/redirect controls.

The UI wiring validates typed responses, requires fresh matching review/approval state and explicit exact-request consent, prevents duplicate submissions, and performs no automatic retries. Evidence retains only decoded returned records, with each record's own request snapshot; missing historical snapshots remain Unknown. These paths are synthetic-test verified, not proof of actual provider behavior.

```sh
npm test
npm run test:infra
npm run lint
npm run build
```

## Azure AI Preparation

The separately approved preparation includes [dedicated Bicep and definition plans](infra/README.md), a [Foundry gateway composition](services/comparison-gateway/README.md), and staged source-selection UI. Later approvals deployed the five-resource foundation, one direct agent and the existing policy correction. Synthetic gates and actual direct-response recovery are distinguished in the runtime report; no role was granted. No-config startup still makes no provider calls and grants no live authority.

The authoring plan refuses `--apply`; the toolbox connection is a review-blocked draft, and guarded resource authoring is not complete. Native Harness Web and combined fetch remain unavailable. Standalone Web IQ requires separate eligibility, onboarding and content-use review; direct Foundry search does not impersonate it. See the [exact proposal and approval stages](.azure/live-deployment-proposal.md) before any deployment or paid test. A passing local build is not deployment readiness or provider verification.

The initial foundation preflight rejected omitted `contentFilters`. The first correction passed Provider validation; actual deployment then exposed NONE-action defaults. A separately approved update now explicitly sets all eleven actions to BLOCKING and reads back exactly, preserving thresholds, enabled/blocking fields and egress. Earlier receipts remain unchanged; direct-response evidence does not certify other routes or production readiness.

## Application

| Page | Path | Content |
| --- | --- | --- |
| Workbench | `/` | Four scenarios, five route choices, source-policy controls, validation and explicit local request inspection |
| Evidence | `/evidence` | Independent actual result, citation and tool-event slots; initially and intentionally Not run |
| Source Guide | `/guide` | Draft-derived route fits, boundaries, GSI scenarios and unresolved claim review |
| Blog Draft | `/draft` | Safe complete article rendering and exact original Markdown source |

[services/shared](services/shared) contains the canonical Zod contracts, catalogs and pure request builder. [The API seam](services/comparison-workbench/src/api/index.ts) composes the intended bundled offline client with a same-origin HTTP client, not fake provider responses. Development-only synthetic UI states are explicitly labeled and never populate actual evidence; production hides their controls.

## Boundaries

All capability statements remain draft-derived until verified. The disputed source-selector limits are preserved as unverified, not enforced as established service facts. Source controls are not security or compliance boundaries; URL validation does not establish DNS/redirect or managed-sandbox egress enforcement.

The local disabled gateway, UI wiring and later real-adapter/infrastructure preparation were separately approved. Conditional five-resource foundation approval is recorded; its corrected policy passes Provider validation, but what-if and creation have not occurred. Provider/agent/connection creation or configuration, permission changes, paid inference, publication, commit and push remain unapproved. A future native Harness Web route must use the actual Microsoft Copilot `microsoft_copilot_preview` managed sandbox, never an application HTTP fetch labeled as harness execution.

Existing root-level JavaScript prototype files remain separate and unwired. Their synthetic tests do not certify provider behavior. Use the TypeScript gateway workspace, not that prototype.

See the [runtime validation report](docs/runtime-validation-report.md) for passed gates, observed browser checks and remaining limitations, and the [integration hand-off](.azure/integration-plan.md) for the restricted next phase.