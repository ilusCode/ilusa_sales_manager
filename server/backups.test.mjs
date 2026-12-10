import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { createBackups, idsToKeep } from './backups.mjs';

let folder;
let state;
let restored;
let backups;

const data = (changes) => ({ products: [], sales: [], customers: [], images: [], ...changes });

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'backups-'));
  restored = { files: [] };
  state = { revision: 1, data: data({ sales: [{ id: 'a' }] }) };
  backups = createBackups(
    {
      dump: async () => structuredClone(state),
      readFile: async (id) => ({ type: 'image/png', data: Buffer.from(`image ${id}`) }),
      restoreFile: async (id, type, content) => restored.files.push([id, type, content.toString()]),
      restore: async (data) => {
        restored.data = data;
        return 99;
      },
    },
    folder,
  );
});

afterEach(() => rm(folder, { recursive: true }));

// The names have milliseconds; two backups never take less in practice.
const pause = () => new Promise((resolve) => setTimeout(resolve, 5));

test('only makes a backup if something changed', async () => {
  assert.equal(await backups.create(), true);
  assert.equal(await backups.create(), false);
  state.revision++;
  await pause();
  assert.equal(await backups.create(), true);
  const { backups: list, failed } = await backups.list();
  assert.equal(list.length, 2);
  assert.equal(failed, false);
  assert.ok(list[0].date > list[1].date);
  assert.equal(list[0].sales, 1);
});

test('restores the data and its images, and backs up what there was', async () => {
  state.data = data({ images: [{ id: 'p', files: ['x', '../y'] }] });
  await backups.create();
  const [{ id }] = (await backups.list()).backups;
  state = { revision: 2, data: data() };
  await pause();
  assert.equal(await backups.restore(id), 99);
  assert.deepEqual(restored.data.images, [{ id: 'p', files: ['x', '../y'] }]);
  assert.deepEqual(restored.files, [['x', 'image/png', 'image x']]);
  assert.equal((await backups.list()).backups.length, 2);
});

test('rejects unknown backups', async () => {
  await backups.create();
  for (const id of ['../x', undefined, '2026-01-01T00-00-00-000Z']) {
    await assert.rejects(backups.restore(id));
  }
  assert.equal(restored.data, undefined);
});

test('ignores damaged and unrelated files', async () => {
  await backups.create();
  await writeFile(join(folder, '2026-01-01T00-00-00-000Z.json.gz'), 'damaged');
  await writeFile(join(folder, 'notes.txt'), '');
  state.revision++;
  await pause();
  await backups.create();
  assert.equal((await backups.list()).backups.length, 2);
  assert.equal((await readdir(folder)).length, 5);
});

test('says when it could not back up', async () => {
  state = null;
  await assert.rejects(backups.create());
  assert.equal((await backups.list()).failed, true);
});

test('keeps the newest, one a day and one a month', () => {
  const ids = [];
  for (let day = 0; day < 800; day++) {
    for (const hour of [18, 19, 20]) {
      const date = new Date(Date.UTC(2024, 0, 1 + day, hour));
      ids.push(date.toISOString().replace(/[:.]/g, '-'));
    }
  }
  const keep = idsToKeep(ids);
  assert.deepEqual(keep.slice(0, 20), ids.slice(-20).reverse());
  // Seven of the days are among the newest 20; the first month is among the days.
  assert.ok(keep.length <= 20 + 30 + 12);
  assert.ok(keep.some((id) => id < '2025-05'));
  assert.deepEqual(idsToKeep(ids.slice(0, 5)).sort(), ids.slice(0, 5));
});
