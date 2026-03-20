const http = require('http');
const fs = require('fs');
const path = require('path');

const reportsDir = path.resolve('reports');
const defaultPort = Number(process.env.REPORT_UI_PORT || '4173');

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
};

function safeResolve(urlPath) {
  const cleaned = decodeURIComponent(urlPath.split('?')[0]);
  const relativePath = cleaned === '/' ? 'dashboard.html' : cleaned.replace(/^\/+/, '');
  const resolved = path.resolve(reportsDir, relativePath);
  if (!resolved.startsWith(reportsDir)) return null;
  return resolved;
}

if (!fs.existsSync(path.join(reportsDir, 'dashboard.html'))) {
  console.error('Missing reports/dashboard.html. Run npm run analyze or npm run report:ui first.');
  process.exit(1);
}

const server = http.createServer((request, response) => {
  const filePath = safeResolve(request.url || '/');
  if (!filePath) {
    response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (error, buffer) => {
    if (error) {
      response.writeHead(error.code === 'ENOENT' ? 404 : 500, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end(error.code === 'ENOENT' ? 'Not found' : 'Internal server error');
      return;
    }

    response.writeHead(200, {
      'Content-Type': contentTypes[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    response.end(buffer);
  });
});

server.listen(defaultPort, '127.0.0.1', () => {
  console.log(`Dashboard available at http://127.0.0.1:${defaultPort}/dashboard.html`);
});