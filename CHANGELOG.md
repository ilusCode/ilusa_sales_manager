# Cambios

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/); las versiones siguen
[Versionado Semántico](https://semver.org/lang/es/).

## [1.0.0] - 2026-12-11

Primera versión completa de Ilusia para computadora.

### Ventas

- Venta con buscador, categorías y **lector de código de barras**; cliente o público en general.
- Pago en efectivo (con cambio), tarjeta, transferencia o **pendiente de pago** con fecha límite.
- Pagos parciales, recordatorios por **WhatsApp** y aviso de ventas vencidas.
- Modificar productos de ventas pendientes, **devoluciones** parciales y cancelación.
- Comprobante con el logo, en PDF.

### Pedidos

- Pedidos con fecha y hora de entrega, notas y **anticipos**.
- Estados: por preparar, listo, entregado (se vuelve venta) y cancelado (con o sin devolución).
- Avisos de pedidos atrasados, de hoy y de clientes por contactar un día antes.
- **Apartado de mercancía**: los pedidos reservan su existencia en orden de entrega, y en ventas
  solo se vende lo libre.

### Inventario

- Productos con SKU automático por categoría, **código de barras**, hasta 5 imágenes, costo,
  precio y existencia mínima.
- **Entradas de mercancía** que suben la existencia y promedian el costo; se pueden cancelar.
- **Lista de compras** con lo que falta para los pedidos y lo que se agota, lista para registrar
  la entrada.
- **Etiquetas con código de barras** (Code 128) en PDF carta de 30 por hoja, de uno o varios
  productos.
- Descarga del inventario en Excel, CSV o JSON.

### Clientes, descuentos y caja

- Clientes con ficha de lo que deben, lo que han comprado y sus pagos.
- Descuentos por porcentaje, cantidad fija o precio de compra; a toda la venta, una categoría o
  productos; con compra mínima, fechas y código único (`D-0001`).
- **Corte de caja** automático al terminar cada día, gastos de caja y conteo de efectivo.

### General

- Página de inicio con el **resumen del día**.
- **Historial** de cada cambio, con búsqueda y filtros.
- Notificaciones, campana de pendientes e insignias en el menú.
- Datos en **MongoDB**: guardado de todo o nada, varias pestañas sincronizadas y paso automático
  de los datos que había en el navegador.
- **Respaldos automáticos** cada 10 minutos, con restauración desde la aplicación.
- Diseño uniforme con los colores del logo. Componentes y estilos reutilizables: botón de ícono,
  diálogo, buscador, aviso vacío, enlace de volver y cifras de resumen.

[1.0.0]: https://github.com/ilusCode/ilusa_sales_manager/releases/tag/v1.0.0
