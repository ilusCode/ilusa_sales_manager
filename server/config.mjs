/**
 * Where `npm start` gets its settings (`MONGODB_URI`, `BACKUP_FOLDER`), in this order:
 *
 * 0. On the server, Infisical's API, with the server's machine identity, whose keys come in
 *    environment variables.
 * 1. Infisical, with the app's own machine identity, whose keys are in the macOS Keychain. It does
 *    not expire.
 * 2. Infisical, with the person's session from `infisical login`, which does expire.
 * 3. The `config.env` file, when Infisical cannot be reached.
 */
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';

/** The Keychain service holding `client-id`, `client-secret` and `domain`. */
export const KEYCHAIN_SERVICE = 'ilusia-infisical';

/**
 * Runs a command with some extra environment variables and resolves with what it printed. Rejects
 * with the error, which carries `code` and `stderr`.
 */
function run(command, args, extraEnv = {}) {
  return new Promise((resolve, reject) => {
    execFile(
      command,
      args,
      {
        timeout: 20_000,
        // Nothing about the project leaves for Infisical's own telemetry.
        env: { ...process.env, ...extraEnv, INFISICAL_DISABLE_TELEMETRY: '1' },
      },
      (error, stdout, stderr) =>
        error ? reject(Object.assign(error, { stderr })) : resolve(stdout),
    );
  });
}

/**
 * Why a command failed, to tell the person: the server's `Message:` line when there is one,
 * otherwise the first line it printed. Without a final period, which the warning adds.
 */
export function reason(error, command = 'infisical') {
  if (error.code === 'ENOENT') return `no está instalado el comando ${command}`;
  const lines = String(error.stderr ?? '')
    .trim()
    .split('\n');
  const message = lines.find((line) => line.startsWith('Message:'))?.slice(8) ?? lines[0];
  return message.trim().replace(/\.$/, '') || error.message;
}

/** One Keychain entry of the app, or null when it is not there. */
async function keychain(account, exec) {
  try {
    const value = await exec('security', [
      'find-generic-password',
      '-s',
      KEYCHAIN_SERVICE,
      '-a',
      account,
      '-w',
    ]);
    return value.trim() || null;
  } catch {
    return null;
  }
}

/** The project ID in `.infisical.yaml`, which a machine identity must be given. */
export async function projectId(file = '.infisical.yaml') {
  try {
    return (await readFile(file, 'utf8')).match(/^[ \t]*project-id:[ \t]*(\S+)/m)?.[1] ?? null;
  } catch {
    return null;
  }
}

/**
 * Signs in with the machine identity whose keys are in the Keychain and gives the access token
 * and the server, null when the keys are not there, or the reason it failed.
 */
export async function machineLogin(exec = run) {
  const [id, secret, domain] = await Promise.all(
    ['client-id', 'client-secret', 'domain'].map((account) => keychain(account, exec)),
  );
  if (!id || !secret) return null;
  // Without its own server, the command would send the keys to Infisical's cloud.
  if (!domain) return { error: `falta la entrada «domain» de ${KEYCHAIN_SERVICE} en el Llavero` };
  try {
    // The keys go in environment variables, which other programs cannot list as they can arguments.
    const token = await exec(
      'infisical',
      ['login', '--method=universal-auth', '--plain', '--silent'],
      {
        INFISICAL_DOMAIN: domain,
        INFISICAL_UNIVERSAL_AUTH_CLIENT_ID: id,
        INFISICAL_UNIVERSAL_AUTH_CLIENT_SECRET: secret,
      },
    );
    return { token: token.trim(), domain };
  } catch (error) {
    return { error: reason(error) };
  }
}

/**
 * Reads an environment's secrets with the `infisical` command. With `login`, as the machine
 * identity; without it, with the session saved by `infisical login` and the project in
 * `.infisical.yaml`. Gives the values, or the reason it could not.
 */
