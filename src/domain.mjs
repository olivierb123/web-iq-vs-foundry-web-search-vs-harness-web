export const AS_OF = '2026-12-01';

export const ROUTES = [
  { id: 'web-iq', name: 'Web IQ', layer: 'Engine', engine: 'Web IQ', action: 'Search', color: 'green', icon: 'scan' },
  { id: 'foundry-direct', name: 'Foundry direct', layer: 'Wrapper', engine: 'Web IQ', action: 'Search', color: 'blue', icon: 'search' },
  { id: 'foundry-toolbox', name: 'Foundry toolbox', layer: 'Wrapper', engine: 'Grounding with Bing', action: 'Search', color: 'amber', icon: 'toolbox' },
  { id: 'harness-web', name: 'Harness Web', layer: 'Fetcher', engine: 'Microsoft Copilot harness', action: 'Fetch', color: 'red', icon: 'link' },
  { id: 'search-then-fetch', name: 'Search, then fetch', layer: 'Combined', engine: 'Web IQ + Microsoft Copilot harness', action: 'Search + fetch', color: 'green', icon: 'scan' },
];

export const SCENARIOS = [
  {
    id: 'fsi', number: '01', name: 'Regulatory watch', sector: 'Banking / FSI', routeId: 'web-iq',
    question: 'What guidance have banking regulators published on AI model risk? Use only the approved public sources and include publication dates when available.',
    url: '', includeSites: 'bis.org\neba.europa.eu\nbankofengland.co.uk', excludeSites: 'reddit.com\nx.com',
    scopeName: '', sourceMode: 'sites',
    takeaway: 'The source policy decides where retrieved evidence can come from. It does not certify regulatory compliance.',
    deliverable: 'A dated, source-controlled regulatory briefing.',
  },
  {
    id: 'briefing', number: '02', name: 'Partner briefing', sector: 'GSI / Market watch', routeId: 'foundry-direct',
    question: 'What did IBM and Microsoft announce between 2026-10-01 and 2026-12-01? Separate announcements from commentary and cite dated primary sources.',
    url: '', includeSites: '', excludeSites: '', scopeName: '', sourceMode: 'sites',
    takeaway: 'Breadth and recency matter here. Direct and toolbox attachment still have different engines and terms.',
    deliverable: 'A cited quarterly partner and market update.',
  },
  {
    id: 'migration', number: '03', name: 'Migration desk', sector: 'Engineering / Delivery', routeId: 'harness-web',
    question: 'Read this exact documentation page. Extract the prerequisites, supported capabilities, and migration caveats. Distinguish page statements from your recommendations.',
    url: 'https://learn.microsoft.com/azure/foundry/agents/how-to/use-tools-skills-copilot-harness',
    includeSites: '', excludeSites: '', scopeName: '', sourceMode: 'sites',
    takeaway: 'Read the exact Learn page, GitHub sample, API reference, or SDK changelog. No discovery step is needed.',
    deliverable: 'A page-grounded implementation checklist.',
  },
  {
    id: 'combined', number: '04', name: 'Search, then fetch', sector: 'Research / Delivery', routeId: 'search-then-fetch',
    question: 'Find the official JavaScript Azure AI Projects SDK changelog and its latest release notes. Return the exact source URLs and any publication dates you can verify.',
    url: '', includeSites: '', excludeSites: '', scopeName: '', sourceMode: 'sites',
    takeaway: 'Search finds a candidate URL. Review that URL, then hand it to the native harness fetcher for the full page.',
    deliverable: 'A discovered source followed by an explicit full-page read.',
  },
];

export const SOURCE_GUIDE = [
  {
    name: 'Web IQ', layer: 'Search engine', color: 'green',
    best: [
      'Curated trusted sites: vendor documentation, regulators, industry bodies, and partners.',
      'Per-call includeSites / excludeSites: up to 250 selectors each. Saved Scopes: up to 10,000 normalized unique selectors per inclusion or exclusion list, subject to the definition-size limit.',
      'Fresh typed content: news, images, videos, weather, and places.',
      'Premium publisher content where Web IQ and the caller have the required entitlement.',
    ],
    poor: 'One known URL you only need to read. A direct page fetch is simpler.',
    caveat: 'Scopes govern retrieval, not compliance. Auto Scopes apply to Web and News, not every answer type. Premium does not mean arbitrary paywall access.',
  },
  {
    name: 'Foundry Web search', layer: 'Agent tool / wrapper', color: 'blue',
    best: [
      'Open-web grounding for current events, public facts, product announcements, and recent developments.',
      'Cited answers with little application-side orchestration.',
      'Image search on the supported direct Web IQ path.',
      'Multi-step deep research with the supported direct tool and research model, not the toolbox path.',
    ],
    poor: 'Confidential queries or data that must remain inside a compliance boundary; fine-grained source policies not exposed by the wrapper.',
    caveat: 'Direct attachment uses Web IQ; toolbox attachment uses Grounding with Bing. Review both sets of terms. Location and context size do not replace source Scopes.',
  },
  {
    name: 'Harness Web', layer: 'Native URL fetcher', color: 'red',
    best: [
      'Known GitHub READMEs or raw files, Learn pages, API references, changelogs, RSS/JSON feeds, and pricing pages.',
      'Page-level tables, code blocks, and full specifications that search snippets omit.',
      'A public link supplied by a user, followed by work in the managed sandbox.',
    ],
    poor: 'Discovery. The tool fetches a URL; it does not search for one.',
    caveat: 'A private-to-public handoff means a public URL, not permission to forward internal documents or credentials. Sandbox egress policy remains necessary.',
  },
];

