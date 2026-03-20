const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config();

const apiBase = (process.env.API_BASE_URL || '').replace(/\/$/, '');
const apiPrefix = (process.env.API_ROUTE_PREFIX || '/api').replace(/\/$/, '');
const loginPath = process.env.AUTH_LOGIN_PATH || '/login';
const authPrefix = process.env.AUTH_HEADER_PREFIX || 'Bearer';
const emailField = process.env.AUTH_EMAIL_FIELD || 'email';
const passwordField = process.env.AUTH_PASSWORD_FIELD || 'password';
const timeoutMs = Number(process.env.REQUEST_TIMEOUT_MS || '15000');

const email = process.env.QA_LOGIN_EMAIL;
const password = process.env.QA_LOGIN_PASSWORD;

if (!apiBase || !email || !password) {
  console.error('API_BASE_URL, QA_LOGIN_EMAIL and QA_LOGIN_PASSWORD are required.');
  process.exit(1);
}

const routesPath = path.resolve('reports', 'api-routes.json');
if (!fs.existsSync(routesPath)) {
  console.error('reports/api-routes.json not found. Run: npm run api:scan');
  process.exit(1);
}

function withTimeout(fetchPromise, ms) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), ms);
  return Promise.race([
    fetchPromise(controller.signal),
  ]).finally(() => clearTimeout(id));
}

function resolveToken(loginJson) {
  return (
    loginJson?.access_token ||
    loginJson?.token ||
    loginJson?.data?.access_token ||
    loginJson?.data?.token ||
    loginJson?.user?.access_token ||
    null
  );
}

async function loginAndGetToken() {
  const loginUrl = `${apiBase}${apiPrefix}${loginPath}`.replace(/([^:]\/)\/+/g, '$1');
  const payload = { [emailField]: email, [passwordField]: password };

  const res = await withTimeout(
    (signal) => fetch(loginUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      signal,
    }),
    timeoutMs
  );

  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }

  const token = resolveToken(json);

  return {
    ok: res.ok,
    status: res.status,
    url: loginUrl,
    token,
    responseSample: json,
  };
}

async function probe(url, token) {
  try {
    const res = await withTimeout(
      (signal) => fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `${authPrefix} ${token}`,
        },
        signal,
      }),
      timeoutMs
    );
    return { ok: res.ok, status: res.status };
  } catch (error) {
    return { ok: false, status: null, error: String(error.message || error) };
  }
}

(async () => {
  const discovered = JSON.parse(fs.readFileSync(routesPath, 'utf8'));
  const candidates = discovered.routes.filter((r) => {
    if (r.method !== 'GET') return false;
    if (!r.path || r.path.includes(':') || r.path.includes('*')) return false;
    if (!r.path.startsWith('/')) return false;
    return true;
  });

  const login = await loginAndGetToken();
  if (!login.ok || !login.token) {
    const failed = {
      scannedAt: new Date().toISOString(),
      login,
      totalProbed: 0,
      pass: 0,
      fail: 0,
      results: [],
      note: 'Login/token acquisition failed. Auth probe skipped.',
    };
    const outFail = path.resolve('reports', 'api-auth-probe-report.json');
    fs.writeFileSync(outFail, JSON.stringify(failed, null, 2));
    console.error(`Auth login failed (${login.status}). Saved: ${outFail}`);
    process.exit(1);
  }

  const results = [];
  for (const route of candidates) {
    const merged = `${apiBase}${apiPrefix}${route.path}`.replace(/([^:]\/)\/+/g, '$1');
    const p = await probe(merged, login.token);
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
    login: {
      status: login.status,
      url: login.url,
    },
    totalProbed: results.length,
    pass: results.filter((r) => r.ok).length,
    fail: results.filter((r) => !r.ok).length,
    unauthorized: results.filter((r) => r.status === 401 || r.status === 403).length,
    results,
  };

  const outPath = path.resolve('reports', 'api-auth-probe-report.json');
  fs.writeFileSync(outPath, JSON.stringify(summary, null, 2));
  console.log(`Authenticated API probe complete: ${summary.pass}/${summary.totalProbed} passed.`);
  console.log(`Saved: ${outPath}`);
})();
