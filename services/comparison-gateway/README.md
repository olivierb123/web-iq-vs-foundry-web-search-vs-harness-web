# Local Comparison Gateway

## Active Thin Demo API

Current scenario reliability changes: ordinary pinned direct/toolbox search invocations send tool_choice required, as documented by Foundry; the Microsoft Copilot reader still receives only its supported agent-scoped fields. The decoder accepts a completed native web_search open_page action after public-URL checks, and each completed toolbox result must contain valid citations but may overlap earlier results. Content-filtered responses and answers without search/citation evidence remain rejected with distinct safe error codes. No content-safety or identity policy was weakened.

Fresh live results now cover all four presets and all five routes, including browser-driven combined search and selected-source fetch. Seven of the separately approved twelve calls were used; all final route checks returned HTTP 200. Current local gates pass 547 application tests, lint and all builds; infrastructure is unchanged from the prior 12-test pass. See [the runtime report](../../docs/runtime-validation-report.md) for the actual per-route IDs, citations, consumed budget and preserved initial parser failure. Older verification totals below are historical.

The educational workbench no longer uses the gateway review/allowance controller. With the existing private manual-testing configuration, the CLI selects [src/demoApi.ts](src/demoApi.ts): a thin provider API exposing GET /api/status and POST /api/run. The browser only needs POST /api/run after its local exact-request confirmation; there are no health/review/preparation calls, session references or allowance IDs. The historical gateway endpoints remain disabled on this active composition. Legacy finite-mode code is retained separately, not silently used by the demo.

The thin request contains only request and consent (confirmed true, exactRequest and one outbound stage). Missing/edited/stage-mismatched consent fails before credentials or provider work. Secrets stay server-side; submitted requests still validate the configured identity, actual provider metadata, selected native URLs and source policy. Combined discovery/fetch has a bounded, expiring, one-use source receipt with separately confirmed stages and checked fingerprints; it is not an allowance session. Provider errors affect only the submitted request, with no automatic retry. Explicit operator Stop remains effective.

The complete UI path was live-verified with Web IQ HTTP 200 and five returned citations after replacing the gateway. The user's two-check diagnostic approval is exhausted; no other route was live-invoked for this refactor. The earlier HTTP 400 was not reproduced and its original cause remains unknown. Fixed HTTP-400 errors now identify Web IQ without exposing its body or credentials. Local gates pass 537 application tests, lint and all builds; infrastructure remains unchanged from the prior 12-test pass. See [the runtime report](../../docs/runtime-validation-report.md).

The existing package/folder names are retained to avoid breaking repository commands. The old descriptions below are historical reference for the former gateway, not instructions for the active educational demo.

Node.js 22+, HTTP primitives, TypeScript NodeNext ESM, frozen compiled `@app/shared` contracts. Default startup remains provider-free, disabled and unconfigured. Historical preparation-only results below are distinct from the explicitly approved direct-demo validation described here.

## Current Full-Demo Implementation

All five adapters are implemented. The all-route operator config uses actual deployed direct/toolbox/reader version1 pins, delegated connection and scoped toolbox role, explicit nativeFetchMode managed-egress-demo and a separately attested Web IQ resource binding. Startup still performs no provider calls and restores no allowance.

Native fetch is the real Microsoft Copilot agent-scoped Responses path, never application page fetching. Public-DNS/HTTPS preflight, exact selected URLs, current pinned reader/policy, paired completed web_fetch outputs and final-summary extraction are required. Pagination stays on the same selected URL; raw tool content and reasoning are discarded. Redirect-chain and native HTTP-status details remain Unknown under the explicitly approved demo boundary. Combined receipts are consumed before dispatch and search/fetch need separate exact consent.

Actual direct and toolbox UI calls and both combined stages succeed. Native standalone's pagination decoder is corrected against its existing completed response; a third harness call was not made. Toolbox native document results use a structured Markdown parser only to extract returned citation links, never retain grounding passages. Current local validation covers 523 application tests and passing lint/build checks; infrastructure is unchanged from its prior 12-test pass. See ../../docs/runtime-validation-report.md for actual evidence and retained failures; paid provider behavior was not re-tested for the UI simplification.