export async function readInfisical(env, exec = run, login = null, project = null) {
  const args = ['export', `--env=${env}`, '--format=dotenv', '--silent'];
  const extraEnv = {};
  if (login) {
    if (!project) return { error: 'falta project-id en .infisical.yaml' };
    args.push(`--projectId=${project}`);
    Object.assign(extraEnv, {
      INFISICAL_DOMAIN: login.domain,
      INFISICAL_UNIVERSAL_AUTH_ACCESS_TOKEN: login.token,
    });
  }
  try {
    return { values: { ...parseEnv(await exec('infisical', args, extraEnv)) } };
  } catch (error) {
    return { error: reason(error) };
  }
}

/**
 * Reads an environment's secrets through Infisical's API, with the machine identity whose keys are
 * in `INFISICAL_CLIENT_ID` and `INFISICAL_CLIENT_SECRET`, at `INFISICAL_DOMAIN`. It is how the
 * server reads them, where there is no Keychain nor `infisical` command. Gives the values, null
 * when the keys are not set, or the reason it could not.
 */
export async function readInfisicalApi(env, project, keys = process.env, request = fetch) {
  const { INFISICAL_CLIENT_ID: clientId, INFISICAL_CLIENT_SECRET: clientSecret } = keys;
  if (!clientId || !clientSecret) return null;
  // Without its own server, the keys would go to Infisical's cloud.
  if (!keys.INFISICAL_DOMAIN) return { error: 'falta INFISICAL_DOMAIN' };
  if (!project) return { error: 'falta project-id en .infisical.yaml' };
  let base = keys.INFISICAL_DOMAIN;
  while (base.endsWith('/')) base = base.slice(0, -1);
  try {
    const login = await request(`${base}/api/v1/auth/universal-auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId, clientSecret }),
    });
    if (!login.ok) return { error: `Infisical respondió ${login.status} al entrar` };
    const { accessToken } = await login.json();
    const query = new URLSearchParams({
      projectId: project,
      environment: env,
      secretPath: '/',
      viewSecretValue: 'true',
      expandSecretReferences: 'true',
    });
    const response = await request(`${base}/api/v4/secrets?${query}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) return { error: `Infisical respondió ${response.status} al leer` };
    const { secrets = [] } = await response.json();
    return { values: Object.fromEntries(secrets.map((s) => [s.secretKey, s.secretValue])) };
  } catch (error) {
    return { error: error.cause?.message ?? error.message };
  }
}

/**
 * Fills `process.env` (without replacing what is already set) and says where the settings came
 * from, such as `Infisical (dev, llave de la app)`, or null when nothing worked.
 */
export async function loadConfig({
  env = process.env.INFISICAL_ENV || 'dev',
  file = 'config.env',
  projectFile = '.infisical.yaml',
  exec = run,
  target = process.env,
  warn = console.warn,
  request = fetch,
} = {}) {
  const fill = (values) => {
    for (const [key, value] of Object.entries(values)) target[key] ??= value;
  };

  const server = await readInfisicalApi(env, await projectId(projectFile), target, request);
  // Nothing else needs the key once it was used.
  delete target.INFISICAL_CLIENT_SECRET;
  if (server?.values) {
    fill(server.values);
    return `Infisical (${env}, llave del servidor)`;
  }
  if (server?.error) warn(`No se pudo leer Infisical con la llave del servidor: ${server.error}.`);

  const login = await machineLogin(exec);
  if (login?.token) {
    const result = await readInfisical(env, exec, login, await projectId(projectFile));
    if (result.values) {
      fill(result.values);
      return `Infisical (${env}, llave de la app)`;
    }
    warn(`No se pudo leer Infisical con la llave de la app: ${result.error}.`);
  } else if (login?.error) {
    warn(`No se pudo entrar a Infisical con la llave de la app: ${login.error}.`);
  }

  const result = await readInfisical(env, exec);
  if (result.values) {
    fill(result.values);
    return `Infisical (${env}, tu sesión)`;
  }
  warn(`No se pudo leer la configuración de Infisical: ${result.error}.`);

  try {
    fill(parseEnv(await readFile(file, 'utf8')));
    return file;
  } catch {
    return null;
  }
}
