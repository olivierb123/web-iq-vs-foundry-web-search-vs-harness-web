# Search, Wrap, Fetch: Web IQ vs. Foundry Web Search vs. the Harness "Web" Tool

*By Olivier Bourgeot, Principal Partner Solution Architect, GSI PSA (Microsoft) · December 2026*

> **TL;DR**
>
> - **Web IQ** is the **engine**: Microsoft's search service built for AI agents. It returns ranked passages with citations and gives you controls such as Auto, Scopes, structured data sources and Zero Query Logging.
> - **Foundry Web search** is the **tool you attach to an agent**. Which engine it calls depends on how you attach it. **Attached directly**, it runs on Web IQ. **Added through a toolbox**, it still runs on **Grounding with Bing Search**.
> - The **harness "Web"** tool is a **fetcher**, not a search engine. It reads a URL you or the agent already have, from inside the Copilot harness sandbox, and your network egress rules control where it can go.
>
> Use search to *find* pages and fetch to *read* them. Pick the Foundry tool's attachment path deliberately, because it decides the engine, the terms that apply to your data and the features you get.

---

## Why this is confusing

Open a new prompt agent in Microsoft Foundry and you can find "web" in three places:

1. **Tools → Web search.** If you add it through a toolbox, a banner says it *"uses Grounding with Bing, which has additional costs and terms… Customer data will flow outside the Azure compliance boundary."*
2. **Harness tools → Web.** The description reads *"Fetch pages from the public web"* and it's **enabled by default**.
3. **Web IQ**, which Microsoft has described since Ignite 2026 as "the search engine for agents". It now powers Foundry's web search tool, but **not on every path**.

They all reach the public web, but they're built for different jobs and governed differently. The rest of this post walks through each one with code, so you can see where the differences come from.

---

## 1. Web IQ: the engine

Web IQ is a family of grounding APIs (Web, News, Images, Videos, Places, Weather, Browse, Auto and, in private preview, Commerce). It's built on the Bing index, but retrieval, ranking and passage selection were re-architected for agent workloads. Web IQ became generally available for all Azure customers at Ignite 2026.

### 1a. A plain web search that returns passages instead of whole pages

```bash
export WEBIQ_API_KEY="<your-key>"   # for production, use Microsoft Entra ID

curl -X POST "https://api.microsoft.ai/v3/search/web" \
  -H "x-apikey: $WEBIQ_API_KEY" \
  -H "content-type: application/json" \
  -d '{
        "query": "Azure SQL Managed Instance maintenance window changes",
        "maxResults": 10,
        "contentFormat": "passage",
        "maxLength": 3000
      }'
```

`contentFormat: "passage"` is the setting to notice. You get back the passages that answer the query, not the whole page. That saves tokens before the model has read anything.

### 1b. Auto and Auto Advanced: the research loop runs on the server

```bash
curl -X POST "https://api.microsoft.ai/v3/auto" \
  -H "x-apikey: $WEBIQ_API_KEY" \
  -H "content-type: application/json" \
  -d '{
        "query": "What changed in EU AI Act enforcement timelines this quarter and what does it mean for banks?",
        "mode": "advanced",
        "responseFilter": ["web", "news"],
        "maxCitations": 15,
        "maxResponseLength": 30000
      }'
```

- `mode: "lite"` (the default) does a single fast pass that fans out across sources.
- `mode: "advanced"` checks whether the evidence is good enough, rewrites the query to fill gaps and retrieves again before it answers.
- You get back **typed evidence objects** (text, image, video, weather, time zone), each with its own citations.

In both modes, the plan → search → assess → search-again loop your agent would otherwise run happens **inside Web IQ**, not in your orchestration.

### 1c. Scopes: decide which sources the agent may use

```bash
curl -X POST "https://api.microsoft.ai/v3/auto" \
  -H "x-apikey: $WEBIQ_API_KEY" \
  -H "content-type: application/json" \
  -d '{
        "query": "Fabric capacity throttling guidance",
        "scopeName": "MicrosoftOfficialDocs",
        "failOnMissingScope": true,
        "responseFilter": ["web", "news"]
      }'
```

- A **scope** is a named list of sources to include and exclude: up to 10,000 of each, defined as domains, path prefixes or exact URLs.
- It's applied **during retrieval**, so you don't filter results afterwards.
- If a source appears in both lists, the exclusion wins.
- `failOnMissingScope: true` makes the call fail rather than silently return unscoped results. Inspect `scopeApplied` in the response.

