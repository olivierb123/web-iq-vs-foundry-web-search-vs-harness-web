# Web Grounding Workbench

A hands-on comparison of **searching the web, attaching search tools to agents, and reading specific pages with a managed harness**. One workbench makes the request, consent, returned sources and exposed tool activity visible.

[What We Are Demonstrating](#what-we-are-demonstrating) | [Workbench Walkthrough](#workbench-walkthrough) | [Architecture](#architecture) | [Setup](#setup)

## What We Are Demonstrating

"Give an agent web access" can mean different things. This demo separates three decisions:

- **Source selection:** query Web IQ directly with explicit site filters or an existing saved Scope.
- **Tool attachment:** give a Foundry agent direct web search or a reusable toolbox search attachment.
- **Page reading:** ask the native Microsoft Copilot managed harness to read a known URL, or discover sources first and then read selected originals.

| Route | What It Demonstrates |
| --- | --- |
| Standalone Web IQ | Application-controlled retrieval through the Web IQ Auto API, with explicit Web/News and source settings. |
| Foundry direct Web search | A Foundry agent using its directly attached `web_search` tool. |
| Foundry toolbox Web search | A Foundry agent using a configured MCP toolbox search connection. |
| Native Harness Web | The real Microsoft Copilot managed harness reading a supplied public URL with native Web. |
| Search then fetch | An application-coordinated handoff: discover sources, let the user select URLs, then read those originals with the native harness. |

The point is to inspect **which path ran, what sources came back, and what execution evidence is exposed**. This is not a benchmark, a claim of feature parity, or proof that an attachment name identifies its underlying search engine. The combined route is a workflow, not a sixth search engine or a cloned harness session.

The original [Search, Wrap, Fetch article](Web-IQ-vs-Foundry-Web-Search-vs-Harness-Web.md), dated December 1, 2026, remains unchanged. Actual successes, earlier failures and verification limits are recorded separately in the [runtime validation report](docs/runtime-validation-report.md).

## Workbench Walkthrough

### 1. Choose a Scenario

Configuration and evidence share one screen. The request panel stays compact, while the evidence area expands for returned results. On smaller screens they stack vertically.

![Unified workbench with banking configuration and an empty evidence area](docs/images/workbench-overview.png)

*The workbench before execution. No result or source freshness is implied by a selected preset.*

The scenario controls the available routes so that the demo does not offer misleading combinations:

| Scenario | Available Routes | Try It To See |
| --- | --- | --- |
| Banking / FSI regulator watch | Standalone Web IQ | Retrieval restricted to the configured regulator sources. |
| IBM + Microsoft quarterly partner briefing | Foundry direct or toolbox Web search | Two attachment patterns for the same public briefing question. |
| Coding / migration source read | Native Harness Web | Reading a documentation URL you already know. |
| Search, then read primary sources | Search then fetch; direct or toolbox discovery | Finding documentation before choosing which original pages to read. |

These are curated demo pairings, not universal restrictions on the providers. Routes with a single valid choice are selected automatically. Unsupported or stale pairings cannot open or send consent.

### 2. Configure and Confirm the Request

Edit the public query, or supply the known URL for a native read. Expand **Web IQ sources** when changing source settings. The banking preset starts with `bis.org` and `eba.europa.eu`, Web enabled and News disabled; per-call site filters do not constrain News.

**Saved Scope** references a Scope that already exists in the Web IQ app's billing-account collection. It does not save one in this UI. Create and publish it in the [Web IQ Scopes portal](https://webiq.microsoft.ai/scopes), then enter its name here. The app requires `failOnMissingScope: true` and a returned `scopeApplied: true`; it never silently retries an unscoped search. See [Microsoft's Scope guide](https://learn.microsoft.com/en-us/web-iq/guides/create-scopes) for publication and propagation details.

Select **Run live**, **Run search stage** or **Read selected sources**, depending on the current stage. The dialog shows the exact request and outbound stage. Consent starts unchecked; opening or cancelling the dialog sends nothing. Checking consent and selecting **Confirm and run** submits one request. **Provider charges apply.** Use public inputs, not confidential or personal information.

![Unchecked confirmation dialog showing the exact request and outbound search stage](docs/images/request-consent.png)

*Exact-request confirmation in the running UI, captured without submitting a provider request.*

### 3. Inspect the Evidence

Returned records appear automatically beside the request. The first record fills the results area; later runs select the latest two for comparison. Each selector can revisit earlier records from the current browser session.

- **Results:** returned final text or attributed source entries. Standalone Web IQ displays source links and metadata rather than retaining raw grounding passages.
- **Citations:** returned source URLs, titles and available source dates.
- **Tool Events:** exposed tool names, completion states and available reported times, not inferred actions from assistant narration.
- **Request details:** the selected record's original request, stage, IDs, reported usage and metadata. Editing the current request never rewrites an earlier record.

Missing dates, engine identity, usage and native HTTP/redirect details stay **Unknown**. A citation date is not a new verification date, and a successful fetch alone does not establish citations. Browser records and source-selection receipts are in memory, not a persistent results database.

### 4. Discover, Select, Then Read

Use **Search, then read primary sources** to demonstrate the two-stage workflow:

1. Choose direct or toolbox discovery and confirm the search-only request.
2. Select one to five URLs from the returned source list. The app does not invent or automatically select candidates.
3. Select **Read selected sources** and confirm the separate fetch-only request.
4. Compare the search and fetch records side by side. A completed search is not labelled a completed reading workflow.

![Illustrative search and fetch records beside the compact request panel](docs/images/search-then-fetch.png)

*SYNTHETIC UI WALKTHROUGH: populated records in this image are browser-intercepted examples, not a new live provider run. Actual provider verification is documented in the runtime report.*

The reader is restricted to the reviewed `learn.microsoft.com`, `github.com` and `raw.githubusercontent.com` hosts. This is why the combined preset uses documentation discovery rather than regulator-page reading. Changing the scenario, query or search provider invalidates the previous selection and consent. Expired or consumed receipts require a new search; fetch never silently repeats discovery.

## Architecture

```mermaid
flowchart LR
		UI["React / Fluent UI workbench"] -->|"Same-origin request through Vite proxy"| API["Node.js thin demo API"]
		API -->|"web-iq"| WIQ["Web IQ Auto API"]
		API -->|"foundry-direct"| DIRECT["Foundry agent: direct web_search"]
		API -->|"foundry-toolbox"| TOOLBOX["Foundry agent: MCP search toolbox"]
		API -->|"harness-web"| READER["Microsoft Copilot managed harness: native Web"]
		API -->|"Decoded result, citations and exposed events"| UI
		SHARED["Shared Zod contracts and request plans"] -.-> UI
		SHARED -.-> API
```

The active app is **Node.js ESM, TypeScript, React and Fluent UI v9**. It has no Python application runtime or database.

| Component | Responsibility |
| --- | --- |
| [Workbench](services/comparison-workbench) | Scenario-dependent controls, exact-request confirmation, source selection and inline evidence comparison. |
| [Thin demo API](services/comparison-gateway/src/demoApi.ts) | Server-only credentials, configured identity and provider-metadata checks, dispatch, evidence normalization and request concurrency. The folder retains its historical gateway name. |
| [Shared contracts](services/shared) | Canonical request/response schemas, source-policy planning and stage validation. |
| [Provider transports](services/comparison-gateway/src) | Separate Web IQ, Foundry direct/toolbox and native harness integrations. No model-only or application-fetch substitute for the harness. |
| [Infrastructure](infra/README.md) | Reviewed infrastructure definitions and preparation history, not an automatic complete deployment. |

The active HTTP flow uses `POST /api/run` with the request and its exact stage consent. `GET /api/status` reports process/configuration availability, not a successful provider probe. There are no review/allowance IDs in the active browser flow. Historical review/finite-execution code is retained separately and is not the manual demo controller.

For **Search then fetch**, the API first returns an expiring source receipt bound to the query, provider and returned URLs. A later, separately consented request consumes that receipt before native reading. Search and fetch remain distinct records.

The harness remains the exact `microsoft_copilot_preview` Microsoft Copilot managed harness, not a GitHub Copilot harness or a plain model Responses replacement. Credentials, permissions, tool approvals, raw grounding/tool bodies and hidden reasoning are not transferred into the UI. Provider failures are not automatically retried or converted into successful evidence.

This is a loopback, trusted-user demonstration, **not production multi-user authentication, a hard spending cap, or independently certified redirect-hop enforcement**. Source filters do not grant access or create a compliance boundary. Applicable preview availability, provider terms and content-safety rules still apply.

## Setup

### Prerequisites

- Node.js 22.12 or newer in the tested Node 22 line; validation used Node.js 22.22.1 and npm 9.2.0.
- Git and npm. The tested Windows workflow runs the commands below inside Ubuntu WSL, from the repository root.
- No cloud account is needed to explore the UI. Live calls additionally require the reviewed provider resources, identity and private configuration described below.

```sh
git clone https://github.com/olivierb123/web-iq-vs-foundry-web-search-vs-harness-web.git
cd web-iq-vs-foundry-web-search-vs-harness-web
npm ci
npm run build
```

### Explore the UI Without Provider Calls

```sh
npm --prefix services/comparison-workbench run preview -- --host 127.0.0.1 --port 34417 --strictPort
```

Open **http://127.0.0.1:34417/**. Scenario selection, request editing and consent inspection work without an API server. There are no fabricated provider results. Confirming a run cannot succeed without a configured backend.

For source-watching frontend development, use `npm run dev` after the initial build and open Vite's printed URL. The active application is under [services](services); the root-level JavaScript UI/server files are historical prototypes, not this workbench.

### Run the Configured Live Demo

**A fresh clone is not a provisioned live environment.** The backend deliberately validates pinned account/project/model/agent metadata and the approved caller identity in [operatorConfig.ts](services/comparison-gateway/src/operatorConfig.ts). An API key or a changed JSON file alone cannot point it at another tenant. Adapting the demo to another deployment requires a separately reviewed update to those pins, infrastructure and configuration; do not remove checks to make it run.

For the already reviewed environment, an authorized operator needs:

1. The signed-in Azure CLI identity matching the configured tenant, subscription and caller, with the required resource access.
2. The pinned model, direct-search agent, toolbox/connection and Microsoft Copilot native reader, including the reviewed content-safety and three-host egress policy.
3. A Web IQ resource/app binding, accepted applicable terms, and a runtime key supplied privately for standalone Web IQ.
4. An ignored JSON operator configuration inside `services/comparison-gateway/operator/`. Set `manualTestingEnabled` and `operatorExecutionEnabled` explicitly to `true` for the reviewed manual demo. The [configuration contract](services/comparison-gateway/src/operatorConfig.ts) is authoritative; legacy preparation examples are not a ready-made live configuration.

The operator configuration and `services/comparison-gateway/operator/webiq-credentials.json` are intentionally not distributed. The latter contains the `apiKey` property and must be a private regular file with mode `0600`. Never put keys in frontend environment variables, README examples, chat or source control. Saved Scopes are optional and must be created separately in Web IQ, not invented as example names.

Once the authorized operator has prepared `operator/demo.json`, start the API in **terminal 1**:

```sh
node services/comparison-gateway/dist/cli.js \
	--port 46137 \
	--config services/comparison-gateway/operator/demo.json \
	--operator-stdin
```

Replace `demo.json` with the actual reviewed configuration filename. Do not create a second server over an existing session. Starting without configuration leaves execution disabled; setting an environment variable does not enable it.

Start the frontend in **terminal 2**, pointing its server-side proxy at the API:

```sh
COMPARISON_GATEWAY_URL=http://127.0.0.1:46137 \
	npm --prefix services/comparison-workbench run preview -- \
	--host 127.0.0.1 --port 34417 --strictPort
```

Open **http://127.0.0.1:34417/**. A read-only connectivity check is:

```sh
curl --fail http://127.0.0.1:34417/api/status
```

A `ready: true` response confirms configured API availability, not live inference success. Manual runs have no request-count cap and incur provider charges. Assistant-driven paid checks require separate finite approval. The API's private operator stdin accepts `{"command":"stop"}` for an emergency pause.

### Keep It Running and Troubleshoot

- **Keep both terminals running.** Closing them or their VS Code session stops the app; no operating-system background service is installed. Restart the same two commands to restore it.
- **Port occupied:** do not stop another demo. Choose free ports and set `COMPARISON_GATEWAY_URL` to the API's actual HTTP `127.0.0.1` origin.
- **Page loads, but runs fail:** check the API terminal and the proxied `/api/status`, then inspect the displayed error. A connectivity status is not proof of provider access, valid Scope propagation or an unrestricted prompt.
- **Saved Scope rejected:** verify the published name belongs to the selected Web IQ billing-account collection. The app intentionally refuses an unscoped fallback.
- **Evidence disappeared:** results live in the browser tab; closing/reloading it clears them. API restarts invalidate in-memory source receipts. This demo does not restore native execution history.

### Verify Changes

```sh
npm test
npm run lint
npm run build
npm run test:infra
```

The default test suites use synthetic fixtures and do not authorize live inference. See the [runtime validation report](docs/runtime-validation-report.md) for measured outcomes, remaining limitations and the distinction between UI checks and actual provider execution.