export function getRoute(routeId) {
  const route = ROUTES.find((candidate) => candidate.id === routeId);
  if (!route) throw new Error('Choose a supported route.');
  return route;
}

export function validatePublicUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error('Enter a complete public HTTPS URL.'); }
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) {
    throw new Error('Use HTTPS on the standard port, without embedded credentials.');
  }
  if (!host.includes('.') || /[:\[\]]/.test(host) || /^[\d.]+$/.test(host)
    || /(^|\.)(localhost|local|internal|test|invalid)$/.test(host)) {
    throw new Error('Only public DNS hostnames are supported; private hosts and IP literals are not.');
  }
  url.hash = '';
  return url.href;
}

export function parseSelectors(value, label) {
  const selectors = [...new Set(String(value ?? '').split(/\r?\n/).map((entry) => entry.trim()).filter(Boolean))];
  if (selectors.length > 250) throw new Error(`${label} accepts at most 250 selectors per request.`);
  for (const selector of selectors) {
    const url = new URL(validatePublicUrl(selector.includes('://') ? selector : `https://${selector}`));
    if (url.search || /[?#*]/.test(selector) || url.pathname.split('/').filter(Boolean).length > 2) {
      throw new Error('Per-call selectors support domains and paths up to two segments, without wildcards, queries, or fragments.');
    }
  }
  return selectors;
}

export function buildPlan(input) {
  const route = getRoute(input.routeId);
  const question = String(input.question ?? '').trim();
  if (!question) throw new Error('Enter a research question or a reading task.');
  if (question.length > 4000) throw new Error('Keep the question under 4,001 characters.');
  const sourceMode = input.sourceMode ?? 'sites';
  const controls = [];
  let body;
  let endpoint;
  if (route.id === 'web-iq') {
    if (question.length > 1000) throw new Error('Web IQ search queries support at most 1,000 characters.');
    body = { query: question, maxResults: 5, contentFormat: 'passage', maxLength: 3000 };
    endpoint = 'https://api.microsoft.ai/v3/search/web';
    if (sourceMode === 'scope') {
      const scopeName = String(input.scopeName ?? '').trim();
      if (!/^[A-Za-z0-9._-]{1,128}$/.test(scopeName)) throw new Error('Enter an existing saved Scope using 1-128 ASCII letters, digits, periods, underscores, or hyphens.');
      body.scopeName = scopeName;
      body.failOnMissingScope = true;
      controls.push('Saved Scope; fail on missing Scope; verify scopeApplied.');
    } else if (sourceMode === 'sites') {
      const includeSites = parseSelectors(input.includeSites, 'Include sites');
      const excludeSites = parseSelectors(input.excludeSites, 'Exclude sites');
      if (includeSites.length) body.includeSites = includeSites;
      if (excludeSites.length) body.excludeSites = excludeSites;
      controls.push(includeSites.length ? `${includeSites.length} included sources` : 'Open web: no include list');
      if (excludeSites.length) controls.push(`${excludeSites.length} excluded sources`);
    } else {
      throw new Error('Choose per-call sites or an existing saved Scope.');
    }
  } else {
    endpoint = '<configured-agent-endpoint>/responses';
    body = { input: question };
    if (route.id === 'harness-web') {
      const url = validatePublicUrl(String(input.url ?? '').trim());
      body.input = `${question}\n\nRead this public URL with the native Web tool: ${url}`;
      body.conversation = '<new explicit conversation>';
      controls.push('Native managed-harness Web tool; no application HTTP fetch.');
    } else if (route.id === 'search-then-fetch') {
      body.input = `${question}\n\nUse direct Web search to discover sources, then the native Web tool to read a discovered public URL. Identify which evidence came from search and which came from the full-page read.`;
      body.conversation = '<new explicit conversation>';
      controls.push('One managed-harness turn with both direct search and native fetch; verify both tool results.');
    } else {
      controls.push('Search configuration is owned by the configured agent.');
    }
  }
  return {
    routeId: route.id, routeName: route.name, expectedEngine: route.engine,
    operation: route.action, request: { method: 'POST', endpoint, body }, controls,
    notice: 'Request preview only. No provider call or returned evidence.',
  };
}