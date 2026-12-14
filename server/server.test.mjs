import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allowedHost } from './server.mjs';

test('serves this computer and addresses and Tailscale names, but not other domains', () => {
  for (const host of [
    'localhost',
    '127.0.0.1',
    '[::1]',
    '192.168.50.20',
    '100.64.0.1',
    '[fe80::1]',
    'tienda.example-tailnet.ts.net',
  ]) {
    assert.equal(allowedHost(host), true, host);
  }
  for (const host of [
    'evil.example',
    'localhost.evil.example',
    '192.168.1.1.nip.io',
    'ts.net.evil.example',
  ]) {
    assert.equal(allowedHost(host), false, host);
  }
});
