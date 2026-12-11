# Arquitectura

Ilusia es una aplicación web que corre en una computadora y guarda todo en MongoDB. Tiene tres
piezas:

| Pieza | Qué es | Dónde está |
|---|---|---|
| **Aplicación** | Las pantallas, hechas con Angular 22. Corre en el navegador. | `src/` |
| **Servicio** | Un programa de Node.js que recibe lo que pide la aplicación y lo lee o guarda en MongoDB. También hace los respaldos. | `server/` |
| **Base de datos** | MongoDB, en esta computadora o en otro servidor. | Fuera del proyecto |

## Vista general

```mermaid
flowchart LR
  subgraph PC["Computadora"]
    direction LR
    N["Navegador<br/>(Ilusia, Angular)"]
    NG["ng serve<br/>localhost:4200"]
    S["Servicio de Ilusia<br/>127.0.0.1:4300<br/>(server/)"]
    B[("Carpeta de respaldos<br/>backups/auto")]
  end
  M[("MongoDB")]

  N -- "pantallas y código" --> NG
  N -- "/api/…" --> NG
  NG -- "reenvía /api (proxy.conf.json)" --> S
  S -- "lee y guarda" --> M
  S -- "cada 10 min, si hubo cambios" --> B
  S -. "avisos de cambios (eventos)" .-> N
```

`npm start` ejecuta `server/start.mjs`, que:

1. Lee `config.env` y se detiene si falta `MONGODB_URI`.
2. Inicia el servicio en `127.0.0.1:4300`, conectado a MongoDB.
3. Arranca la revisión de respaldos (cada 10 minutos).
4. Inicia `ng serve` en `localhost:4200`, sin pasarle la contraseña de MongoDB.

El navegador solo habla con `localhost:4200`; lo que empieza con `/api` se reenvía al servicio.

## Cómo viajan los datos

### Al abrir la aplicación

```mermaid
sequenceDiagram
  participant A as Aplicación
  participant S as Servicio
  participant M as MongoDB
  A->>S: GET /api/data
  S->>M: termina un guardado que haya quedado a medias
  S->>M: lee las 11 colecciones
  S-->>A: { revision, data }
  A->>S: GET /api/events (queda abierto)
  A->>A: migra datos viejos del navegador (solo una vez)
  A->>A: hace los cortes de caja de días ya terminados
  Note over A,S: Si otra pestaña guarda algo,<br/>llega la nueva revisión y se vuelve a leer.
```

La aplicación tiene **todos los datos en memoria** (en *signals* de Angular). Las pantallas solo
leen de ahí, así que todo responde al instante.

### Al guardar un cambio

Cada cambio, como una venta, se hace dentro de `Store.save(...)`, en
[store.service.ts](../src/app/data/store.service.ts):

```mermaid
sequenceDiagram
  participant P as Pantalla
  participant St as Store (aplicación)
  participant S as Servicio
  participant M as MongoDB
  P->>St: save(() => { venta, inventario, historial… })
  St->>St: ensaya el cambio sin mostrarlo
  St->>St: compara antes y después: qué guardar y qué borrar
  St->>S: POST /api/changes { revision, changes }
  S->>M: ¿la revisión sigue siendo la misma?
  alt Sí
    S->>M: anota los cambios como pendientes y sube la revisión
    S->>M: aplica los cambios a cada colección
    S->>M: quita la marca de pendientes
    S-->>St: nueva revisión
    St-->>P: se muestra el resultado
    S--)St: aviso a las demás pestañas
  else Otra pestaña guardó antes (409)
    S-->>St: conflicto
    St->>S: vuelve a leer todo
    St->>St: repite el cambio con los datos nuevos (hasta 5 veces)
  end
```

Qué garantiza esto:

- **Todo o nada.** Una venta descuenta inventario, anota el historial y la guarda en un solo envío.
  Si algo falla a medias, la próxima operación del servicio lo termina, porque los cambios quedaron
  anotados como pendientes.
- **Nunca se muestra algo que no se guardó.** La pantalla cambia solo cuando el servicio confirma.
- **Varias pestañas a la vez.** El número de revisión evita que una pestaña pise lo que guardó
  otra.
- **Un paso a la vez.** Tanto la aplicación como el servicio hacen las operaciones en fila.

### Imágenes

Las fotos de productos no van en los datos: se suben aparte con `POST /api/files` y se guardan en
la colección `files` de MongoDB. Los productos solo guardan sus identificadores, en la colección
`images`. Al iniciar, el servicio borra las imágenes que ningún producto usa desde hace más de un
día.

## API del servicio

Todas las rutas están en [server.mjs](../server/server.mjs).

| Ruta | Para qué |
|---|---|
| `GET /api/data` | Todos los datos y la revisión actual. |
| `POST /api/changes` | Guarda cambios: `{ revision, changes }`. Responde la nueva revisión, o `409` si los datos cambiaron. |
| `GET /api/events` | Avisos en vivo (*Server-Sent Events*) con la revisión cada vez que cambia algo. |
| `POST /api/files` | Sube una imagen (JPEG, PNG, WebP, GIF o AVIF; máximo 10 MB). |
| `GET /api/files/:id` | Devuelve una imagen. |
| `GET /api/backups` | Lista los respaldos. |
| `POST /api/backups` | Hace un respaldo ahora, si hubo cambios. |
| `POST /api/restore` | Restaura un respaldo: `{ id }`. |

