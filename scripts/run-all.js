const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config();

const reportsDir = path.resolve('reports');
if (!fs.existsSync(reportsDir)) fs.mkdirSync(reportsDir, { recursive: true });

function run(step, command, args) {
  console.log(`\n=== ${step} ===`);
  const startedAt = Date.now();
  const result = spawnSync(command, args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

  return {
    code: result.status || 0,
    durationMs: Date.now() - startedAt,
  };
}

function writePipelineSummary(hasError, executed) {
  const pipelineSummary = {
    finishedAt: new Date().toISOString(),
    hasError,
    steps: executed,
  };
  fs.writeFileSync(path.join(reportsDir, 'pipeline-run.json'), JSON.stringify(pipelineSummary, null, 2));
}

const steps = [
  ['Environment Validation', 'npm', ['run', 'env:check']],
  ['API Route Discovery', 'npm', ['run', 'api:scan']],
  ['API Endpoint Probe', 'npm', ['run', 'api:probe']],
  ['Authenticated API Probe', 'npm', ['run', 'api:probe:auth']],
  ['Web Full Flow Suite', 'npm', ['run', 'test:full']],
  ['AI + Rule Summary', 'npm', ['run', 'analyze']],
  ['Dashboard UI Validation', 'npm', ['run', 'report:check']],
];

let hasError = false;
const executed = [];
for (const [name, cmd, args] of steps) {
  const result = run(name, cmd, args);
  executed.push({ step: name, code: result.code, durationMs: result.durationMs });
  if (result.code !== 0) {
    hasError = true;
    console.error(`Step failed: ${name}`);
  }
  writePipelineSummary(hasError, executed);
}
writePipelineSummary(hasError, executed);

if (hasError && String(process.env.FAIL_ON_ERRORS || 'false').toLowerCase() === 'true') {
  process.exit(1);
}

console.log('\nRun finished. Check reports/ for artifacts.');
