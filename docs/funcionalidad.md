# Funcionalidad

Cómo se usa cada módulo y qué pasa por dentro. El menú superior tiene: Ventas, Pedidos,
Inventario, Clientes, Descuentos, Caja, Historial y Respaldos. La campana de la derecha junta los
avisos.

## Inicio

Muestra el logo y el **resumen del día**:

- **Vendido hoy:** total y número de ventas.
- **Pedidos por entregar hoy:** primero los atrasados, marcados «Atrasado».
- **Productos por agotarse:** los que están en su existencia mínima o debajo.

Cada tarjeta muestra hasta 3 renglones, con «Ver N más», y lleva a su lista.

## Ventas

### Hacer una venta

```mermaid
flowchart TD
  A(["Nueva venta"]) --> B["Buscar o escanear productos"]
  B --> C{"¿Hay disponible?<br/>(existencia − apartado)"}
  C -- No --> B
  C -- Sí --> D["Se agrega al carrito<br/>(+/− para la cantidad)"]
  D --> E["Elegir cliente<br/>(o «Público en general»)"]
  E --> F["Elegir descuento vigente (opcional)"]
  F --> G{"Forma de pago"}
  G -- "Efectivo" --> H["Escribir lo recibido:<br/>calcula el cambio"]
  G -- "Tarjeta / Transferencia" --> I
  G -- "Pendiente de pago" --> J["Fecha límite (opcional)"]
  H --> I["Cobrar"]
  J --> I
  I --> K["Se guarda en un solo paso:<br/>venta con folio V-0001,<br/>baja de inventario,<br/>historial"]
  K --> L(["Comprobante en PDF<br/>y WhatsApp si debe"])
```

- **Escanear:** con un lector de código de barras, el producto se agrega sin tocar el buscador. Un
  lector «teclea» muy rápido y termina con Enter; así lo distingue la aplicación. Se busca por código
  de barras o por SKU.
