# Installation and operation

## Requirements

- **Node.js 26** or newer. The project uses `npm@11`.
- **MongoDB**, on this computer or on a server reachable over the network.
- **Infisical**: an account on the Infisical server, with access to the `ilusa_sales_manager`
  project, and its command-line tool (`brew install infisical/get-cli/infisical`).
- A current browser: Chrome, Edge, Safari or Firefox.
- Optional: a **USB barcode scanner** that works as a keyboard and ends with Enter.
- Optional: letter-size adhesive label sheets of 30 per sheet, such as Avery 5160.

## Step-by-step installation

1. Get the project:

   ```bash
   git clone https://github.com/ilusCode/ilusa_sales_manager.git
   cd ilusa_sales_manager
   ```

2. Install the dependencies:

   ```bash
   npm install
   ```

3. Give the app its Infisical key, so it can read the settings on its own and without expiring:
   1. In Infisical, under **Organization → Access Control → Identities**, create a machine
      identity (such as `ilusia-app`) with **Universal Auth** and a **client secret** that never
      expires (TTL 0).
   2. In the `ilusa_sales_manager` project, under **Access Control → Machine Identities**, add it
      with the **Viewer** role (read only).
   3. Save the keys in the macOS Keychain. Each command asks for the value, which is not shown:

      ```bash
      security add-generic-password -U -s ilusia-infisical -a client-id -w
      security add-generic-password -U -s ilusia-infisical -a client-secret -w
      security add-generic-password -U -s ilusia-infisical -a domain -w   # https://your-infisical-server
      ```

   The **client ID** is a 36-character code with dashes, not the identity's name. Without
   `domain`, the app does not use the key, so it never sends it to Infisical's cloud.

   **Instead of the key**, a personal session works too, but it expires every few days:
   `infisical login --domain=https://your-infisical-server --interactive`.

   The settings are secrets of the `ilusa_sales_manager` project, in the **dev** environment.
   [.infisical.yaml](../.infisical.yaml) links the folder to that project and holds no secrets.

   | Secret          | Required | What it is                                                             |
   | --------------- | -------- | ---------------------------------------------------------------------- |
   | `MONGODB_URI`   | Yes      | The connection, such as `mongodb://user:password@server:27017/ilusia`. |
   | `BACKUP_FOLDER` | No       | Another folder for the backups, such as iCloud or an external drive.   |

   To use another environment: `INFISICAL_ENV=prod npm start`.

   **Without Infisical:** create a `config.env` file in the project folder with the same names
   (`MONGODB_URI=...`). It is used only when Infisical cannot be reached, and **it is never
   committed**, because it holds the password.

4. Create the first administrator. It asks for the name, the user and the password twice, which
   is not shown:

   ```bash
   npm run users -- add
   ```

5. Start the app:

   ```bash
   npm start
   ```

6. Open <http://localhost:4200/> and sign in with that user.

To use it from another device on the same network, such as a tablet in the store, start it with
`npm start -- --host 0.0.0.0` and open the `Network` address it prints, such as
`http://192.168.x.x:4200/`. To open it by the computer's Tailscale name, add
`--allowed-hosts .ts.net`: `npm start -- --host 0.0.0.0 --allowed-hosts .ts.net`. Everyone still
needs a user and password, but `npm start` serves plain HTTP, so the password travels unencrypted
on that network: do it only on a network you trust. On the server, Tailscale serves it over
HTTPS.

> `npm start` starts the service and the screens. `ng serve` only starts the screens, and the app
> shows «Sin conexión con la base de datos» (no connection to the database).

### Photos through the files API

The photos can be kept by a separate service, **ilusia-files-api** (Python, FastAPI), running in a
Kiri container on this computer at `127.0.0.1:4310`. It uses the same MongoDB collection, so the
photos saved before, the backups and restoring them work the same either way.

1. Start it from its own folder with `./scripts/up.sh`, which takes its Infisical keys from the
   Keychain. `docker ps` shows it as `(healthy)`.
2. Create `local.env` in this folder, with the settings of this computer only. It is not committed:

   ```bash
   FILES_API_URL=http://127.0.0.1:4310
   ```

3. `npm start` reads it and says «Las fotos se guardan con la API de fotos en …». The service then
   forwards `/api/files` to that API; the screens do not change. That API also deletes the photos
   no product has used for more than a day, when it starts and every day after (from its version
   1.1.0), so the service no longer does it when it starts.

