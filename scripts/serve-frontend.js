import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_DIR = path.join(__dirname, '../frontend');

const PORT = 3005;

const TARGETS = {
  auth: 'http://localhost:4001',
  platform: 'http://localhost:4010',
  expense: 'http://localhost:4002',
  gst: 'http://localhost:4003',
};

// Route mapper
function getTarget(url) {
  if (url.startsWith('/api/auth/health')) {
    return { host: TARGETS.auth, path: '/health' };
  }
  if (url.startsWith('/api/auth')) {
    return { host: TARGETS.auth, path: url };
  }
  if (url.startsWith('/api/vendors')) {
    return { host: TARGETS.platform, path: url };
  }
  if (url.startsWith('/api/platform/health')) {
    return { host: TARGETS.platform, path: '/health/live' };
  }
  if (url.startsWith('/api/expenses/health')) {
    return { host: TARGETS.expense, path: '/health' };
  }
  if (url.startsWith('/api/expenses') || url.startsWith('/api/approvals') || url.startsWith('/api/invoices')) {
    return { host: TARGETS.expense, path: url };
  }
  if (url.startsWith('/api/gst/health')) {
    return { host: TARGETS.gst, path: '/health' };
  }
  if (url.startsWith('/api/gst')) {
    return { host: TARGETS.gst, path: url };
  }
  return null;
}

const server = http.createServer((req, res) => {
  const target = getTarget(req.url);

  if (target) {
    // Proxy request
    const targetUrl = new URL(target.path, target.host);
    const options = {
      hostname: targetUrl.hostname,
      port: targetUrl.port,
      path: targetUrl.pathname + targetUrl.search,
      method: req.method,
      headers: {
        ...req.headers,
        host: targetUrl.host,
      },
    };

    const proxyReq = http.request(options, (proxyRes) => {
      res.writeHead(proxyRes.statusCode, proxyRes.headers);
      proxyRes.pipe(res, { end: true });
    });

    proxyReq.on('error', (err) => {
      console.error(`Proxy error for ${req.url}:`, err.message);
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Bad Gateway', message: err.message }));
    });

    req.pipe(proxyReq, { end: true });
    return;
  }

  // Serve static files
  let filePath = req.url === '/' || req.url === '' ? '/index.html' : req.url;
  // Strip query parameters
  filePath = filePath.split('?')[0];
  const fullPath = path.join(FRONTEND_DIR, filePath);

  // Security check: ensure path is inside FRONTEND_DIR
  if (!fullPath.startsWith(FRONTEND_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('Forbidden');
    return;
  }

  fs.stat(fullPath, (err, stats) => {
    if (err || !stats.isFile()) {
      // Fallback to index.html for SPA routing
      const indexHtmlPath = path.join(FRONTEND_DIR, 'index.html');
      fs.readFile(indexHtmlPath, (readErr, content) => {
        if (readErr) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('Not Found');
        } else {
          res.writeHead(200, { 'Content-Type': 'text/html' });
          res.end(content);
        }
      });
      return;
    }

    // Determine content type
    let contentType = 'text/plain';
    if (filePath.endsWith('.html')) contentType = 'text/html';
    else if (filePath.endsWith('.css')) contentType = 'text/css';
    else if (filePath.endsWith('.js')) contentType = 'application/javascript';
    else if (filePath.endsWith('.json')) contentType = 'application/json';
    else if (filePath.endsWith('.png')) contentType = 'image/png';
    else if (filePath.endsWith('.jpg') || filePath.endsWith('.jpeg')) contentType = 'image/jpeg';

    fs.readFile(fullPath, (readErr, content) => {
      if (readErr) {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end('Internal Server Error');
      } else {
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(content);
      }
    });
  });
});

server.listen(PORT, () => {
  console.log(`Frontend dev proxy server running at http://localhost:${PORT}`);
});
