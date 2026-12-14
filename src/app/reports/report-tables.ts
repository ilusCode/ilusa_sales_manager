import { formatDate } from '@angular/common';
import { Table } from '../downloads/table';
import { countItems, PaymentMethod } from '../sales/sale';
import { BucketSize, Period, Position, Report } from './report';

/** What each way of paying is called in the report. */
export const RECEIVED: Record<PaymentMethod, string> = {
  cash: 'Cobrado en efectivo',
  card: 'Cobrado con tarjeta',
  transfer: 'Cobrado por transferencia',
};

export const BUCKET_NAMES: Record<BucketSize, string> = { day: 'Día', month: 'Mes', year: 'Año' };

/** `14 dic 2026`, `diciembre 2026` or `2026`. */
export function bucketLabel(key: string, size: BucketSize, locale: string): string {
  if (size === 'year') return key;
  if (size === 'month') return formatDate(`${key}-01`, 'MMMM y', locale);
  return formatDate(key, 'd MMM y', locale);
}

/** `del 1 dic 2026 al 14 dic 2026`, or `el 14 dic 2026` if it is a single day. */
export function periodText({ from, to }: Period, locale: string): string {
  const day = (d: string) => formatDate(d, 'd MMM y', locale);
  return from === to ? `el ${day(from)}` : `del ${day(from)} al ${day(to)}`;
}

/** The sheets of the report in Excel. */
export function reportTables(report: Report, position: Position, locale: string): Table[] {
  const { sales, money, inventory, orders } = report;
  const date = (d: string) => formatDate(d, 'd MMM y, h:mm a', locale);
  const methods = Object.entries(RECEIVED) as [PaymentMethod, string][];
  return [
    {
      name: 'Resumen',
      columns: [
        { title: 'Concepto', width: 44 },
        { title: 'Monto', width: 18, format: 'currency' },
        { title: 'Cantidad', width: 12, format: 'integer' },
      ],
      rows: [
        ['Periodo', periodText(report.period, locale), ''],
        ['Vendido a precio de lista', sales.listed, ''],
        ['Descuentos', -sales.discounts, ''],
        ['Devoluciones', -sales.returns, ''],
        ['Ventas', sales.net, sales.count],
        ['Costo de lo vendido (piezas)', -sales.cost, sales.items],
        ['Ganancia bruta', sales.grossProfit, ''],
        ['Gastos', -report.expenses.total, report.expenses.count],
        ['Ganancia', report.profit, ''],
        ...methods.map(([method, name]) => [name, money.received[method], '']),
        ['Devuelto a clientes', -money.refunded, ''],
        ['Gastos', -money.expenses, report.expenses.count],
        ['Compras de mercancía', -money.purchases, report.purchases.count],
        ['Dinero que queda', money.left, ''],
        ['Por cobrar a clientes, hoy (ventas)', position.owed, position.owing],
        [
          'Anticipos de pedidos por entregar, hoy (pedidos)',
          position.deposits,
          position.openOrders,
        ],
        ['Inventario al costo, hoy (piezas)', inventory.atCost, inventory.units],
        ['Inventario a precio de venta, hoy', inventory.atPrice, ''],
        ['Piezas que entraron', '', inventory.bought],
        ['Piezas que salieron', '', inventory.sold],
        ['Pedidos nuevos', '', orders.created],
        ['Pedidos entregados', '', orders.delivered],
        ['Pedidos cancelados', '', orders.canceled],
      ],
    },
    {
      name: `Por ${BUCKET_NAMES[report.bucketSize].toLowerCase()}`,
      columns: [
        { title: BUCKET_NAMES[report.bucketSize], width: 18 },
        { title: 'Ventas', width: 10, format: 'integer' },
        { title: 'Vendido', width: 16, format: 'currency' },
        { title: 'Costo', width: 16, format: 'currency' },
        { title: 'Gastos', width: 16, format: 'currency' },
        { title: 'Ganancia', width: 16, format: 'currency' },
      ],
      rows: report.buckets.map((b) => [
        bucketLabel(b.key, report.bucketSize, locale),
        b.count,
        b.sales,
        b.cost,
        b.expenses,
        b.profit,
      ]),
    },
    {
      name: 'Productos vendidos',
      columns: [
        { title: 'Producto', width: 40 },
        { title: 'SKU', width: 12 },
        { title: 'Piezas', width: 10, format: 'integer' },
        { title: 'Vendido', width: 16, format: 'currency' },
        { title: 'Costo', width: 16, format: 'currency' },
        { title: 'Ganancia', width: 16, format: 'currency' },
      ],
      rows: report.products.map((p) => [p.name, p.sku, p.quantity, p.amount, p.cost, p.profit]),
    },
    {
      name: 'Clientes',
      columns: [
        { title: 'Cliente', width: 32 },
        { title: 'Ventas', width: 10, format: 'integer' },
        { title: 'Compró', width: 16, format: 'currency' },
        { title: 'Debe', width: 16, format: 'currency' },
      ],
      rows: report.customers.map((c) => [c.name, c.count, c.amount, c.owed]),
    },
    {
      name: 'Compras de mercancía',
      columns: [
        { title: 'Folio', width: 10 },
        { title: 'Fecha', width: 22 },
        { title: 'Proveedor', width: 28 },
        { title: 'Piezas', width: 10, format: 'integer' },
        { title: 'Total', width: 16, format: 'currency' },
      ],
      rows: report.purchaseList.map((p) => [
        p.folio,
        date(p.date),
        p.supplier,
        countItems(p.lines),
        p.total,
      ]),
    },
    {
      name: 'Gastos',
      columns: [
        { title: 'Fecha', width: 22 },
        { title: 'Descripción', width: 44 },
        { title: 'Monto', width: 16, format: 'currency' },
      ],
      rows: report.expenses.list.map((e) => [date(e.date), e.description, e.amount]),
    },
    {
      name: 'Inventario',
      columns: [
        { title: 'Producto', width: 40 },
        { title: 'SKU', width: 12 },
        { title: 'Categoría', width: 18 },
        { title: 'Existencia hoy', width: 14, format: 'integer' },
        { title: 'Entraron', width: 10, format: 'integer' },
        { title: 'Salieron', width: 10, format: 'integer' },
        { title: 'Costo', width: 14, format: 'currency' },
        { title: 'Precio', width: 14, format: 'currency' },
        { title: 'Valor al costo', width: 16, format: 'currency' },
        { title: 'Valor a precio', width: 16, format: 'currency' },
      ],
      rows: inventory.rows.map(({ product: p, bought, sold, atCost, atPrice }) => [
        p.name,
        p.sku,
        p.category,
        p.stock,
        bought,
        sold,
        p.cost,
        p.price,
        atCost,
        atPrice,
      ]),
    },
  ];
}
