import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../data/test-api';
import { Store } from '../data/store.service';
import { InventoryService } from '../inventory/inventory.service';
import { CartService } from '../sales/cart.service';
import { SalesService } from '../sales/sales.service';
import { Order } from './order';
import { ReservationsService } from './reservations.service';

const order = (folio: string, quantity: number, data: Partial<Order> = {}): Order => ({
  id: folio,
  folio,
  date: '2026-12-01T12:00:00.000Z',
  customer: { id: 'c', name: 'Ana' },
  lines: [{ productId: 'cup', sku: 'HOG-001', name: 'Taza', price: 20, quantity }],
  total: 20 * quantity,
  ...data,
});

describe('ReservationsService', () => {
  beforeEach(() => open(new TestApi()));

  async function prepare(stock: number, orders: Order[]) {
    const store = TestBed.inject(Store);
    const product = await TestBed.inject(InventoryService).add({
      name: 'Taza',
      category: 'Hogar',
      description: '',
      cost: 10,
      price: 20,
      stock,
      minStock: 0,
    });
    const id = product.id;
    await store.save(() =>
      store.put(
        'orders',
        orders.map((o) => ({ ...o, lines: o.lines.map((l) => ({ ...l, productId: id })) })),
      ),
    );
    return { id, service: TestBed.inject(ReservationsService) };
  }

  it('puts aside what there is for the orders to deliver sooner', async () => {
    const { id, service } = await prepare(5, [
      order('P-1', 3, { deliveryDate: '2026-12-20' }),
      order('P-2', 4, { deliveryDate: '2026-12-15' }),
      order('P-3', 9, { delivery: { date: '', sale: { id: 's', folio: 'V-1' } } }),
    ]);
    const orders = TestBed.inject(Store).list('orders')();
    expect(service.reservations(id).map((r) => [r.order.folio, r.quantity])).toEqual([
      ['P-2', 4],
      ['P-1', 1],
    ]);
    expect(service.reserved(id)).toBe(5);
    expect(service.available({ id, stock: 5 })).toBe(0);
    expect(service.shortages(orders[0])).toMatchObject([{ quantity: 2 }]);
    expect(service.shortages(orders[1])).toEqual([]);
    // Delivering the later one takes what was put aside for the sooner one.
    expect(service.leftShort(orders[0]).map((o) => o.folio)).toEqual(['P-2']);
    expect(service.leftShort(orders[1])).toEqual([]);
    expect(service.wanted().get(id)).toBe(7);
  });

  it('does not sell what is put aside', async () => {
    const { id } = await prepare(5, [order('P-1', 3)]);
    const sales = TestBed.inject(SalesService);
    const sell = (quantity: number) =>
      sales.record({ lines: [{ productId: id, quantity }], paymentMethod: 'cash' });
    await expect(sell(3)).rejects.toThrow();
    await sell(2);
    expect(TestBed.inject(InventoryService).get(id)?.stock).toBe(3);
    const cart = TestBed.inject(CartService);
    cart.update(id, 1);
    expect(cart.lines()[0].error).toBe('Lo que hay está apartado para pedidos.');
  });
});
