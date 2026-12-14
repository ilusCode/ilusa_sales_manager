/** Serves the built app: its files, and `index.html` for any of its screens. */
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

/** The build names these with a hash of their content, so they never change. */
const HASHED = /-[A-Z0-9]{8,}\.(js|css)$/;

/**
 * The file a path refers to inside `folder`, or `index.html` if it is one of the app's screens;
 * `undefined` if it is not there or points outside the folder.
 */
export async function findFile(folder, pathname) {
  const root = resolve(folder);
  let path;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    return undefined;
  }
  if (path.includes('\0')) return undefined;
  const file = resolve(join(root, normalize(path)));
  if (file !== root && !file.startsWith(root + sep)) return undefined;
  if (await isFile(file)) return file;
  // A screen, such as /orders/123: the app shows it. A missing file, such as /x.js, is not.
  return extname(path) ? undefined : join(root, 'index.html');
}

export async function serveFile(folder, pathname, request, response) {
  const file = await findFile(folder, pathname);
  if (!file) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return response.end('Not found.');
  }
  const content = await readFile(file);
  response.writeHead(200, {
    'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
    'Content-Length': content.length,
    // Everything else is checked every time, so updates arrive.
    'Cache-Control': HASHED.test(file) ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  response.end(request.method === 'HEAD' ? undefined : content);
}

async function isFile(path) {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}
