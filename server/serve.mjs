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

const source = await loadConfig();
if (!process.env.MONGODB_URI) {
  console.error('Falta MONGODB_URI: no está en Infisical ni en el archivo config.env.');
  process.exit(1);
}
if (!(await stat(STATIC_FOLDER).catch(() => null))) {
  console.error('Falta la aplicación compilada: ejecuta «npm run build».');
  process.exit(1);
}
console.log(`Configuración tomada de ${source}.`);

const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT) || 4300;
const server = await startServer({
  uri: process.env.MONGODB_URI,
  host,
  port,
  backupFolder: resolve(process.env.BACKUP_FOLDER || 'backups/auto'),
  staticFolder: STATIC_FOLDER,
});
console.log(`Ilusia escucha en http://${host}:${port}.`);
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    await server.close();
    process.exit(0);
  });
}
