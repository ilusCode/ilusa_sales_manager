import { DecimalPipe, formatDate } from '@angular/common';
import { Component, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { createCsv } from '../../downloads/csv';
import { download } from '../../downloads/download';
import { TableColumn, Table } from '../../downloads/table';
import { createXlsx } from '../../downloads/xlsx';
import { PRODUCT_FIELDS } from '../../history/history-entry';
import { NotificationsService } from '../../notifications/notifications.service';
import { ProductData, Product } from '../product';

const FORMATS = [
  { key: 'xlsx', name: 'Excel', usage: 'Para abrir en Excel, Numbers o Google Sheets' },
  { key: 'csv', name: 'CSV', usage: 'Para pasar los datos a otros programas' },
  { key: 'json', name: 'JSON', usage: 'Para sistemas o desarrolladores' },
] as const;

type DownloadFormat = (typeof FORMATS)[number];

const COLUMNS: Record<keyof ProductData, Omit<TableColumn, 'title'>> = {
  name: { width: 36 },
  sku: { width: 12 },
  barcode: { width: 18 },
  category: { width: 18 },
  description: { width: 50 },
  cost: { width: 16, format: 'currency' },
  price: { width: 16, format: 'currency' },
  stock: { width: 14, format: 'integer' },
  minStock: { width: 20, format: 'integer' },
};

/** Dialog to download products as Excel, CSV or JSON. Opened with `open()`. */
@Component({
  selector: 'app-download-inventory',
  imports: [DecimalPipe],
  templateUrl: './download-inventory.html',
  styleUrl: './download-inventory.scss',
})
export class DownloadInventory {
  private readonly notifications = inject(NotificationsService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** Products to download, in the order they should appear. */
  readonly products = input.required<Product[]>();
  /** Whether `products` is only part of the inventory. */
  readonly filtered = input(false);
  protected readonly formats = FORMATS;
  protected readonly error = signal('');

  open(): void {
    this.error.set('');
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected download({ key, name }: DownloadFormat): void {
    const products = this.products();
    const file = `inventario-${formatDate(new Date(), 'yyyy-MM-dd', 'en-US')}.${key}`;
    try {
      switch (key) {
        case 'xlsx':
          download(
            file,
            createXlsx(createTable(products)),
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          );
          break;
        case 'csv':
          download(file, createCsv(createTable(products)), 'text/csv;charset=utf-8');
          break;
        case 'json':
          download(file, JSON.stringify(products, null, 2), 'application/json');
          break;
      }
    } catch {
      this.error.set('No se pudo crear el archivo. Inténtalo de nuevo.');
      return;
    }
    this.close();
    this.notifications.show(`Inventario descargado en ${name}: ${file}`);
  }
}

function createTable(products: Product[]): Table {
  const fields = Object.keys(COLUMNS) as (keyof ProductData)[];
  return {
    name: 'Inventario',
    columns: fields.map((field) => ({ title: PRODUCT_FIELDS[field], ...COLUMNS[field] })),
    rows: products.map((p) => fields.map((field) => p[field] ?? '')),
  };
}
