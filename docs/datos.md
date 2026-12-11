# Modelo de datos

MongoDB guarda 11 colecciones con los datos de la aplicación, más dos internas del servicio. Los
tipos están en [data.ts](../src/app/data/data.ts) y en el archivo de modelo de cada módulo.

## Relaciones

```mermaid
erDiagram
  CATEGORY ||--o{ PRODUCT : "agrupa"
  PRODUCT ||--o| IMAGES : "tiene fotos"
  CUSTOMER ||--o{ SALE : "compra"
  CUSTOMER ||--o{ ORDER : "encarga"
  SALE ||--|{ SALE_LINE : "contiene"
  SALE ||--o{ PAYMENT : "pagos (si quedó pendiente)"
  SALE ||--o{ SALE_RETURN : "devoluciones"
  ORDER ||--|{ ORDER_LINE : "contiene"
  ORDER ||--o{ PAYMENT : "anticipos"
  ORDER |o--o| SALE : "al entregarse se vuelve"
  DISCOUNT |o--o{ SALE : "aplicado en"
  DISCOUNT |o--o{ ORDER : "aplicado en"
  PURCHASE ||--|{ PURCHASE_LINE : "contiene"
  PURCHASE |o--o| EXPENSE : "si se pagó de la caja"
  PRODUCT ||--o{ SALE_LINE : ""
  PRODUCT ||--o{ ORDER_LINE : ""
  PRODUCT ||--o{ PURCHASE_LINE : ""
  CASH_CUT }o--o{ EXPENSE : "suma los del día"

  PRODUCT {
    string id
    string sku "HOG-004"
    string name
    string category
    number cost
    number price
    number stock
    number minStock
    string barcode "opcional"
  }
  SALE {
    string id
    string folio "V-0001"
    string date
    number total
    string paymentMethod "cash, card, transfer o pending"
    string dueDate "opcional"
    string canceledAt "opcional"
  }
  ORDER {
    string id
    string folio "P-0001"
    string deliveryDate
    string readyAt "opcional"
    object delivery "fecha y venta"
    object cancellation "fecha y si se devolvió"
  }
  PURCHASE {
    string id
    string folio "E-0001"
    string supplier
    number total
    string canceledAt "opcional"
  }
  DISCOUNT {
    string id
    string code "D-0001"
    string type "percentage, amount o cost"
    string scope "sale, category o products"
    number value
    boolean active
  }
  CASH_CUT {
    string id "AAAA-MM-DD"
    string closedAt
    object totals
    number counted
  }
```

## Colecciones

| Colección | Clave | Qué guarda |
|---|---|---|
| `products` | `id` | Productos: SKU, nombre, categoría, costo, precio, existencia, mínimo y código de barras. |
| `categories` | `name` | Nombre e ícono de cada categoría. |
| `images` | `id` (del producto) | Identificadores de las fotos de cada producto, en orden. La primera es la principal. |
| `sales` | `id` | Ventas con sus renglones, cliente, descuento, forma de pago, pagos, devoluciones y cancelación. |
| `orders` | `id` | Pedidos con renglones, entrega, anticipos, contacto, listo, entregado o cancelado. |
| `purchases` | `id` | Entradas de mercancía: proveedor, renglones con costo anterior y nuevo. |
| `customers` | `id` | Clientes: nombre, teléfono, correo y dirección. |
| `discounts` | `id` | Descuentos con su tipo, alcance, condiciones y código. |
| `expenses` | `id` | Gastos pagados con efectivo de la caja. |
| `cashCuts` | `id` (el día) | Cortes cerrados con sus totales y el efectivo contado. |
| `history` | `id` | Cada cambio hecho, con su tipo y el valor anterior y nuevo. |

**Internas del servicio:**

| Colección | Qué guarda |
|---|---|
| `state` | Un solo documento con la **revisión** actual y, mientras se guarda, los cambios pendientes. |
| `files` | Las imágenes: tipo, contenido binario y fecha. |

## Decisiones importantes

- **Copias en vez de referencias vivas.** Una venta guarda el nombre, SKU, precio y costo de cada
  producto tal como eran al vender. Si el producto cambia o se elimina, la venta no cambia. Igual
  con el nombre del cliente y el descuento.
- **Nada se borra de las operaciones.** Ventas, pedidos y entradas se **cancelan**, no se eliminan:
  quedan con su fecha de cancelación.
- **Folios consecutivos** por tipo: `V-` ventas, `P-` pedidos, `E-` entradas, `D-` descuentos.
- **Orden de llegada.** El servicio guarda en cada documento un campo `order` con la posición en
  que se agregó. Al leer, todo sale en ese orden.
- **Fechas** en ISO 8601 (UTC), y los días como `AAAA-MM-DD`.
- **Dinero** en pesos mexicanos, como número.
- **Datos anteriores a la base de datos.** La primera versión guardaba todo en el navegador. Al
  abrir, la aplicación los pasa a MongoDB una sola vez, sin borrarlos del navegador
  ([migration.service.ts](../src/app/data/migration.service.ts)).

## Formato de un respaldo

`backups/auto/2026-12-11T18-00-00-000Z.json.gz` es un JSON comprimido con:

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

Las imágenes van aparte, en `backups/auto/images/`, una vez cada una, aunque aparezcan en muchos
respaldos.
