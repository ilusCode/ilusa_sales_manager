import { TestBed } from '@angular/core/testing';
import { CustomersService } from '../customers/customers.service';
import { InventoryService } from '../inventory/inventory.service';
import { CartService } from '../sales/cart.service';
import { SalesService } from '../sales/sales.service';
import { open, TestApi } from './test-api';
import { Store } from './store.service';
import { Submission } from './submission';

const mug = {
  name: 'Taza',
  category: 'Hogar',
  description: '',
  cost: 10,
  price: 20,
  stock: 5,
  minStock: 0,
};

describe('Store', () => {
  let api: TestApi;
  beforeEach(() => open((api = new TestApi())));

  it('sends only what changed, all together', async () => {
    const inventory = TestBed.inject(InventoryService);
    const { id } = await inventory.add(mug);
    await inventory.add(mug);
    const save = vi.spyOn(api, 'save');
    await inventory.update(id, { ...mug, stock: 4 }, 'Merma');
    expect(save).toHaveBeenCalledTimes(1);
    const [, changes] = save.mock.calls[0];
    expect(Object.keys(changes)).toEqual(['products', 'history']);
    expect(changes.products).toMatchObject({ save: [{ id, stock: 4 }], remove: [] });
    expect(changes.history?.save.length).toBe(1);
  });

  it('shows nothing as saved if the connection is lost', async () => {
    const inventory = TestBed.inject(InventoryService);
    const { id } = await inventory.add(mug);
    api.offline = true;
    await expect(inventory.update(id, { ...mug, stock: 4 }, 'Merma')).rejects.toThrow();
    expect(inventory.get(id)?.stock).toBe(5);

    const submission = new Submission();
    expect(await submission.run(() => inventory.update(id, { ...mug, stock: 4 }, 'Merma'))).toBe(
      false,
    );
    expect(submission.error()).toContain('base de datos');
    api.offline = false;
    expect(await submission.run(() => inventory.update(id, { ...mug, stock: 4 }, 'Merma'))).toBe(
      true,
    );
    expect([inventory.get(id)?.stock, submission.error()]).toEqual([4, '']);
  });

  it('if another tab saved first, reruns the change with the new data', async () => {
    const inventory = TestBed.inject(InventoryService);
    const sales = TestBed.inject(SalesService);
    const { id } = await inventory.add(mug);
    const sell = (quantity: number) =>
      sales.record({
        lines: [{ productId: id, quantity }],
        paymentMethod: 'card',
        total: 20 * quantity,
      });
    const first = await sell(1);
    /** Simulates what another tab saves. */
    const inAnotherTab = (change: Partial<typeof mug>, folio: string) => {
      api.data.products = api.data.products.map((p) => ({ ...p, ...change }));
      api.data.sales = [...api.data.sales, { ...first, id: folio, folio }];
      api.revision++;
    };

    inAnotherTab({ stock: 3 }, 'V-0002');
    expect((await sell(2)).folio).toBe('V-0003');
    expect(api.data.products[0].stock).toBe(1);

    // Never silently sells at another price, nor what is no longer available.
    inAnotherTab({ stock: 9, price: 25 }, 'V-0004');
    await expect(sell(1)).rejects.toThrow();
    expect(inventory.get(id)).toMatchObject({ stock: 9, price: 25 });
    inAnotherTab({ stock: 0, price: 20 }, 'V-0005');
    await expect(sell(1)).rejects.toThrow();
    expect(api.data.sales.length).toBe(5);
  });

  it('shows the changes made in another tab', async () => {
    const customers = TestBed.inject(CustomersService);
    const { id } = await customers.add({
      name: 'Ana',
      phone: '',
      email: '',
      address: '',
    });
    const cart = TestBed.inject(CartService);
    cart.customerId.set(id);
    api.data.customers = api.data.customers.map((c) => ({ ...c, name: 'Ana María' }));
    api.onChange(++api.revision);
    await vi.waitFor(() => expect(cart.customer()?.name).toBe('Ana María'));
  });

  it('changes are only made while saving', () => {
    expect(() => TestBed.inject(Store).put('customers', [])).toThrow();
  });
});