Without `local.env`, or without that line, the service keeps the photos itself, as before.

### Backups through the backups API

The backups can be made by another separate service, **ilusia-backups-api** (Python, FastAPI),
in a Kiri container on this computer at `127.0.0.1:4320`. It writes the same files in the same
folder, with the same rules, so the backups made before can be listed and restored, and the
service here can restore the ones it makes.

1. In its folder, set `BACKUP_FOLDER` in `.env` to this computer's backup folder (the
   `BACKUP_FOLDER` of Infisical, or `backups/auto` here). Start it with `./scripts/up.sh`, which
   takes its Infisical keys from the Keychain and counts the days in this Mac's time zone.
2. Add to `local.env`:

   ```bash
   BACKUPS_API_URL=http://127.0.0.1:4320
   ```

3. `npm start` says «Los respaldos los hace la API de respaldos en …». The service then makes no
   backups of its own and forwards `/api/backups` and `/api/restore` to that API; the «Respaldos»
   screen does not change. The API backs up every 10 minutes while its container runs, even with
   the app closed.

Without that line, the service makes the backups itself, as before.

### Signing in through the sign-in API

Signing in and the users can be handled by another separate service, **ilusia-auth-api**
(Python, FastAPI), in a Kiri container on this computer at `127.0.0.1:4330`. It keeps the same
`users` and `sessions` collections in the same format, so the users and sessions made before keep
working.

1. In its folder, set `INFISICAL_PROJECT_ID` in `.env` and start it with `./scripts/up.sh`, which
   takes its Infisical keys from the Keychain.
2. Add to `local.env`:

   ```bash
   AUTH_API_URL=http://127.0.0.1:4330
   ```

3. `npm start` says «El inicio de sesión lo hace la API de inicio de sesión en …». The service
   then forwards `/api/login`, `/api/logout`, `/api/session`, `/api/password` and `/api/users`
   to that API, with each device's address, for the limits on wrong passwords, and whether the
   page uses HTTPS, for the cookie. The screens do not change. It still checks the session of
   every other request itself, by reading `sessions`.

Without that line, the service signs people in itself, as before. `npm run users` works either
way.

### Saving the data through the data API

Reading and saving the store's data can be handled by another separate service,
**ilusia-data-api** (Python, FastAPI), in a Kiri container on this computer at `127.0.0.1:4340`.
It writes the same collections in the same way, so nothing moves.

1. In its folder, set `INFISICAL_PROJECT_ID` in `.env` and start it with `./scripts/up.sh`, which
   takes its Infisical keys from the Keychain.
2. Add to `local.env`:

   ```bash
   DATA_API_URL=http://127.0.0.1:4340
   ```

3. `npm start` says «Los datos los guarda la API de datos en …». The service then forwards
   `/api/data` and `/api/changes` to that API and notifies the open tabs after each save. The
   screens do not change.

Without that line, the service reads and saves the data itself, as before.

## What happens on start

```mermaid
flowchart TD
  A(["npm start"]) --> K{"Does Infisical answer<br/>with the app's key?"}
  K -- Yes --> B{"Is MONGODB_URI<br/>there?"}
  K -- No --> P{"Does it answer with<br/>the personal session?"}
  P -- Yes --> B
  P -- No --> L["Warns why and<br/>reads config.env"]
  L --> B
  B -- No --> X(["Stops:<br/>«Falta MONGODB_URI…»"])
  B -- Yes --> C["Service on 127.0.0.1:4300"]
  C --> D["Connects to MongoDB<br/>and cleans up unused images<br/>(the files API does it, if used)"]
  C --> E["Backups every 10 minutes"]
  C --> F["ng serve on localhost:4200"]
  F --> G(["Open the browser"])
  G --> H{"Does the database<br/>respond?"}
  H -- No --> I["«Sin conexión con la base de datos»<br/>and a Retry button"]
  H -- Yes --> J["Loads the data, moves the browser's data<br/>and closes pending cash cuts"]
```

## Commands

