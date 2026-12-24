// Lets a phone on the same network use the local API, and nothing else on this computer.
//
// `wrangler dev --ip 0.0.0.0` would be shorter, but wrangler also serves its debug tools on that
// port (/cdn-cgi/local/explorer reads and writes the local database). Its check of the Host header
// does not stop anyone on the network, who can send any header. So wrangler keeps listening on
// this computer only, and this proxy passes on just the paths the app uses.
import { createServer, request } from 'node:http';

/** The path to pass on, or null when the phone has no business there. */
export function allowedPath(url) {
  let parsed;
  try {
    // Resolves `..` first, so /api/../cdn-cgi is judged by where it leads.
    parsed = new URL(url, 'http://phone');
  } catch {
    return null;
  }
  const { pathname, search } = parsed;
  return pathname === '/health' || pathname.startsWith('/api/') ? pathname + search : null;
}

/** Listens on `host`:`port` and passes allowed requests on to `apiPort` on this computer. */
export function startPhoneProxy({ host, port, apiPort = port }) {
  const server = createServer((req, res) => {
    const path = allowedPath(req.url ?? '');
    if (path === null) {
      res.writeHead(404).end();
      return;
    }
    const upstream = request({ host: '127.0.0.1', port: apiPort, path, method: req.method, headers: req.headers }, (answer) => {
      res.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(res);
    });
    upstream.on('error', () => (res.headersSent ? res.destroy() : res.writeHead(502).end()));
    res.on('close', () => upstream.destroy());
    req.pipe(upstream);
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve(server));
  });
}
