const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config();

const apiBase = (process.env.API_BASE_URL || '').replace(/\/$/, '');
const apiPrefix = (process.env.API_ROUTE_PREFIX || '/api').replace(/\/$/, '');
const timeoutMs = Number(process.env.REQUEST_TIMEOUT_MS || '15000');

if (!apiBase) {
  console.error('API_BASE_URL is required.');
  process.exit(1);
}

const routesPath = path.resolve('reports', 'api-routes.json');
if (!fs.existsSync(routesPath)) {
  console.error('reports/api-routes.json not found. Run: npm run api:scan');
  process.exit(1);
}

const discovered = JSON.parse(fs.readFileSync(routesPath, 'utf8'));
const probeCandidates = discovered.routes.filter((r) => {
  if (r.method !== 'GET') return false;
  if (!r.path || r.path.includes(':') || r.path.includes('*')) return false;
  if (!r.path.startsWith('/')) return false;
  return true;
});

async function probe(url) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(url, { method: 'GET', headers: { Accept: 'application/json' }, signal: controller.signal });
    clearTimeout(timer);
    return { ok: res.ok, status: res.status };
  } catch (error) {
    return { ok: false, status: null, error: String(error.message || error) };
  }
}

(async () => {
  const results = [];

  for (const route of probeCandidates) {
    const merged = `${apiBase}${apiPrefix}${route.path}`.replace(/([^:]\/)\/+/g, '$1');
    const p = await probe(merged);
    results.push({
      method: route.method,
      path: route.path,
      url: merged,
      ...p,
      sourceFile: route.file,
    });
  }

  const summary = {
    scannedAt: new Date().toISOString(),
    totalProbed: results.length,
    pass: results.filter((r) => r.ok).length,
    fail: results.filter((r) => !r.ok).length,
    results,
  };

  const outPath = path.resolve('reports', 'api-probe-report.json');
  fs.writeFileSync(outPath, JSON.stringify(summary, null, 2));
  console.log(`API probe complete: ${summary.pass}/${summary.totalProbed} passed.`);
  console.log(`Saved: ${outPath}`);
})();