> **Nuance:** for Auto, scopes filter **Web and News only**. Other answer types, such as weather or images, can still include results outside the scope.

### 1d. Web IQ from Python

```python
import os
from webiq import WebIQClient
from webiq.types import ContentFormat

with WebIQClient(api_key=os.environ["WEBIQ_API_KEY"]) as client:
    results = client.web.search(
        "IBM Microsoft partnership announcements 2026",
        max_results=10,
        content_format=ContentFormat.passage,
        max_length=3000,
    )
    for r in results.webResults or []:
        print(r.title, r.url)
```

> The SDKs cover Web, News, Images, Videos and Browse. **Auto is REST-only** for now.

### What only Web IQ gives you

| Capability | Why it matters |
|---|---|
| **Auto / Auto Advanced** | Multi-source, multi-step retrieval in one call |
| **Structured data sources**: Weather, Places (207M+ businesses), Commerce (preview) | The agent reasons over structured data instead of scraped prose |
| **Scopes** | Source governance applied during retrieval, at no extra cost |
| **Premium Content** | Premium publishers, or your own licensed data, ranked alongside web results |
| **Health-aware ranking** | Favors credible health sources. Web IQ is not covered by Microsoft's BAA, so keep protected health information (PHI) out of queries. |
| **Zero Query Logging** | On request: query text is removed from service logs (billing and operational telemetry remain) |
| **MCP endpoint** | Use Web IQ from Foundry as a custom MCP tool, or from VS Code or GitHub Copilot CLI |

---

## 2. Foundry Web search: one tool, two engines

The same Foundry tool runs on two different engines, depending on how you attach it:

| How you attach it | Tool type | Engine | Separate Bing resource needed? |
|---|---|---|---|
| **Directly** to a prompt agent or a Responses API request | `WebSearchTool` / `{"type": "web_search"}` in the agent's `tools` | **Web IQ** | No |
| **Through a toolbox** (hosted agents, or prompt agents that use a toolbox) | `WebSearchToolboxTool` in a toolbox, exposed over MCP | **Grounding with Bing Search** | No (Microsoft-managed) |
| **Custom (domain-restricted) search** | `web_search` + `custom_search_configuration` | **Grounding with Bing Custom Search** | Yes (Bing Custom Search connection) |

### 2a. Direct attachment, which runs on Web IQ

```python
from azure.identity import DefaultAzureCredential
from azure.ai.projects import AIProjectClient
from azure.ai.projects.models import (
    PromptAgentDefinition, WebSearchTool, WebSearchApproximateLocation,
)

PROJECT_ENDPOINT = "https://<resource>.ai.azure.com/api/projects/<project>"

with AIProjectClient(endpoint=PROJECT_ENDPOINT,
                     credential=DefaultAzureCredential()) as project:
    agent = project.agents.create_version(
        agent_name="webiq-direct-agent",
        definition=PromptAgentDefinition(
            model="gpt-5-mini",
            instructions="Answer with current, cited information from the web.",
            tools=[
                WebSearchTool(                       # direct attachment = Web IQ
                    user_location=WebSearchApproximateLocation(
                        country="US", city="Seattle", region="Washington"),
                    search_context_size="medium",    # low | medium | high
                )
            ],
        ),
    )

    with project.get_openai_client(agent_name=agent.name) as openai:
        resp = openai.responses.create(
            input="What did Microsoft announce for Web IQ at Ignite 2026?",
            tool_choice="required",
        )
        print(resp.output_text)
        # Citations arrive as url_citation annotations on the output text
```

Things to notice:

- **The only tuning settings are `user_location` and `search_context_size`.** Web IQ's own controls (Scopes, Auto Advanced, `responseFilter`, structured sources) are **not exposed** through the Foundry tool today. If you need them, call Web IQ directly (section 1) or add it as an MCP tool (section 4).
- **No extra roles** are needed beyond normal Foundry project access, and there's no Bing resource to provision.

### 2b. Toolbox attachment, which runs on Grounding with Bing

This is the path behind the banner in the portal.