| Command                     | Purpose                                                           |
| --------------------------- | ----------------------------------------------------------------- |
| `npm start`                 | Starts everything: service, backups and screens.                  |
| `npm run users -- add`      | Creates an administrator. See [Users](#users).                    |
| `npm test -- --watch=false` | App tests (Vitest).                                               |
| `npm run test:server`       | Service tests (`node --test`). They do not use the real database. |
| `npm run build`             | Builds the app into `dist/`.                                      |
| `npx prettier --write src`  | Formats the code.                                                 |

## Users

Everyone signs in with a user and password. Administrators manage the others from the «Usuarios»
(users) screen; the command line is for what cannot be done there:

| Command                         | Purpose                                                             |
| ------------------------------- | ------------------------------------------------------------------- |
| `npm run users -- add`          | Creates an administrator, such as the first one.                    |
| `npm run users -- password ana` | Sets a new password for `ana` and turns the user on, if it was off. |
| `npm run users -- list`         | Lists the users, with their role and whether they are active.       |

They read the same settings as `npm start` and work while it runs. On the server, they run inside
the container: see [Running it on the server](deployment.md).

## Backups

- **Where:** `backups/auto`, or the `BACKUP_FOLDER` folder. Ideally in the cloud or on another
  drive.
- **When:** every 10 minutes while `npm start` is running, if anything changed.
- **How many:** the 20 newest, one per day for the last 30 days and one per month for the last
  year.
- **Restoring:** in the **Respaldos** (backups) module, with the restore button of the chosen one.
  It asks for confirmation.
- **Permissions:** only the computer's user can read the files.
- **Users** and their sessions are not in the backups, so restoring one never locks anyone out.

## Common problems

| Symptom                                                | What to check                                                                                |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| «Sin conexión con la base de datos»                    | That MongoDB is running and the app was started with `npm start`. Then «Reintentar» (retry). |
| «Aún no hay usuarios» on the sign-in screen            | Create the first administrator: `npm run users -- add`.                                      |
| Someone forgot their password                          | An administrator sets a new one in «Usuarios», or run `npm run users -- password <user>`.    |
| «No se pudo entrar a Infisical con la llave de la app» | The reason follows. «Invalid credentials»: save the client ID and secret again (step 3).     |
| «No se pudo leer Infisical con la llave de la app»     | «Not a member of this project»: add the identity to the project as Viewer (step 3).          |
| «No se pudo leer la configuración de Infisical»        | The reason follows. Usually the session expired: run `infisical login` again (step 3).       |
| None of the above, but nothing loads                   | That the Infisical server is on and this computer is connected to its network.               |
| «Falta MONGODB_URI…»                                   | Add `MONGODB_URI` to Infisical (env dev), or to `config.env`.                                |
| «No se pudo usar la API de fotos» in the console       | That the files API is running: `docker ps`, or start it with `./scripts/up.sh`.              |
| «No se pudo usar la API de respaldos» in the console   | That the backups API is running: `docker ps`, or start it with `./scripts/up.sh`.            |
| «No se pudo usar la API de inicio de sesión»           | That the sign-in API is running: `docker ps`, or start it with `./scripts/up.sh`.            |
| «No se pudo usar la API de datos»                      | That the data API is running: `docker ps`, or start it with `./scripts/up.sh`.               |
| «No se pudo hacer el respaldo» in the console          | The connection to MongoDB dropped. It is retried in the next cycle.                          |
| The scanner does not add products                      | That the scanner ends with Enter and no text field is focused (or use the search field).     |
| Labels print misaligned                                | When printing the PDF, choose **actual size (100%)**, without fitting to the page.           |
| "The data changed" when saving                         | Another tab saved first. The app retries on its own; if it persists, reload the page.        |

## Releasing a version

1. Raise `version` in `package.json` and write the changes in [CHANGELOG.md](../CHANGELOG.md). The
   footer of the app shows that version.
2. Check that `npm test -- --watch=false`, `npm run test:server` and `npm run build` pass.
3. Bring `develop` into `main`, create the `vX.Y.Z` tag and publish the release on GitHub.
4. Update the server, which follows `main` (see [Running it on the server](deployment.md)).

## Current scope

- Built for the **computer**, and it also fits phones: on narrow screens it uses tabs at the
  bottom, cards instead of tables and dialogs from the bottom.
- Used from the store's computer or from the server, in the Tailscale network. Outside it, the
  service rejects requests addressed to other domains.
- Two roles: administrator and employee, and for each employee what they may see or change in each
  section. They do not limit reading the data: whoever signs in receives all of it, as the screens
  need it.
