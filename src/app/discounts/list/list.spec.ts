import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../../data/test-api';
import { TestScreen } from '../../data/test-screen';
import { DiscountData } from '../discount';
import { DiscountsService } from '../discounts.service';
import { DiscountList } from './list';

describe('DiscountList', () => {
  let api: TestApi;
  beforeEach(() => open((api = new TestApi())));

  async function prepare() {
    const service = TestBed.inject(DiscountsService);
    const add = (data: Partial<DiscountData>) =>
      service.add({
        name: 'Mayoreo',
        type: 'percentage',
        value: 10,
        scope: 'sale',
        category: '',
        products: [],
        minPurchase: 500,
        from: '',
        to: '',
        active: true,
        ...data,
      });
    const wholesale = await add({});
    const friend = await add({ name: 'Amigos', value: 5, minPurchase: 0 });
    return { service, wholesale, friend, screen: await TestScreen.open(DiscountList) };
  }

  it('says how to start without any discount', async () => {
    const screen = await TestScreen.open(DiscountList);
    expect(screen.text()).toContain('Aún no hay descuentos');
  });

  it('lists them by name, and finds them by name or code', async () => {
    const { screen, wholesale } = await prepare();
    const [first, second] = screen.texts();
    expect(first).toContain('Amigos');
    expect(second).toContain('Mayoreo');
    expect(second).toContain('Compra mínima: $500.00');
    await screen.write('input[type=search]', wholesale.code);
    expect(screen.texts()).toHaveLength(1);
    expect(screen.texts()[0]).toContain('Mayoreo');
    await screen.write('input[type=search]', 'nada');
    expect(screen.text()).toContain('Ningún descuento coincide');
    await screen.press('Quitar búsqueda');
    expect(screen.texts()).toHaveLength(2);
  });

  it('turns one off and on', async () => {
    const { screen, service, friend } = await prepare();
    await screen.press('Desactivar Amigos');
    expect(service.get(friend.id)?.active).toBe(false);
    expect(screen.element.querySelector('[aria-label="Inactivo"]')).not.toBeNull();
    await screen.press('Activar Amigos');
    expect(service.get(friend.id)?.active).toBe(true);
    api.offline = true;
    await screen.press('Desactivar Amigos');
    expect(screen.errors()[0]).toContain('No se pudo guardar');
    expect(service.get(friend.id)?.active).toBe(true);
  });

  it('removes one only after confirming', async () => {
    const { screen, service, friend } = await prepare();
    await screen.press('Eliminar Amigos');
    expect(screen.text('#delete-discount-text')).toContain(`${friend.code} Amigos`);
    await screen.press('Cancelar');
    expect(service.discounts()).toHaveLength(2);
    await screen.press('Eliminar Amigos');
    api.offline = true;
    await screen.press('Eliminar');
    expect(screen.errors()[0]).toContain('No se pudo eliminar');
    api.offline = false;
    await screen.press('Eliminar');
    expect(service.discounts().map((d) => d.name)).toEqual(['Mayoreo']);
    expect(screen.isOpen()).toBe(false);
  });
});
