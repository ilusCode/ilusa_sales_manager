import { TestBed } from '@angular/core/testing';
import { NotificationsService } from '../notifications/notifications.service';
import { open, TestApi } from './test-api';
import { Migration } from './migration.service';

describe('Migration', () => {
  let api: TestApi;
  beforeEach(() => {
    localStorage.clear();
    api = new TestApi();
  });

  async function migrate() {
    await open(api);
    await TestBed.inject(Migration).run();
  }

  function fillBrowser() {
    const put = (key: string, list: unknown) =>
      localStorage.setItem(`ilusia.${key}`, JSON.stringify(list));
    put('inventario', [{ id: 'p', nombre: 'Taza', categoria: 'Hogar', existencia: 3 }]);
    put('categorias', ['Ropa']);
    put('ventas', [
      {
        id: 'v1',
        folio: 'V-0001',
        formaPago: 'pendiente',
        cliente: { id: 'c', nombre: 'Ana' },
        lineas: [{ productoId: 'p', cantidad: 2 }],
        pagos: [{ importe: 5, formaPago: 'efectivo' }],
      },
      { id: 'v2', folio: 'V-0002' },
    ]);
    put('clientes', [{ id: 'c', nombre: 'Ana', telefono: '5512345678' }]);
    put('descuentos', [{ id: 'd', nombre: 'Promo', tipo: 'porcentaje', alcance: 'productos' }]);
    put('historial', [
      { id: 'h', tipo: 'existencias', cambios: [{ campo: 'existencia', antes: 1, despues: 3 }] },
    ]);
    localStorage.setItem('ilusia.descuentos.inicial', 'cargado');
  }

  it('moves everything to the database only once, without deleting it from the browser', async () => {
    fillBrowser();
    await migrate();
    expect(api.data).toMatchObject({
      products: [{ id: 'p', name: 'Taza', category: 'Hogar', stock: 3 }],
      categories: [
        { name: 'Ropa', icon: 'clothing' },
        { name: 'Hogar', icon: 'home' },
      ],
      sales: [
        {
          folio: 'V-0001',
          paymentMethod: 'pending',
          customer: { id: 'c', name: 'Ana' },
          lines: [{ productId: 'p', quantity: 2 }],
          payments: [{ amount: 5, paymentMethod: 'cash' }],
        },
        { folio: 'V-0002' },
      ],
      customers: [{ name: 'Ana', phone: '5512345678' }],
      discounts: [{ name: 'Promo', type: 'percentage', scope: 'products' }],
      history: [{ id: 'h', type: 'stock', changes: [{ field: 'stock', before: 1, after: 3 }] }],
    });
    expect(localStorage.getItem('ilusia.ventas')).toContain('V-0002');
    const { revision } = api;
    await migrate();
    expect(api.revision).toBe(revision);
  });

  it('also when another browser without data opened the app first', async () => {
    await migrate();
    fillBrowser();
    await migrate();
    expect(api.data.products.length).toBe(1);
    expect(api.data.discounts.map((d) => d.name)).toEqual(['Promo']);
  });

  it('leaves the database alone if it already has data, and notifies', async () => {
    api.data.customers = [
      {
        id: 'x',
        name: 'Luis',
        phone: '',
        email: '',
        address: '',
        createdAt: '',
        updatedAt: '',
      },
    ];
    fillBrowser();
    await migrate();
    expect([api.revision, api.data.customers.length]).toEqual([0, 1]);
    expect(localStorage.getItem('ilusia.migrado')).toBeNull();
    expect(TestBed.inject(NotificationsService).visible().length).toBe(1);
  });

  it('can be retried if it fails', async () => {
    fillBrowser();
    await open(api);
    api.offline = true;
    await expect(TestBed.inject(Migration).run()).rejects.toThrow();
    api.offline = false;
    await migrate();
    expect(api.data.sales.length).toBe(2);
  });

  it('a new database starts with the cost price discount', async () => {
    await migrate();
    await migrate();
    expect(api.data.discounts.map((d) => d.name)).toEqual(['Precio de compra']);
  });
});
