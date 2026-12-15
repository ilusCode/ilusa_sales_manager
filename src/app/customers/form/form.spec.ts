import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { open, TestApi } from '../../data/test-api';
import { TestScreen } from '../../data/test-screen';
import { OrderDraft } from '../../orders/order-draft.service';
import { CartService } from '../../sales/cart.service';
import { CustomersService } from '../customers.service';
import { CustomerForm } from './form';

describe('CustomerForm', () => {
  let api: TestApi;
  beforeEach(() => open((api = new TestApi())));

  const ana = { name: 'Ana', phone: '5512345678', email: 'ana@ejemplo.com', address: 'Calle 1' };

  async function prepare(inputs: Record<string, unknown> = {}) {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const screen = await TestScreen.open(CustomerForm, inputs);
    return { screen, navigate, customers: TestBed.inject(CustomersService) };
  }

  it('adds the customer and goes back to the list', async () => {
    const { screen, navigate, customers } = await prepare();
    await screen.write('#name', ' Ana ');
    await screen.write('#phone', '55 1234 5678');
    await screen.write('#email', 'ana@ejemplo.com');
    await screen.write('#address', 'Calle 1');
    await screen.press('Agregar cliente');
    expect(customers.customers()).toMatchObject([ana]);
    expect(navigate).toHaveBeenCalledWith('/customers', { replaceUrl: false });
  });

  it('does not save what is not valid, and says why', async () => {
    const { screen, navigate, customers } = await prepare();
    expect(screen.errors()).toEqual([]);
    await screen.press('Agregar cliente');
    expect(screen.errors()).toEqual(['Este campo es obligatorio.']);
    await screen.write('#name', 'Ana');
    await screen.write('#phone', '123');
    await screen.write('#email', 'ana');
    await screen.press('Agregar cliente');
    expect(screen.errors()).toEqual([
      'Escribe los 10 dígitos del teléfono.',
      'Escribe un correo válido, como nombre@ejemplo.com.',
    ]);
    expect(customers.customers()).toEqual([]);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('does not repeat a customer', async () => {
    await TestBed.inject(CustomersService).add(ana);
    const { screen, customers } = await prepare();
    await screen.write('#name', 'ana');
    await screen.write('#phone', '5512345678');
    await screen.press('Agregar cliente');
    expect(screen.errors()).toEqual(['Ya existe un cliente con este nombre y teléfono.']);
    expect(customers.customers().length).toBe(1);
  });

  it('changes a customer and goes back to it', async () => {
    const { id } = await TestBed.inject(CustomersService).add(ana);
    const { screen, navigate, customers } = await prepare({ id });
    expect(screen.field('#email').value).toBe('ana@ejemplo.com');
    await screen.write('#address', 'Calle 2');
    await screen.press('Guardar cambios');
    expect(customers.customers()).toMatchObject([{ ...ana, id, address: 'Calle 2' }]);
    expect(navigate).toHaveBeenCalledWith(`/customers/${id}`, { replaceUrl: false });
  });

  it.each([
    ['sale', '/sales/new'],
    ['order', '/orders/new'],
  ])('goes back to the %s with the customer chosen', async (from, link) => {
    const { screen, navigate, customers } = await prepare({ from });
    await screen.write('#name', 'Ana');
    await screen.press('Agregar cliente');
    const { id } = customers.customers()[0];
    expect(TestBed.inject(CartService).customerId()).toBe(from === 'sale' ? id : '');
    expect(TestBed.inject(OrderDraft).customerId()).toBe(from === 'order' ? id : '');
    expect(navigate).toHaveBeenCalledWith(link, { replaceUrl: true });
  });

  it('stays with the reason if it could not be saved', async () => {
    const { screen, navigate, customers } = await prepare();
    await screen.write('#name', 'Ana');
    api.offline = true;
    await screen.press('Agregar cliente');
    expect(screen.errors()[0]).toContain('No se pudo guardar');
    expect(screen.field('#name').value).toBe('Ana');
    expect(customers.customers()).toEqual([]);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('says so if the customer does not exist', async () => {
    const { screen } = await prepare({ id: 'x' });
    expect(screen.text('h1')).toBe('Cliente no encontrado');
  });
});
