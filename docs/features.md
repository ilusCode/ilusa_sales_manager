# Features

How each module is used and what happens inside. The screens are in Spanish; their labels are
quoted as they appear, «like this», with the English meaning next to them.

The top menu has: Ventas (sales), Pedidos (orders), Inventario (inventory), Clientes (customers),
Descuentos (discounts), Caja (cash), Reportes (reports), Historial (history) and Respaldos (backups), and
for administrators Usuarios (users). The bell on the right gathers the alerts. Next to it are the
name and role of who is signed in, a key to change one's own password and a button to sign out. A
small line at the bottom of every screen shows the version of the app, once signed in. The top bar
with the menu always stays at the top of the screen while the page scrolls, on a computer and on a
phone. Going to another screen, the page fades quickly from one to the other while the bars stay
still. Within a section it also slides: from the right going into an item or to «Nuevo», from the
left coming back. Dialogs appear with a quick fade, and on the phone come up from the bottom. None
of this moves on devices set to reduce motion.

On a phone (screens up to 48rem wide) the menu moves to tabs at the bottom: Inicio (home), Ventas,
Pedidos, Inventario and «Más» (more), which opens a sheet with the other sections and, under them,
who is signed in with «Contraseña» (password) and «Salir» (sign out). Tables become
cards, with each value under its column name, and dialogs open from the bottom of the screen.

### Keeping the app up to date

- **«Actualizar»** (refresh), next to the bell on phones and tablets, and wherever the app is opened
  from its icon on the home screen: opens the app again, with the latest data and version. What was
  not saved is lost. Without a connection it says so and changes nothing.
- **On coming back** to the app, or when the connection does, it reads by itself what changed
  meanwhile. What is being written stays.

## Signing in

The sign-in screen shows the store's logo in the middle, above the user and password fields. The
version line is not shown until someone signs in.

Each person enters with their own **user** and **password**. The session lasts 30 days on that
device, or until «Salir» (sign out). After 5 wrong passwords for a user from one device, that
device waits 15 minutes before trying that user again; other devices are not affected.