Standalone Web IQ uses the real https://api.microsoft.ai/v3/auto API, not a Foundry fallback. The user corrected a duplicate paste in the ignored 0600 operator/webiq-credentials.json. One separately approved request then completed through the real UI: gateway POST /api/live/execute HTTP 200, record webiq_6b1038f793e14202a6a6881805157062, five returned Microsoft Learn citations and their original dates. Both earlier failures remain preserved. This verifies authentication for that request, not independent portal-profile ownership. Diagnostics expose status/schema paths only; missing metadata stays Unknown, named Scopes must report applied true and inline site filters with News fail locally. Evidence never retains grounding passages or a key.

The original completion ledger remains unchanged at nine checks, plus the separately approved single corrected-key Web IQ check: ten overall. Those consumed approvals and earlier failures remain historical evidence. A subsequent explicit approval enabled uncapped local manual testing; it does not authorize assistant-run paid checks or cloud changes. Preparation-only statements below are historical and do not supersede this checkpoint.

## Uncapped Manual Testing

The private operator configuration can explicitly set manualTestingEnabled true; it defaults false and cannot be enabled by an environment variable or an HTTP field. Manual service health is healthy while the local backend is available and not explicitly stopped; review expiry alone does not make the service degraded. The UI connects automatically and shows Ready plus Run, without manual review or allowance controls. Clicking Run performs read-only preparation, reusing current reviewed metadata or renewing it automatically, then opens the exact-request confirmation. That preparation cannot dispatch inference. Valid combined-stage reviews are reused so preparation does not invalidate returned source receipts.

Internal manual authority remains route/review-bound, identified by mode manual and remainingAttempts null, not a hidden large counter. Its expiry is handled automatically on the next Run. Server metadata fingerprints, identity, source restrictions, exact consent and one-use receipts remain enforced. Startup makes no provider calls and restores no prior review/reference. A manual provider/normalization error fails only that explicit request, without retrying or globally disabling later requests. Finite-mode failure behavior and explicit operator Stop remain latched. The strictly local command below resumes an explicit stop only when manual mode was configured; automatic preparation handles validation on the next Run:

```json
{"command":"resume-manual"}
```

The existing stop command remains:

```json
{"command":"stop"}
```

Finite approval remains the default and can still be issued explicitly, including its original failure latch. There is no HTTP grant, configuration-write or manual-mode enable endpoint. The gateway also owns credential isolation, delegated Azure authentication, provider routing and evidence normalization; it is not just the request limiter. This trusted-local mode does not establish a human-only client or production/multi-user authorization. Assistant-driven paid calls still require separate finite approval. The server must remain running locally; no operating-system service or cloud deployment is installed by this mode.

## Historical Direct Demo

Ordinary agent wgw-direct-search version 1 and the explicit eleven-action BLOCKING correction are deployed. Direct-only configuration can omit agents.toolbox/reader, toolbox and harness entirely; omitted routes advertise no configured reference. Actual Azure metadata and the completed native direct response have been verified with the approved delegated CLI identity. Direct REST execution keeps the pinned agent reference and token checks; the managed-harness path is unchanged and remains blocked.

The third of three approved UI attempts completed at the provider but failed the old Azure metadata decoder. The decoder is corrected; that same response is recovered and displayed with two citations and one completed native search event. Recovery uses GETs only, verifies the registered response, pinned agent/version and original conversation question, and retains only the standard record in memory. No post-fix paid re-run or other-route verification is claimed. See ../../docs/runtime-validation-report.md for the chronology and limits.

Optional private completedResponse metadata contains the registered response ID, conversation ID and original canonical direct request. GET /api/executions/completed accepts no caller IDs, body or query string and creates no conversation, permission or inference authority. Execution is off at recovery activation and the original three attempts are exhausted. A later manual window needs separately recorded finite authority.

The shipped no-config composition remains unconfigured and disabled. A distinct explicitly configured real composition now prepares Foundry direct/toolbox search and server-owned source receipts. **Native Harness Web and combined fetch remain deliberately unavailable.** No synthetic output is substituted for a real result.

