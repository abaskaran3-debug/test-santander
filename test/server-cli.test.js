/** CLI regression tests use child processes so exits cannot terminate the runner. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';

/**
 * Run the CLI with explicit network settings and collect both output streams.
 * A deadline rejects hung commands rather than treating a forced kill as success.
 * @param {object} env Overrides for the child's environment variables.
 * @returns {Promise<{code: number, signal: string|null, stdout: string, stderr: string}>}
 */
function runServer(env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [fileURLToPath(new URL('../server.js', import.meta.url))], {
      env: { ...process.env, HOST: '127.0.0.1', ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('Server CLI did not exit within five seconds'));
    }, 5000);
    child.stdout.setEncoding('utf8').on('data', (data) => { stdout += data; });
    child.stderr.setEncoding('utf8').on('data', (data) => { stderr += data; });
    child.once('error', (error) => { clearTimeout(timer); reject(error); });
    child.once('close', (code, signal) => {
      clearTimeout(timer);
      resolve({ code, signal, stdout, stderr });
    });
  });
}

describe('server CLI', () => {
  for (const [label, port] of [
    ['nonnumeric', 'abc'], ['empty', ''], ['zero', '0'], ['negative', '-1'],
    ['above maximum', '65536'], ['fractional', '3000.5'], ['infinite', 'Infinity'],
  ]) {
    it(`rejects a ${label} PORT before binding`, async () => {
      const result = await runServer({ PORT: port });
      assert.equal(result.code, 1);
      assert.equal(result.signal, null);
      assert.match(result.stderr, /PORT must be an integer between 1 and 65535/);
      assert.equal(result.stdout, '');
    });
  }

  it('reports an occupied port and exits unsuccessfully', async (t) => {
    // Reserve an OS-assigned port for the whole test, avoiding fixed-port races.
    const occupied = createServer();
    t.after(() => new Promise((resolve, reject) => {
      occupied.close((error) => error ? reject(error) : resolve());
    }));
    occupied.listen(0, '127.0.0.1');
    await once(occupied, 'listening');
    const result = await runServer({ PORT: String(occupied.address().port) });
    assert.equal(result.code, 1);
    assert.equal(result.signal, null);
    assert.match(result.stderr, /Cannot start demo:.*EADDRINUSE/);
    assert.equal(result.stdout, '');
  });
});
