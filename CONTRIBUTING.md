# Contributing

Thank you for helping with Ilusia. This guide explains how the work is organized.

## Branches

- `develop` is where the work happens. Pull requests go to `develop`.
- `main` has only published versions. The store's server runs `main`.
- Each version is a merge of `develop` into `main`, with a `vX.Y.Z` tag and a GitHub release.

## Getting started

Follow [Getting started](README.md#getting-started) and
[Installation and operation](docs/operations.md). You need Node.js 24 and a MongoDB of your
own for development: never use the store's database for tests.

## Before opening a pull request

```sh
npm test -- --watch=false   # app tests
npm run test:server         # service tests
npm run build               # build
npx prettier --check src    # format
```

The CI workflow runs the same commands on every push and pull request.

At least 90 % of the code, and of what each change adds, must be covered by tests; the code analysis
checks it after each merge. The app's tests use the helpers in `src/app/data/test-*.ts`: a service
in memory, sample data, the files downloaded, and `TestScreen`, which uses a screen by what its
buttons and fields say. The service's tests use the ones in `server/testing.mjs`.

## Conventions

- Code, comments, docs and the CHANGELOG are in English. The screens are in Spanish.
- Small commits, each with one change and a message that says what it does.
- Each change adds a line to the `Unreleased` section of [CHANGELOG.md](CHANGELOG.md) and
  updates the docs in [docs/](docs/README.md).
- Screens must work on the computer and fit on the phone.
- Icons have a tooltip and an `aria-label`. The buttons column of a table is «Funciones».

## What never goes in the repository

This repository is public. Do not commit passwords, Infisical keys, `config.env`,
`local.env`, server names or addresses, customer data, photos or backups.

## Reporting problems

Use the issue templates for bugs and ideas. Report security problems privately, as
[SECURITY.md](SECURITY.md) explains.

By contributing, you agree that your work is published under the [GPL-3.0 license](LICENSE),
and you follow the [Code of Conduct](CODE_OF_CONDUCT.md).
