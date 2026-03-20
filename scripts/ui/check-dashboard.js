const fs = require('fs');
const path = require('path');

const reportsDir = path.resolve('reports');
const dashboardPath = path.join(reportsDir, 'dashboard.html');
const requiredArtifacts = [
  'dashboard.html',
  'analysis-summary.md',
  'pipeline-run.json',
  'api-routes.json',
  'api-probe-report.json',
  'api-auth-probe-report.json',
  'playwright-report.json',
  'playwright-html/index.html',
];

for (const artifact of requiredArtifacts) {
  const target = path.join(reportsDir, artifact);
  if (!fs.existsSync(target)) {
    console.error(`Missing artifact: ${artifact}`);
    process.exit(1);
  }
}

const html = fs.readFileSync(dashboardPath, 'utf8');
const requiredSnippets = [
  'QA Control Panel',
  'Automation Run Visibility Without Leaving The Editor',
  'id="panel-overview"',
  'id="panel-web"',
  'id="panel-api"',
  'id="panel-auth"',
  'id="panel-summary"',
  'Playwright HTML report',
  '<script id="report-data" type="application/json">',
];

for (const snippet of requiredSnippets) {
  if (!html.includes(snippet)) {
    console.error(`Dashboard validation failed. Missing snippet: ${snippet}`);
    process.exit(1);
  }
}

const jsonMatch = html.match(/<script id="report-data" type="application\/json">([\s\S]*?)<\/script>/);
if (!jsonMatch) {
  console.error('Dashboard validation failed. Embedded data payload missing.');
  process.exit(1);
}

let data;
try {
  data = JSON.parse(jsonMatch[1]);
} catch (error) {
  console.error(`Dashboard validation failed. Embedded data is invalid JSON: ${error.message}`);
  process.exit(1);
}

if (!data.overview || !data.pipeline || !data.playwright || !data.apiProbe || !data.apiAuthProbe) {
  console.error('Dashboard validation failed. Embedded data is missing required sections.');
  process.exit(1);
}

console.log('Dashboard validation passed.');