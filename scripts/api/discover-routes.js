const fs = require('fs');
const path = require('path');
const { globSync } = require('glob');
const dotenv = require('dotenv');

dotenv.config();

const routesGlob = process.env.BACKEND_ROUTES_GLOB || '../goodesiNode/src/routes/**/*.js';
const files = globSync(routesGlob, { nodir: true });

const methodRegex = /(?:router|app)\.(get|post|put|patch|delete)\s*\(\s*['"`]([^'"`]+)['"`]/g;
const out = [];

for (const file of files) {
  const content = fs.readFileSync(file, 'utf8');
  let m;
  while ((m = methodRegex.exec(content)) !== null) {
    out.push({
      file: file.replace(/\\/g, '/'),
      method: m[1].toUpperCase(),
      path: m[2],
    });
  }
}

const unique = [];
const seen = new Set();
for (const item of out) {
  const key = `${item.method} ${item.path} ${item.file}`;
  if (seen.has(key)) continue;
  seen.add(key);
  unique.push(item);
}

const result = {
  scannedAt: new Date().toISOString(),
  totalFiles: files.length,
  totalRoutes: unique.length,
  routes: unique,
};

const reportsDir = path.resolve('reports');
if (!fs.existsSync(reportsDir)) fs.mkdirSync(reportsDir, { recursive: true });

const outputPath = path.join(reportsDir, 'api-routes.json');
fs.writeFileSync(outputPath, JSON.stringify(result, null, 2));

console.log(`Route discovery complete: ${result.totalRoutes} routes from ${result.totalFiles} files.`);
console.log(`Saved: ${outputPath}`);
