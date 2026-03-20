const fs = require('fs');
const path = require('path');

function readJsonIfExists(filePath) {
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function readTextIfExists(filePath) {
  if (!fs.existsSync(filePath)) return '';
  return fs.readFileSync(filePath, 'utf8');
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDuration(durationMs) {
  const totalSeconds = Math.round((durationMs || 0) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes === 0) return `${seconds}s`;
  return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
}

function formatDate(value) {
  if (!value) return 'Unavailable';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function collectSpecs(suites, bucket, parentTitle = '') {
  for (const suite of suites || []) {
    const suiteTitle = [parentTitle, suite.title].filter(Boolean).join(' / ');

    for (const spec of suite.specs || []) {
      const test = (spec.tests || [])[0] || {};
      const result = (test.results || [])[0] || {};
      bucket.push({
        suiteTitle,
        specTitle: spec.title,
        file: spec.file || suite.file || '',
        line: spec.line || suite.line || 0,
        ok: Boolean(spec.ok),
        status: result.status || test.status || (spec.ok ? 'passed' : 'failed'),
        duration: result.duration || 0,
        errors: result.errors || [],
      });
    }

    collectSpecs(suite.suites || [], bucket, suiteTitle);
  }
}

function markdownToHtml(markdown) {
  const lines = String(markdown || '').split(/\r?\n/);
  const html = [];
  let inList = false;

  const closeList = () => {
    if (inList) {
      html.push('</ul>');
      inList = false;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line.trim()) {
      closeList();
      continue;
    }

    if (line.startsWith('### ')) {
      closeList();
      html.push(`<h3>${escapeHtml(line.slice(4))}</h3>`);
      continue;
    }

    if (line.startsWith('## ')) {
      closeList();
      html.push(`<h2>${escapeHtml(line.slice(3))}</h2>`);
      continue;
    }

    if (line.startsWith('# ')) {
      closeList();
      html.push(`<h1>${escapeHtml(line.slice(2))}</h1>`);
      continue;
    }

    if (line.startsWith('- ') || line.startsWith('* ')) {
      if (!inList) {
        html.push('<ul>');
        inList = true;
      }
      html.push(`<li>${escapeHtml(line.slice(2))}</li>`);
      continue;
    }

    closeList();
    html.push(`<p>${escapeHtml(line)}</p>`);
  }

  closeList();
  return html.join('\n');
}

function buildDashboardData(reportsDir) {
  const playwright = readJsonIfExists(path.join(reportsDir, 'playwright-report.json'));
  const apiProbe = readJsonIfExists(path.join(reportsDir, 'api-probe-report.json'));
  const apiAuthProbe = readJsonIfExists(path.join(reportsDir, 'api-auth-probe-report.json'));
  const apiRoutes = readJsonIfExists(path.join(reportsDir, 'api-routes.json'));
  const pipeline = readJsonIfExists(path.join(reportsDir, 'pipeline-run.json'));
  const analysisSummary = readTextIfExists(path.join(reportsDir, 'analysis-summary.md'));

  const webSpecs = [];
  collectSpecs(playwright?.suites || [], webSpecs);

  const totalWebDuration = webSpecs.reduce((sum, spec) => sum + (spec.duration || 0), 0);
  const allRoutes = apiRoutes?.routes || [];
  const routeMethodBreakdown = allRoutes.reduce((accumulator, route) => {
    accumulator[route.method] = (accumulator[route.method] || 0) + 1;
    return accumulator;
  }, {});

  return {
    generatedAt: new Date().toISOString(),
    overview: {
      totalRoutes: apiRoutes?.totalRoutes || 0,
      totalRouteFiles: apiRoutes?.totalFiles || 0,
      apiProbePass: apiProbe?.pass || 0,
      apiProbeFail: apiProbe?.fail || 0,
      authProbePass: apiAuthProbe?.pass || 0,
      authProbeFail: apiAuthProbe?.fail || 0,
      webPassed: playwright?.stats?.expected || 0,
      webFailed: playwright?.stats?.unexpected || 0,
      webSkipped: playwright?.stats?.skipped || 0,
      webFlaky: playwright?.stats?.flaky || 0,
      totalWebDuration,
      pipelineHasError: Boolean(pipeline?.hasError),
    },
    pipeline: {
      finishedAt: pipeline?.finishedAt || null,
      steps: pipeline?.steps || [],
    },
    routes: {
      scannedAt: apiRoutes?.scannedAt || null,
      totalFiles: apiRoutes?.totalFiles || 0,
      totalRoutes: apiRoutes?.totalRoutes || 0,
      methodBreakdown: routeMethodBreakdown,
      sample: allRoutes.slice(0, 60),
    },
    apiProbe: {
      scannedAt: apiProbe?.scannedAt || null,
      totalProbed: apiProbe?.totalProbed || 0,
      pass: apiProbe?.pass || 0,
      fail: apiProbe?.fail || 0,
      results: apiProbe?.results || [],
    },
    apiAuthProbe: {
      scannedAt: apiAuthProbe?.scannedAt || null,
      login: apiAuthProbe?.login || null,
      totalProbed: apiAuthProbe?.totalProbed || 0,
      pass: apiAuthProbe?.pass || 0,
      fail: apiAuthProbe?.fail || 0,
      unauthorized: apiAuthProbe?.unauthorized || 0,
      results: apiAuthProbe?.results || [],
    },
    playwright: {
      stats: playwright?.stats || {},
      specs: webSpecs,
    },
    analysisSummary,
    links: [
      { label: 'Playwright HTML report', href: 'playwright-html/index.html' },
      { label: 'Playwright JSON', href: 'playwright-report.json' },
      { label: 'Pipeline JSON', href: 'pipeline-run.json' },
      { label: 'API routes', href: 'api-routes.json' },
      { label: 'API probe', href: 'api-probe-report.json' },
      { label: 'Auth API probe', href: 'api-auth-probe-report.json' },
      { label: 'Analysis summary', href: 'analysis-summary.md' },
    ],
  };
}

function renderDashboardHtml(data) {
  const safeJson = JSON.stringify(data).replace(/</g, '\\u003c');
  const summaryHtml = markdownToHtml(data.analysisSummary);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Automation Control Panel</title>
  <style>
    :root {
      --bg: #f4efe8;
      --panel: rgba(255, 250, 243, 0.86);
      --panel-strong: rgba(255, 247, 237, 0.96);
      --ink: #1f2933;
      --muted: #5e6b76;
      --line: rgba(57, 70, 81, 0.14);
      --accent: #b14d35;
      --accent-2: #0f766e;
      --warn: #b45309;
      --danger: #b42318;
      --ok: #18794e;
      --shadow: 0 18px 50px rgba(69, 45, 27, 0.12);
      --radius: 24px;
      --radius-sm: 16px;
      --mono: "Cascadia Code", "Consolas", monospace;
      --sans: "Segoe UI Variable Display", "Bahnschrift", "Trebuchet MS", sans-serif;
    }

    * { box-sizing: border-box; }

    body {
      margin: 0;
      min-height: 100vh;
      font-family: var(--sans);
      color: var(--ink);
      background:
        radial-gradient(circle at top left, rgba(177, 77, 53, 0.18), transparent 28%),
        radial-gradient(circle at top right, rgba(15, 118, 110, 0.18), transparent 26%),
        linear-gradient(180deg, #fcfaf7 0%, var(--bg) 46%, #f1e7d8 100%);
    }

    body::before {
      content: "";
      position: fixed;
      inset: 0;
      background-image: linear-gradient(rgba(31, 41, 51, 0.02) 1px, transparent 1px), linear-gradient(90deg, rgba(31, 41, 51, 0.02) 1px, transparent 1px);
      background-size: 28px 28px;
      pointer-events: none;
      mask-image: linear-gradient(180deg, rgba(0, 0, 0, 0.6), transparent 85%);
    }

    .shell {
      width: min(1400px, calc(100vw - 32px));
      margin: 24px auto 40px;
      display: grid;
      grid-template-columns: 280px minmax(0, 1fr);
      gap: 20px;
      position: relative;
      z-index: 1;
    }

    .sidebar, .panel, .hero, .card, .table-wrap, .summary {
      backdrop-filter: blur(18px);
      background: var(--panel);
      border: 1px solid var(--line);
      box-shadow: var(--shadow);
    }

    .sidebar {
      padding: 20px;
      border-radius: var(--radius);
      position: sticky;
      top: 24px;
      height: fit-content;
    }

    .sidebar h1 {
      margin: 0;
      font-size: 1.6rem;
      line-height: 1;
      letter-spacing: 0.03em;
      text-transform: uppercase;
    }

    .sidebar p {
      color: var(--muted);
      line-height: 1.5;
    }

    .sidebar .meta {
      font-size: 0.9rem;
      color: var(--muted);
      padding: 10px 12px;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.55);
      border: 1px solid rgba(57, 70, 81, 0.08);
    }

    .nav {
      display: grid;
      gap: 10px;
      margin: 18px 0 22px;
    }

    .nav button, .filter-chip, .toolbar input, .toolbar select, .toolbar button {
      font: inherit;
    }

    .nav button {
      text-align: left;
      width: 100%;
      padding: 12px 14px;
      border: 1px solid rgba(57, 70, 81, 0.1);
      background: rgba(255, 255, 255, 0.6);
      color: var(--ink);
      border-radius: 14px;
      cursor: pointer;
      transition: transform 180ms ease, background 180ms ease, border-color 180ms ease;
    }

    .nav button:hover, .nav button.active {
      transform: translateX(4px);
      background: rgba(177, 77, 53, 0.12);
      border-color: rgba(177, 77, 53, 0.25);
    }

    .main {
      display: grid;
      gap: 20px;
    }

    .hero {
      padding: 28px;
      border-radius: calc(var(--radius) + 4px);
      overflow: hidden;
      position: relative;
      background:
        linear-gradient(135deg, rgba(177, 77, 53, 0.14), rgba(255, 250, 243, 0.92) 50%, rgba(15, 118, 110, 0.12)),
        var(--panel-strong);
    }

    .hero::after {
      content: "";
      position: absolute;
      width: 240px;
      height: 240px;
      border-radius: 50%;
      right: -50px;
      top: -80px;
      background: radial-gradient(circle, rgba(15, 118, 110, 0.24), transparent 72%);
    }

    .hero h2 {
      margin: 0 0 10px;
      font-size: clamp(2rem, 5vw, 3.4rem);
      line-height: 0.96;
      max-width: 12ch;
      text-transform: uppercase;
      letter-spacing: 0.02em;
    }

    .hero p {
      margin: 0;
      max-width: 72ch;
      color: var(--muted);
      line-height: 1.6;
      position: relative;
      z-index: 1;
    }

    .cards {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 14px;
      margin-top: 24px;
      position: relative;
      z-index: 1;
    }

    .card {
      padding: 18px;
      border-radius: 20px;
      transform: translateY(12px);
      opacity: 0;
      animation: rise 500ms ease forwards;
    }

    .card:nth-child(2) { animation-delay: 90ms; }
    .card:nth-child(3) { animation-delay: 160ms; }
    .card:nth-child(4) { animation-delay: 220ms; }
    .card:nth-child(5) { animation-delay: 280ms; }
    .card:nth-child(6) { animation-delay: 340ms; }

    .card .label {
      color: var(--muted);
      font-size: 0.88rem;
      text-transform: uppercase;
      letter-spacing: 0.08em;
    }

    .card .value {
      margin-top: 8px;
      font-size: 2rem;
      line-height: 1;
      font-weight: 700;
    }

    .card .hint {
      margin-top: 10px;
      color: var(--muted);
      font-size: 0.9rem;
    }

    .panel {
      display: none;
      padding: 22px;
      border-radius: var(--radius);
    }

    .panel.active {
      display: block;
      animation: fade 260ms ease;
    }

    .panel h3 {
      margin: 0 0 8px;
      font-size: 1.45rem;
    }

    .panel p.lead {
      margin: 0 0 18px;
      color: var(--muted);
      line-height: 1.6;
    }

    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-bottom: 18px;
    }

    .toolbar input, .toolbar select, .toolbar button {
      border-radius: 14px;
      border: 1px solid rgba(57, 70, 81, 0.14);
      padding: 11px 14px;
      background: rgba(255, 255, 255, 0.74);
      color: var(--ink);
    }

    .toolbar input {
      min-width: min(320px, 100%);
      flex: 1;
    }

    .toolbar button { cursor: pointer; }

    .chip-row {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
      margin-bottom: 18px;
    }

    .filter-chip {
      border: 1px solid rgba(57, 70, 81, 0.12);
      background: rgba(255, 255, 255, 0.7);
      border-radius: 999px;
      padding: 8px 14px;
      cursor: pointer;
      transition: background 150ms ease, color 150ms ease;
    }

    .filter-chip.active {
      background: var(--ink);
      color: white;
    }

    .stats-strip {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
      gap: 12px;
      margin-bottom: 18px;
    }

    .mini {
      padding: 16px;
      border-radius: 18px;
      border: 1px solid rgba(57, 70, 81, 0.1);
      background: rgba(255, 255, 255, 0.56);
    }

    .mini strong {
      display: block;
      font-size: 1.4rem;
      margin-top: 8px;
    }

    .table-wrap {
      border-radius: 20px;
      overflow: hidden;
    }

    table {
      width: 100%;
      border-collapse: collapse;
    }

    th, td {
      padding: 12px 14px;
      text-align: left;
      border-bottom: 1px solid rgba(57, 70, 81, 0.08);
      vertical-align: top;
    }

    th {
      font-size: 0.82rem;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--muted);
      background: rgba(255, 255, 255, 0.7);
    }

    tbody tr:hover { background: rgba(255, 255, 255, 0.55); }

    .status {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      border-radius: 999px;
      padding: 5px 10px;
      font-size: 0.84rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    .status.ok, .status.passed, .status.expected {
      background: rgba(24, 121, 78, 0.14);
      color: var(--ok);
    }

    .status.failed, .status.error, .status.unexpected {
      background: rgba(180, 35, 24, 0.14);
      color: var(--danger);
    }

    .status.skipped {
      background: rgba(180, 83, 9, 0.14);
      color: var(--warn);
    }

    .mono {
      font-family: var(--mono);
      font-size: 0.9rem;
      word-break: break-word;
    }

    .timeline {
      display: grid;
      gap: 12px;
    }

    .timeline-item {
      padding: 16px 18px;
      border-radius: 18px;
      border: 1px solid rgba(57, 70, 81, 0.08);
      background: rgba(255, 255, 255, 0.58);
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto auto;
      gap: 12px;
      align-items: center;
    }

    .summary {
      padding: 22px;
      border-radius: var(--radius);
      line-height: 1.65;
    }

    .summary h1, .summary h2, .summary h3 { margin-bottom: 8px; }
    .summary ul { padding-left: 20px; }

    .links {
      display: grid;
      gap: 10px;
    }

    .links a {
      display: inline-flex;
      width: fit-content;
      padding: 10px 14px;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.72);
      border: 1px solid rgba(57, 70, 81, 0.1);
      color: var(--ink);
      text-decoration: none;
    }

    .empty {
      padding: 24px;
      border-radius: 18px;
      border: 1px dashed rgba(57, 70, 81, 0.18);
      color: var(--muted);
      text-align: center;
      background: rgba(255, 255, 255, 0.45);
    }

    @keyframes rise {
      from { opacity: 0; transform: translateY(12px); }
      to { opacity: 1; transform: translateY(0); }
    }

    @keyframes fade {
      from { opacity: 0; transform: translateY(10px); }
      to { opacity: 1; transform: translateY(0); }
    }

    @media (max-width: 980px) {
      .shell { grid-template-columns: 1fr; }
      .sidebar { position: static; }
      .timeline-item { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <div class="shell">
    <aside class="sidebar">
      <h1>QA Control Panel</h1>
      <p>One place for pipeline state, API probe coverage, authenticated checks, web suite output, raw artifacts, and the generated summary.</p>
      <div class="meta">Generated: ${escapeHtml(formatDate(data.generatedAt))}</div>
      <div class="meta" style="margin-top:10px;">Pipeline finished: ${escapeHtml(formatDate(data.pipeline.finishedAt))}</div>
      <nav class="nav" aria-label="Dashboard sections">
        <button class="active" data-panel-target="overview">Overview</button>
        <button data-panel-target="pipeline">Pipeline</button>
        <button data-panel-target="web">Web Tests</button>
        <button data-panel-target="api">Public API</button>
        <button data-panel-target="auth">Auth API</button>
        <button data-panel-target="routes">Routes</button>
        <button data-panel-target="summary">Summary</button>
        <button data-panel-target="artifacts">Artifacts</button>
      </nav>
    </aside>

    <main class="main">
      <section class="hero">
        <h2>Automation Run Visibility Without Leaving The Editor</h2>
        <p>The dashboard is generated from the report artifacts in this repository, so it stays portable and can open in a separate browser panel locally. Filters, searchable tables, and quick artifact links are all embedded directly into the page.</p>
        <div class="cards">
          <article class="card"><div class="label">Pipeline</div><div class="value">${data.overview.pipelineHasError ? 'Attention' : 'Healthy'}</div><div class="hint">${data.pipeline.steps.length} executed steps</div></article>
          <article class="card"><div class="label">Web Tests</div><div class="value">${data.overview.webPassed}</div><div class="hint">passed, ${data.overview.webFailed} failed, ${data.overview.webSkipped} skipped</div></article>
          <article class="card"><div class="label">Public API</div><div class="value">${data.overview.apiProbePass}/${data.apiProbe.totalProbed}</div><div class="hint">${data.overview.apiProbeFail} failing endpoints</div></article>
          <article class="card"><div class="label">Auth API</div><div class="value">${data.overview.authProbePass}/${data.apiAuthProbe.totalProbed}</div><div class="hint">${data.overview.authProbeFail} failing endpoints</div></article>
          <article class="card"><div class="label">Discovered Routes</div><div class="value">${data.overview.totalRoutes}</div><div class="hint">from ${data.overview.totalRouteFiles} route files</div></article>
          <article class="card"><div class="label">Web Duration</div><div class="value">${escapeHtml(formatDuration(data.overview.totalWebDuration))}</div><div class="hint">combined Playwright suite time</div></article>
        </div>
      </section>

      <section id="panel-overview" class="panel active">
        <h3>Overview</h3>
        <p class="lead">High-level run health, timings, and coverage from the generated report set.</p>
        <div class="stats-strip">
          <div class="mini">Pipeline status<strong>${data.overview.pipelineHasError ? 'Needs review' : 'No failures detected'}</strong></div>
          <div class="mini">Pipeline finish<strong>${escapeHtml(formatDate(data.pipeline.finishedAt))}</strong></div>
          <div class="mini">Route scan<strong>${escapeHtml(formatDate(data.routes.scannedAt))}</strong></div>
          <div class="mini">API probe scan<strong>${escapeHtml(formatDate(data.apiProbe.scannedAt))}</strong></div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Metric</th><th>Value</th><th>Notes</th></tr></thead>
            <tbody>
              <tr><td>Playwright passed</td><td>${data.overview.webPassed}</td><td>Includes all web specs from the full suite run.</td></tr>
              <tr><td>Playwright failed</td><td>${data.overview.webFailed}</td><td>Failures appear in the Web Tests panel.</td></tr>
              <tr><td>Public GET probe</td><td>${data.overview.apiProbePass}/${data.apiProbe.totalProbed}</td><td>Read-only API checks.</td></tr>
              <tr><td>Authenticated GET probe</td><td>${data.overview.authProbePass}/${data.apiAuthProbe.totalProbed}</td><td>Token-based QA probe results.</td></tr>
              <tr><td>Total discovered routes</td><td>${data.overview.totalRoutes}</td><td>All methods from the route discovery step.</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <section id="panel-pipeline" class="panel">
        <h3>Pipeline Timeline</h3>
        <p class="lead">Each executed step with duration and exit code.</p>
        <div id="pipeline-list" class="timeline"></div>
      </section>

      <section id="panel-web" class="panel">
        <h3>Web Tests</h3>
        <p class="lead">Searchable spec-level results from the Playwright JSON report.</p>
        <div class="toolbar">
          <input id="web-search" type="search" placeholder="Search spec title, suite, or file" />
          <select id="web-status-filter">
            <option value="all">All statuses</option>
            <option value="passed">Passed</option>
            <option value="failed">Failed</option>
            <option value="skipped">Skipped</option>
          </select>
          <button id="web-reset" type="button">Reset</button>
        </div>
        <div class="stats-strip">
          <div class="mini">Passed<strong>${data.overview.webPassed}</strong></div>
          <div class="mini">Failed<strong>${data.overview.webFailed}</strong></div>
          <div class="mini">Skipped<strong>${data.overview.webSkipped}</strong></div>
          <div class="mini">Flaky<strong>${data.overview.webFlaky}</strong></div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Status</th><th>Spec</th><th>Suite</th><th>File</th><th>Duration</th></tr></thead>
            <tbody id="web-table-body"></tbody>
          </table>
        </div>
      </section>

      <section id="panel-api" class="panel">
        <h3>Public API Probe</h3>
        <p class="lead">Filter GET endpoint probe results by search text and pass/fail state.</p>
        <div class="toolbar">
          <input id="api-search" type="search" placeholder="Search path, URL, source file, or status" />
          <select id="api-sort">
            <option value="path">Sort by path</option>
            <option value="status">Sort by status</option>
            <option value="source">Sort by source</option>
          </select>
        </div>
        <div class="chip-row">
          <button class="filter-chip active" data-api-status="all">All</button>
          <button class="filter-chip" data-api-status="pass">Passing</button>
          <button class="filter-chip" data-api-status="fail">Failing</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Status</th><th>Method</th><th>Path</th><th>HTTP</th><th>Source</th></tr></thead>
            <tbody id="api-table-body"></tbody>
          </table>
        </div>
      </section>

      <section id="panel-auth" class="panel">
        <h3>Authenticated API Probe</h3>
        <p class="lead">Authenticated endpoint results with login state and unauthorized count.</p>
        <div class="stats-strip">
          <div class="mini">Login status<strong>${data.apiAuthProbe.login ? data.apiAuthProbe.login.status : 'n/a'}</strong></div>
          <div class="mini">Unauthorized<strong>${data.apiAuthProbe.unauthorized}</strong></div>
          <div class="mini">Passed<strong>${data.apiAuthProbe.pass}</strong></div>
          <div class="mini">Failed<strong>${data.apiAuthProbe.fail}</strong></div>
        </div>
        <div class="toolbar">
          <input id="auth-search" type="search" placeholder="Search authenticated endpoint results" />
          <select id="auth-sort">
            <option value="path">Sort by path</option>
            <option value="status">Sort by status</option>
            <option value="source">Sort by source</option>
          </select>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Status</th><th>Method</th><th>Path</th><th>HTTP</th><th>Source</th></tr></thead>
            <tbody id="auth-table-body"></tbody>
          </table>
        </div>
      </section>

      <section id="panel-routes" class="panel">
        <h3>Discovered Routes</h3>
        <p class="lead">Method distribution plus a sample from the route discovery output.</p>
        <div class="stats-strip" id="route-breakdown"></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Method</th><th>Path</th><th>Source File</th></tr></thead>
            <tbody id="routes-table-body"></tbody>
          </table>
        </div>
      </section>

      <section id="panel-summary" class="panel">
        <h3>Analysis Summary</h3>
        <p class="lead">Rendered from the generated markdown summary so the narrative is visible alongside the raw data.</p>
        <article class="summary">${summaryHtml}</article>
      </section>

      <section id="panel-artifacts" class="panel">
        <h3>Artifacts</h3>
        <p class="lead">Direct links to every generated report artifact, including the standard Playwright HTML report.</p>
        <div class="links" id="artifact-links"></div>
      </section>
    </main>
  </div>

  <script id="report-data" type="application/json">${safeJson}</script>
  <script>
    const data = JSON.parse(document.getElementById('report-data').textContent);
    const state = { apiStatus: 'all', apiSearch: '', apiSort: 'path', authSearch: '', authSort: 'path', webSearch: '', webStatus: 'all' };

    function formatDuration(duration) {
      const totalSeconds = Math.round((duration || 0) / 1000);
      const minutes = Math.floor(totalSeconds / 60);
      const seconds = totalSeconds % 60;
      return minutes ? (minutes + 'm ' + String(seconds).padStart(2, '0') + 's') : (seconds + 's');
    }

    function badgeClass(status) {
      const normalized = String(status || '').toLowerCase();
      if (normalized === 'passed' || normalized === 'pass' || normalized === 'ok' || normalized === 'expected') return 'status passed';
      if (normalized === 'skipped') return 'status skipped';
      return 'status failed';
    }

    function escapeHtml(value) {
      return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function renderPipeline() {
      const container = document.getElementById('pipeline-list');
      if (!data.pipeline.steps.length) {
        container.innerHTML = '<div class="empty">No pipeline data found.</div>';
        return;
      }
      container.innerHTML = data.pipeline.steps.map((step) => {
        return '\n        <article class="timeline-item">\n' +
          '          <div><strong>' + escapeHtml(step.step) + '</strong><div style="color: var(--muted); margin-top: 6px;">Step exit code ' + step.code + '</div></div>\n' +
          '          <span class="' + badgeClass(step.code === 0 ? 'passed' : 'failed') + '">' + (step.code === 0 ? 'ok' : 'failed') + '</span>\n' +
          '          <div class="mono">' + formatDuration(step.durationMs) + '</div>\n' +
          '        </article>\n';
      }).join('');
    }

    function sortResults(results, mode) {
      return [...results].sort((left, right) => {
        if (mode === 'status') {
          const leftStatus = left.ok === false ? 1 : 0;
          const rightStatus = right.ok === false ? 1 : 0;
          return rightStatus - leftStatus || String(left.path).localeCompare(String(right.path));
        }
        if (mode === 'source') return String(left.sourceFile || '').localeCompare(String(right.sourceFile || ''));
        return String(left.path || '').localeCompare(String(right.path || ''));
      });
    }

    function renderApiTable(containerId, results, searchValue, sortMode, statusMode) {
      const container = document.getElementById(containerId);
      const search = searchValue.trim().toLowerCase();
      const filtered = sortResults(results, sortMode).filter((result) => {
        const statusKey = result.ok ? 'pass' : 'fail';
        if (statusMode && statusMode !== 'all' && statusMode !== statusKey) return false;
        if (!search) return true;
        return [result.path, result.url, result.sourceFile, result.status].filter(Boolean).some((value) => String(value).toLowerCase().includes(search));
      });

      if (!filtered.length) {
        container.innerHTML = '<tr><td colspan="5"><div class="empty">No matching endpoints.</div></td></tr>';
        return;
      }

      container.innerHTML = filtered.map((result) => {
        return '\n        <tr>\n' +
          '          <td><span class="' + badgeClass(result.ok ? 'passed' : 'failed') + '">' + (result.ok ? 'pass' : 'fail') + '</span></td>\n' +
          '          <td>' + escapeHtml(result.method || '') + '</td>\n' +
          '          <td class="mono">' + escapeHtml(result.path || '') + '<div style="color: var(--muted); margin-top: 6px;">' + escapeHtml(result.url || '') + '</div></td>\n' +
          '          <td>' + escapeHtml(String(result.status || 'n/a')) + '</td>\n' +
          '          <td class="mono">' + escapeHtml(result.sourceFile || '') + '</td>\n' +
          '        </tr>\n';
      }).join('');
    }

    function renderWebTable() {
      const container = document.getElementById('web-table-body');
      const search = state.webSearch.trim().toLowerCase();
      const filtered = data.playwright.specs.filter((spec) => {
        if (state.webStatus !== 'all') {
          const normalized = String(spec.status || '').toLowerCase();
          if (state.webStatus === 'passed' && normalized !== 'passed') return false;
          if (state.webStatus === 'failed' && normalized === 'passed') return false;
          if (state.webStatus === 'skipped' && normalized !== 'skipped') return false;
        }
        if (!search) return true;
        return [spec.specTitle, spec.suiteTitle, spec.file].some((value) => String(value || '').toLowerCase().includes(search));
      });

      if (!filtered.length) {
        container.innerHTML = '<tr><td colspan="5"><div class="empty">No matching web tests.</div></td></tr>';
        return;
      }

      container.innerHTML = filtered.map((spec) => {
        return '\n        <tr>\n' +
          '          <td><span class="' + badgeClass(spec.status) + '">' + escapeHtml(spec.status) + '</span></td>\n' +
          '          <td>' + escapeHtml(spec.specTitle) + '</td>\n' +
          '          <td>' + escapeHtml(spec.suiteTitle || 'Root') + '</td>\n' +
          '          <td class="mono">' + escapeHtml(spec.file || '') + '</td>\n' +
          '          <td>' + formatDuration(spec.duration) + '</td>\n' +
          '        </tr>\n';
      }).join('');
    }

    function renderRoutes() {
      const strip = document.getElementById('route-breakdown');
      const body = document.getElementById('routes-table-body');
      const entries = Object.entries(data.routes.methodBreakdown || {});
      strip.innerHTML = entries.map(([method, count]) => {
        return '\n        <div class="mini">' + escapeHtml(method) + '<strong>' + count + '</strong></div>\n';
      }).join('');
      body.innerHTML = (data.routes.sample || []).map((route) => {
        return '\n        <tr>\n' +
          '          <td>' + escapeHtml(route.method || '') + '</td>\n' +
          '          <td class="mono">' + escapeHtml(route.path || '') + '</td>\n' +
          '          <td class="mono">' + escapeHtml(route.file || '') + '</td>\n' +
          '        </tr>\n';
      }).join('');
    }

    function renderArtifacts() {
      const container = document.getElementById('artifact-links');
      container.innerHTML = data.links.map((link) => {
        return '\n        <a href="' + escapeHtml(link.href) + '" target="_blank" rel="noreferrer">' + escapeHtml(link.label) + '</a>\n';
      }).join('');
    }

    function switchPanel(target) {
      document.querySelectorAll('.panel').forEach((panel) => panel.classList.toggle('active', panel.id === 'panel-' + target));
      document.querySelectorAll('.nav button').forEach((button) => button.classList.toggle('active', button.dataset.panelTarget === target));
    }

    document.querySelectorAll('.nav button').forEach((button) => button.addEventListener('click', () => switchPanel(button.dataset.panelTarget)));
    document.getElementById('api-search').addEventListener('input', (event) => { state.apiSearch = event.target.value; renderApiTable('api-table-body', data.apiProbe.results, state.apiSearch, state.apiSort, state.apiStatus); });
    document.getElementById('api-sort').addEventListener('change', (event) => { state.apiSort = event.target.value; renderApiTable('api-table-body', data.apiProbe.results, state.apiSearch, state.apiSort, state.apiStatus); });
    document.querySelectorAll('[data-api-status]').forEach((button) => button.addEventListener('click', () => {
      state.apiStatus = button.dataset.apiStatus;
      document.querySelectorAll('[data-api-status]').forEach((chip) => chip.classList.toggle('active', chip === button));
      renderApiTable('api-table-body', data.apiProbe.results, state.apiSearch, state.apiSort, state.apiStatus);
    }));
    document.getElementById('auth-search').addEventListener('input', (event) => { state.authSearch = event.target.value; renderApiTable('auth-table-body', data.apiAuthProbe.results, state.authSearch, state.authSort, 'all'); });
    document.getElementById('auth-sort').addEventListener('change', (event) => { state.authSort = event.target.value; renderApiTable('auth-table-body', data.apiAuthProbe.results, state.authSearch, state.authSort, 'all'); });
    document.getElementById('web-search').addEventListener('input', (event) => { state.webSearch = event.target.value; renderWebTable(); });
    document.getElementById('web-status-filter').addEventListener('change', (event) => { state.webStatus = event.target.value; renderWebTable(); });
    document.getElementById('web-reset').addEventListener('click', () => {
      state.webSearch = '';
      state.webStatus = 'all';
      document.getElementById('web-search').value = '';
      document.getElementById('web-status-filter').value = 'all';
      renderWebTable();
    });

    renderPipeline();
    renderWebTable();
    renderApiTable('api-table-body', data.apiProbe.results, state.apiSearch, state.apiSort, state.apiStatus);
    renderApiTable('auth-table-body', data.apiAuthProbe.results, state.authSearch, state.authSort, 'all');
    renderRoutes();
    renderArtifacts();
  </script>
</body>
</html>`;
}

function generateDashboard(options = {}) {
  const reportsDir = options.reportsDir || path.resolve('reports');
  if (!fs.existsSync(reportsDir)) fs.mkdirSync(reportsDir, { recursive: true });
  const data = buildDashboardData(reportsDir);
  const html = renderDashboardHtml(data);
  const outFile = path.join(reportsDir, 'dashboard.html');
  fs.writeFileSync(outFile, html);
  return outFile;
}

if (require.main === module) {
  const output = generateDashboard();
  console.log(`Saved: ${output}`);
}

module.exports = { generateDashboard };