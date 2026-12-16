import { TestBed } from '@angular/core/testing';
import { Router, TitleStrategy } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { App } from './app';
import { routes } from './app.routes';
import { ConnectionError, WrongPassword } from './data/api';
import { open, TestApi } from './data/test-api';
import { addCustomer, addProduct } from './data/test-data';
import { TestScreen } from './data/test-screen';
import { DiscountsService } from './discounts/discounts.service';
import { OrdersService } from './orders/orders.service';
import { allPermissions, Permissions } from './users/permissions';
import { User } from './users/user';

/** Lets people sign in and out. */
class SignInApi extends TestApi {
  private readonly ana = this.user();
  failure?: Error;

  async login(username: string, password: string) {
    void [username, password];
    if (this.failure) throw this.failure;
    this.user.set(this.ana);
    return this.ana;
  }
  async logout() {
    if (this.offline) throw new ConnectionError();
    this.user.set(null);
  }
  async users() {
    return [];
  }
  async backups() {
    return { backups: [], folder: 'x', failed: false };
  }
}

describe('App', () => {
  let api: SignInApi;
  beforeEach(() => open((api = new SignInApi())));

  it('shows the sections, and the ones to manage the users only to administrators', async () => {
    const screen = await TestScreen.open(App);
    expect(screen.text('nav')).toContain('Inventario');
    expect(screen.text('nav')).toContain('Usuarios');
    api.user.update((u) => ({ ...u!, role: 'employee' }) as User);
    await screen.settle();
    expect(screen.text('nav')).toContain('Inventario');
    expect(screen.text('nav')).not.toContain('Usuarios');
  });

  it('asks to sign in, and opens once it is right', async () => {
    api.user.set(null);
    const screen = await TestScreen.open(App);
    expect(screen.element.querySelector('nav')).toBeNull();
    await screen.press('Entrar');
    expect(screen.errors()).toEqual(['Escribe tu usuario.']);
    await screen.write('#username', 'ana');
    await screen.press('Entrar');
    expect(screen.errors()).toEqual(['Escribe tu contraseña.']);
    await screen.write('#password', 'a password');
    for (const [failure, message] of [
      [new WrongPassword(), 'El usuario o la contraseña no son correctos.'],
      [new WrongPassword(true), 'Demasiados intentos.'],
      [new ConnectionError(), 'No hay conexión con el servicio.'],
    ] as const) {
      api.failure = failure;
      await screen.press('Entrar');
      expect(screen.errors()[0]).toContain(message);
    }
    api.failure = undefined;
    await screen.press('Entrar');
    expect(screen.text('nav')).toContain('Ventas');
    await screen.press('Salir');
    expect(screen.element.querySelector('#username')).not.toBeNull();
  });

  it('says how to start when there are no users yet', async () => {
    api.user.set(null);
    api.needsSetup.set(true);
    const screen = await TestScreen.open(App);
    expect(screen.text('#setup-note')).toContain('Aún no hay usuarios');
  });

  it('can try again without a connection', async () => {
    api.offline = true;
    const screen = await TestScreen.open(App);
    expect(screen.text('[role=alert]')).toContain('Sin conexión con la base de datos');
    api.offline = false;
    await screen.press('Reintentar');
    expect(screen.text()).not.toContain('Sin conexión con la base de datos');
  });

  it('refreshes the page with its button, only with a connection', async () => {
    const screen = await TestScreen.open(App);
    api.offline = true;
    await screen.press('Actualizar');
    expect(api.reloads).toBe(0);
    expect(screen.text('app-notifications')).toContain('No se pudo actualizar');
    expect(screen.button('Actualizar').disabled).toBe(false);
    api.offline = false;
    await screen.press('Actualizar');
    expect(api.reloads).toBe(1);
  });

  it('says nothing about the connection if what ended is the session', async () => {
    const screen = await TestScreen.open(App);
    api.user.set(null);
    const button = screen.button('Actualizar');
    button.click();
    await screen.settle();
    expect(screen.text('app-notifications')).toBe('');
    expect(api.reloads).toBe(0);
    expect(screen.element.querySelector('#username')).not.toBeNull();
  });

  describe('on coming back to it', () => {
    const comeBack = async (screen: TestScreen<App>, state: DocumentVisibilityState) => {
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
      document.dispatchEvent(new Event('visibilitychange'));
      await screen.settle();
    };
    afterEach(() => vi.restoreAllMocks());

    it('looks for changes, and not when leaving it', async () => {
      const screen = await TestScreen.open(App);
      const reconnect = vi.spyOn(api, 'reconnect');
      await comeBack(screen, 'hidden');
      expect(reconnect).not.toHaveBeenCalled();
      await comeBack(screen, 'visible');
      expect(reconnect).toHaveBeenCalledOnce();
    });

    it('tries again if there was no connection', async () => {
      api.offline = true;
      const screen = await TestScreen.open(App);
      api.offline = false;
      await comeBack(screen, 'visible');
      expect(screen.text()).not.toContain('Sin conexión con la base de datos');
    });
  });

  it('keeps the session if signing out fails', async () => {
    const screen = await TestScreen.open(App);
    api.offline = true;
    await screen.press('Salir');
    expect(api.user()).not.toBeNull();
  });

  it('has the rest of the sections behind «Más», on the phone', async () => {
    const screen = await TestScreen.open(App);
    const more = () => screen.text('[aria-label="Más secciones"]');
    await screen.press('Más');
    expect(more()).toContain('Reportes');
    expect(more()).not.toContain('Ventas');
    await screen.press('Contraseña');
    expect(more()).toBe('');
    expect(screen.isOpen()).toBe(true);
  });

  it('counts on its section the orders to take care of', async () => {
    const { id: customerId } = await addCustomer();
    const { id: productId } = await addProduct();
    await TestBed.inject(OrdersService).record({
      customerId,
      lines: [{ productId, quantity: 1 }],
      total: 20,
      deliveryDate: new Date().toLocaleDateString('sv'),
    });
    const screen = await TestScreen.open(App);
    expect(screen.element.querySelector('nav [aria-label="1 pedido para hoy"]')).not.toBeNull();
  });

  it('gives their codes to the oldest discounts', async () => {
    await TestBed.inject(DiscountsService).add({
      name: 'Mayoreo',
      type: 'percentage',
      value: 10,
      scope: 'sale',
      category: '',
      products: [],
      minPurchase: 0,
      from: '',
      to: '',
      active: true,
    });
    Reflect.deleteProperty(api.data.discounts[0], 'code');
    await open(api);
    await TestScreen.open(App);
    await vi.waitFor(() => expect(api.data.discounts[0].code).toMatch(/^D-\d{4}$/));
  });
});