## Verification

Run only after the parent has synchronized dependency metadata and built shared contracts. From Windows Git Bash, every command explicitly selects the target WSL root:

```sh
MSYS_NO_PATHCONV=1 wsl.exe -d Ubuntu --cd /home/olivi/web-iq-vs-foundry-web-search-vs-harness-web --exec node node_modules/vitest/vitest.mjs run services/comparison-gateway/tests --reporter=dot
MSYS_NO_PATHCONV=1 wsl.exe -d Ubuntu --cd /home/olivi/web-iq-vs-foundry-web-search-vs-harness-web --exec node node_modules/eslint/bin/eslint.js services/comparison-gateway
MSYS_NO_PATHCONV=1 wsl.exe -d Ubuntu --cd /home/olivi/web-iq-vs-foundry-web-search-vs-harness-web --exec npm --prefix services/comparison-gateway run build
```

2026-12-01 preparation validation: **313 tests passed in four test files**; gateway-only build and lint passed. The parent must record these outcomes in its runtime validation report. All new provider tests use explicitly SYNTHETIC readbacks, fake delegated tokens and injected fetches. DNS tests use injected answers. HTTP/CLI tests use ephemeral loopback listeners closed after each test. No test establishes live engine, identity, authorization, terms, egress, redirect or routing correctness.

No packages were installed. This package now declares exact runtime dependencies `@azure/ai-projects: 2.11.0` and `@azure/identity: 4.14.1`, already present in the parent's installed tree. **Parent must synchronize its root lockfile's workspace dependency entry.** No new DNS/IP library is required; preflight uses Node `net.isIP` and `net.BlockList`.

## API

| Method | Path | No-config behavior |
| --- | --- | --- |
| GET | `/api/health` | 200, process metadata; five route states; `providersProbed: false` |
| GET | `/api/executions/completed` | Unavailable without registered/verified completed evidence; never a model call |
| POST | `/api/configuration/review` | 200, `unconfigured`, no review, no provider work |
| POST | `/api/live/execute` | 409 `LIVE_DISABLED` for an object JSON body |

The configured composition uses the same three routes. Health reveals opaque server-owned configuration/review/approval references, never endpoints or tokens. Health performs no probes, so `providersProbed` is always false, including after a prior explicit review. Reading a config does not review it or enable execution. Live readiness remains false until the explicit operator switch, current metadata review and private finite allowance are active; each execution separately requires exact consent.

There are **no HTTP grant, configuration-write, generic-source-fetch or login endpoints**. HTTP receives only the controller facade, not the operator object. Transport/schema failures precede disabled execution checks as in the original gateway.

Responses use `Cache-Control: no-store`, fixed typed errors with `details: null`, strict UTF-8 JSON, a 256 KiB inbound limit, no compression or permissive CORS. Provider/metadata JSON is bounded to 1 MiB; errors and redirect responses are rejected without reflecting their payloads. Outbound redirects are disabled on application-owned transports.

The socket peer and Host must be loopback. Host allows `127.0.0.1`, `localhost`, `[::1]` and bounded ports. Supplied Origin must match Host and effective port. Cross-site Fetch Metadata, duplicate authority headers and rebinding hosts are rejected. Origin-less local operator requests remain supported. A frontend proxy must preserve its own Host/Origin; it must not expose the gateway remotely. This is not authentication or production/multi-user certification.

## Exported Interfaces

