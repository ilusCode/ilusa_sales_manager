import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';
import { InvalidData } from './database.mjs';

const INTERVAL = 10 * 60 * 1000;
/** `2026-12-09T23-50-00-000Z.json.gz`; colons are not allowed in every file system. */
const FILE = /^(\d{4}-\d\d-\d\d)T(\d\d)-(\d\d)-(\d\d-\d{3}Z)\.json\.gz$/;
/** Also keeps anything in an id from being taken as a path. */
const IMAGE_ID = /^[\w-]+$/;

const compress = promisify(gzip);
const decompress = promisify(gunzip);

/**
 * Copies of the database in a folder: one compressed file for each, and the images apart, so each
 * one is only saved once.
 */
export function createBackups(database, folder) {
  const imageFolder = join(folder, 'images');
  /** What has already been read of each backup, which never changes. */
  const summaries = new Map();
  let failed = false;
  let timer;

  // One at a time, so a backup is never made halfway through a restore.
  let queue = Promise.resolve();
  function enqueue(task) {
    const result = queue.then(task);
    queue = result.catch(() => {});
    return result;
  }

  async function read(id) {
    const content = await readFile(join(folder, `${id}.json.gz`));
    return JSON.parse((await decompress(content)).toString());
  }

  async function summarize(id) {
    if (!summaries.has(id)) {
      const { revision, data } = await read(id);
      summaries.set(id, {
        id,
        date: dateOf(id).toISOString(),
        revision,
        products: data.products.length,
        sales: data.sales.length,
        customers: data.customers.length,
        images: imageIds(data),
      });
    }
    return summaries.get(id);
  }

  /** From newest to oldest. The damaged ones are left out. */
  async function readAll() {
    await mkdir(imageFolder, { recursive: true, mode: 0o700 });
    const ids = (await readdir(folder))
      .filter((name) => FILE.test(name))
      .map((name) => name.replace('.json.gz', ''))
      .sort()
      .reverse();
    const results = await Promise.allSettled(ids.map(summarize));
    results.forEach((r, i) => {
      if (r.reason) console.error(`El respaldo ${ids[i]} está dañado:`, r.reason.message);
    });
    const backups = results.filter((r) => r.value).map((r) => r.value);
    return { backups, damaged: backups.length < ids.length };
  }

  /** Writes it under another name first, so it is never left halfway. */
  async function write(path, content) {
    await writeFile(`${path}.part`, content, { mode: 0o600, flush: true });
    await rename(`${path}.part`, path);
  }

  /** The file of each image, by id; the extension is its type. */
  async function imageFiles() {
    const names = (await readdir(imageFolder)).filter((name) => !name.endsWith('.part'));
    return new Map(names.map((name) => [name.split('.')[0], name]));
  }

  async function saveImages(ids) {
    const saved = await imageFiles();
    for (const id of ids.filter((id) => !saved.has(id))) {
      const image = await database.readFile(id);
      if (image) await write(join(imageFolder, `${id}.${image.type.split('/')[1]}`), image.data);
    }
  }

  async function prune() {
    const { backups, damaged } = await readAll();
    const keep = new Set(idsToKeep(backups.map((b) => b.id)));
    for (const { id } of backups) {
      if (keep.has(id)) continue;
      await rm(join(folder, `${id}.json.gz`));
      summaries.delete(id);
    }
    // There is no way to know which images the damaged ones need.
    if (damaged) return;
    const used = new Set(backups.filter((b) => keep.has(b.id)).flatMap((b) => b.images));
    for (const [id, name] of await imageFiles()) {
      if (!used.has(id)) await rm(join(imageFolder, name));
    }
  }

  async function createNow() {
    const { revision, data } = await database.dump();
    const [latest] = (await readAll()).backups;
    if (latest?.revision === revision) return false;
    await saveImages(imageIds(data));
    const id = new Date().toISOString().replace(/[:.]/g, '-');
    const content = JSON.stringify({ version: 1, revision, data });
    await write(join(folder, `${id}.json.gz`), await compress(content));
    // Makes sure it can be read before deleting any other.
    await summarize(id);
    await prune();
    return true;
  }

  /** Makes a backup, unless nothing changed since the last one; returns whether it did. */
  async function create() {
    try {
      const created = await enqueue(createNow);
      failed = false;
      return created;
    } catch (error) {
      failed = true;
      throw error;
    }
  }

  function createQuietly() {
    create().catch((e) => console.error('No se pudo hacer el respaldo:', e.message));
  }

  return {
    create,

    list: async () => {
      const { backups } = await readAll();
      return { folder, failed, backups: backups.map(({ images, revision, ...b }) => b) };
    },

    /**
     * Leaves the database as it was in that backup and returns the new revision. Backs up what is
     * there first, so it can be undone.
     */
    restore: (id) =>
      enqueue(async () => {
        const { backups } = await readAll();
        if (!backups.some((b) => b.id === id)) throw new InvalidData('The backup does not exist.');
        // Read first, in case it is one of those that are deleted when making the new one.
        const { data } = await read(id);
        const files = await imageFiles();
        const images = [];
        for (const imageId of imageIds(data)) {
          const name = files.get(imageId);
          if (!name) continue;
          images.push([imageId, name.split('.')[1], await readFile(join(imageFolder, name))]);
        }
        await createNow();
        for (const [imageId, extension, content] of images) {
          await database.restoreFile(imageId, `image/${extension}`, content);
        }
        return database.restore(data);
      }),

    /** Backs up now and then every ten minutes. */
    start() {
      createQuietly();
      timer = setInterval(createQuietly, INTERVAL);
    },

    async stop() {
      clearInterval(timer);
      await queue;
    },
  };
}

/**
 * The newest 20, the last one of each of the 30 most recent days, and the last one of each of the
 * 12 most recent months. Counts only the days that have backups, so time alone deletes none.
 */
export function idsToKeep(ids) {
  const newest = [...ids].sort((a, b) => b.localeCompare(a));
  const lastOfEach = (period, max) => {
    const last = new Map();
    for (const id of newest) if (!last.has(period(id))) last.set(period(id), id);
    return [...last.values()].slice(0, max);
  };
  const day = (id) => dateOf(id).toLocaleDateString('sv');
  return [
    ...new Set([
      ...newest.slice(0, 20),
      ...lastOfEach(day, 30),
      ...lastOfEach((id) => day(id).slice(0, 7), 12),
    ]),
  ];
}

function dateOf(id) {
  const [, day, hours, minutes, seconds] = `${id}.json.gz`.match(FILE);
  return new Date(`${day}T${hours}:${minutes}:${seconds.replace('-', '.')}`);
}

function imageIds(data) {
  return data.images.flatMap((i) => i.files).filter((id) => IMAGE_ID.test(id));
}
