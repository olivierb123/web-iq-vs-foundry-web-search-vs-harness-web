# Dedicated Foundry Preparation

Status: explicit moderation correction locally tested and ARM Provider validated; no deployment or inference. Conditional foundation-only creation approval is recorded, but what-if and creation have not occurred; agent/connection creation, role grants and inference remain excluded. Not a complete deploy-ready package. Names are proposed, not reserved. The [approval proposal](../.azure/live-deployment-proposal.md) controls this scope; earlier deferrals in the [project plan](../.azure/project-plan.md) are historical.

Current correction evidence: all 12 infra tests pass and exact compiled filter parity is enforced. The final literal Bicep source passed one fresh Provider validation at 2026-12-01T23:57:14.070Z, correlation 752811ef-52da-452e-bd4f-8a887de62835; the editor diagnostic is clear. The earlier JSON-load representation also passed its own validation, but is no longer the final source. Exact final hashes and private receipts are in the [runtime report](../docs/runtime-validation-report.md). No what-if, creation, role grant, inference or runtime restart was performed by the correction.

Historical scaffold-worker scope: only this directory was owned by that preparation. Root configuration, dependencies, lockfiles, application code, `.azure` and runtime reporting remained with the parent integrator. Existing previews/gateway on 32895, 34417 and 46137 were not contacted, restarted or reloaded by that worker. No sibling state, environment/credential files, login, PATH or global/editor configuration was read or changed. No provider calls, resource/token queries, DNS probes, deployment validation/what-if, inference, installation, role grants or Azure writes were performed in that earlier offline phase. Its follow-up inspected only the expressly permitted local azd connection help; no setup, project/environment or metadata command ran. Later parent-authorized Provider validation is separately recorded above.

## Files

| File | Purpose |
| --- | --- |
| [main.bicep](main.bicep) | Subscription entry point: one new resource group and one local module |
| [foundry.bicep](foundry.bicep) | Account, project, model and RAI policy only; not a separate deployment entry point |
| [prepared.bicepparam](prepared.bicepparam) | Exact proposed values, with names/region/capacity constrained in the entry point |
| [content-filters.json](content-filters.json) | Eleven-entry authoring reference; compiler tests require exact parity with the explicit Bicep entries |
| [author.mjs](author.mjs) | Default `--plan` prints intended definitions only; `--apply` always refuses with exit 2 |
| [toolbox-connection.json](toolbox-connection.json) | Review-blocked ARM request-body draft; no credentials; not a compiled resource or part of compiled Bicep |
| [contracts.test.mjs](contracts.test.mjs) | Explicit infra-only Node tests, including local compiler and SDK serialization checks |

## Exact Target

Subscription `b7fdcea6-b30a-43fc-b3a1-7f2e30b31e7e`, tenant `f81ccca0-e708-41b0-9ad9-577672515a1a`, region `westus3`.

| Resource type | Proposed name / settings |
| --- | --- |
| `Microsoft.Resources/resourceGroups` | `rg-web-grounding-workbench-20261201` |
| `Microsoft.CognitiveServices/accounts` | `cog-webgrounding-20261201`; AIServices/S0; SystemAssigned; project management enabled; local-key authentication disabled |
| `Microsoft.CognitiveServices/accounts/projects` | `web-grounding-workbench`; its own SystemAssigned identity, distinct from the account identity |
| `Microsoft.CognitiveServices/accounts/deployments` | `wgw-gpt-5-mini`; OpenAI `gpt-5-mini` `2025-08-07`; GlobalStandard 100; `NoAutoUpgrade` |
| `Microsoft.CognitiveServices/accounts/raiPolicies` | `wgw-public-docs`; API `2026-05-15-preview`; Blocking; base `Microsoft.DefaultV2` |

The compiled resource count is five, plus one ARM nested-deployment wrapper. Account/project/model use API `2025-06-01`. No existing-resource imports, role assignments, source connections, customer capability host, hosting, VM, Storage, Search, Fabric, Cosmos, ACR, telemetry, Key Vault, app registration or Web IQ resource/provider registration is included. Stop for a revised proposal if service prerequisites differ.

