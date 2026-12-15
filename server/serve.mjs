/**
 * `npm run serve`, on the server: the built app and the service together, for the devices of the
 * Tailscale network. Run `npm run build` first. It listens on `HOST` and `PORT`, this computer's
 * port 4300 by default; `tailscale serve` publishes it.
 */
import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { loadConfig } from './config.mjs';
import { startServer } from './server.mjs';

const STATIC_FOLDER = resolve('dist/ilusia-sales-manager/browser');
/**
 * How long it waits before giving up, so the container's restarts do not try a wrong key again and
 * again: Infisical locks it for a while after several tries.
 */
const RETRY_AFTER = 60_000;

/** Says why it cannot start and, after a while, stops. */
async function fail(message) {
  console.error(message);
  await new Promise((done) => setTimeout(done, RETRY_AFTER));
  process.exit(1);
}

const source = await loadConfig();
if (!process.env.MONGODB_URI) {
  await fail('Falta MONGODB_URI: no está en Infisical ni en el archivo config.env.');
}
if (!(await stat(STATIC_FOLDER).catch(() => null))) {
  await fail('Falta la aplicación compilada: ejecuta «npm run build».');
}
console.log(`Configuración tomada de ${source}.`);
if (process.env.FILES_API_URL) {
  console.log(`Las fotos se guardan con la API de fotos en ${process.env.FILES_API_URL}.`);
}
if (process.env.BACKUPS_API_URL) {
  console.log(`Los respaldos los hace la API de respaldos en ${process.env.BACKUPS_API_URL}.`);
}
if (process.env.AUTH_API_URL) {
  console.log(
    `El inicio de sesión lo hace la API de inicio de sesión en ${process.env.AUTH_API_URL}.`,
  );
}
if (process.env.DATA_API_URL) {
  console.log(`Los datos los guarda la API de datos en ${process.env.DATA_API_URL}.`);
}

const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT) || 4300;
const server = await startServer({
  uri: process.env.MONGODB_URI,
  host,
  port,
  backupFolder: resolve(process.env.BACKUP_FOLDER || 'backups/auto'),
  filesApi: process.env.FILES_API_URL || undefined,
  backupsApi: process.env.BACKUPS_API_URL || undefined,
  authApi: process.env.AUTH_API_URL || undefined,
  dataApi: process.env.DATA_API_URL || undefined,
  staticFolder: STATIC_FOLDER,
});
console.log(`Ilusia escucha en http://${host}:${port}.`);
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    await server.close();
    process.exit(0);
  });
}
