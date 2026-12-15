import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../data/test-api';
import { addProduct } from '../data/test-data';
import { TestScreen } from '../data/test-screen';
import { SalesService } from '../sales/sales.service';
import { CashService } from './cash.service';
import { CashCutList } from './list/list';
import { CashCutDetail } from './detail/detail';

describe('the cash screens', () => {
  let api: TestApi;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 15, 12) });
    await open((api = new TestApi()));
  });
  afterEach(() => vi.useRealTimers());

  /** Today, $40 were sold in cash and $20 by card, and $15 were spent. */
  async function prepare() {
    const cash = TestBed.inject(CashService);
    const { id: productId } = await addProduct();
    const sell = (quantity: number, paymentMethod: 'cash' | 'card') =>
      TestBed.inject(SalesService).record({ lines: [{ productId, quantity }], paymentMethod });
    await sell(2, 'cash');
    await sell(1, 'card');
    await cash.addExpense({ description: 'Bolsas', amount: 15 });
    return cash;
  }

  const show = () => TestScreen.open(CashCutDetail, { day: '2026-12-15' });

  describe('CashCutDetail', () => {
    it('says so if nothing happened that day', async () => {
      const screen = await TestScreen.open(CashCutDetail, { day: '2020-01-01' });
      expect(screen.text('h1')).toBe('Corte no encontrado');
    });

    it('adds up what came in and went out with each payment method', async () => {
      await prepare();
      const screen = await show();
      expect(screen.text('h1')).toContain('En curso');
      expect(screen.text('dl')).toContain('Debe haber en efectivo $25.00');
      expect(screen.text('dl')).toContain('Sin contar');
      expect(screen.texts().find((r) => r.startsWith('Ventas'))).toMatch(
        /\$40.00 \$20.00 .*\$60.00$/,
      );
      expect(screen.texts().find((r) => r.startsWith('Gastos'))).toContain('-$15.00');
      expect(screen.text('tfoot')).toMatch(/\$45.00$/);
    });

    it('counts the cash and says whether some is missing or left over', async () => {
      const cash = await prepare();
      const screen = await show();
      const count = async (amount: string) => {
        await screen.press('Contar efectivo');
        await screen.write('#counted-cash', amount);
        await screen.press('Guardar');
      };
      await screen.press('Contar efectivo');
      expect(screen.text('#count-cash-text')).toContain('debe haber $25.00');
      await screen.press('Guardar');
      expect(screen.errors()[0]).toContain('Escribe cuánto hay');
      await screen.press('Cancelar');

      await count('20');
      expect(screen.isOpen()).toBe(false);
      expect(cash.get('2026-12-15')?.counted).toBe(20);
      expect(screen.text('dl')).toContain('Faltan $5.00');
      await count('30.5');
      expect(screen.text('dl')).toContain('Sobran $5.50');
      await count('25');
      expect(screen.element.querySelector('[aria-label="El efectivo cuadra"]')).not.toBeNull();
      await screen.press('Contar efectivo');
      expect(screen.field('#counted-cash').value).toBe('25');
    });

    it('says so if the count could not be saved', async () => {
      const cash = await prepare();
      const screen = await show();
      await screen.press('Contar efectivo');
      await screen.write('#counted-cash', '25');
      api.offline = true;
      await screen.press('Guardar');
      expect(screen.errors()[0]).toContain('No se pudo guardar');
      expect(cash.get('2026-12-15')?.counted).toBeUndefined();
    });

    it('changes an expense', async () => {
      const cash = await prepare();
      const screen = await show();
      await screen.press('Modificar el gasto Bolsas');
      expect(screen.text('app-expense-form h2')).toBe('Modificar gasto');
      expect(screen.field('#expense-amount').value).toBe('15');
      await screen.write('#expense-amount', '18');
      await screen.press('Guardar cambios');
      expect(cash.expenses()).toMatchObject([{ description: 'Bolsas', amount: 18 }]);
    });

    it('removes an expense only after confirming', async () => {
      const cash = await prepare();
      const screen = await show();
      await screen.press('Eliminar el gasto Bolsas');
      expect(screen.text('#delete-expense-text')).toContain('Bolsas por $15.00');
      await screen.press('Cancelar');
      expect(cash.expenses()).toHaveLength(1);

      await screen.press('Eliminar el gasto Bolsas');
      api.offline = true;
      await screen.press('Eliminar');
      expect(screen.errors()[0]).toContain('No se pudo eliminar');
      api.offline = false;
      await screen.press('Eliminar');
      expect(cash.expenses()).toEqual([]);
      expect(screen.isOpen()).toBe(false);
    });

    it('shows its receipt', async () => {
      await prepare();
      const screen = await show();
      await screen.press('Comprobante');
      expect(screen.text('app-receipt')).toContain('Bolsas');
    });
  });

  describe('CashCutList', () => {
    it('shows what there is today and each day', async () => {
      const cash = await prepare();
      const screen = await TestScreen.open(CashCutList);
      const summary = screen.texts('[appSummaryItem]');
      expect(summary[0]).toContain('$25.00');
      expect(summary.at(-1)).toContain('$45.00');
      expect(screen.texts()).toHaveLength(1);
      const mark = (name: string) => screen.element.querySelector(`tbody [aria-label="${name}"]`);
      expect(mark('Día en curso')).not.toBeNull();
      expect(mark('Efectivo sin contar')).not.toBeNull();
      await cash.count('2026-12-15', 20);
      await screen.settle();
      expect(mark('Faltan $5.00')).not.toBeNull();
      await cash.count('2026-12-15', 26);
      await screen.settle();
      expect(mark('Sobran $1.00')).not.toBeNull();
    });

    it('records an expense, with what it was for and how much', async () => {
      const cash = await prepare();
      const screen = await TestScreen.open(CashCutList);
      const submit = async () => {
        screen.element.querySelector('form')!.dispatchEvent(new Event('submit'));
        await screen.settle();
      };
      await screen.press('Registrar gasto');
      await submit();
      expect(screen.errors()).toEqual([
        'Escribe en qué se gastó.',
        'Escribe un número mayor que 0.',
      ]);
      await screen.write('#expense-description', 'Envío');
      await submit();
      expect(screen.errors()).toEqual(['Escribe un número mayor que 0.']);
      await screen.write('#expense-amount', '7.5');
      api.offline = true;
      await submit();
      expect(screen.errors()[0]).toContain('No se pudo guardar');
      expect(cash.expenses()).toHaveLength(1);
      api.offline = false;
      await submit();
      expect(cash.expenses().at(-1)).toMatchObject({ description: 'Envío', amount: 7.5 });
      expect(screen.isOpen()).toBe(false);
    });

    it('shows the receipt of a day', async () => {
      await prepare();
      const screen = await TestScreen.open(CashCutList);
      screen.element.querySelector<HTMLButtonElement>('tbody button')!.click();
      await screen.settle();
      expect(screen.isOpen()).toBe(true);
      await screen.press('Cerrar');
      expect(screen.isOpen()).toBe(false);
    });
  });
});
