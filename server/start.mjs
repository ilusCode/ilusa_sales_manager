/** `npm start`: starts the MongoDB service and the app. */
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { loadConfig } from './config.mjs';
import { startServer } from './server.mjs';

// The same port as in `proxy.conf.json`.
const PORT = 4300;

const source = await loadConfig();
if (!process.env.MONGODB_URI) {
  console.error('Falta MONGODB_URI: no está en Infisical ni en el archivo config.env.');
  process.exit(1);
}
console.log(`Configuración tomada de ${source}.`);

await startServer({
  uri: process.env.MONGODB_URI,
  port: PORT,
  backupFolder: resolve(process.env.BACKUP_FOLDER || 'backups/auto'),
});

const { MONGODB_URI: _, ...env } = process.env;
const app = spawn(
  process.execPath,
  ['node_modules/@angular/cli/bin/ng.js', 'serve', ...process.argv.slice(2)],
  { stdio: 'inherit', env },
);
app.on('exit', (code) => process.exit(code ?? 0));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => app.kill(signal));