```python
import asyncio
from agent_framework import Agent
from agent_framework.foundry import FoundryChatClient, FoundryToolbox
from azure.identity import AzureCliCredential
from azure.ai.projects import AIProjectClient
from azure.ai.projects.models import WebSearchToolboxTool

PROJECT_ENDPOINT = "https://<account>.services.ai.azure.com/api/projects/<project>"

async def main():
    cred = AzureCliCredential()
    project = AIProjectClient(endpoint=PROJECT_ENDPOINT, credential=cred)

    # Same capability, different class: this one goes into a TOOLBOX
    toolbox = project.toolboxes.create_version(
        name="web-search-toolbox",
        description="Shared web search for all agents",
        tools=[WebSearchToolboxTool()],              # toolbox = Grounding with Bing
    )

    mcp_url = (f"{PROJECT_ENDPOINT}/toolboxes/{toolbox.name}"
               f"/versions/{toolbox.version}/mcp?api-version=v1")

    agent = Agent(
        client=FoundryChatClient(credential=cred),
        instructions="Use web search for current information.",
        tools=[FoundryToolbox(cred, url=mcp_url)],   # agent sees an MCP server
    )
    result = await agent.run("Latest Microsoft Foundry updates?")
    print(result.text)

asyncio.run(main())
```

Side by side, the only change is **where the tool lives**:

```diff
- tools=[WebSearchTool(...)]                       # in the agent definition → Web IQ
+ toolbox = project.toolboxes.create_version(
+     tools=[WebSearchToolboxTool(...)])           # in a toolbox → Grounding with Bing
+ tools=[MCPTool(server_url=<toolbox MCP URL>)]    # agent consumes it over MCP
```

The same applies when you declare it in `azure.yaml` with azd:

```yaml
services:
  # Option A: attached directly to the agent → Web IQ
  research-agent:
    host: azure.ai.agent
    tools:
      - type: web_search

  # Option B: declared in a toolbox → Grounding with Bing
  shared-toolbox:
    host: azure.ai.toolbox
    tools:
      - type: web_search
  other-agent:
    host: azure.ai.agent
    uses: [shared-toolbox]
    toolboxes: [shared-toolbox]
```

The YAML is **identical** (`type: web_search`), but the engines, terms and data-handling commitments differ.

### Why the toolbox path matters

| | Direct (Web IQ) | Toolbox (Grounding with Bing) |
|---|---|---|
| Reuse across agents and runtimes | Defined in each agent | ✅ Define once, versioned, shared over MCP |
| Central credentials and policy | Per agent | ✅ Centralized |
| Image search | ✅ | Not documented for this path |
| Deep research (`o3-deep-research`) | ✅ Required | ❌ Not supported |
| Terms | Web IQ terms of use; data may leave the Azure compliance boundary | Grounding with Bing terms: a First-Party Consumption Service. The DPA doesn't apply, data flows outside the compliance and Geo boundary, and GCC commitments are waived |

For regulated industries (FSI, public sector, sovereign cloud conversations), the terms row is usually the one that decides it.

### 2c. Image search (direct path only)

```python
from azure.ai.projects.models import PromptAgentDefinition, WebSearchTool

agent = project.agents.create_version(
    agent_name="image-search-agent",
    definition=PromptAgentDefinition(
        model="<deployment>",
        instructions="Find images and supporting text.",
        tools=[WebSearchTool({
            "type": "web_search",
            "search_content_types": ["image", "text"],
            "image_settings": {"max_results": 3, "caption": True},
        })],
    ),
)

resp = openai_client.responses.create(
    input="Find images of the Golden Gate Bridge.",
    extra_body={
        "agent_reference": {"type": "agent_reference",
                            "name": agent.name, "version": agent.version},
        "include": ["web_search_call.results"],     # image results live here
    },
)
```

Read the image URLs from `web_search_call.results`, not from the assistant's text.

### 2d. Deep research must use the direct tool

```python
from azure.ai.projects.models import PromptAgentDefinition, WebSearchPreviewTool

agent = project.agents.create_version(
    agent_name="deep-research",
    definition=PromptAgentDefinition(
        model="o3-deep-research",
        instructions="Research thoroughly and cite sources.",
        tools=[WebSearchPreviewTool()],   # do NOT route through a toolbox
    ),
)
```

### 2e. Admin control: one switch for the whole subscription

```bash
# Turn off the web search tool for every Foundry account in the subscription
az feature register \
  --name OpenAI.BlockedTools.web_search \
  --namespace Microsoft.CognitiveServices \
  --subscription "<subscription-id>"
```

Foundry's control here is coarse: the tool is either available or not. Web IQ's Scopes control *which sources* the agent grounds on, which is a different kind of control.

