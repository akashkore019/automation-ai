const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config();

const required = [
  'BASE_URL',
  'API_BASE_URL',
  'API_ROUTE_PREFIX',
  'BACKEND_ROUTES_GLOB',
  'QA_LOGIN_EMAIL',
  'QA_LOGIN_PASSWORD',
];

const optionalWarnings = [
  'GROQ_API_KEY',
];

const missing = required.filter((key) => !String(process.env[key] || '').trim());

if (missing.length) {
  console.error('Missing required environment variables:');
  for (const key of missing) console.error(`- ${key}`);
  process.exit(1);
}

const routesGlobValue = process.env.BACKEND_ROUTES_GLOB;
const absoluteHint = path.resolve(routesGlobValue.split('**')[0] || routesGlobValue);
if (!fs.existsSync(path.dirname(absoluteHint)) && !fs.existsSync(absoluteHint)) {
  console.error(`BACKEND_ROUTES_GLOB path seems invalid: ${routesGlobValue}`);
  console.error(`Resolved hint: ${absoluteHint}`);
  process.exit(1);
}

const timeout = Number(process.env.REQUEST_TIMEOUT_MS || '15000');
if (!Number.isFinite(timeout) || timeout < 1000) {
  console.error('REQUEST_TIMEOUT_MS must be a number >= 1000');
  process.exit(1);
}

for (const key of optionalWarnings) {
  if (!String(process.env[key] || '').trim()) {
    console.warn(`Warning: ${key} is not set. Related feature will run in fallback mode.`);
  }
}

console.log('Environment validation passed.');
