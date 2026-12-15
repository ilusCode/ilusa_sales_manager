import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { CashService } from '../../cash/cash.service';
import { open, TestApi } from '../../data/test-api';
import { TestScreen } from '../../data/test-screen';
import { InventoryService } from '../../inventory/inventory.service';
import { PurchaseDraft } from '../purchase-draft.service';
import { PurchasesService } from '../purchases.service';
import { NewPurchase } from './new-purchase';

describe('NewPurchase', () => {
  let api: TestApi;
  beforeEach(() => open((api = new TestApi())));

  const quantity = '.fields label:first-child input';
  const cost = '.fields label:last-child input';

  /** With 5 mugs that cost $10 and are sold at $20. */
  async function prepare() {
    const inventory = TestBed.inject(InventoryService);
    const { id } = await inventory.add({
      name: 'Taza',
      category: 'Hogar',
      description: '',
      cost: 10,
      price: 20,
      stock: 5,
      minStock: 0,
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const screen = await TestScreen.open(NewPurchase);
    return {
      screen,
      navigate,
      product: () => inventory.get(id)!,
      purchases: TestBed.inject(PurchasesService).purchases,
      expenses: TestBed.inject(CashService).expenses,
    };
  }

  it('puts what was bought in the inventory, at its average cost, and opens it', async () => {
    const { screen, navigate, product, purchases, expenses } = await prepare();
    await screen.press('Taza');
    expect(screen.field(cost).value).toBe('10');
    await screen.write(quantity, '5');
    await screen.write(cost, '14');
    expect(screen.text()).toContain('Costo: $10.00 → $12.00');
    expect(screen.button('Registrar entrada').disabled).toBe(true);
    await screen.write('#supplier', 'Bodega');
    await screen.press('Registrar entrada');
    expect(purchases()).toMatchObject([
      { supplier: 'Bodega', total: 70, lines: [{ quantity: 5, cost: 14, newCost: 12 }] },
    ]);
    expect(product()).toMatchObject({ stock: 10, cost: 12 });
    expect(expenses()).toEqual([]);
    expect(navigate).toHaveBeenCalledWith(['/inventory/purchases', purchases()[0].id], {
      replaceUrl: true,
    });
    expect(TestBed.inject(PurchaseDraft).lines()).toEqual([]);
  });

  it('takes the money out of the cash register if it was paid with it', async () => {
    const { screen, purchases, expenses } = await prepare();
    await screen.press('Taza');
    await screen.write(quantity, '2');
    await screen.write('#supplier', 'Bodega');
    await screen.choose('Se pagó con efectivo de la caja');
    await screen.press('Registrar entrada');
    expect(expenses()).toMatchObject([{ id: purchases()[0].expenseId, amount: 20 }]);
  });

  it.each([
    [quantity, '0', 'Escribe un número entero mayor que 0.'],
    [quantity, '1.5', 'Escribe un número entero mayor que 0.'],
    [cost, '0', 'Escribe cuánto costó cada uno.'],
    [cost, '', 'Escribe cuánto costó cada uno.'],
  ])('does not record «%s» with «%s»', async (field, value, error) => {
    const { screen } = await prepare();
    await screen.write('#supplier', 'Bodega');
    await screen.press('Taza');
    expect(screen.button('Registrar entrada').disabled).toBe(false);
    await screen.write(field, value);
    expect(screen.errors()).toEqual([error]);
    expect(screen.button('Registrar entrada').disabled).toBe(true);
  });

  it('warns if it would leave no profit', async () => {
    const { screen } = await prepare();
    await screen.press('Taza');
    await screen.write(cost, '70');
    expect(screen.text('.warning')).toContain('Se vende a $20.00: ya no dejaría ganancia.');
    await screen.write(cost, '60');
    expect(screen.text('.warning')).toBe('');
  });

  it('keeps the purchase with the reason if it could not be saved', async () => {
    const { screen, navigate, product, purchases } = await prepare();
    await screen.press('Taza');
    await screen.write('#supplier', 'Bodega');
    api.offline = true;
    await screen.press('Registrar entrada');
    expect(screen.errors()[0]).toContain('No se pudo registrar la entrada');
    expect(purchases()).toEqual([]);
    expect(product().stock).toBe(5);
    expect(navigate).not.toHaveBeenCalled();
    expect(TestBed.inject(PurchaseDraft).lines().length).toBe(1);
  });
});