- `createGatewayController()` is unchanged: always disabled and unconfigured, regardless of `LIVE_EXECUTION_ENABLED=true`.
- `createSyntheticTestController(options)` still requires `NODE_ENV=test`; its verification/readiness tags are fake-only and reader/combined dispatch stays blocked. The real factory does not accept those tags.
- `createRealGatewayController(metadata, options?)` returns separate `{ controller, operator }` facades. Metadata is strictly parsed/deeply frozen. Optional fake `fetch`, `credentialFactory` and clock are trusted in-process test dependencies, never HTTP/config fields.
- `createGatewayServer(controller?)` constructs a non-listening server. `startGateway({ port?, controller? })` explicitly starts only `127.0.0.1`, default port 8787; port 0 is ephemeral. Both default to the unchanged disabled controller.
- `runCli(args?)`, `parseCliPort(args)`, `parseCliOptions(args)`, `parseOperatorConfig(input)` and `loadOperatorConfig(path)` provide explicit local composition. Imports/builds do not start servers, review metadata or issue approvals.
- `handleOperatorCommand(input, operator)` handles strict local `approve`, `stop` and `resume-manual` commands. Finite grants use `operator.issueFiniteApproval(...)`; explicit manual configuration authorizes route-bound uncapped authority after review. `operator.stop()` revokes both kinds, reviews and receipts; `operator.resumeManualTesting()` cannot enable an unconfigured manual mode and is not exposed on the HTTP facade.

## Future Operator Configuration

No operator config was created. Only explicit `.json` files inside this package's ignored `operator/` directory can be loaded. Canonical-path checks reject sibling paths, symlink escapes, `.env`, URLs, oversized files and unknown fields. Neither default environment files nor sibling configuration are read.

Metadata template below is **intentionally invalid until each `UNSET` version is replaced with an actual positive immutable version from a separately authorized deployed readback**. Names are approved proposals, not evidence that resources exist. Keep `operatorExecutionEnabled` false until separately authorized; changing it alone grants nothing.

```json
{
	"schemaVersion": 1,
	"revision": "operator_revision_1",
	"operatorExecutionEnabled": false,
	"combinedSearchRoute": "foundry-direct",
	"subscriptionId": "b7fdcea6-b30a-43fc-b3a1-7f2e30b31e7e",
	"tenantId": "f81ccca0-e708-41b0-9ad9-577672515a1a",
	"callerObjectId": "ae08b288-5970-45e1-819c-1f49ae80724d",
	"region": "westus3",
	"accountResourceId": "/subscriptions/b7fdcea6-b30a-43fc-b3a1-7f2e30b31e7e/resourceGroups/rg-web-grounding-workbench-20261201/providers/Microsoft.CognitiveServices/accounts/cog-webgrounding-20261201",
	"projectResourceId": "/subscriptions/b7fdcea6-b30a-43fc-b3a1-7f2e30b31e7e/resourceGroups/rg-web-grounding-workbench-20261201/providers/Microsoft.CognitiveServices/accounts/cog-webgrounding-20261201/projects/web-grounding-workbench",
	"projectEndpoint": "https://cog-webgrounding-20261201.services.ai.azure.com/api/projects/web-grounding-workbench",
	"model": { "deployment": "wgw-gpt-5-mini", "name": "gpt-5-mini", "version": "2025-08-07", "format": "OpenAI", "sku": "GlobalStandard", "capacity": 100 },
	"agents": {
		"direct": { "name": "wgw-direct-search", "version": "UNSET" },
		"toolbox": { "name": "wgw-toolbox-search", "version": "UNSET" },
		"reader": { "name": "wgw-harness-reader", "version": "UNSET" }
	},
	"toolbox": { "name": "wgw-web-search", "version": "UNSET", "connectionName": "wgw-web-search-toolbox", "audience": "https://ai.azure.com", "authentication": "UserEntraToken", "serverLabel": "toolbox", "toolName": "web_search" },
	"harness": { "type": "microsoft_copilot_preview", "raiPolicyId": "/subscriptions/b7fdcea6-b30a-43fc-b3a1-7f2e30b31e7e/resourceGroups/rg-web-grounding-workbench-20261201/providers/Microsoft.CognitiveServices/accounts/cog-webgrounding-20261201/raiPolicies/wgw-public-docs" },
	"reviewTtlMs": 300000,
	"candidateTtlMs": 120000
}
```

`combinedSearchRoute` can be `foundry-direct` or `foundry-toolbox`, never standalone Web IQ. Toolbox tool name must match the actual reviewed native MCP name. TTLs are positive, at most fifteen minutes; candidate TTL cannot exceed review TTL. Secrets, tokens, arbitrary endpoints, booleans such as `reviewed: true`, mutable versions and unknown capabilities are rejected. A new process/config revision never restores old authority.