---

## 3. The harness "Web" tool: a fetcher, not a search engine

The **Microsoft Copilot harness** (preview) is an optional managed runtime for prompt agents. It gives each conversation a workspace and an isolated sandbox, plus five built-in tools: **File system read, File system write, Shell, Web and Subagents**, all **enabled by default**.

The **Web** harness tool **fetches content from a URL**. It doesn't rank, choose passages or cite anything. It gets a page into the agent's context or workspace so the agent can read it, parse it, or save it and process it with other tools.

### 3a. Create a harness agent

```python
from azure.ai.projects import AIProjectClient
from azure.ai.projects.models import MicrosoftCopilotHarness, PromptAgentDefinition
from azure.identity import DefaultAzureCredential

project = AIProjectClient(endpoint=PROJECT_ENDPOINT,
                          credential=DefaultAzureCredential(),
                          allow_preview=True)

agent = project.agents.create_version(
    agent_name="harness-reader",
    definition=PromptAgentDefinition(
        model="<reasoning-and-tool-calling-model>",
        instructions="Read the URLs you are given and summarize them.",
        harness=MicrosoftCopilotHarness(),   # chosen at creation; can't switch later (preview)
    ),
)

# Harness agents need an explicit conversation and the AGENT endpoint
openai = project.get_openai_client(agent_name=agent.name)
conv = openai.conversations.create()
resp = openai.responses.create(
    conversation=conv.id,
    input="Fetch https://learn.microsoft.com/azure/foundry/ and list the top-level sections.",
)
print(resp.output_text)
```

### 3b. Least privilege: allow only reading files and fetching pages

```yaml
services:
  harness-reader:
    host: azure.ai.agent
    kind: prompt
    harness:
      type: microsoft_copilot_preview
    tools:
      - type: microsoft_copilot_toolset_preview
        defaultConfig:
          enabled: false          # turn everything off...
        configs:
          - name: filesystem_read
            enabled: true         # ...then allow-list what you need
          - name: web
            enabled: true
```

> ⚠️ **Turning off Web isn't a security boundary if Shell is still on.** Shell commands (for example, `curl`) can reach any host the environment allows. To truly cut web access, turn off **both** `web` and `shell`, and apply network egress rules.

### 3c. Network egress rules: harness traffic only

Network egress controls (preview) apply to **direct outbound traffic from the harness sandbox**, which includes Shell and the harness Web tool. They **don't** apply to declared Foundry tools such as Web search, which run behind their own service boundaries.

```bash
TOKEN=$(az account get-access-token --resource https://management.azure.com \
        --query accessToken -o tsv)

curl -X PUT \
 "https://management.azure.com/subscriptions/<sub>/resourceGroups/<rg>/providers/Microsoft.CognitiveServices/accounts/<account>/raiPolicies/harness-egress?api-version=2026-05-15-preview" \
 -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
 -d '{
   "properties": {
     "mode": "Blocking",
     "basePolicyName": "Microsoft.DefaultV2",
     "contentFilters": [],
     "egressPolicy": {
       "mode": "Enforced",
       "defaultAction": "Deny",
       "rules": [
         { "name": "allow-ms-learn", "ruleType": "Fqdn",
           "match": { "host": "*.learn.microsoft.com" },
           "action": { "actionType": "Allow" } }
       ]
     }
   }
 }'
```

Attach the policy to the agent:

```yaml
    policies:
      - type: rai_policy
        raiPolicyName: ${RAI_POLICY_ID}   # full ARM resource ID
```

Start in **Audit** mode to see which hosts the agent actually needs, then switch to **Enforce**. Denied requests return HTTP 403 inside the sandbox. A running sandbox doesn't reload policy changes, so start a new conversation to test.

The result is an odd split:

- **Harness Web** obeys your egress rules, but you can't scope it to a list of sources.
- **Foundry Web search** ignores your egress rules, but its Web IQ engine can be scoped to sources when you call Web IQ directly.

---

## 4. Using them together

These tools work best combined. Harness agents can attach Foundry Web search directly, which runs on Web IQ, next to the built-in Web fetcher:

