import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../../data/test-api';
import { addCustomer, addProduct } from '../../data/test-data';
import { TestScreen } from '../../data/test-screen';
import { ContactResult } from '../contact';
import { OrdersService } from '../orders.service';
import { RecordContact } from './record-contact';

describe('RecordContact', () => {
  let api: TestApi;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 15, 12) });
    await open((api = new TestApi()));
  });
  afterEach(() => vi.useRealTimers());

  /** Opens the dialog for an order to deliver today at 5 p.m. */
  async function prepare(result: ContactResult) {
    const orders = TestBed.inject(OrdersService);
    const { id: customerId } = await addCustomer();
    const { id: productId } = await addProduct();
    const { id } = await orders.record({
      customerId,
      lines: [{ productId, quantity: 1 }],
      total: 20,
      deliveryDate: '2026-12-15',
      deliveryTime: '17:00',
    });
    const screen = await TestScreen.open(RecordContact);
    const show = async (result: ContactResult) => {
      screen.component.open(orders.get(id)!, result);
      await screen.settle();
    };
    await show(result);
    return { screen, show, order: () => orders.get(id)! };
  }

  it('writes down that the customer was contacted, with a note', async () => {
    const { screen, order } = await prepare('contacted');
    expect(screen.text('p')).toContain(order().folio);
    expect(screen.element.querySelector('#contact-remind')).toBeNull();
    await screen.write('#contact-note', 'Pasa por él');
    await screen.press('Guardar');
    expect(order().contactedFor).toBe('2026-12-15');
    expect(order().contactAttempts).toMatchObject([{ result: 'contacted', note: 'Pasa por él' }]);
    expect(screen.isOpen()).toBe(false);
  });

  it('says when it will remind again if they did not answer, and keeps that time', async () => {
    const { screen, show, order } = await prepare('noAnswer');
    expect(screen.text('#contact-remind-text')).toContain('Primer aviso: 1:00 PM');
    await screen.write('#contact-remind', '120');
    expect(screen.text('#contact-remind-text')).toContain('Primer aviso: 2:00 PM');
    await screen.press('Guardar');
    expect(order().contactedFor).toBeUndefined();
    expect(order().contactAttempts).toMatchObject([{ result: 'noAnswer', remindEvery: 120 }]);
    await show('noAnswer');
    expect(screen.field('#contact-remind').value).toBe('120');
  });

  it('warns if the order is delivered before that reminder', async () => {
    vi.setSystemTime(new Date(2026, 11, 15, 15));
    const { screen } = await prepare('noAnswer');
    await screen.write('#contact-remind', '180');
    expect(screen.text('#contact-remind-text')).toContain('se entrega antes de ese aviso');
  });

  it('can change what happened before saving', async () => {
    const { screen, order } = await prepare('noAnswer');
    await screen.choose('Ya lo contacté');
    await screen.press('Guardar');
    expect(order().contactAttempts).toMatchObject([{ result: 'contacted' }]);
  });

  it('writes nothing down if it is closed or cannot be saved', async () => {
    const { screen, show, order } = await prepare('contacted');
    await screen.press('Cancelar');
    expect(screen.isOpen()).toBe(false);
    await show('contacted');
    api.offline = true;
    await screen.press('Guardar');
    expect(screen.errors()[0]).toContain('No se pudo guardar');
    expect(screen.isOpen()).toBe(true);
    expect(order().contactAttempts).toBeUndefined();
  });
});
