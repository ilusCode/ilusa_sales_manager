# Security policy

## Supported versions

Only the latest version, the one on `main` and in the
[latest release](https://github.com/ilusCode/ilusia_sales_manager/releases/latest), gets fixes.

## Reporting a problem

Do not open a public issue. Report it privately with
[Report a vulnerability](https://github.com/ilusCode/ilusia_sales_manager/security/advisories/new),
with the steps to reproduce it and the version shown at the bottom of the screens.

You will get an answer within 7 days. Once it is fixed, it is published in the CHANGELOG and,
if you want, with credit to you.

## How Ilusia is meant to run

- The app has no users or passwords. It must only be reachable on a private network, such as a
  Tailscale tailnet, never on the open internet. Anyone who can open it can see and change the data.
- The service listens only on `127.0.0.1`. Tailscale is what makes it reachable.
- Settings and keys live in Infisical or in the macOS Keychain, never in the repository.
- The files API, which stores the photos, also listens only on `127.0.0.1`.

See [Service security](docs/architecture.md#service-security) for the details.
