import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { findFile } from './static.mjs';

test('serves the app files and its screens, and nothing outside its folder', async () => {
  const parent = await mkdtemp(join(tmpdir(), 'static-'));
  const folder = join(parent, 'browser');
  await mkdir(join(folder, 'icons'), { recursive: true });
  await writeFile(join(folder, 'index.html'), '<html>');
  await writeFile(join(folder, 'main-ABCDEFGH.js'), '');
  await writeFile(join(folder, 'icons', 'icon.png'), '');
  await writeFile(join(parent, 'secret.env'), 'PASSWORD=x');
  const index = join(folder, 'index.html');

  assert.equal(await findFile(folder, '/main-ABCDEFGH.js'), join(folder, 'main-ABCDEFGH.js'));
  assert.equal(await findFile(folder, '/icons/icon.png'), join(folder, 'icons', 'icon.png'));
  for (const screen of ['/', '/orders', '/orders/123/edit']) {
    assert.equal(await findFile(folder, screen), index, screen);
  }
  for (const outside of [
    '/../secret.env',
    '/%2e%2e/secret.env',
    '/icons/../../secret.env',
    '/missing.js',
    '/%00',
    '/%E0%A4%A',
  ]) {
    assert.equal(await findFile(folder, outside), undefined, outside);
  }
});
