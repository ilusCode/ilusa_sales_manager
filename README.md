# Ilusia

Sales, orders, inventory and cash system for the store. It runs in the browser, on the computer or the phone, and
stores everything in MongoDB. The screens are in Spanish.

**Version 1.8.0**: see [CHANGELOG.md](CHANGELOG.md).

## What it does

- **Sales** with a barcode scanner, discounts per product, combined payments (several methods at once), sales on credit
  with a part paid now, up to 6 monthly payments, partial payments, returns and PDF receipts. Part of a sale can be handed
  over later, as an order.
- **Orders** with deposits, delivery dates, partial deliveries and reserved stock.
- **Inventory** with merchandise purchases, a shopping list and barcode labels.
- **Reports** for any period: sales, profit, expenses, merchandise bought, money, inventory, best
  sellers and best customers, in Excel or printed.
- **Customers**, **discounts**, daily **cash cut**, change **history** and automatic **backups**.
- **Users and passwords,** with administrator and employee roles, and for each employee what they
  may see or change in each section. The history shows who made each change.

## Getting started

1. Start MongoDB.
2. Give the app its Infisical key, where the settings live (`MONGODB_URI`, `BACKUP_FOLDER`):
   a machine identity whose keys are saved in the macOS Keychain. Without it, a personal
   `infisical login` or a `config.env` file with `MONGODB_URI=mongodb://...` work too (the file is
   never committed).
3. Run `npm install` the first time, and create the first administrator with
   `npm run users -- add`.
4. Run `npm start` and open <http://localhost:4200/>.

See [Installation and operation](docs/operations.md) for the details. To run it on the store's
server, in a container reached through Tailscale, see [Running it on the server](docs/deployment.md).

`npm start` also starts the service in the `server` folder, which saves the data in MongoDB.
`ng serve` does not start that service, and the app cannot find the database.

## Backups

While the app is running, all the data is backed up every 10 minutes if anything changed. Backups
go to `backups/auto` and are restored from the «Respaldos» (backups) module. To use another folder,
such as iCloud or an external drive, set `BACKUP_FOLDER` in Infisical (or in
`config.env`).

## Documentation

- [Features](docs/features.md): each module step by step.
- [Architecture](docs/architecture.md): parts, data flow, API, security and backups.
- [Data model](docs/data-model.md): collections and relationships.
- [Installation and operation](docs/operations.md): configuration, commands and common problems.
- [Running it on the server](docs/deployment.md): the container, Infisical and Tailscale.

## Development

| Command                     | Purpose                                  |
| --------------------------- | ---------------------------------------- |
| `npm start`                 | Service, backups and screens.            |
| `npm test -- --watch=false` | App tests (Vitest).                      |
| `npm run test:server`       | Service tests.                           |
| `npm run check:permissions` | Compares the APIs' permission rules.     |
| `npm run build`             | Builds into `dist/`.                     |
| `npm run serve`             | Serves what was built, as on the server. |
| `npx prettier --write src`  | Formats the code.                        |

`npm run check:permissions` expects ilusia-auth-api and ilusia-data-api checked out next to this
folder, or their folders as arguments (`npm run check:permissions -- ../auth ../data`), and
Python 3 (`PYTHON` to choose one). CI runs it too.

Code, comments, tests and docs are in English; on-screen text is in Spanish.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems privately, as
[SECURITY.md](SECURITY.md) explains. Everyone follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

[GPL-3.0](LICENSE).
