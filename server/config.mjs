/**
 * Where `npm start` gets its settings (`MONGODB_URI`, `BACKUP_FOLDER`): from Infisical first, and
 * from the `config.env` file only when Infisical cannot be reached.
 */
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';

/**
 * Runs a command and resolves with what it printed. Rejects with the error, which carries
 * `code` and `stderr`.
 */
function run(command, args) {
  return new Promise((resolve, reject) => {
    execFile(
      command,
      args,
      // Nothing about the project leaves for Infisical's own telemetry.
      { timeout: 20_000, env: { ...process.env, INFISICAL_DISABLE_TELEMETRY: '1' } },
      (error, stdout, stderr) =>
        error ? reject(Object.assign(error, { stderr })) : resolve(stdout),
    );
  });
}

/**
 * Reads an environment's secrets with the `infisical` command. The project is the one in
 * `.infisical.yaml`; the server and the session are the ones saved by `infisical login`.
 * Gives the values, or the reason it could not.
 */
export async function readInfisical(env, exec = run) {
  try {
    const out = await exec('infisical', ['export', `--env=${env}`, '--format=dotenv', '--silent']);
    return { values: { ...parseEnv(out) } };
  } catch (error) {
    if (error.code === 'ENOENT') return { error: 'no está instalado el comando infisical' };
    const reason =
      String(error.stderr ?? '')
        .trim()
        .split('\n')[0] || error.message;
    return { error: reason };
  }
}

/**
 * Fills `process.env` (without replacing what is already set) and says where the settings came
 * from: `Infisical (dev)`, `config.env`, or null when neither worked.
 */
export async function loadConfig({
  env = process.env.INFISICAL_ENV || 'dev',
  file = 'config.env',
  exec = run,
  target = process.env,
  warn = console.warn,
} = {}) {
  const result = await readInfisical(env, exec);
  if (result.values) {
    for (const [key, value] of Object.entries(result.values)) target[key] ??= value;
    return `Infisical (${env})`;
  }
  warn(`No se pudo leer la configuración de Infisical: ${result.error}.`);
  try {
    for (const [key, value] of Object.entries(parseEnv(await readFile(file, 'utf8'))))
      target[key] ??= value;
    return file;
  } catch {
    return null;
  }
}