describe('the routes', () => {
  const snapshot = () => TestBed.inject(Router).routerState.snapshot;

  async function start(user?: Partial<User>) {
    const api = new SignInApi();
    if (user) api.user.update((u) => ({ ...u!, ...user }));
    await open(api);
    TestBed.inject(Router).resetConfig(routes);
    return RouterTestingHarness.create();
  }

  it('open each screen, with its title', async () => {
    const harness = await start();
    const { id: productId } = await addProduct();
    const { id: customerId } = await addCustomer();
    for (const [url, heading] of [
      ['/inventory', 'Inventario'],
      ['/inventory/new', 'Agregar producto'],
      [`/inventory/${productId}`, 'Taza'],
      [`/inventory/${productId}/edit`, 'Modificar producto'],
      ['/inventory/shopping-list', 'Inventario'],
      ['/inventory/purchases', 'Inventario'],
      ['/inventory/purchases/new', 'Nueva entrada'],
      ['/inventory/purchases/none', 'Entrada no encontrada'],
      ['/sales', 'Ventas'],
      ['/sales/new', 'Nueva venta'],
      ['/sales/pending', 'Ventas'],
      ['/sales/none', 'Venta no encontrada'],
      ['/orders', 'Pedidos'],
      ['/orders/new', 'Nuevo pedido'],
      ['/orders/none', 'Pedido no encontrado'],
      ['/discounts', 'Descuentos'],
      ['/discounts/new', 'Nuevo descuento'],
      ['/customers', 'Clientes'],
      ['/customers/new', 'Nuevo cliente'],
      [`/customers/${customerId}`, 'Ana'],
      [`/customers/${customerId}/edit`, 'Modificar cliente'],
      ['/cash', 'Corte de caja'],
      ['/cash/2020-01-01', 'Corte no encontrado'],
      ['/reports', 'Reportes'],
      ['/history', 'Historial'],
      ['/backups', 'Respaldos'],
      ['/users', 'Usuarios'],
      ['/users/new', 'Nuevo usuario'],
    ]) {
      await harness.navigateByUrl(url);
      harness.detectChanges();
      expect(harness.routeNativeElement?.querySelector('h1')?.textContent, url).toContain(heading);
      expect(TestBed.inject(Router).url).toBe(url);
      expect(TestBed.inject(TitleStrategy).buildTitle(snapshot()), url).toContain('Ilusia');
    }
    await harness.navigateByUrl('/');
    expect(TestBed.inject(Router).url).toBe('/');
    await harness.navigateByUrl('/nowhere');
    expect(TestBed.inject(Router).url).toBe('/inventory');
  });

  it('send home who may not see them', async () => {
    const none = Object.fromEntries(
      Object.keys(allPermissions()).map((section) => [section, 'none']),
    ) as Permissions;
    const harness = await start({ role: 'employee', permissions: none });
    for (const url of ['/sales', '/inventory/new', '/reports', '/users']) {
      await harness.navigateByUrl(url);
      expect(TestBed.inject(Router).url, url).toBe('/');
    }
  });
});
