/** HTTP integration tests exercise the real server over an ephemeral loopback port. */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { request } from 'node:http';
import { createServer } from '../server.js';

const assets = [
  ['/', 'index.html', 'text/html; charset=utf-8'],
  ['/app.js', 'app.js', 'text/javascript; charset=utf-8'],
  ['/board.js', 'board.js', 'text/javascript; charset=utf-8'],
  ['/styles.css', 'styles.css', 'text/css; charset=utf-8'],
];

/** Assert every CSP directive so removing a security restriction is detected. */
function assertSecurityHeaders(headers) {
  assert.equal(headers.get('x-content-type-options'), 'nosniff');
  const directives = headers.get('content-security-policy').split(';').map((value) => value.trim());
  assert.deepEqual(directives, [
    "default-src 'self'", "style-src 'self'", "script-src 'self'",
    "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'",
  ]);
}

/**
 * Send an unnormalized request target; fetch would reject malformed URLs locally.
 * @param {number} port Ephemeral loopback port of the server under test.
 * @param {string} target Raw HTTP request target, including invalid absolute URLs.
 * @returns {Promise<{status: number, body: string, headers: Headers}>} Server response.
 */
function rawRequest(port, target) {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path: target, method: 'GET' }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('error', reject);
      res.on('end', () => resolve({ status: res.statusCode, body, headers: new Headers(res.headers) }));
    });
    req.on('error', reject);
    req.setTimeout(5000, () => req.destroy(new Error('HTTP request timed out')));
    req.end();
  });
}

describe('static server', () => {
  let server;
  let base;

  before(async () => {
    server = createServer();
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    if (!server?.listening) return;
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
      server.closeAllConnections();
    });
  });

  for (const [route, filename, contentType] of assets) {
    describe(route, () => {
      it('GET serves the exact public file with its content type', async () => {
        const response = await fetch(`${base}${route}`);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('content-type'), contentType);
        assert.equal(await response.text(), await readFile(new URL(`../public/${filename}`, import.meta.url), 'utf8'));
      });

      it('GET includes security and no-store headers', async () => {
        const response = await fetch(`${base}${route}`);
        await response.arrayBuffer();
        assertSecurityHeaders(response.headers);
        assert.equal(response.headers.get('cache-control'), 'no-store');
      });

      it('HEAD returns the same metadata without a body', async () => {
        const response = await fetch(`${base}${route}`, { method: 'HEAD' });
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('content-type'), contentType);
        assert.equal(response.headers.get('cache-control'), 'no-store');
        assertSecurityHeaders(response.headers);
        assert.equal(await response.text(), '');
      });

      it('ignores query parameters when resolving the public file', async () => {
        const response = await fetch(`${base}${route}?v=1&file=server.js`);
        assert.equal(response.status, 200);
        assert.equal(await response.text(), await readFile(new URL(`../public/${filename}`, import.meta.url), 'utf8'));
      });
    });
  }

  for (const method of ['POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS']) {
    it(`${method} returns 405 and advertises allowed methods`, async () => {
      const response = await fetch(base, { method });
      assert.equal(response.status, 405);
      assert.equal(response.headers.get('allow'), 'GET, HEAD');
      assert.equal(await response.text(), 'Method not allowed');
      assertSecurityHeaders(response.headers);
    });
  }

  for (const route of [
    '/README.md', '/server.js', '/package.json', '/.git/config', '/missing',
    '/%2e%2e%2fserver.js', '/public/app.js', '/index.html', '/APP.js', '/app.js/extra',
  ]) {
    for (const method of ['GET', 'HEAD']) {
      it(`${method} ${route} returns 404 without exposing repository files`, async () => {
        const response = await fetch(`${base}${route}`, { method });
        assert.equal(response.status, 404);
        assert.equal(await response.text(), method === 'HEAD' ? '' : 'Not found');
        assertSecurityHeaders(response.headers);
      });
    }
  }

  it('returns 400 for a malformed absolute URL received by the server', async () => {
    const response = await rawRequest(server.address().port, 'http://[invalid]/');
    assert.equal(response.status, 400);
    assert.equal(response.body, 'Bad request');
    assertSecurityHeaders(response.headers);
  });
});
