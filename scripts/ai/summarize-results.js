const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const { generateDashboard } = require('../ui/generate-dashboard');

dotenv.config();

function readJsonIfExists(p) {
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function collectFailedSpecTitles(suites, bucket = []) {
  for (const suite of suites || []) {
    for (const spec of suite.specs || []) {
      if (spec.ok === false) bucket.push(spec.title);
    }
    collectFailedSpecTitles(suite.suites || [], bucket);
  }
  return bucket;
}

function buildRuleBasedSummary(playwright, apiProbe, apiAuthProbe, apiRoutes, pipeline) {
  const pwStats = playwright?.stats || {};
  const pwPassed = pwStats.expected || 0;
  const pwFailed = pwStats.unexpected || 0;
  const pwSkipped = pwStats.skipped || 0;

  const apiProbed = apiProbe?.totalProbed || 0;
  const apiPass = apiProbe?.pass || 0;
  const apiFail = apiProbe?.fail || 0;

  const apiAuthProbed = apiAuthProbe?.totalProbed || 0;
  const apiAuthPass = apiAuthProbe?.pass || 0;
  const apiAuthFail = apiAuthProbe?.fail || 0;

  const totalRoutes = apiRoutes?.totalRoutes || 0;

  const lines = [];
  lines.push('# Automation Summary');
  lines.push('');
  lines.push('## Web Flow');
  lines.push(`- Passed: ${pwPassed}`);
  lines.push(`- Failed: ${pwFailed}`);
  lines.push(`- Skipped: ${pwSkipped}`);
  lines.push('');
  lines.push('## API');
  lines.push(`- Discovered routes: ${totalRoutes}`);
  lines.push(`- Probed GET endpoints: ${apiProbed}`);
  lines.push(`- Probe pass: ${apiPass}`);
  lines.push(`- Probe fail: ${apiFail}`);
  lines.push(`- Auth probe endpoints: ${apiAuthProbed}`);
  lines.push(`- Auth probe pass: ${apiAuthPass}`);
  lines.push(`- Auth probe fail: ${apiAuthFail}`);
  lines.push('');

  if (pipeline?.steps?.length) {
    lines.push('## Pipeline Steps');
    for (const step of pipeline.steps) {
      lines.push(`- ${step.step}: code=${step.code}, durationMs=${step.durationMs}`);
    }
    lines.push('');
  }

  if (pwFailed > 0 || apiFail > 0 || apiAuthFail > 0) {
    lines.push('## Risks');
    lines.push('- Failures detected. Check reports for endpoint-level and test-level errors.');
  } else {
    lines.push('## Status');
    lines.push('- No failures detected in executed checks.');
  }

  return lines.join('\n');
}

async function maybeGenerateAiSummary(contextText) {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;

  const model = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: 'system',
          content: 'You are a QA automation analyst. Summarize failures, likely root causes, and next actions in concise markdown.',
        },
        {
          role: 'user',
          content: contextText,
        },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    return `AI summary unavailable: ${response.status} ${response.statusText}\n${errText}`;
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content || 'AI summary returned no text.';
}

(async () => {
  const reportsDir = path.resolve('reports');
  if (!fs.existsSync(reportsDir)) fs.mkdirSync(reportsDir, { recursive: true });

  const playwright = readJsonIfExists(path.join(reportsDir, 'playwright-report.json'));
  const apiProbe = readJsonIfExists(path.join(reportsDir, 'api-probe-report.json'));
  const apiAuthProbe = readJsonIfExists(path.join(reportsDir, 'api-auth-probe-report.json'));
  const apiRoutes = readJsonIfExists(path.join(reportsDir, 'api-routes.json'));
  const pipeline = readJsonIfExists(path.join(reportsDir, 'pipeline-run.json'));

  const ruleSummary = buildRuleBasedSummary(playwright, apiProbe, apiAuthProbe, apiRoutes, pipeline);

  // Build a lean context for the AI to stay within token limits
  const pwStats = playwright?.stats || {};
  const failedTests = collectFailedSpecTitles(playwright?.suites || []).slice(0, 20);
  const failedEndpoints = [
    ...(apiProbe?.results || []).filter(r => r.ok === false).slice(0, 10),
    ...(apiAuthProbe?.results || []).filter(r => r.ok === false).slice(0, 10),
  ];
  const leanContext = JSON.stringify({
    webFlow: { passed: pwStats.expected || 0, failed: pwStats.unexpected || 0, skipped: pwStats.skipped || 0, failedTests },
    api: {
      totalRoutes: apiRoutes?.totalRoutes || 0,
      probed: apiProbe?.totalProbed || 0, probeFail: apiProbe?.fail || 0,
      authProbed: apiAuthProbe?.totalProbed || 0, authFail: apiAuthProbe?.fail || 0,
      failedEndpoints,
    },
    pipelineSteps: (pipeline?.steps || []).map(s => ({ step: s.step, code: s.code, durationMs: s.durationMs })),
  }, null, 2);
  const aiSummary = await maybeGenerateAiSummary(leanContext);

  const full = [
    ruleSummary,
    '',
    '---',
    '',
    '## AI Analysis',
    aiSummary || 'AI analysis not enabled. Set GROQ_API_KEY in .env to enable.',
    '',
  ].join('\n');

  const outFile = path.join(reportsDir, 'analysis-summary.md');
  fs.writeFileSync(outFile, full);

  const dashboardFile = generateDashboard({ reportsDir });

  console.log(`Saved: ${outFile}`);
  console.log(`Saved: ${dashboardFile}`);
})();