- **Administrator** («Administrador»): does everything.
- **Employee** («Empleado»): does what an administrator chose for them in each section (see
  [Users](#users)), and never the «Usuarios» screen or restoring backups.

If there are no users yet, the sign-in screen says so: the first administrator is created with
`npm run users -- add` (see [Installation and operation](operations.md#users)).

**Changing one's password:** the key next to the name, or «Contraseña» in the «Más» sheet. It asks
for the current password and the new one twice, and signs out the other devices.

## Users

Only for administrators. The table has each user's name, user name, role and whether they are
active, with «(tú)» (you) next to oneself.

- **+** adds a user: name, user name (3 to 32 lower-case letters, numbers, dots, dashes or
  underscores; it does not change later), role and a password of at least 8 characters.
- **Modify** changes the name, the role, what they may do or, if written, the password.
- **«Qué puede hacer»** (what they may do), only for employees: for each section, «Sin acceso»
  (it leaves the menu and cannot be opened), «Ver» (shown, without the buttons that change
  anything) or «Modificar» (everything in it). «Reportes» and «Historial» only have «Ver»; «Respaldos» has
  «Crear» (making backups; restoring stays for administrators). «Todo», «Solo ver» and «Nada» set
  every section at once. A new employee starts with everything. Selling takes the products out of
  the stock, and delivering an order makes its sale, without needing «Inventario» or «Ventas».
  The change applies at once on the service; the screens the employee already has open follow it
  when reloaded, or the first time something is refused («No tienes permiso para…»). The day
  summary on the home page only shows the cards of the sections they may see, and only who may
  change «Caja» closes the days, and «Descuentos», gives the discounts their codes.
- **Turn off / on:** a user turned off cannot sign in, and is signed out at once. Their changes
  stay in the history.
- Nobody can turn themselves off or change their own role, and the last active administrator
  cannot be turned off or made an employee. Changing a role or a password signs that user out.

## Home

Shows the logo and the **day summary**:

- **«Vendido hoy»** (sold today): total and number of sales.
- **«Pedidos por entregar hoy»** (orders to deliver today): overdue ones first, marked «Atrasado».
- **«Productos por agotarse»** (running out): products at or below their minimum stock.

Each card shows up to 3 rows, with «Ver N más» (see N more), and links to its list.

## Sales

### Making a sale

```mermaid
flowchart TD
  A(["New sale"]) --> B["Search or scan products"]
  B --> C{"Is any available?<br/>(stock − reserved)"}
  C -- No --> B
  C -- Yes --> D["Added to the cart<br/>(+/− for the quantity)"]
  D --> E["Choose the customer<br/>(or «Público en general», walk-in)"]
  E --> F["Choose a current discount (optional)"]
  F --> G{"Payment method"}
  G -- "Cash" --> H["Enter what was received:<br/>the change is calculated"]
  G -- "Card / Transfer" --> I
  G -- "Combined" --> M["How much with each method:<br/>they must add up to the total"]
  G -- "Pending payment" --> J["Optional part paid now,<br/>and a due date or<br/>2 to 6 monthly payments"]
  H --> I["Charge"]
  M --> I
  J --> I
  I --> K["Saved in one step:<br/>sale with folio V-0001,<br/>stock lowered,<br/>history"]
  K --> L(["PDF receipt,<br/>and WhatsApp if it is owed"])
```

- **Scanning:** with a barcode scanner, the product is added without touching the search field. A
  scanner "types" very fast and ends with Enter; that is how the app tells it apart. It looks up
  the barcode or the SKU.
- **«Combinado» (combined):** the sale is paid with several methods at once, such as part in cash
  and part by card. Each method gets its amount; «Poner lo que falta» (put in what is missing)
  fills the last one with the rest, and «Agregar otra forma de pago» adds another method. The
  amounts must add up exactly to the total. It needs no customer.
- **«Abono ahora» (paid now):** with «Pendiente de pago», a part can be paid on the spot, with its
  method; the rest is left owed, and the button says how much. It must be less than the total;
  if everything is paid, choose a method instead.
- **«Plazos» (monthly payments):** with «Pendiente de pago», what is left owed can be split into 2
  to 6 monthly payments, without interest. Each one falls on the same day of the following months
  (the last day, if the month is shorter), and the cents that do not split evenly go to the first
  ones. The list shows them before charging. Payments cover them in order, so paying more than one
  moves the next ones ahead; the plan does not change. The next unpaid one works as the due date:
  alerts, the «Pendientes de pago» list, WhatsApp reminders and the receipt use it. The sale page
  shows the «Plan de pagos» with what was paid of each and its status. They are not available
  with «Entregar una parte después».
- **«Entregar una parte después» (hand over a part later):** for when only part of what is sold
  leaves now, such as 3 sold and 2 handed over. Each product gets «Se entregan ahora» (handed over
  now); by default, all there is. More than there is can be sold, since only what is handed over
  now has to be in stock. It needs a customer, and asks optionally for the date of the rest. On
  charging, what is handed over becomes the sale, and what is left becomes an order of that
  customer, already «Entregado en parte» (partly delivered), with its share of the discount. What
  is paid now goes first to the sale; anything beyond it is a deposit of the order. So 3 sold at
  $50, 2 handed over and $130 paid leave the sale paid ($100) and the order owing $20 ($30
  deposited). Before charging, a breakdown shows what is taken now, what is paid now, what is
  left owed of what is taken, and what is charged on delivery («Se cobra contra entrega»).
- **Available:** only what is not reserved for orders can be sold (see [Orders](#orders)).
- **Discount per product:** the % button of a product in the sale shows «Descuento por pieza»,
  the pesos taken off each unit of that product only. The cart shows the new price with the old
  one crossed out, and how much is saved. It cannot be more than the price. The discount of the
  whole sale, if any, goes on what is left after it. The sale page, the receipt and, when a part
  is handed over later, the order keep it.
- **Prices:** the sale keeps them as they were charged, even if the product's price changes later.

### After the sale

| Action                 | What it does                                                                                                |
| ---------------------- | ----------------------------------------------------------------------------------------------------------- |
| **Record payment**     | On pending sales: full or partial payments, by any method; with monthly payments, it suggests the next one. |
| **Remove payment**     | If it was recorded by mistake. Not on sales without a customer, which cannot be left owed.                  |
| **Due date**           | Sets or removes the day it must be paid by. Not on sales with monthly payments.                             |
| **Charge by WhatsApp** | Opens WhatsApp with a message of what the customer owes.                                                    |
| **Edit products**      | On pending sales: changes quantities or removes products and adjusts the stock.                             |
| **Return products**    | On paid sales: records the money given back and, if chosen, puts the products back in stock.                |
| **Cancel**             | Puts all the products back in stock.                                                                        |
| **Receipt**            | Ticket with the logo, to view or download as PDF.                                                           |

The **«Pendientes de pago»** (pending payment) tab gathers what customers owe, including what is
overdue. The bell warns about sales overdue or due today.

## Orders

An order is what a customer asks for, to be delivered later. Its folio is `P-0001`.

```mermaid
stateDiagram-v2
  state "To prepare" as Pending
  state "Ready" as Ready
  state "Partly delivered" as Partial
  state "Delivered" as Delivered
  state "Canceled" as Canceled
  [*] --> Pending: New order<br/>(optional deposit)
  Pending --> Ready: Mark as ready
  Ready --> Pending: Back to prepare
  Pending --> Partial: Deliver a part<br/>(a sale)
  Ready --> Partial: Deliver a part
  Partial --> Ready: Mark as ready
  Partial --> Partial: Deliver another part
  Pending --> Delivered: Deliver the rest<br/>(a sale)
  Ready --> Delivered: Deliver the rest
  Partial --> Delivered: Deliver the rest
  Pending --> Canceled: Cancel<br/>(refund deposits or not)
  Ready --> Canceled: Cancel
  Partial --> Canceled: Cancel the rest
  Delivered --> [*]
  Canceled --> [*]
```

- **Deposits:** payments made before the delivery; on delivery only the rest is charged.
- **Delivery date and time:** the bell warns about overdue orders and today's, and about customers
  to contact within the 24 hours before.
- **Contact:** from «Clientes por contactar» (customers to contact) or the order page, a dialog
  writes down how it went, with an optional note:
  - «Ya lo contacté» (already contacted) marks that the customer was reminded. If the date changes,
    they are to be contacted again. It can be taken back on the order page.
  - «No contesta» (does not answer) asks how often to be reminded: every 15 or 30 minutes, or every
    1 (the default), 2, 3 or 4 hours. The customer leaves the bell until then, but stays in the
    list with the last attempt, its note and the time of the next reminder. The app says «Vuelve a
    contactar a…» (contact them again) each time that long passes, until they are contacted or the
    delivery time comes. Reminders need the app open.
  - The order page lists every attempt under «Contacto con el cliente» (contact with the customer),
    and the history keeps them too.
- **Cancel:** «Cancelar pedido» (cancel the order), in the list and on the order page, asks to
  confirm it and, if there is an unused deposit, whether it is given back. It cannot be undone; the
  order is kept as canceled.
- **Deliver** creates the sale at the agreed prices, lowers the stock and links the order to that
  sale. It can hand over everything that is left or only part of it (see below).

### Partial deliveries

An order can be handed over in parts: each part is its own sale, on the day the products leave.

```mermaid
flowchart TD
  A["«Entregar» (deliver)"] --> B["Choose how many of each product.<br/>By default, all that is left<br/>and there is in stock"]
  B --> C{"Is it all<br/>that is left?"}
  C -- No --> D["«Entrega de lo que falta» (delivery of the rest):<br/>date and time, the order's by default"]
  C -- Yes --> E
  D --> E["Its value: the agreed prices,<br/>with its share of the discount"]
  E --> F["The deposits pay first;<br/>the rest is charged as chosen"]
  F --> G["A sale with what was handed over;<br/>the products leave the inventory"]
  G --> H{"Is anything left?"}
  H -- Yes --> I(["«Entregado en parte» (partly delivered):<br/>it goes back to be prepared, with the new date"])
  H -- No --> J(["«Entregado» (delivered)"])
```

- **How many:** each product can be handed over up to what is left and what there is in stock.
  When there is none of anything that is left, the app says what is missing, as before.
- **Value of each part:** the agreed prices, minus the discount in proportion. The last part
  takes whatever is left, so the sales add up exactly to the order's total.
- **Deposits:** they go to the first sales, oldest first, until they run out. What is not used
  stays in the order as «Anticipo sin usar» (unused deposit). The cash cut counts each peso once,
  on the day it was received.
- **Paying it:** what the deposits do not cover is charged with one method, «Combinado»
  (several methods that add up to it) or «Pendiente de pago», optionally with a part paid now; what
  is not paid stays owed in its sale.
- **The rest:** its new date and time are asked for in the same dialog; alerts, reminders,
  WhatsApp messages and the order list use them. The order goes back to «Por preparar» (to
  prepare).
- **On the order page:** a «Entregado» (delivered) column for each product, and an «Entregas»
  (deliveries) table with the date, the products, the sale and its amount.
- **Changing it:** a product cannot go below what was already handed over, nor be removed.
- **Canceling:** only what is left is canceled; what was handed over stays sold. Only the unused
  deposit can be refunded, and only an unused deposit can be removed.
- **History:** each part is recorded as «Entrega parcial de pedido» (partial order delivery), with
  what was handed over and what is left.

### Reserving stock

Open orders **reserve** their products so they are not sold to someone else.

```mermaid
flowchart TD
  A["Open orders,<br/>from the earliest delivery to the latest"] --> B["Each order takes from the stock<br/>what it needs, while there is any"]
  B --> C["Reserved amount of each product"]
  C --> D["Available to sell =<br/>stock − reserved"]
  B --> E["What could not be covered:<br/>«Faltan N» (N missing) on the order"]
```

- The inventory and the product page show «N apartados» (N reserved), with the folios.
- Once part of an order is delivered, it only reserves what is left.
- When delivering an order, or part of it, leaves other orders short, the app says which ones.

## Inventory

### Products

- **Automatic SKU:** three letters of the category and a number, such as `HOG-004` for Hogar. It is
  kept even if the category changes, and never reused.
- **Barcode** (optional): the factory one, for scanning. Without it, the SKU is used.
- **Minimum stock:** when reached, the product shows as running out.
- **Images:** up to 5. The main one is shown in the lists.
- **Stock:** can only be lowered by hand, giving a reason. What comes in is recorded as a
  [purchase](#purchases).
- **Delete:** only products with zero stock.
- **Download inventory:** as Excel, CSV or JSON, with the filters applied.

### Barcode labels

Makes a letter-size PDF with 30 labels per sheet (such as Avery 5160). Each label has the name,
price and code as Code 128.

| From               | Suggests                                                       |
| ------------------ | -------------------------------------------------------------- |
| A product's page   | As many labels as its stock (at least 1).                      |
| The inventory list | One per piece of each product shown, with the filters applied. |
| A purchase         | One per piece received.                                        |

Each product's quantity can be changed, or set to 0 to skip it; the number of sheets is shown
below. 1,500 labels per file at most.

### Purchases

```mermaid
flowchart LR
  A["New purchase<br/>(folio E-0001)"] --> B["Supplier and products<br/>(search or scan)"]
  B --> C["Quantity and cost<br/>of each one"]
  C --> D{"Paid with cash<br/>from the drawer?"}
  D -- Yes --> E["An expense is recorded"]
  D -- No --> F
  E --> F["Save: the stock goes up and<br/>the cost is averaged with what there was"]
```

Canceling a purchase takes those products out, as if they had never been bought. It is only
possible if they were not sold already, and the cost goes back to the previous one if it has not
changed since.

### Shopping list

The **«Lista de compras»** (shopping list) tab works out what to buy:

- **For orders:** what is missing to deliver the open orders.
- **Running out:** what is needed to be above the minimum stock.

Products and quantities are chosen, the approximate cost is shown, it downloads as Excel, and
**«Registrar entrada con lo elegido»** (record a purchase with the chosen ones) opens a purchase
already filled in.

## Customers

- Name, 10-digit phone, email and address. Warns if another one has the same name and phone.
- The customer page shows what they owe, what they have bought, their last purchase, and their
  sales and payments.
- The phone starts a call; WhatsApp can be used to ask for payment.

## Discounts

Each discount has a code (`D-0001`) that never changes and is never reused.

| Field      | Options                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------------ |
| Type       | Percentage, fixed amount in pesos (per piece or for the whole sale), or **cost price** (sell at cost). |
| Applies to | The whole sale, a category or chosen products.                                                         |
| Conditions | Minimum purchase, from and to dates, active or not.                                                    |

Status: **Vigente** (current), **Programado** (scheduled, starts later), **Vencido** (expired) or
**Inactivo** (inactive). A sale or order has a single discount, and what it took off is stored.

## Cash

```mermaid
flowchart TD
  A["During the day"] --> B["Sales charged<br/>by payment method"]
  A --> C["Payments of pending sales<br/>and deposits"]
  A --> D["Returns and cancellations"]
  A --> E["Expenses<br/>(cash taken out)"]
  B & C & D & E --> F["Day's cash cut"]
  F --> G{"Is the day over?"}
  G -- "No" --> H["Shown live as «Hoy» (today)"]
  G -- "Yes" --> I["Closed on its own<br/>(checked every minute,<br/>or when the app opens)"]
  I --> J["Count the cash:<br/>does it match, is any missing or extra?"]
```

- The cut shows, by payment method, what came in minus what went out, and the total.
- What is charged together with a sale, including each part of a combined payment and what is
  paid on delivering an order, counts as **sales**, in its own method. Deposits and later payments
  of pending sales count as **payments**.
- **Count cash** compares what is in the drawer with what is expected.
- If an expense of a day already closed is corrected, its cut is corrected too.
- Each cut has its PDF receipt.

## Reports

«Reportes» (reports) shows how the business did in a period. The period is chosen at the top:
«Hoy» (today), «Esta semana» (this week, from Monday), «Este mes» (this month), «Mes pasado» (last
month), «Últimos 30 días» (last 30 days), «Este año» (this year), or any dates with «Desde» and
«Hasta» (from and to). Everything below follows the period.

```mermaid
flowchart LR
  A["Sales at list price"] --> B["− discounts<br/>− returns"]
  B --> C["Sales"]
  C --> D["− cost of what was sold"]
  D --> E["Gross profit"]
  E --> F["− expenses"]
  F --> G["Profit"]
```

- **Figures:** sales, profit and its margin, expenses, merchandise bought, money left, what
  customers owe, the inventory's value and pieces sold. Sales and profit are compared with as many
  days right before, such as 17 to 30 November for 1 to 14 December.
- **Profit** («Ganancia») counts the sales of the period even if they are not paid yet. The cost of
  each product is the one it had when sold; pieces returned to the inventory do not count, and
  those not returned to it do. Merchandise bought is not taken off: its cost counts when it is
  sold. If a product sold has a cost of $0, the report warns that the profit may look bigger.
- **Money** («Dinero») is what really came in and went out: sales charged, payments and order
  deposits, by payment method, minus refunds, expenses and purchases. A purchase paid with cash
  from the drawer counts once, as a purchase. Below it, what customers owe and the deposits of
  orders not delivered yet, as they are today.
- **Sold by day** («Vendido por día»): a chart and a table with sales, cost, expenses and profit.
  Periods longer than a month go by month, and longer than two years by year.
- **Best-selling products** (top 10) and **best customers** (top 5). What each sale came to is
  shared among its products, so the discount of the whole sale is spread among them.
- **Merchandise bought** by supplier, and the **largest expenses** (top 10).
- **Inventory:** products, pieces, value at cost and at price, running out and out of stock, by
  category. The stock and its value are today's; the pieces that came in and went out are the
  period's.
- **Orders:** new, delivered and canceled in the period, and how many are still to be delivered.
- **Download** gives an Excel workbook with a sheet for each part: summary, by day, products,
  customers, purchases, expenses and inventory, with every row. **Print** leaves out the menu and
  the controls, and can save it as PDF.

## History

Records every change with its date and **who made it**: products (with each field's value before
and after), stock, purchases, sales, payments, returns, orders, expenses, cash cuts, discounts,
customers and categories. It can be filtered by type and searched by name, SKU, code, folio or
user. Each change shows the person's name and, under it, their user name. Changes made before
users existed show «—» as the user. Nobody can change or delete what the history recorded.

## Backups

- Made on their own every 10 minutes if anything changed. There is also the «Respaldar ahora»
  (back up now) button.
- The list shows the date and how many products, sales and customers each one has.
- **Restore** leaves everything as it was at that moment. Only administrators see this button.
- Users and their sessions are not part of the backups: restoring one does not change who can
  sign in.

Technical details are in [Architecture › Backups](architecture.md#backups).

## Alerts

- **Notifications:** confirm what was done, such as «Se agregó el cliente «Ana»» (the customer
  Ana was added).
- **Bell:** what needs attention, such as overdue sales, overdue or today's orders and customers to
  contact. Who did not answer comes back when their next reminder is due. It also shows the recent
  notifications.
- **Menu badges:** how many items need attention in Sales and in Orders.

## Formats shared by every screen

- Action buttons are icons with a tooltip; "New" is just a **+**.
- Dialogs close with the **X** at the top right, or with Esc.
- Clicking anywhere on a row opens its detail.
- Folios look like a blue label: `V-` sales, `P-` orders, `E-` purchases, `D-` discounts.
- Product names break at 40 characters per line.
- The buttons column is titled «Funciones».
- Lists have a search field, filters, a summary at the top and pagination.