- **Disponible:** solo se vende lo que no está apartado para pedidos (ver [Pedidos](#pedidos)).
- **Precios:** quedan guardados en la venta tal como se cobraron, aunque el producto cambie de
  precio después.

### Después de vender

| Acción | Qué hace |
|---|---|
| **Registrar pago** | En ventas pendientes: pagos completos o parciales, en cualquier forma. |
| **Quitar pago** | Si se anotó por error. |
| **Fecha límite** | Pone o quita el día en que debe pagarse. |
| **Cobrar por WhatsApp** | Abre WhatsApp con un mensaje de lo que debe el cliente. |
| **Modificar productos** | En ventas pendientes: cambia cantidades o quita productos y ajusta el inventario. |
| **Devolver productos** | En ventas pagadas: registra el dinero devuelto y, si se elige, regresa los productos al inventario. |
| **Cancelar** | Regresa todos los productos al inventario. |
| **Comprobante** | Ticket con el logo, para ver o descargar en PDF. |

La pestaña **Pendientes de pago** junta lo que deben los clientes, con lo vencido. La campana avisa
de las ventas vencidas o que vencen hoy.

## Pedidos

Un pedido es lo que un cliente encarga para entregarse después. Lleva folio `P-0001`.

```mermaid
stateDiagram-v2
  state "Por preparar" as PorPreparar
  [*] --> PorPreparar: Nuevo pedido<br/>(anticipo opcional)
  PorPreparar --> Listo: Marcar como listo
  Listo --> PorPreparar: Regresar a por preparar
  PorPreparar --> Entregado: Entregar
  Listo --> Entregado: Entregar
  PorPreparar --> Cancelado: Cancelar<br/>(devolver anticipos o no)
  Listo --> Cancelado: Cancelar
  Entregado --> [*]: Se convierte en venta
  Cancelado --> [*]
```

- **Anticipos:** se registran pagos antes de entregar; al entregar solo se cobra lo que falta.
- **Fecha y hora de entrega:** la campana avisa de los pedidos atrasados y de los de hoy, y de los
  clientes que hay que contactar dentro de las 24 horas antes.
- **Contacto:** «Ya lo contacté» marca que se le recordó al cliente. Si la fecha cambia, se le
  vuelve a recordar.
- **Entregar** crea la venta con los precios acordados, descuenta el inventario y deja el pedido
  ligado a esa venta.

### Apartar mercancía

Los pedidos abiertos **apartan** su mercancía para que no se venda a otro cliente.

```mermaid
flowchart TD
  A["Pedidos abiertos,<br/>del que se entrega antes al de después"] --> B["Cada pedido toma de la existencia<br/>lo que necesita, mientras haya"]
  B --> C["Apartado de cada producto"]
  C --> D["Disponible para vender =<br/>existencia − apartado"]
  B --> E["Lo que no alcanzó:<br/>«Faltan N» en el pedido"]
```

- En el inventario y en la ficha del producto aparece «N apartados», con los folios.
- Al entregar un pedido, si eso deja sin mercancía a otros, la aplicación avisa cuáles.

## Inventario

### Productos

- **SKU automático:** tres letras de la categoría y un número, como `HOG-004` para Hogar. Se
  conserva aunque cambie la categoría, y nunca se reutiliza.
- **Código de barras** (opcional): el de fábrica, para escanear. Si no tiene, se usa el SKU.
- **Existencia mínima:** al llegar a ella, el producto aparece como «por agotarse».
- **Imágenes:** hasta 5. La principal se ve en las listas.
- **Existencia:** solo se puede bajar a mano, dando una razón. Lo que entra se registra como
  [entrada de mercancía](#entradas-de-mercancía).
- **Eliminar:** solo productos con existencia en 0.
- **Descargar inventario:** en Excel, CSV o JSON, con los filtros aplicados.

### Etiquetas con código de barras

Genera un PDF tamaño carta con 30 etiquetas por hoja (como las Avery 5160). Cada etiqueta lleva
nombre, precio y código en Code 128.

| Desde | Propone |
|---|---|
| La ficha de un producto | Tantas etiquetas como su existencia (mínimo 1). |
| La lista de inventario | Una por pieza de cada producto mostrado, con los filtros aplicados. |
| Una entrada de mercancía | Una por pieza recibida. |

Se puede cambiar la cantidad de cada producto, o poner 0 para omitirlo; abajo se ve cuántas hojas
saldrán. Máximo 1,500 etiquetas por archivo.

### Entradas de mercancía

```mermaid
flowchart LR
  A["Nueva entrada<br/>(folio E-0001)"] --> B["Proveedor y productos<br/>(buscar o escanear)"]
  B --> C["Cantidad y costo<br/>de cada uno"]
  C --> D{"¿Se pagó con efectivo<br/>de la caja?"}
  D -- Sí --> E["Se registra un gasto"]
  D -- No --> F
  E --> F["Guardar: sube la existencia y<br/>el costo se promedia con lo que había"]
```

Cancelar una entrada saca esos productos, como si nunca se hubieran comprado. Solo se puede si no se
vendieron ya, y el costo vuelve al anterior si no cambió desde entonces.

### Lista de compras

La pestaña **Lista de compras** calcula qué comprar:

- **Para pedidos:** lo que falta para entregar los pedidos abiertos.
- **Por agotarse:** lo necesario para quedar arriba de la existencia mínima.

Se eligen productos y cantidades, se ve el costo aproximado, se descarga en Excel y
**«Registrar entrada con lo elegido»** abre una entrada ya llenada.

## Clientes

- Nombre, teléfono a 10 dígitos, correo y dirección. Avisa si ya existe uno con el mismo nombre y
  teléfono.
- La ficha muestra lo que debe, lo que ha comprado, su última compra y sus ventas y pagos.
- El teléfono abre una llamada; con WhatsApp se le puede cobrar.

## Descuentos

Cada descuento lleva un código (`D-0001`) que nunca cambia ni se reutiliza.

| Campo | Opciones |
|---|---|
| Tipo | Porcentaje, cantidad fija en pesos (por pieza o por toda la venta) o **precio de compra** (vender al costo). |
| Se aplica a | Toda la venta, una categoría o productos elegidos. |
| Condiciones | Compra mínima, fechas desde y hasta, activo o no. |

Estado: **Vigente**, **Programado** (empieza después), **Vencido** o **Inactivo**. Una venta o
pedido lleva un solo descuento, y queda guardado lo que se descontó.

## Caja

```mermaid
flowchart TD
  A["Durante el día"] --> B["Ventas cobradas<br/>por forma de pago"]
  A --> C["Pagos de pendientes<br/>y anticipos"]
  A --> D["Devoluciones y cancelaciones"]
  A --> E["Gastos<br/>(salidas de efectivo)"]
  B & C & D & E --> F["Corte del día"]
  F --> G{"¿Terminó el día?"}
  G -- "No" --> H["Se ve en vivo como «Hoy»"]
  G -- "Sí" --> I["Se cierra solo<br/>(revisa cada minuto,<br/>o al abrir la aplicación)"]
  I --> J["Contar efectivo:<br/>¿cuadra, falta o sobra?"]
```

- El corte muestra, por forma de pago, lo que entró menos lo que salió, y el total.
- **Contar efectivo** compara lo que hay en el cajón con lo esperado.
- Si se corrige un gasto de un día ya cerrado, su corte se corrige también.
- Cada corte tiene su comprobante en PDF.

## Historial

Registra cada cambio con fecha: productos (con el valor de antes y de después de cada campo),
existencias, entradas, ventas, pagos, devoluciones, pedidos, gastos, cortes, descuentos, clientes
y categorías. Se filtra por tipo de movimiento y se busca por nombre, SKU, código o folio.

## Respaldos

- Se hacen solos cada 10 minutos si hubo cambios. También está el botón «Respaldar ahora».
- La lista muestra la fecha y cuántos productos, ventas y clientes tiene cada uno.
- **Restaurar** deja todo como estaba en ese momento.

Los detalles técnicos están en [Arquitectura › Respaldos](arquitectura.md#respaldos).

## Avisos

- **Notificaciones:** confirman lo que se hizo, como «Se agregó el cliente «Ana»».
- **Campana:** lo pendiente, como ventas vencidas, pedidos atrasados o de hoy y clientes por
  contactar. También muestra las notificaciones recientes.
- **Insignias en el menú:** cuántos pendientes hay en Ventas y en Pedidos.

## Formatos comunes en todas las pantallas

- Los botones de acción son íconos con texto de ayuda; «Nuevo» es solo un **+**.
- Los diálogos se cierran con la **X** de arriba a la derecha o con Esc.
- Al hacer clic en cualquier parte de una fila se abre su detalle.
- Los folios se ven como etiqueta azul: `V-` ventas, `P-` pedidos, `E-` entradas, `D-` descuentos.
- Los nombres de producto se parten a 40 caracteres por línea.
- La columna de botones se llama «Funciones».
- Listas con buscador, filtros, resumen arriba y paginación.
