import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { after, before, test } from 'node:test';
import { allowedPath, startPhoneProxy } from './phone-proxy.mjs';

test('passes on what the app uses', () => {
  assert.equal(allowedPath('/health'), '/health');
  assert.equal(allowedPath('/api/foods?q=egg'), '/api/foods?q=egg');
  assert.equal(allowedPath('/api/auth/sign-in/email'), '/api/auth/sign-in/email');
});

test("refuses wrangler's debug tools, also behind a disguised path", () => {
  const explorer = '/cdn-cgi/local/explorer/api/d1/database';
  for (const url of [
    explorer,
    '/',
    '/api',
    `/api/..${explorer}`,
    `/api/%2e%2e${explorer}`,
    `/api/%2E%2e/${explorer}`,
    `/api\\..${explorer}`,
    `//api${explorer}`,
    `http://localhost:8787${explorer}`,
    'http://',
  ]) {
    assert.equal(allowedPath(url), null, url);
  }
});

let api;
let proxy;
const seen = [];
before(async () => {
  api = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      seen.push(req.url);
      res.writeHead(201, { 'Set-Cookie': ['a=1', 'b=2'], 'X-Got': `${req.method} ${req.headers.cookie} ${body.length}` }).end('made');
    });
  });
  await new Promise((resolve) => api.listen(0, '127.0.0.1', resolve));
  proxy = await startPhoneProxy({ host: '127.0.0.1', port: 0, apiPort: api.address().port });
});
after(() => {
  proxy.close();
  api.close();
});

/** `fetch` tidies up the path before sending it; this sends it as written. */
function send(path, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port: proxy.address().port, path, method, headers, agent: false }, (res) => {
      let text = '';
      res.on('data', (chunk) => (text += chunk));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

test('keeps method, headers, a photo-sized body and both cookies', async () => {
  const res = await send('/api/x', { method: 'POST', headers: { Cookie: 's=1' }, body: 'x'.repeat(1_500_000) });
  assert.deepEqual([res.status, res.text, res.headers['x-got']], [201, 'made', 'POST s=1 1500000']);
  assert.deepEqual(res.headers['set-cookie'], ['a=1', 'b=2']);
});

test('never lets a refused request reach the API', async () => {
  seen.length = 0;
  const res = await send('/api/../cdn-cgi/local/explorer/api/d1/database', { headers: { Host: 'localhost:8787' } });
  assert.equal(res.status, 404);
  assert.deepEqual(seen, []);
});