Future explicit startup, **not executed during preparation**:

```sh
MSYS_NO_PATHCONV=1 wsl.exe -d Ubuntu --cd /home/olivi/web-iq-vs-foundry-web-search-vs-harness-web --exec npm --prefix services/comparison-gateway start -- --port 0 --config services/comparison-gateway/operator/metadata.json --operator-stdin
```

Without `--config`, existing CLI behavior/output is unchanged. With config but without `--operator-stdin`, there is no CLI grant channel. There is no host/live enabling flag. `--operator-stdin` requires `--config`; it reads newline-delimited local JSON, not browser input. Closing stdin or the returned running gateway stops authority.

## Review And Finite Authority

After separately authorized provisioning/setup, an explicit `/api/configuration/review` request can use the current route's opaque health `configurationRef`. It lazily selects **only `AzureCliCredential`**, with the exact tenant/subscription. No `DefaultAzureCredential`, app-only fallback or key is used. Each token's delegated user, caller OID, tenant, audience, issuer and validity are checked; Azure validates the token when authenticated metadata calls succeed. This is not an independent local JWT-signature verifier.

Review uses raw bounded GET readbacks rather than SDK-deserialized capability fields: exact agent/version/model, toolbox/version/connection/audience, a preexisting project-scoped Foundry User assignment to the actual toolbox instance principal, and reader harness/toolset/full RAI ID. The model requires `NoAutoUpgrade`. Reader endpoint metadata must explicitly select 100% of traffic to the pinned active version with a single `FixedRatio` rule. Unknown fields or mismatches fail closed; this implementation never repairs or creates roles, connections, definitions, routing or policies.

Reader RAI checks require `Microsoft.DefaultV2`, Blocking moderation, and exactly eleven unique enabled/blocking filter slots: Hate/Sexual/Violence/Selfharm on both Prompt and Completion with Low or Medium thresholds; Jailbreak on Prompt; Protected Material Text/Code on Completion. Empty, incomplete, duplicate, disabled, annotate-only or weaker-threshold entries are rejected. An optional explicit action must be BLOCKING. The deployed configuration uses Medium for all eight core entries and blocking binary detectors, not a weaker or empty override.

The policy must also retain Enforced egress, default Deny, and exactly `learn.microsoft.com`, `github.com`, `raw.githubusercontent.com`. Only native Web can be enabled; no other tools, skills, filesystem, shell or subagents. Such readback establishes configuration only, not verified native runtime redirects/results. Native fetch remains blocked; this moderation correction does not unlock it.

After current review, a **separate future finite approval** can be issued via the private in-process operator object or explicitly enabled stdin. Stdin template is deliberately non-authorizing (`expiresAt: 0`):

```json
{"command":"approve","route":"foundry-direct","configurationReviewRef":"review_REPLACE_WITH_CURRENT_REVIEW","maxAttempts":1,"expiresAt":0}
```

Only after explicit finite user approval should an operator replace the reference and expiry (epoch milliseconds, future and no later than the review). Counts must be integers 1..1000. Reviewing never issues an approval. A current review plus valid finite command yields an opaque allowance reference; the browser can then send the frozen shared `LiveExecutionRequest` with exact request/review/allowance and `executionStages(request)`. There is no HTTP grant route. Local stop command:

```json
{"command":"stop"}
```

Attempts reserve synchronously before the first metadata/provider await. A global lock prevents concurrent execution/review/approval. Metadata is reread and fingerprint-checked before every invocation. Failure, partial output, unexpected tools, expired/replaced review or operator stop invalidates all authority and receipts. Fresh review and a separately issued finite approval are required to reopen. All SDK layers have retries disabled; there is no retry or fallback. One response can use multiple native search transactions: **attempt count is not a tool, token or dollar ceiling**.

## Evidence And Stages

Direct search requires completed native `web_search_call` evidence plus assistant URL annotations; narration alone fails. Toolbox search requires the pinned MCP server/name, completed actual result and citations from the documented MCP resource metadata, matched to assistant citations. Unknown output shapes/tools and unsafe citation URLs stop execution. Configured engine/model is not observed engine proof: `observedEngine` remains null. Only reported time/usage is retained, and missing values stay null.

