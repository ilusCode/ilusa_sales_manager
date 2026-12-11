# Ilusia

Sistema de ventas, pedidos, inventario y caja para la tienda. Funciona en el navegador de la
computadora y guarda todo en MongoDB.

**Versión 1.0.0**: ver [CHANGELOG.md](CHANGELOG.md).

## Qué hace

- **Ventas** con lector de código de barras, ventas a crédito, pagos parciales, devoluciones y
  comprobantes en PDF.
- **Pedidos** con anticipos, fecha de entrega y mercancía apartada.
- **Inventario** con entradas de mercancía, lista de compras y etiquetas con código de barras.
- **Clientes**, **descuentos**, **corte de caja** diario, **historial** de cambios y
  **respaldos** automáticos.

## Cómo iniciarla

1. Enciende MongoDB.
2. Crea el archivo `config.env` con la conexión (no se sube a Git):
   `MONGODB_URI=mongodb://...`
3. Ejecuta `npm install` la primera vez y luego `npm start`.
4. Abre <http://localhost:4200/>.

`npm start` inicia también el servicio de la carpeta `server`, que guarda los datos en MongoDB.
Con `ng serve` no se inicia ese servicio y la aplicación no encuentra la base de datos.

## Respaldos

Mientras la aplicación está iniciada, se respaldan todos los datos cada 10 minutos si hubo cambios.
Se guardan en `backups/auto` y se restauran desde el módulo «Respaldos». Para usar otra carpeta,
por ejemplo en iCloud o en un disco externo, agrega `BACKUP_FOLDER="/ruta/de/la/carpeta"` a
`config.env`.

## Documentación

- [Funcionalidad](docs/funcionalidad.md): cada módulo paso a paso.
- [Arquitectura](docs/arquitectura.md): piezas, flujo de datos, API, seguridad y respaldos.
- [Modelo de datos](docs/datos.md): colecciones y relaciones.
- [Instalación y operación](docs/operacion.md): configuración, comandos y problemas comunes.

## Desarrollo

| Comando | Para qué |
|---|---|
| `npm start` | Servicio, respaldos y pantallas. |
| `npm test -- --watch=false` | Pruebas de la aplicación (Vitest). |
| `npm run test:server` | Pruebas del servicio. |
| `npm run build` | Compila en `dist/`. |
| `npx prettier --write src` | Formato del código. |

El código, los comentarios y las pruebas van en inglés; los textos de pantalla, en español.
