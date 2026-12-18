# Architecture

Ilusia is a web app that runs on one computer and stores everything in MongoDB. It has three
parts, and takes its settings from Infisical:

| Part         | What it is                                                                                          | Where               |
| ------------ | --------------------------------------------------------------------------------------------------- | ------------------- |
| **App**      | The screens, built with Angular 22. Runs in the browser.                                            | `src/`              |
| **Service**  | A Node.js program that reads and saves what the app asks for in MongoDB. It also makes the backups. | `server/`           |
| **Database** | MongoDB, on this computer or on another server.                                                     | Outside the project |
| **Settings** | Infisical, the store's secrets server: the MongoDB connection and the backup folder.                | Outside the project |

## Overview

```mermaid
flowchart LR
  subgraph PC["Computer"]
    direction LR
    N["Browser<br/>(Ilusia, Angular)"]
    NG["ng serve<br/>localhost:4200"]
    S["Ilusia service<br/>127.0.0.1:4300<br/>(server/)"]
    B[("Backup folder<br/>backups/auto")]
  end
  M[("MongoDB")]
  I["Infisical<br/>(settings, env dev)"]

  N -- "screens and code" --> NG
  N -- "/api/…" --> NG
  NG -- "forwards /api (proxy.conf.json)" --> S
  I -- "on start: MONGODB_URI, BACKUP_FOLDER" --> S
  S -- "reads and saves" --> M
  S -- "every 10 min, if anything changed" --> B
  S -. "change notices (events)" .-> N
```

`npm start` runs `server/start.mjs`, which:

1. Loads the settings with [config.mjs](../server/config.mjs), through the `infisical` command,
   trying in order:
   1. The app's key: an Infisical machine identity (`ilusia-app`, universal auth, read only)
      whose keys are in the macOS Keychain. It does not expire.
   2. The session of a personal `infisical login`, which does expire.
   3. The `config.env` file.

   Each step that fails says why in the terminal. It stops if `MONGODB_URI` is missing.

2. Starts the service on `127.0.0.1:4300`, connected to MongoDB.
3. Starts the backup timer (every 10 minutes).
4. Starts `ng serve` on `localhost:4200`, without passing it the MongoDB password.

The browser only talks to `localhost:4200`; anything under `/api` is forwarded to the service.

## How data flows

### When the app opens

```mermaid
sequenceDiagram
  participant A as App
  participant S as Service
  participant M as MongoDB
  A->>S: GET /api/data
  S->>M: finish any save left halfway
  S->>M: read the 11 collections
  S-->>A: { revision, data }
  A->>S: GET /api/events (stays open)
  A->>A: move old browser data to the database (only once)
  A->>A: close the cash cuts of days already over
  Note over A,S: If another tab saves something,<br/>the new revision arrives and the data is read again.
```

The app keeps **all the data in memory** (in Angular signals). Screens only read from there, so
everything responds instantly.

### When a change is saved

Every change, such as a sale, runs inside `Store.save(...)` in
[store.service.ts](../src/app/data/store.service.ts):

```mermaid
sequenceDiagram
  participant P as Screen
  participant St as Store (app)
  participant S as Service
  participant M as MongoDB
  P->>St: save(() => { sale, inventory, history… })
  St->>St: rehearse the change without showing it
  St->>St: compare before and after: what to save and what to remove
  St->>S: POST /api/changes { revision, changes }
  S->>M: is the revision still the same?
  alt Yes
    S->>M: record the changes as pending and raise the revision
    S->>M: apply the changes to each collection
    S->>M: clear the pending mark
    S-->>St: new revision
    St-->>P: the result is shown
    S--)St: notice to the other tabs
  else Another tab saved first (409)
    S-->>St: conflict
    St->>S: read everything again
    St->>St: redo the change on the new data (up to 5 times)
  end
```

What this guarantees:

- **All or nothing.** A sale lowers the stock, records the history and saves the sale in a single
  request. If something fails halfway, the service's next operation finishes it, because the
  changes were recorded as pending.
- **Nothing unsaved is ever shown.** The screen changes only once the service confirms.
- **Several tabs at once.** The revision number keeps one tab from overwriting what another saved.
- **One step at a time.** Both the app and the service run their operations in a queue.

### When the app is left open

A phone cuts the connection of an app in the background, sometimes without the app noticing. When it
is shown again, or the network comes back, `App` opens `/api/events` anew (`Api.reconnect`). The
service answers with the current revision, and the data is read only if it is another one.

### Images