Evidence stores final assistant summaries, returned attribution and exposed event identity/status only. It never stores raw Bing/Web IQ passages, tool outputs, arguments, provider payloads or hidden reasoning. This extraction boundary is not a guarantee against a model quoting source content; actual terms/retention clearance remains separate. No standalone Web IQ content is retrieved.

For `search-then-fetch`, stage one requires empty `selectedUrls`/`returnedUrls` and no `sourceSetRef`; it dispatches **search only**, with consent `['search']`. Both search and reader metadata are bound at combined review. Its record is `stage: 'search'`, not completion of the full workflow, and contains a server-issued `candidateSet` built only from actual safe returned citations. Store capacity is 100 receipts; each holds at most 100 citations, with query/settings/search-route/current-review and expiry bindings. Expired entries cannot authorize anything and are pruned on execution; stop/review clears the store.

Stage-two validation requires a current server receipt and unchanged base request, an explicit subset of at most **five** candidates, no forged browser `returnedUrls`, and consent only `['fetch']`. It then returns `GATEWAY_UNAVAILABLE` **before reservation, DNS or provider calls**. It does not repeat search or select sources automatically. One-time consumption and successful fetch replay/race guarantees are **not implemented or claimed** while reader dispatch is blocked.

Public DNS preflight is implemented independently with an injectable resolver: exact approved HTTPS hosts, no credentials/custom ports/token query parameters, no IP literals, and every address must be public. It conservatively rejects reserved/private/translated address ranges. Passing preflight does not certify managed redirect enforcement, and does not unlock the reader.

The installed SDK's harness path is fake-transport-tested using `getOpenAIClient({ azureConfig: { allowPreview: true, agentName } })`, followed by explicit new conversation and agent-scoped Responses. No forbidden harness request fields are added. Ordinary prompt agents use pinned `agent_reference.version`. The SDK overrides initial fetch options, so its supported `withOptions({ fetch, maxRetries: 0 })` is applied to install the fixed-route transport; no global fetch mutation is used.

## Deliberate Limitations

- Harness result/selected-URL pairing and complete managed redirect evidence could not be established from the installed SDK/public Learn contract. Reader approval/dispatch and combined fetch remain unavailable. There is no guessed native result schema, model-only harness replacement or application source-fetch fallback.
- Standalone Web IQ remains unconfigured pending eligibility/profile/terms. Direct Foundry search never impersonates that route.
- Readback validators intentionally accept a narrow known schema. Future service-added fields, different endpoint selectors or role-assignment pagination block review until reviewed explicitly. No actual deployed metadata has been tested.
- No real credentials, DNS, providers, inference, finite allowances, cloud resources, role grants, runtime activation, root builds or installs were used. Only ephemeral synthetic test listeners were opened and closed. Existing gateway 46137 and previews 32895/34417 and pages were not touched.
- No persistent approvals, conversations or execution store, automated conversation cleanup, multi-user authentication, full terms review, hard cost cap or live-readiness certification is supplied.

## Parent Integration

Parent owns root package/lock, frozen shared contracts, frontend, `.azure`, infrastructure and `docs/runtime-validation-report.md`. Synchronize lock metadata for the two pinned gateway SDK dependencies, record the gateway-only 313-test result and explicit blocked reader/stage-two limitations, then perform only separately authorized parent integration. Shared contracts were not changed. The new stage-one receipt is not a completed full workflow. No runtime process should be restarted or reloaded without separate coordination.

Changed files: `.gitignore`, `package.json`, this README; `src/cli.ts`, `src/executionGate.ts`, `src/index.ts`, `src/server.ts`; new `src/operatorConfig.ts`, `src/foundryReview.ts`, `src/foundryTransport.ts`, `src/foundryEvidence.ts`, `src/publicEgress.ts`, `src/realExecutionGate.ts`; existing `tests/executionGate.test.ts`, `tests/http.test.ts`; new `tests/realGateway.test.ts`, `tests/foundryProvider.test.ts`, `tests/syntheticFoundry.ts`. Build output is generated under this package's `dist/` only.