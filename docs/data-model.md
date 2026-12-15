# Data model

MongoDB holds 11 collections with the app's data, plus four internal to the service. The types are
in [data.ts](../src/app/data/data.ts) and in each module's model file.

## Relationships

```mermaid
erDiagram
  CATEGORY ||--o{ PRODUCT : "groups"
  PRODUCT ||--o| IMAGES : "has photos"
  CUSTOMER ||--o{ SALE : "buys"
  CUSTOMER ||--o{ ORDER : "orders"
  SALE ||--|{ SALE_LINE : "contains"
  SALE ||--o{ PAYMENT : "payments (combined or left pending)"
  SALE ||--o{ SALE_RETURN : "returns"
  ORDER ||--|{ ORDER_LINE : "contains"
  ORDER ||--o{ PAYMENT : "deposits"
  ORDER ||--o{ DELIVERY : "handed over in"
  DELIVERY ||--|| SALE : "becomes"
  DISCOUNT |o--o{ SALE : "applied to"
  DISCOUNT |o--o{ ORDER : "applied to"
  PURCHASE ||--|{ PURCHASE_LINE : "contains"
  PURCHASE |o--o| EXPENSE : "if paid from the drawer"
  PRODUCT ||--o{ SALE_LINE : ""
  PRODUCT ||--o{ ORDER_LINE : ""
  PRODUCT ||--o{ PURCHASE_LINE : ""
  CASH_CUT }o--o{ EXPENSE : "adds up the day's"

  PRODUCT {
    string id
    string sku "HOG-004"
    string name
    string category
    number cost
    number price
    number stock
    number minStock
    string barcode "optional"
  }
  SALE {
    string id
    string folio "V-0001"
    string date
    number total
    string paymentMethod "cash, card, transfer or pending"
    string dueDate "optional"
    number installments "optional, 2 to 6 monthly payments"
    string canceledAt "optional"
  }
  ORDER {
    string id
    string folio "P-0001"
    string deliveryDate
    string readyAt "optional"
    object delivery "when the last of it was delivered, and its sale"
    object cancellation "date and whether refunded"
  }
  PAYMENT {
    string id
    string date
    number amount
    string paymentMethod "cash, card or transfer"
    boolean onSale "charged with the sale (optional)"
  }
  DELIVERY {
    string date
    object sale "id and folio"
    array lines "productId and quantity"
    number amount "what its sale is worth"
    number deposit "what of the deposits went to it"
  }
  PURCHASE {
    string id
    string folio "E-0001"
    string supplier
    number total
    string canceledAt "optional"
  }
  DISCOUNT {
    string id
    string code "D-0001"
    string type "percentage, amount or cost"
    string scope "sale, category or products"
    number value
    boolean active
  }
  CASH_CUT {
    string id "YYYY-MM-DD"
    string closedAt
    object totals
    number counted
  }
```

## Collections