Product photos are not part of the data: they are uploaded separately with `POST /api/files` and
stored in MongoDB's `files` collection. Products only keep their ids, in the `images` collection.
On start, the service deletes images no product has used for more than a day; with
`FILES_API_URL`, the files API does it instead, on start and every day after.

## Service API

All routes are in [server.mjs](../server/server.mjs).

| Route                  | Purpose                                                                                         |
| ---------------------- | ----------------------------------------------------------------------------------------------- |
| `GET /api/data`        | All the data and the current revision.                                                          |
| `POST /api/changes`    | Saves changes: `{ revision, changes }`. Returns the new revision, or `409` if the data changed. |
| `GET /api/events`      | Live notices (Server-Sent Events) with the revision every time something changes.               |
| `POST /api/files`      | Uploads an image (JPEG, PNG, WebP, GIF or AVIF; 10 MB at most).                                 |
| `GET /api/files/:id`   | Returns an image.                                                                               |
| `GET /api/backups`     | Lists the backups.                                                                              |
| `POST /api/backups`    | Makes a backup now, if anything changed.                                                        |
| `POST /api/restore`    | Restores a backup: `{ id }`. Administrators only.                                               |
| `POST /api/login`      | Signs in: `{ username, password }`. Sets the session cookie and returns the user.               |
| `POST /api/logout`     | Ends this session.                                                                              |
| `GET /api/session`     | Who is signed in, or `401` with `setup: true` when there are no users yet.                      |
| `POST /api/password`   | Changes one's own password: `{ current, password }`. Ends the other sessions.                   |
| `GET /api/users`       | Lists the users. Administrators only.                                                           |
| `POST /api/users`      | Adds a user: `{ username, name, role, password, permissions? }`. Administrators only.           |
| `PATCH /api/users/:id` | Changes a user's name, role, permissions, password or whether it is active. Admins only.        |

