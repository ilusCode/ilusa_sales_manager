# Ilusia documentation

Ilusia is the store's system for sales, orders, inventory and cash. It runs in the computer's
browser and stores everything in MongoDB.

| Document                                    | For                  | What it covers                                                           |
| ------------------------------------------- | -------------------- | ------------------------------------------------------------------------ |
| [Features](features.md)                     | Whoever uses the app | Each module step by step: sales, orders, inventory, cash…                |
| [Architecture](architecture.md)             | Whoever maintains it | The system's parts, how data travels and is saved, the API and security. |
| [Data model](data-model.md)                 | Whoever maintains it | The MongoDB collections and how they relate.                             |
| [Installation and operation](operations.md) | Whoever installs it  | Requirements, configuration, backups and common problems.                |
| [Running it on the server](deployment.md)   | Whoever installs it  | The container on the server, its Infisical key and Tailscale.            |
| [Changelog](../CHANGELOG.md)                | Everyone             | What each version brings.                                                |

## At a glance

```mermaid
flowchart LR
  U(["Store"]) --> V["Sales"]
  U --> P["Orders"]
  P -- "on delivery" --> V
  P -- "reserve" --> I["Inventory"]
  V -- "lower" --> I
  E["Purchases"] -- "raise" --> I
  L["Shopping list"] -- "suggests" --> E
  I -- "running out" --> L
  P -- "what is missing" --> L
  V & P & E --> C["Cash<br/>daily cut"]
  V & P & I & C --> H["History"]
  D["Discounts"] --> V & P
  K["Customers"] --> V & P
```

Current version: **1.8.0**.
