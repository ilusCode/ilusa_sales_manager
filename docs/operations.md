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

3. Sign in to Infisical. You type your email and password; the session is saved on this
   computer:

   ```bash
   infisical login --domain=https://your-infisical-server --interactive
   ```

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

4. Start the app:

   ```bash
   npm start
   ```

5. Open <http://localhost:4200/>.

> `npm start` starts the service and the screens. `ng serve` only starts the screens, and the app
> shows «Sin conexión con la base de datos» (no connection to the database).

## What happens on start

```mermaid
flowchart TD
  A(["npm start"]) --> K{"Does Infisical answer?<br/>(infisical export, env dev)"}
  K -- Yes --> B{"Is MONGODB_URI<br/>there?"}
  K -- No --> L["Warns why and<br/>reads config.env"]
  L --> B
  B -- No --> X(["Stops:<br/>«Falta MONGODB_URI…»"])
  B -- Yes --> C["Service on 127.0.0.1:4300"]
  C --> D["Connects to MongoDB<br/>and cleans up unused images"]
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
| `npm test -- --watch=false` | App tests (Vitest).                                               |
| `npm run test:server`       | Service tests (`node --test`). They do not use the real database. |
| `npm run build`             | Builds the app into `dist/`.                                      |
| `npx prettier --write src`  | Formats the code.                                                 |

## Backups

- **Where:** `backups/auto`, or the `BACKUP_FOLDER` folder. Ideally in the cloud or on another
  drive.
- **When:** every 10 minutes while `npm start` is running, if anything changed.
- **How many:** the 20 newest, one per day for the last 30 days and one per month for the last
  year.
- **Restoring:** in the **Respaldos** (backups) module, with the restore button of the chosen one.
  It asks for confirmation.
- **Permissions:** only the computer's user can read the files.

## Common problems

| Symptom                                         | What to check                                                                                |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------- |
| «Sin conexión con la base de datos»             | That MongoDB is running and the app was started with `npm start`. Then «Reintentar» (retry). |
| «No se pudo leer la configuración de Infisical» | The reason follows. Usually the session expired: run `infisical login` again (step 3).       |
| «Falta MONGODB_URI…»                            | Add `MONGODB_URI` to Infisical (env dev), or to `config.env`.                                |
| «No se pudo hacer el respaldo» in the console   | The connection to MongoDB dropped. It is retried in the next cycle.                          |
| The scanner does not add products               | That the scanner ends with Enter and no text field is focused (or use the search field).     |
| Labels print misaligned                         | When printing the PDF, choose **actual size (100%)**, without fitting to the page.           |
| "The data changed" when saving                  | Another tab saved first. The app retries on its own; if it persists, reload the page.        |

## Releasing a version

1. Raise `version` in `package.json` and write the changes in [CHANGELOG.md](../CHANGELOG.md).
2. Check that `npm test -- --watch=false`, `npm run test:server` and `npm run build` pass.
3. Bring `develop` into `main`, create the `vX.Y.Z` tag and publish the release on GitHub.

## Current scope

- Built for the **computer**; the phone version will be a separate app.
- For **a single computer**: the service only serves `localhost`. Using it from other devices will
  need publishing it on a server with protected access.
- No users or passwords inside the app. Whoever opens the page can do everything.