Every route except `login`, `logout` and `session` needs a signed-in user, or answers `401`; the
ones for administrators answer `403` to an employee. Saving changes, the backups and uploading
photos also answer `403` with `{ code: 'not-allowed' }` when the user's permissions do not allow
them. See [Users and sessions](#users-and-sessions).

**Photos:** with `FILES_API_URL` (in `local.env` for `npm start`), both `/api/files` routes are
forwarded to that address, the files API (ilusia-files-api, in Python), by
[files-api.mjs](../server/files-api.mjs). The host check and the size limit still happen here
first. That API keeps the photos in the same `files` collection and with the same shape, so backups
and the cleanup of unused photos read them as before. If it cannot be reached, the routes answer
`503`. That API also deletes the photos no product has used for more than a day (from its version
1.1.0), so with `FILES_API_URL` this service no longer does it when it starts. Without
`FILES_API_URL`, this service keeps them itself.

**Backups:** with `BACKUPS_API_URL`, `GET /api/backups`, `POST /api/backups` and `POST /api/restore`
are forwarded to the backups API (ilusia-backups-api, in Python) by
[backups-api.mjs](../server/backups-api.mjs), and this service makes no backups of its own. The
content type is still checked here first, and after a restore this service still notifies the
open tabs. The API follows the same rules as [backups.mjs](../server/backups.mjs) and
[database.mjs](../server/database.mjs): the same files, the same choice of which to keep, and
restoring as a single save through the `state` revision, so both services can work on the
database at the same time. If it cannot be reached, the routes answer `503`.

**Signing in:** with `AUTH_API_URL`, `POST /api/login`, `POST /api/logout`, `GET /api/session`,
`POST /api/password` and the `/api/users` routes are forwarded to the sign-in API
(ilusia-auth-api, in Python) by [auth-api.mjs](../server/auth-api.mjs), with the session cookie,
the device's address in `X-Forwarded-For` and `X-Forwarded-Proto` saying whether the page uses
HTTPS; its `Set-Cookie` and `Retry-After` come back as they are. `PATCH /api/users/:id` is only
forwarded for ids made of letters, digits and dashes, like the users' UUIDs; any other answers
`404`. This service still checks the
session of every other request, and that an employee does not reach the administrators' routes,
by reading the same `sessions` and `users` collections, and still closes the live notices of the
sessions that end. The API keeps the same password hashes, session tokens, documents and limits
as [auth.mjs](../server/auth.mjs) and [users.mjs](../server/users.mjs), so both can work on them
at the same time, permissions included from its version 1.1.0. If it cannot be reached, those
routes answer `503`.

**Data:** with `DATA_API_URL`, `GET /api/data` and `POST /api/changes` are forwarded to the data
API (ilusia-data-api, in Python) by [data-api.mjs](../server/data-api.mjs), with the session
cookie, and its answers come back as they came, without being read again. After a save it
answers `200` to, this service notifies the open tabs with the new revision, and the live notices
start from the revision the API gives at `GET /api/revision`. The API keeps the same `state`
revision, pending saves, order and history rule as [database.mjs](../server/database.mjs) and
`stampHistory` in [users.mjs](../server/users.mjs), and its tests compare its writes with this
service's, byte for byte, so both, and the backups API, can work on the data at the same time.
This service still checks every request's session. If the API cannot be reached, those routes and
the live notices answer `503`.

On the server, `npm run serve` (`server/serve.mjs`) runs the same service, which also serves the
built app, without `ng serve`: see [Running it on the server](deployment.md).

### Service security

- It only listens on `127.0.0.1`: other computers on the network cannot reach it directly. With
  `npm start -- --host 0.0.0.0`, they reach it through `ng serve`, which forwards `/api`.
- It rejects requests addressed to any domain other than `localhost`, so another web page cannot
  use it through a domain pointing to this computer. Requests to an address, such as
  `192.168.1.20`, or to a Tailscale name under `ts.net` are served: they cannot come from such a
  domain, since only Tailscale gives out those names.
- It only accepts `application/json` or image types. Other pages cannot send those types without
  permission, and the service does not grant it.
- It limits sizes: 15 MB per save and 10 MB per image.
- It checks the shape of the changes before saving them.
- It needs a signed-in user for everything but signing in, and an administrator to manage users
  or restore backups (see [Users and sessions](#users-and-sessions)). Users and sessions are not
  part of the backups.
- The MongoDB password lives in Infisical (or in the local `config.env`), never in the repository.
  `.infisical.yaml` only names the project. The app's key and the server address stay in the
  computer's Keychain.
- The app's key only signs in to the server saved next to it, never to Infisical's cloud, and is
  passed to the `infisical` command in environment variables, not in its arguments, which other
  programs can list. Infisical's telemetry is turned off.

### Users and sessions

[users.mjs](../server/users.mjs) keeps the users and sessions in MongoDB, and
[auth.mjs](../server/auth.mjs) has the password and cookie rules.

```mermaid
sequenceDiagram
  participant A as App
  participant S as Service
  participant M as MongoDB
  A->>S: GET /api/session
  S-->>A: 401 (setup: true if there are no users)
  A->>S: POST /api/login {username, password}
  S->>M: find the user, check the scrypt hash
  S->>M: save sha256(token) in sessions, 30 days
  S-->>A: Set-Cookie ilusia_session=token, and the user
  A->>S: GET /api/data, POST /api/changes… (with the cookie)
  S->>M: find the session by sha256(token)
  S-->>A: the data; changes are saved with the user's name in history
```

- **Passwords:** scrypt with a random salt per user, at least 8 characters. A wrong user name
  takes as long as a wrong password, so it does not show which names exist.
- **Sessions:** a random 32-byte token in the `ilusia_session` cookie (`HttpOnly`,
  `SameSite=Strict`, and `Secure` on the server, where Tailscale serves HTTPS). Only its SHA-256
  is stored. They last 30 days.
- **Attempts:** each attempt counts as failed before the password is checked, so many sent at
  once cannot slip past the limit; a right password takes it back. Within 15 minutes, signing in
  answers `429` after 5 failures for one user from one device, 20 failures from one device with
  any user names, or 50 failures for one user from all devices. So someone else's wrong attempts
  do not lock a user out of their own device. The device is the address of the request; behind
  `tailscale serve` or `ng serve` (`xfwd` in `proxy.conf.json`), the last one in
  `X-Forwarded-For`, which is only believed from this computer. Names with no recent failures
  are forgotten.
- **Ending sessions:** signing out ends this one. Changing one's own password ends the others.
  Turning a user off, or changing their role or password, ends all of theirs. The live notices
  (`/api/events`) of a session that ended are closed at once, and those of expired sessions within
  30 seconds; the app then shows the sign-in screen.
- **Always an administrator:** the service refuses to turn off, or make an employee, the last
  active administrator, and nobody can turn themselves off or change their own role. It checks
  again after saving, and undoes the change if two administrators turned each other off at once.
- **History only grows:** the service writes the signed-in user's name and user name into each
  new `history` entry, so it cannot be faked from the browser. Entries that already exist are
  never changed or removed by a save, whatever the browser sends.
- **Permissions:** what an employee may do in each section, `none`, `view` or `edit`
  ([permissions.mjs](../server/permissions.mjs), and the same lists for the screens in
  [permissions.ts](../src/app/users/permissions.ts)). Reports and the history only have `none`
  and `view`; for the backups `edit` is making them. They are saved in the user's document as
  `permissions` and sent with the user, always complete: an administrator, or a user without them
  saved, gets every section at its highest level, and a user whose saved ones are not valid, such
  as an unknown section or level, gets every section at `none`. The service reads them from the user at every
  request, so a change applies at once:
  - `POST /api/changes` needs `edit` in a section that changes each collection the save touches.
    `WRITERS` lists them: `products` for `inventory`, `sales` and `orders` (a sale takes the stock,
    a delivered order makes its sale), `sales` for `sales` and `orders`, `expenses` and `cashCuts`
    for `cash`, and so on; `history` for any of them. It is checked before the data API too.
  - `GET /api/backups` needs `view` in `backups`, `POST /api/backups` `edit`, and
    `POST /api/files` `edit` in `inventory`. Restoring stays for administrators.
  - Reading the data is not limited: the screens need all of it, as the sale screen needs the
    products and the customers.

  In the app, [access.ts](../src/app/users/access.ts) has the `Access` service, the `allowed()`
  route guard (each section needs `view`, its new and edit pages `edit`; anyone else goes to the
  home page) and the `*appCan` directive that shows a button only with `edit`. A `403` with
  `not-allowed` reads the session again, so the screens follow a change made meanwhile.

  **The same rules in four places.** The service ([permissions.mjs](../server/permissions.mjs)),
  the screens ([permissions.ts](../src/app/users/permissions.ts)) and both Python APIs
  (`app/services/permissions.py` in ilusia-auth-api and ilusia-data-api) each keep a copy, and a
  change goes to all four together. Two checks catch a copy left behind:
  - [permissions-copies.test.mjs](../server/permissions-copies.test.mjs), in
    `npm run test:server`, compares the screens' sections, levels and `can` with the service's.
  - [check-permissions.mjs](../scripts/check-permissions.mjs) (`npm run check:permissions`) runs
    each API's rules with Python on about 1,900 cases (every section and level, every collection a
    save may touch, and odd values) and lists every answer that differs from the service's. It
    only reads `permissions.py`, without the rest of the API. The `Permissions` workflow
    ([permissions.yml](../.github/workflows/permissions.yml)) runs it with the APIs' default
    branches on every push and pull request, every Monday and by hand, since a change in an API
    does not run this repository's CI.

- In the app, [api.ts](../src/app/data/api.ts) keeps who is signed in; a `401` at any time shows
  the sign-in screen again. The `/users` route is guarded for administrators
  ([users.routes.ts](../src/app/users/users.routes.ts)).
- The first administrator is created with [users-cli.mjs](../server/users-cli.mjs)
  (`npm run users -- add`), which talks to MongoDB directly.

## Backups

[backups.mjs](../server/backups.mjs) copies the whole database every 10 minutes, but only if
anything changed. With `BACKUPS_API_URL`, the backups API does it instead, in the same way (see
[Service API](#service-api)).

```mermaid
flowchart TD
  T(["Every 10 minutes<br/>or the «Respaldar ahora» button"]) --> C{"Did the revision change<br/>since the last one?"}
  C -- No --> F(["Nothing to do"])
  C -- Yes --> D["Read the whole database"]
  D --> G["Save YYYY-MM-DDTHH-MM-SS-mmmZ.json.gz<br/>(first as .part, then renamed)"]
  G --> I["Copy the new images to images/<br/>(each image only once)"]
  I --> P["Delete the backups no longer needed"]
```

**Which are kept:** the 20 newest, the last one of each of the last 30 days, and the last one of
each of the last 12 months.

**Restoring** leaves the database as it was in that backup: it saves what changed, removes what did
not exist and uploads any missing images again. It is a single save, so open tabs update on their
own.

## Code organization

```mermaid
flowchart TB
  subgraph UI["Screens (src/app)"]
    direction LR
    home["home/<br/>Home and day summary"]
    sales["sales/<br/>Sales, payments, returns"]
    orders["orders/<br/>Orders and reserved stock"]
    inventory["inventory/<br/>Products, labels"]
    purchases["purchases/<br/>Purchases and shopping list"]
    customers["customers/"]
    discounts["discounts/"]
    cash["cash/<br/>Cash cut and expenses"]
    reports["reports/<br/>Reports by period"]
    history["history/"]
    backups["backups/"]
    login["login/<br/>Sign-in screen"]
    users["users/<br/>Users, own password"]
  end
  subgraph Shared["Shared pieces"]
    direction LR
    ui["ui/<br/>Icon button, dialog, search,<br/>empty state, back link, figures"]
    downloads["downloads/<br/>Excel, CSV, PDF, labels"]
    scan["scan/<br/>Barcode scanner"]
    notifications["notifications/<br/>Notices and bell"]
    pagination["pagination/"]
  end
  subgraph Data["Data (src/app/data)"]
    direction LR
    store["Store<br/>in-memory data and saving"]
    api["Api<br/>calls to /api"]
    migration["Migration from<br/>the browser"]
  end
  UI --> Shared
  UI --> Data
  Shared --> Data
  store --> api
```

Every module follows the same pattern:

- A **service**, such as `SalesService`, with the business rules. It only changes data inside
  `Store.save`.
- **List, detail and form screens**, on routes loaded on demand (lazy).
- **Dialogs** for short actions: charging, canceling, returning.
- Its **model** file, such as `sale.ts`, with the types and pure functions, easy to test.

The reports module has no service and saves nothing: `reports/report.ts` works out the whole
report from the data of the period with pure functions, and `report-tables.ts` turns it into the
sheets of the Excel workbook.

### Reusable components (`src/app/ui`)

| Component     | Use                                                                                                                |
| ------------- | ------------------------------------------------------------------------------------------------------------------ |
| `IconButton`  | `<button appIconButton icon="delete" tooltip="Eliminar">`: icon-only button with a tooltip and an accessible name. |
| `Dialog`      | `<app-dialog heading="…">`: modal window with a title and an X to close it; `open()` and `close()`.                |
| `SearchInput` | `<input appSearch [(query)]="search" placeholder="…">`: search field bound to a signal.                            |
| `EmptyState`  | "Nothing here" message, with an optional button to clear the filters.                                              |
| `BackLink`    | "Volver a…" (back to…) link.                                                                                       |
| `SummaryItem` | Each figure of the summary above the lists.                                                                        |

### Styles

- `src/styles.scss`: global base (colors, buttons, forms, tables, badges).
- `src/styles/_dialog-content.scss`: what goes inside any dialog.
- `src/styles/_utilities.scss`: common classes such as `.note`, `.error`, `.subtitle`, `.nowrap`
  and `.full-width`.
- Each component's `.scss` only holds what makes it different. Those styles win over the global
  ones.

- **Phone layout:** the rules under `@media (max-width: 48rem)` in `src/styles.scss` and
  `src/app/app.scss` turn tables into cards, dialogs into bottom sheets and the top menu into
  bottom tabs. `src/app/table-labels.ts` (`watchTables`) copies each column name into a
  `data-label` on its cells, so each card shows what each value is. A table with the `own-layout`
  class keeps its own phone layout. On paper the tables stay tables.
- **Changing screen:** the router starts a view transition (`withViewTransitions` in
  `src/app/app.config.ts`): the page fades in 150 ms, and the top bar and the tabs, with their own
  `view-transition-name`, are shown at once as they are on the new screen (`src/styles.scss`).
  `src/app/screen-transition.ts` skips it when only the query changes, and when the device asks
  for reduced motion. Within a section it sets `data-screen-move` (`forward` into an item or to
  «Nuevo», `back` out of it) on the page while the transition runs, and the new screen slides in
  that way in 200 ms while the old one fades out.
- **Dialogs:** `dialog[open]` and its `::backdrop` fade in in 150 ms, the dialog growing a little,
  or, as a bottom sheet on the phone, coming up; not with reduced motion.
- **Print:** the rules under `@media print` hide the menu, the tabs and the notices, so a page such
  as the reports prints on its own.

The colors come from the logo: `--brand`, `--brand-gradient` and `--brand-purple`, in `:root`.

## Technologies

|            |                                                                             |
| ---------- | --------------------------------------------------------------------------- |
| Interface  | Angular 22 (standalone components, signals, zoneless), TypeScript 6, SCSS   |
| Service    | Node.js (`http` module, no frameworks), official MongoDB 7 driver           |
| Tests      | Vitest with jsdom (app) and `node --test` (service)                         |
| Formatting | Prettier: 100 columns, single quotes                                        |
| Files      | Excel (XLSX), CSV, PDF and Code 128 generated by hand, without libraries    |
| Language   | Screens in Mexican Spanish (`es-MX`, `MXN` pesos); code and docs in English |
