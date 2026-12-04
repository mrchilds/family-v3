// Serve the prepared production build without npm or third-party dependencies.
// This launcher is for a private browser preview on the same computer.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const root = fs.realpathSync(path.join(__dirname, '..', 'dist'));
const firstPort = Number(process.env.KIN_LOCAL_PORT || 3000);
if (!Number.isInteger(firstPort) || firstPort < 1024 || firstPort > 65525) {
  console.error('KIN_LOCAL_PORT must be a port between 1024 and 65525.');
  process.exit(1);
}
const marker = 'kin-local-preview-v1';
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff',
};

function openBrowser(port) {
  const url = `http://localhost:${port}`;
  console.log(`\nkin is ready: ${url}\nCode: ${path.dirname(root)}\nKeep this Terminal window open. Press Control-C to stop.\n`);
  if (process.platform === 'darwin' && process.env.KIN_NO_OPEN !== '1') {
    const child = spawn('/usr/bin/open', [url], { stdio: 'ignore' });
    child.on('error', () => console.log(`Open ${url} in your browser.`));
  }
}

const server = http.createServer((req, res) => {
  res.setHeader('X-Kin-App', marker);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405, { Allow: 'GET, HEAD' }).end(); return; }
  let file;
  try {
    const requested = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const candidate = path.resolve(root, `.${requested === '/' ? '/index.html' : requested}`);
    if (!candidate.startsWith(`${root}${path.sep}`)) { res.writeHead(403).end(); return; }
    file = fs.realpathSync(candidate);
    if (!file.startsWith(`${root}${path.sep}`) || !fs.statSync(file).isFile()) { res.writeHead(403).end(); return; }
  } catch { res.writeHead(404).end('Not found'); return; }
  res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
  res.setHeader('Cache-Control', file.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache');
  res.setHeader('Content-Length', fs.statSync(file).size);
  if (req.method === 'HEAD') { res.end(); return; }
  const stream = fs.createReadStream(file);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
});

function listen(port) {
  const failed = (error) => {
    server.removeListener('listening', ready);
    if (error.code !== 'EADDRINUSE') { console.error(error.message); process.exitCode = 1; return; }
    const probe = http.get({ hostname: '127.0.0.1', port, path: '/', timeout: 1000 }, (response) => {
      response.resume();
      if (response.headers['x-kin-app'] === marker) {
        console.log('Reusing your existing kin preview.');
        openBrowser(port);
      } else next();
    });
    let advanced = false;
    function next() {
      if (advanced) return;
      advanced = true;
      if (port < firstPort + 10) listen(port + 1);
      else { console.error('No free preview port found. Existing services were left unchanged.'); process.exitCode = 1; }
    }
    probe.on('timeout', () => { probe.destroy(); next(); });
    probe.on('error', next);
  };
  const ready = () => {
    server.removeListener('error', failed);
    openBrowser(port);
  };
  server.once('error', failed);
  server.once('listening', ready);
  server.listen(port, '127.0.0.1');
}
listen(firstPort);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
