import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from '../server.js';

test('static server serves only public assets with safe headers', async (t) => {
  const server = createServer();
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const [asset, contentType] of [['/', 'text/html'], ['/app.js', 'text/javascript'], ['/board.js', 'text/javascript'], ['/styles.css', 'text/css']]) {
    const response = await fetch(`${base}${asset}`);
    assert.equal(response.status, 200);
    assert.ok(response.headers.get('content-type').startsWith(contentType));
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.match(response.headers.get('content-security-policy'), /default-src 'self'/);
    assert.ok((await response.text()).length > 0);
  }
  const head = await fetch(base, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  assert.equal((await fetch(`${base}/styles.css?v=1`)).status, 200);
  for (const asset of ['/README.md', '/server.js', '/package.json', '/.git/config', '/missing', '/%2e%2e%2fserver.js']) {
    assert.equal((await fetch(`${base}${asset}`)).status, 404);
  }
  const post = await fetch(base, { method: 'POST' });
  assert.equal(post.status, 405);
  assert.equal(post.headers.get('allow'), 'GET, HEAD');
});