```yaml
services:
  research-agent:
    host: azure.ai.agent
    kind: prompt
    harness:
      type: microsoft_copilot_preview
    tools:
      - type: web_search                       # FIND: Web IQ, ranked + cited
      - type: microsoft_copilot_toolset_preview
        defaultConfig: { enabled: false }
        configs:
          - { name: web, enabled: true }       # READ: fetch the full page
          - { name: filesystem_read, enabled: true }
          - { name: filesystem_write, enabled: true }
```

A typical run looks like this:

1. **Web search** returns ranked, cited passages and candidate URLs.
2. **Harness Web** fetches the one or two pages that need a full read, for example a pricing table or a changelog.
3. **File system write** stores the extracted data in the workspace for the next step.

### Need Web IQ's advanced features inside Foundry? Add it as an MCP tool

When you need Scopes, Auto Advanced or Zero Query Logging, connect Web IQ to the agent as a custom MCP tool. This skips the Foundry wrapper:

```python
from azure.ai.projects.models import MCPTool, PromptAgentDefinition

agent = project.agents.create_version(
    agent_name="scoped-research-agent",
    definition=PromptAgentDefinition(
        model="gpt-5-mini",
        instructions="Ground only on approved sources.",
        tools=[MCPTool(
            server_label="webiq",
            server_url="<Web IQ MCP endpoint from the Web IQ docs>",
            project_connection_id="<connection holding Web IQ credentials>",
            require_approval="never",
        )],
    ),
)
```

> Get the MCP endpoint and authentication details from the Web IQ documentation. The values above are placeholders.

---

## 5. Comparison at a glance

| Dimension | **Web IQ** (engine) | **Foundry Web search** (tool) | **Harness Web** (tool) |
|---|---|---|---|
| Job | Find, rank and extract evidence | Give an agent web grounding | Fetch a known URL |
| Input | Natural-language query | Model-generated query | URL |
| Output | Typed evidence + citations | Answer with `url_citation` annotations | Page content in context or workspace |
| Engine | Web IQ (Bing index, re-architected) | Web IQ (direct) / Grounding with Bing (toolbox) | Direct HTTP from the harness sandbox |
| Source governance | **Scopes**, `includeSites` / `excludeSites` | Bing Custom Search (custom search only) | Egress allow/deny by host |
| On/off control | API key / Entra | Subscription feature flag | Per agent, in the toolset config |
| Privacy controls | Zero Query Logging (on request) | Web IQ or Grounding with Bing terms | Depends on the target sites |
| Structured data | Weather, Places, Commerce | Not exposed | No |
| Where you use it | REST, SDKs, MCP, any app | Foundry prompt and hosted agents | Copilot harness prompt agents only |
| Status (Dec 2026) | GA | GA | Preview |

---

## 6. Which one to use

- **"My agent needs current facts with citations."** → Foundry Web search, **attached directly** (Web IQ).
- **"I want one governed search tool shared by many agents."** → Toolbox Web search. Make sure your compliance team accepts the **Grounding with Bing terms**, or put Web IQ behind MCP in the toolbox instead.
- **"Only approved sources, and keep queries out of logs."** → **Web IQ directly** (Scopes + Zero Query Logging) or Web IQ via MCP.
- **"Read this specific page or document."** → **Harness Web**, restricted with egress rules.
- **"Deep research."** → Direct `web_search_preview` with `o3-deep-research`. Never through a toolbox.
- **"No web at all."** → Turn off `web` *and* `shell` in the harness, and use the subscription feature flag for Web search.

---

## Closing thought

Web IQ, Web search and the harness Web tool aren't competing products. They sit at different layers: an **engine**, a **tool that wraps an engine**, and a **runtime fetcher**. The detail most teams miss is that the toolbox path doesn't run on Web IQ yet; Microsoft says broader Web IQ integration across Foundry experiences will roll out in 2027. Until then, **where you attach the tool decides your engine, your feature set and the terms that apply to your data.**

---

### References

- Microsoft Learn: *Use web search tool in Foundry Agent Service*
- Microsoft Learn: *Overview of web grounding capabilities in Foundry*
- Microsoft Learn: *Use the Microsoft Copilot harness with prompt agents*
- Microsoft Learn: *Web IQ Quickstart* and *Auto REST API reference*
- Bing Blog: *Web IQ is now broadly available* (Nov 17, 2026)
- Microsoft Community Hub: *What's new with Web IQ: Ignite 2026 edition*

*Code samples are adapted from the Microsoft Learn documentation as of December 1, 2026. Preview APIs (Copilot harness, egress policies) may change, so validate them in your own project before publishing.*
