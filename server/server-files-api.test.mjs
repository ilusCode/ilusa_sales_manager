import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startServer } from './server.mjs';
import { freePort, memoryDatabase } from './testing.mjs';

// Who deletes the photos no product uses: this service when it starts, or the files API.

async function cleanUpsOnStart(options) {
  const database = memoryDatabase();
  let cleanUps = 0;
  database.cleanUpFiles = async () => void cleanUps++;
  const service = await startServer({
    port: await freePort(),
    database,
    // This keeps the service from making backups.
    backupsApi: 'http://127.0.0.1:9',
    ...options,
  });
  await service.close();
  return cleanUps;
}

test('without the files API, the service deletes the unused photos when it starts', async () => {
  assert.equal(await cleanUpsOnStart({}), 1);
});

test('with the files API, the service leaves the unused photos to it', async () => {
  assert.equal(await cleanUpsOnStart({ filesApi: 'http://127.0.0.1:9' }), 0);
});
