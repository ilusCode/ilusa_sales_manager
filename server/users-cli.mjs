/**
 * `npm run users`: manages the users from a terminal, where the passwords are typed without being
 * shown and are never kept anywhere but as a hash.
 *
 *   npm run users -- add                 creates an administrator, such as the first one
 *   npm run users -- password <user>     gives a user a new password, and activates it
 *   npm run users -- list                lists the users
 *
 * On the server, inside the app's container: `kiri compose exec ilusia node server/users-cli.mjs add`.
 */
import { stdin, stdout } from 'node:process';
import { MIN_PASSWORD } from './auth.mjs';
import { loadConfig } from './config.mjs';
import { createDatabase } from './database.mjs';
import { createUsers, UserError } from './users.mjs';

const HELP = `Uso:
  npm run users -- add                 crea un administrador
  npm run users -- password <usuario>  le pone una contraseña nueva y lo activa
  npm run users -- list                muestra los usuarios`;

/** Reads a line; with `hidden`, without showing what is typed. */
function ask(question, hidden = false) {
  return new Promise((resolve) => {
    stdout.write(question);
    let value = '';
    stdin.setRawMode(hidden);
    stdin.resume();
    stdin.setEncoding('utf8');
    const read = (keys) => {
      for (const key of keys) {
        if (key === '\u0003') process.exit(130);
        if (key === '\r' || key === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', read);
          if (hidden) stdout.write('\n');
          return resolve(value.trim());
        }
        value = key === '\u007f' ? value.slice(0, -1) : value + key;
      }
    };
    stdin.on('data', read);
  });
}

async function newPassword() {
  const password = await ask(`Contraseña (mínimo ${MIN_PASSWORD} caracteres): `, true);
  if ((await ask('Escríbela otra vez: ', true)) !== password) {
    throw new UserError('mismatch', 'Las contraseñas no coinciden.');
  }
  return password;
}

const MESSAGES = {
  'invalid-username':
    'El usuario debe tener de 3 a 32 letras minúsculas, números, puntos, guiones o guiones bajos.',
  'invalid-name': 'El nombre debe tener entre 1 y 60 caracteres.',
  'invalid-password': `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`,
  taken: 'Ya hay un usuario con ese nombre.',
};

const [command, username] = process.argv.slice(2);
if (!['add', 'password', 'list'].includes(command)) {
  console.log(HELP);
  process.exit(command ? 1 : 0);
}
if (command !== 'list' && !stdin.isTTY) {
  console.error('Ejecútalo en una terminal, para escribir la contraseña sin que se vea.');
  process.exit(1);
}

await loadConfig();
if (!process.env.MONGODB_URI) {
  console.error('Falta MONGODB_URI: no está en Infisical ni en el archivo config.env.');
  process.exit(1);
}
const database = createDatabase(process.env.MONGODB_URI);
const users = createUsers(database.collection);

try {
  await users.prepare();
  if (command === 'list') {
    for (const u of await users.list()) {
      const role = u.role === 'admin' ? 'administrador' : 'empleado';
      console.log(`${u.username}\t${u.name}\t${role}${u.active ? '' : '\t(desactivado)'}`);
    }
  } else if (command === 'add') {
    const name = await ask('Nombre: ');
    const login = await ask('Usuario: ');
    const user = await users.create({
      username: login,
      name,
      role: 'admin',
      password: await newPassword(),
    });
    console.log(`Listo: «${user.username}» ya puede entrar como administrador.`);
  } else {
    const user = await users.find(username ?? '');
    if (!user) throw new UserError('not-found', `No hay ningún usuario «${username ?? ''}».`);
    const actor = { id: '' };
    await users.update(user._id, { password: await newPassword(), active: true }, actor);
    console.log(`Listo: «${user.username}» ya puede entrar con su contraseña nueva.`);
  }
} catch (error) {
  console.error(
    error instanceof UserError ? (MESSAGES[error.code] ?? error.message) : error.message,
  );
  process.exitCode = 1;
} finally {
  await database.close();
}