The entry point fails with an invalid empty resource-group name outside the exact subscription/tenant; it never falls back to another target. This is not a collision-checking deployer: ARM templates can update resources if names already exist. A separately approved availability/inventory review must reject every name collision before deployment. Never reuse, rename automatically, or run the module independently.

The original template named `Microsoft.DefaultV2` but omitted `contentFilters`; ARM Provider validation rejected that omission. The user authorized correcting it. The policy now declares eleven explicit Bicep entries; compiler tests require exact equality with `content-filters.json`, which the inert authoring plan imports. The initial JSON-load representation passed Azure validation but exposed a Windows-editor diagnostic, so the final representation uses literal entries without changing their values. It retains `basePolicyName: Microsoft.DefaultV2` and Blocking mode, with all four core categories at Medium on both Prompt and Completion, Jailbreak on Prompt, and Protected Material Text/Code on Completion. Every entry is enabled and blocking; binary detectors have no invented severity threshold. Explicit blocking for protected code is conservative and is not a claim that every service/UI default action is identical. No default-on detector is omitted or changed to annotate-only.

This correction uses the official [DefaultV2 settings](https://learn.microsoft.com/azure/foundry/guardrails/default-safety-policies), [filter configurability and default-on controls](https://learn.microsoft.com/azure/foundry-classic/openai/how-to/content-filters), [ARM filter names and binary sources](https://learn.microsoft.com/rest/api/aiservices/accountmanagement/rai-content-filters/list?view=rest-aiservices-accountmanagement-2024-10-01), and [the exact preview policy schema](https://learn.microsoft.com/azure/templates/microsoft.cognitiveservices/2026-05-15-preview/accounts/raipolicies), checked on 2026-12-01. It is not a runtime safety-effectiveness certification or proof of service acceptance. No inference was used to test filters.

The model references the same-account RAI policy. Its egress is unchanged: exactly Enforced / default Deny, with three `Fqdn` Allow rules: `learn.microsoft.com`, `github.com`, `raw.githubusercontent.com`. There is no wildcard, Audit mode or Allow default. Inbound account access remains public with Entra authentication for the approved local-client architecture; the egress policy is not private inbound networking.

Source authority is the [Microsoft Copilot harness reference supplied in the approval](https://learn.microsoft.com/azure/foundry/agents/how-to/use-tools-skills-copilot-harness), not a newly fetched document or cloud readback. The installed offline Bicep schema recognizes these preview egress fields without diagnostics. A successful compile does not prove service acceptance, inherited filter equality, redirect enforcement, region eligibility or runtime behavior. Review those actual returned settings after separately approved deployment; never remove a setting to make a later service check pass.

Outputs contain resource IDs, proposed account/project endpoint addresses, the model name/version, RAI ID/name and the two resource principal IDs. They contain no keys. Resource principal IDs are not agent instance principal IDs and do not authorize a role grant. Endpoint strings are constructed, not service-readback evidence.

Capacity 100 corresponds to the proposal's observed 100,000 TPM / 100 RPM catalog units, not PTUs or a spending ceiling. Previously observed 1,800 available units are neither a reservation nor a current availability check. Model/search/harness charges and finite live testing remain separate reviews. No smoke prompt, search, fetch, benchmark or retry is authorized here.

## Offline Checks

Run from the target WSL root, without a server or parent workspace build:

```bash
MSYS_NO_PATHCONV=1 wsl.exe -d Ubuntu --cd /home/olivi/web-iq-vs-foundry-web-search-vs-harness-web --exec node infra/author.mjs --plan
MSYS_NO_PATHCONV=1 wsl.exe -d Ubuntu --cd /home/olivi/web-iq-vs-foundry-web-search-vs-harness-web --exec node --test infra/contracts.test.mjs
MSYS_NO_PATHCONV=1 wsl.exe -d Ubuntu --cd /home/olivi/web-iq-vs-foundry-web-search-vs-harness-web --exec node node_modules/eslint/bin/eslint.js infra/author.mjs infra/contracts.test.mjs
```

Observed on 2026-12-01: Node 22.22.1, existing Azure CLI 2.79 launcher, Bicep 0.49.2. Follow-up verification: all 12 infra tests passed and infra-only ESLint passed. Both `az bicep build --stdout` and `az bicep build-params --stdout` succeeded with no diagnostics for the unchanged templates. Tests run those commands through WSL Node `spawnSync`, supplying the UNC input path for the existing Windows CLI. Compiler telemetry/version checks are disabled only in that child environment; no persistent configuration is changed. JSON output is parsed in memory, never saved as generated ARM/provider state. No `az deployment` command is executed.

The tests cover the exact emitted resource set, two managed identities, pinned model/version/capacity, inherited safety, exact egress hosts, empty-environment default plan, refused apply/overrides, all three exact agent tool definitions, plain toolbox `web_search`, version query, audience, proposed-not-granted approval intent, the inert after-approval CLI reference and installed-SDK JSON serialization without client construction or invocation. The first SDK comparison detected in-memory `undefined` optional properties; comparison uses the actual JSON payload representation, not a service-acceptance claim.

The parent's root Vitest configuration does not include these tests. Parent must use the explicit command above and separately run its own integration gates. This invocation did not run parent builds/tests or edit the parent's runtime validation report. It establishes no deployed-resource, authorization, routing, native tool, multi-user or paid-inference success.

## Definition Plan

The safe plan imports only Node's URL helper and the adjacent static content-filter JSON. It copies that data into each returned plan, reads no credentials or provider settings, creates no clients, makes no calls, and writes nothing. It prints:

- `wgw-direct-search`: ordinary prompt agent, only direct `web_search`.
- `wgw-web-search`: toolbox tools exactly `[{ type: 'web_search' }]`. The pin is the toolbox container/version endpoint, not invented per-tool configuration fields.
- `wgw-web-search-toolbox`: new same-project connection, delegatedUser intent, audience `https://ai.azure.com`, versioned endpoint ending `/toolboxes/wgw-web-search/versions/1/mcp?api-version=v1`.
- `wgw-toolbox-search`: ordinary prompt agent with only that MCP connection, `server_label: 'toolbox'`, `project_connection_id: 'wgw-web-search-toolbox'`, `allowed_tools: ['web_search']`, and proposed `require_approval: 'never'`. The connection name in the MCP definition is distinct from its full ARM resource ID in connection metadata.
- `wgw-harness-reader`: new prompt agent with exact `microsoft_copilot_preview`, one `microsoft_copilot_toolset_preview`, `default_config.enabled: false`, and only `web` enabled. Full ARM RAI ID is set in `rai_config.rai_policy_name`; creation options carry `foundryFeatures: 'MicrosoftCopilot=V1Preview'`. No shell, files, subagents, skills, code interpreter, extra search tool or model-only Responses substitute.

The [official web-search documentation supplied for this repair](https://learn.microsoft.com/azure/foundry/agents/how-to/tools/web-search) documents the plain toolbox tool, versioned MCP URL, ordinary-prompt search-only MCP approval setting and delegated-user azd connection path. It was not fetched during this offline follow-up.

**Proposed approval behavior, requiring explicit review at the separate deployment gate:** search-only `require_approval: 'never'` avoids MCP approval exchanges that the gateway does not implement. It does not grant actual tool approval, authorize deployment/inference, bypass application query consent or approve another tool. `toolboxApprovalIntent` explicitly records proposed status, required application query consent and `actualToolApprovalGranted: false`. No resources exist from this preparation and no active policy is being weakened. If the user does not approve this exact future behavior, stop; do not silently substitute another approval mode or claim the route is operational.

Version `1` is an explicit proposed first-version pin, never a service result. No `latest` endpoint/default toolbox version is used. Stop if a new service-created version is not exactly `1`; do not increment the pin automatically. Actual creation metadata is empty/null in the plan rather than invented. Harness type is immutable; only new agents are proposed, never sibling conversion/redeployment.

## Backend Alignment (Read Only)

The inspected [endpoint builder](../services/comparison-gateway/src/operatorConfig.ts#L95) already includes exactly `?api-version=v1`. The [MCP readback schema](../services/comparison-gateway/src/foundryReview.ts#L41) already requires `require_approval: 'never'`, not `always`. No parent repair is needed for either condition.

The [operator schema](../services/comparison-gateway/src/operatorConfig.ts#L45) requires server label `toolbox`; [readback comparisons](../services/comparison-gateway/src/foundryReview.ts#L156) require that label and the connection name, not the full ARM ID, in the MCP tool. The infra draft now aligns with those comparisons. Parent must use the reviewed `web_search` tool name when configuring the gateway. No remaining mismatch was found in these inspected definition checks; no backend file or operator configuration was edited or executed.

## SDK Limitation And Auth Status

Installed `@azure/ai-projects` 2.11.0 declarations and serializers support these definitions and agent/toolbox version authoring. Its `connections` interface exposes only read/list/get operations, not connection creation. The installed `@azure/identity` 4.14.1 declares tenant/subscription-bound `AzureCliCredential`; neither credential nor client is instantiated here.

A temporary offline compile of the intended `RemoteTool` / `UserEntraToken` ARM connection retained the required audience but returned this diagnostic at `(7,15)`:

```text
Warning BCP036: The property "authType" expected a value of type "'AAD' | 'AccessKey' | 'AccountKey' | 'ApiKey' | 'CustomKeys' | 'ManagedIdentity' | 'None' | 'OAuth2' | 'PAT' | 'SAS' | 'ServicePrincipal' | 'UsernamePassword'" but the provided value is of type "'UserEntraToken'". If this is a resource type definition inaccuracy, report it using https://aka.ms/bicep-type-issues.
```

BCP036 is a local type-schema mismatch, not proof that the service does not support `UserEntraToken`. The official web-search documentation specifies `azd ai connection create` with `--kind remote-tool --auth-type user-entra-token --audience https://ai.azure.com`. Actual service acceptance remains unverified. The disposable probe was removed; the JSON request body remains an explicitly review-blocked draft, not a compiled resource, and is not included in Bicep. No guessed ARM fields are executed. Do not change auth to AAD, managed identity or a key to silence a schema warning. Offline RAI compilation had no such warning; no egress setting was removed.

The installed SDK's missing connection-create method keeps `--apply` deliberately unsupported, not an approval toggle. It exits 2 even if deployment is later approved. No partial authoring is attempted, and there is no retry/fallback/overwrite path. A separately reviewed guarded author must be implemented or the exact manual commands reviewed again before creating data-plane resources.

## Later Creation Review

These are authoring API references for a later approved implementation, not commands run here or a complete safe apply script:

```js
const credential = new AzureCliCredential({
  tenantId: plan.target.tenantId,
  subscription: plan.target.subscriptionId,
});
const client = new AIProjectClient(plan.proposedProjectEndpoint, credential, {
  retryOptions: { maxRetries: 0 },
});
const createdToolbox = await client.toolboxes.createVersion(plan.toolbox.name, plan.toolbox.tools);
if (createdToolbox.version !== '1') throw new Error('STOP_VERSION_MISMATCH');
const createdAgent = await client.agents.create(specification.name, specification.definition, specification.options);
if (createdAgent.versions?.latest?.version !== '1') throw new Error('STOP_VERSION_MISMATCH');
```

`AIProjectClient`, `AzureCliCredential`, `plan` and the selected `specification` must be explicitly supplied by that later reviewed author; no current script executes this reference. Inventory/target checks must precede both creation calls. Each returned version and full definition must be verified before proceeding; a different or missing version stops further writes. The connection is created between toolbox readback and toolbox-agent creation, only after the manual step and its collision/retry guarantees receive separate review. No SDK Responses, conversation, search, fetch, MCP invocation or model smoke-test API belongs in an authoring script.

**AFTER DEPLOYMENT APPROVAL ONLY:** the documented manual connection command for the exact proposed target is below. This is an inert reference, not a command executed by this preparation or by the contract tests. It still requires approved dedicated resource creation, toolbox version `1` readback, exact tenant/subscription/caller verification and empty same-project connection inventory:

```bash
AZURE_DEV_USER_AGENT=microsoft_foundry_skill /home/olivi/.local/bin/azd-linux-amd64 ai connection create wgw-web-search-toolbox \
  --project-endpoint https://cog-webgrounding-20261201.services.ai.azure.com/api/projects/web-grounding-workbench \
  --kind remote-tool \
  --target 'https://cog-webgrounding-20261201.services.ai.azure.com/api/projects/web-grounding-workbench/toolboxes/wgw-web-search/versions/1/mcp?api-version=v1' \
  --auth-type user-entra-token \
  --audience https://ai.azure.com \
  --no-prompt
```

The only azd execution in this follow-up was the existing `/home/olivi/.local/bin/azd-linux-amd64 ai connection create --help`, with inline `AZURE_DEV_USER_AGENT=microsoft_foundry_skill` and telemetry disabled. Local help confirmed the explicit `--project-endpoint`, `--kind`, `--target`, `--auth-type`, `--audience` and `--no-prompt` flags. No update, project/env/metadata command, connection creation or real configuration write ran.

Help identifies `--force` as replacement/upsert; never add it. Help does not establish atomic create-only behavior, zero-retry transport, actual connection readback or service acceptance. A later author must establish those guarantees or stop before creation. Do not treat a list-then-write race as sufficient, silently choose a different API/auth type or execute the draft ARM JSON. The CLI step does not grant the toolbox agent any role.

Required gates, all still pending:

1. Separate deployment approval and exact resource/cost diff. Verify the caller's tenant/subscription without changing login/context; check new-name availability, region/model eligibility and quota, then stop for any mismatch or added prerequisite.
2. Before any data-plane mutation, validate the exact endpoint host and `/api/projects/web-grounding-workbench` path, all subscription/RG/account/project/policy IDs, and empty same-project agent/toolbox/connection inventories. Project endpoint: no credentials/query/fragment. Toolbox endpoint: no credentials/fragment and exactly the required `?api-version=v1` query on `/toolboxes/wgw-web-search/versions/1/mcp`. Unknown/pre-existing definitions or collisions block all writes. Never copy source-demo bindings.
3. Implement/review fail-closed create-only authoring with `retryOptions.maxRetries: 0`, no automatic fallback/overwrite, no credentials in output and no invocation APIs. After each creation, read back exact version `1`, complete definition, tool inventory and policy; stop on mismatch or failure without cleanup/retry mutations.
4. Emit only sanitized actual agent name/version and `instance_identity.principal_id`, plus actual toolbox name/version/endpoint and connection ID. SDK agent responses expose `versions.latest` as metadata, not permission to use a latest-version runtime alias. Missing principal IDs remain Unknown and block grants.
5. Review the actual toolbox-agent instance principal before any separately approved Foundry User (`53ca6127-db72-4b80-b1b0-d745d6d5456d`) assignment at only the new project scope. Do not grant the account/project identity instead, guess a GUID, or broaden roles. No RBAC resource or executable role command is provided.
6. Only after explicit deployment-gate review of the proposed search-only MCP approval setting, configuration, terms/retention, exact URL/redirect/egress and server-owned source-provenance review, request separate finite route-specific inference consent and application query consent. Current assistant inference allowance is ZERO. Leave the local application disabled/unconfigured until those gates and the parent's integration review are complete.

No `azure.yaml`, azd project/environment scaffolding, Azure Project VS Code helper, provider registration, Web IQ account/AppID/key/Scope, app registration or customer capability host is required or generated in this direct-CLI preparation scope. Standalone Web IQ eligibility/onboarding/terms remain a separate later phase. Do not restart a running preview or gateway to integrate these files without coordinating with the parent/user.