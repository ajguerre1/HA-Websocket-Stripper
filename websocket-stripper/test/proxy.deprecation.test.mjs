// The HTTP passthrough raises no deprecation warning.
//
// http-proxy 1.18.1 called `util._extend` (DEP0060) on the first proxied request, so on Node 26
// every boot logged a deprecation warning, and a later Node that removes the API would break
// the proxy outright. A deprecation in the HTTP path is the early notice of that break, so
// this fails on any of them, not only DEP0060.

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import http from 'node:http';
import { getFreePort } from './mock-ha.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const PROXY = path.join(DIR, '..', 'ha_ws_trim_proxy.mjs');

describe('the HTTP passthrough raises no deprecation warning', () => {
  let ha, proxy, port, stderr = '';

  before(async () => {
    const haPort = await getFreePort();
    port = await getFreePort();
    // A stand-in HA for plain HTTP. The allowlist never builds (no ws), which is fine:
    // HTTP passthrough serves regardless, and that is the path under test.
    ha = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('HA_OK'); });
    await new Promise((r) => ha.listen(haPort, '127.0.0.1', r));
    proxy = spawn(process.execPath, [PROXY], {
      env: {
        ...process.env, HA_BASE: `http://127.0.0.1:${haPort}`, HA_TOKEN: 't',
        DASH_PATHS: 'd', PORT: String(port), SUPERVISOR_TOKEN: '',
        // Node must print the warning, not hide it, for this test to see it.
        NODE_OPTIONS: '', NODE_NO_WARNINGS: '',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    proxy.stderr.on('data', (d) => { stderr += d; });
    await new Promise((r) => setTimeout(r, 1200));
  });
  after(async () => { proxy?.kill(); await new Promise((r) => ha.close(r)); });

  it('proxies a request without a deprecation warning', async () => {
    const body = await new Promise((resolve, reject) => {
      http.get({ host: '127.0.0.1', port, path: '/' }, (res) => {
        let b = ''; res.on('data', (d) => { b += d; }); res.on('end', () => resolve(b));
      }).on('error', reject);
    });
    assert.equal(body, 'HA_OK', 'the request went through to HA');
    // Node emits a deprecation warning on the next tick, after the call that triggers it.
    await new Promise((r) => setTimeout(r, 200));
    assert.doesNotMatch(stderr, /DeprecationWarning|\[DEP\d+\]/, `the proxy logged a deprecation:\n${stderr}`);
  });
});