### Seguridad del servicio

- Solo escucha en `127.0.0.1`: otras computadoras de la red no lo ven.
- Rechaza peticiones que no vengan a `localhost`, para que otra página web no lo use a través de
  un dominio que apunte a esta computadora.
- Solo acepta `application/json` o tipos de imagen. Otras páginas no pueden mandar esos tipos sin
  permiso, y el servicio no lo da.
- Limita el tamaño: 15 MB por guardado y 10 MB por imagen.
- Revisa la forma de los cambios antes de guardarlos.
- La contraseña de MongoDB solo vive en `config.env`, que no se sube a Git.

## Respaldos

[backups.mjs](../server/backups.mjs) hace una copia de toda la base cada 10 minutos, pero solo si
hubo cambios.

```mermaid
flowchart TD
  T(["Cada 10 minutos<br/>o botón «Respaldar ahora»"]) --> C{"¿Cambió la revisión<br/>desde el último?"}
  C -- No --> F(["Nada que hacer"])
  C -- Sí --> D["Lee toda la base"]
  D --> G["Guarda AAAA-MM-DDTHH-MM-SS-mmmZ.json.gz<br/>(primero como .part, luego se renombra)"]
  G --> I["Copia las imágenes nuevas a images/<br/>(cada imagen una sola vez)"]
  I --> P["Borra los respaldos que sobran"]
```

**Cuáles se conservan:** los 20 más recientes, el último de cada uno de los últimos 30 días y el
último de cada uno de los últimos 12 meses.

**Restaurar** deja la base como estaba en ese respaldo: guarda lo que cambió, borra lo que no
existía y vuelve a subir las imágenes que falten. Todo como un solo guardado, así que las pestañas
abiertas se actualizan solas.

## Organización del código

```mermaid
flowchart TB
  subgraph UI["Pantallas (src/app)"]
    direction LR
    home["home/<br/>Inicio y resumen del día"]
    sales["sales/<br/>Ventas, cobros, devoluciones"]
    orders["orders/<br/>Pedidos y apartados"]
    inventory["inventory/<br/>Productos, etiquetas"]
    purchases["purchases/<br/>Entradas y lista de compras"]
    customers["customers/"]
    discounts["discounts/"]
    cash["cash/<br/>Corte de caja y gastos"]
    history["history/"]
    backups["backups/"]
  end
  subgraph Shared["Piezas compartidas"]
    direction LR
    ui["ui/<br/>Botón de ícono, diálogo, buscador,<br/>aviso vacío, volver, cifras"]
    downloads["downloads/<br/>Excel, CSV, PDF, etiquetas"]
    scan["scan/<br/>Lector de código de barras"]
    notifications["notifications/<br/>Avisos y campana"]
    pagination["pagination/"]
  end
  subgraph Data["Datos (src/app/data)"]
    direction LR
    store["Store<br/>datos en memoria y guardado"]
    api["Api<br/>llamadas a /api"]
    migration["Migración desde<br/>el navegador"]
  end
  UI --> Shared
  UI --> Data
  Shared --> Data
  store --> api
```

Cada módulo sigue el mismo patrón:

- Un **servicio**, como `SalesService`, con las reglas de negocio. Cambia los datos solo dentro de
  `Store.save`.
- **Pantallas** de lista, detalle y formulario, con rutas que se cargan al entrar (*lazy*).
- **Diálogos** para acciones cortas: cobrar, cancelar, devolver.
- Su archivo de **modelo**, como `sale.ts`, con los tipos y las funciones puras, fáciles de probar.

### Componentes reutilizables (`src/app/ui`)

| Componente | Uso |
|---|---|
| `IconButton` | `<button appIconButton icon="delete" tooltip="Eliminar">`: botón de solo ícono con texto de ayuda y nombre accesible. |
| `Dialog` | `<app-dialog heading="…">`: ventana con título y X para cerrar; `open()` y `close()`. |
| `SearchInput` | `<input appSearch [(query)]="search" placeholder="…">`: buscador ligado a un *signal*. |
| `EmptyState` | Mensaje de «no hay nada», con botón opcional para quitar filtros. |
| `BackLink` | Enlace «Volver a…». |
| `SummaryItem` | Cada cifra del resumen sobre las listas. |

### Estilos

- `src/styles.scss`: base global (colores, botones, formularios, tablas, insignias).
- `src/styles/_dialog-content.scss`: lo que va dentro de cualquier diálogo.
- `src/styles/_utilities.scss`: clases comunes como `.note`, `.error`, `.subtitle`, `.nowrap` y
  `.full-width`.
- Cada componente tiene su `.scss` solo con lo que lo hace distinto. Esos estilos ganan sobre los
  globales.

Los colores salen del logo: `--brand`, `--brand-gradient` y `--brand-purple`, en `:root`.

## Tecnologías

| | |
|---|---|
| Interfaz | Angular 22 (componentes *standalone*, *signals*, sin zone.js), TypeScript 6, SCSS |
| Servicio | Node.js (módulo `http`, sin frameworks), driver oficial de MongoDB 7 |
| Pruebas | Vitest con jsdom (aplicación) y `node --test` (servicio) |
| Formato | Prettier: 100 columnas, comillas simples |
| Archivos | Excel (XLSX), CSV, PDF y Code 128 generados a mano, sin librerías |
| Idioma | Pantallas en español de México (`es-MX`, pesos `MXN`); código en inglés |