| Collection   | Key                  | What it holds                                                                                   |
| ------------ | -------------------- | ----------------------------------------------------------------------------------------------- |
| `products`   | `id`                 | Products: SKU, name, category, cost, price, stock, minimum and barcode.                         |
| `categories` | `name`               | Each category's name and icon.                                                                  |
| `images`     | `id` (the product's) | The ids of each product's photos, in order. The first is the main one.                          |
| `sales`      | `id`                 | Sales with their lines, customer, discount, payment method, payments, returns and cancellation. |
| `orders`     | `id`                 | Orders with lines, delivery date, deposits, contact, ready, deliveries, delivered or canceled.  |
| `purchases`  | `id`                 | Merchandise purchases: supplier, lines with previous and new cost.                              |
| `customers`  | `id`                 | Customers: name, phone, email and address.                                                      |
| `discounts`  | `id`                 | Discounts with their type, scope, conditions and code.                                          |
| `expenses`   | `id`                 | Expenses paid with cash from the drawer.                                                        |
| `cashCuts`   | `id` (the day)       | Closed cash cuts with their totals and the cash counted.                                        |
| `history`    | `id`                 | Every change made, with its type and the previous and new values.                               |

**Internal to the service:**

| Collection | What it holds                                                                                         |
| ---------- | ----------------------------------------------------------------------------------------------------- |
| `state`    | A single document with the current **revision** and, while saving, the pending changes.               |
| `files`    | The images: type, binary content and date.                                                            |
| `users`    | The people who sign in: user name (unique), name, role, active, permissions, password hash and dates. |
| `sessions` | One per signed-in device: the SHA-256 of its token, the user and when it expires.                     |

`users` and `sessions` never reach the app through `/api/data` and are not part of the backups.
Passwords are stored only as scrypt hashes (`scrypt$N$r$p$salt$hash`), and the session token only
as its hash, so a copy of the database signs nobody in. MongoDB deletes expired sessions on its own
(a TTL index on `expiresAt`).

Each `history` entry also has `user` and `username`: the name and the user name of who saved it,
written by the service. Entries from before users existed have neither, and entries saved
before the user name was recorded have only `user`. Once saved, an entry never changes and is
never removed.

## Key decisions

- **Copies instead of live references.** A sale keeps each product's name, SKU, price and cost as
  they were when sold. If the product changes or is deleted, the sale does not. The same goes for
  the customer's name and the discount.
- **Operations are never deleted.** Sales, orders and purchases are **canceled**, not removed: they
  keep their cancellation date.
- **Consecutive folios** per type: `V-` sales, `P-` orders, `E-` purchases, `D-` discounts.
- **Order of arrival.** The service stores in each document an `order` field with the position in
  which it was added. Everything is read back in that order.
- **Partial deliveries** live in the order's `deliveries`, each with its sale. What is left to
  deliver, and the unused deposit, are worked out from them, never stored. Orders delivered all at
  once before this existed only have `delivery`, and count as one delivery of everything. A sale
  with a part handed over later is stored the same way: an order with all of it, already with one
  delivery and its sale, and what was paid beyond that sale as a deposit.
- **Contact attempts** live in the order's `contactAttempts`, from oldest to newest: `date`, `result`
  (`contacted` or `noAnswer`), the `deliveryDate` it was about, an optional `note` and, without an
  answer, `remindEvery` (minutes). The reminders are worked out from the last one, never stored, and
  only count for the order's current delivery date. `contactedFor` still says which delivery date the
  customer was already told about. Orders from before have no attempts.
- **Paid in parts.** A sale paid with several methods, or partly paid when sold, is stored with
  `paymentMethod: "pending"` and its `payments`; what it owes is the total minus those payments, so
  a combined sale owes nothing. Payments charged together with the sale carry `onSale: true`, and
  the cash cut counts them as sales; deposits and later payments do not.
- **Discount per product.** A sale line keeps its `price` and, if any, its `discount`: the pesos
  taken off each unit. What it is worth is `(price − discount) × quantity`, and the discount of the
  whole sale is worked out on that. Order lines keep it the same way.
- **Monthly payments are worked out, not stored.** A sale only keeps how many there are
  (`installments`). Their days and amounts come from the sale's day and what was left owed after
  the payments marked `onSale`; the other payments cover them in order. If the products of the
  sale change, the plan follows the new total.
- **Dates** in ISO 8601 (UTC), and days as `YYYY-MM-DD`.
- **Money** in Mexican pesos, as a number.
- **Data from before the database.** The first version stored everything in the browser. On
  opening, the app moves it to MongoDB once, without deleting it from the browser
  ([migration.service.ts](../src/app/data/migration.service.ts)).

## Backup format

`backups/auto/2026-12-11T18-00-00-000Z.json.gz` is compressed JSON with:

```json
{
  "revision": 1234,
  "data": {
    "products": [{ "_id": "…", "order": 0, "...": "…" }],
    "sales": [],
    "...": []
  }
}
```

The images go separately, in `backups/auto/images/`, once each, even if they appear in many
backups.
