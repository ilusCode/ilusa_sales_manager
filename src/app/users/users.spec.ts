import { Component, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from '../app';
import { Api, NotAllowed, RequestError, WrongPassword } from '../data/api';
import { Submission } from '../data/submission';
import { open, TestApi } from '../data/test-api';
import { HistoryService } from '../history/history.service';
import { CategoriesService } from '../categories/categories.service';
import { Login } from '../login/login';
import { UserForm } from './form/form';
import { UserList } from './list/list';
import { allowed, Access, Can } from './access';
import { allPermissions, can, noPermissions, permissionsOf, Permissions } from './permissions';
import { userError, User } from './user';
import { onlyAdmins } from './users.routes';

const ANA: User = { id: 'u1', username: 'ana', name: 'Ana', role: 'admin', active: true };
const LUIS: User = { id: 'u2', username: 'luis', name: 'Luis', role: 'employee', active: true };
/** An employee who may only sell, and see the inventory. */
const SELLER: Permissions = {
  ...allPermissions(),
  orders: 'none',
  inventory: 'view',
  customers: 'none',
  discounts: 'none',
  cash: 'none',
  reports: 'none',
  history: 'none',
  backups: 'none',
};
const PAULA: User = {
  id: 'u4',
  username: 'paula',
  name: 'Paula',
  role: 'employee',
  active: true,
  permissions: SELLER,
};

/** The TestApi, plus the users and sign-in calls these screens make. */
class UsersApi extends TestApi {
  list = [ANA, LUIS];
  created: unknown[] = [];
  updated: [string, unknown][] = [];
  logins: [string, string][] = [];
  wrong = false;

  async users() {
    return structuredClone(this.list);
  }
  async createUser(user: unknown) {
    this.created.push(user);
    return { ...LUIS, id: 'u3' };
  }
  async updateUser(id: string, changes: Partial<User>) {
    this.updated.push([id, changes]);
    const user = { ...this.list.find((u) => u.id === id)!, ...changes };
    this.list = this.list.map((u) => (u.id === id ? user : u));
    return user;
  }
  async login(username: string, password: string) {
    this.logins.push([username, password]);
    if (this.wrong) throw new WrongPassword();
    this.user.set(ANA);
    return ANA;
  }
  async logout() {
    this.user.set(null);
  }
}

async function render<T>(component: Type<T>, api: UsersApi, inputs = {}) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    imports: [component],
    // Saving goes back to the list; here, nowhere.
    providers: [provideRouter([{ path: '**', children: [] }]), { provide: Api, useValue: api }],
  });
  const fixture = TestBed.createComponent(component);
  for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, element: fixture.nativeElement as HTMLElement };
}

function type(element: HTMLElement, selector: string, value: string): void {
  const input = element.querySelector<HTMLInputElement>(selector)!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

describe('Signing in', () => {
  it('asks for the user name and the password', async () => {
    const api = new UsersApi();
    const { fixture, element } = await render(Login, api);
    let signedIn = false;
    fixture.componentInstance['signedIn'].subscribe(() => (signedIn = true));

    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(element.querySelector('.error')?.textContent).toContain('Escribe tu usuario');

    type(element, '#username', 'ana');
    type(element, '#password', 'clave de ana');
    api.wrong = true;
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelector('.error')?.textContent).toContain('no son correctos');
    expect(signedIn).toBe(false);

    api.wrong = false;
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(api.logins.at(-1)).toEqual(['ana', 'clave de ana']);
    expect(signedIn).toBe(true);
  });

  it('says when there are no users yet', async () => {
    const api = new UsersApi();
    api.needsSetup.set(true);
    const { element } = await render(Login, api);
    expect(element.textContent).toContain('Aún no hay usuarios');
  });

  it('shows the sign-in screen when no one is signed in', async () => {
    const api = new UsersApi();
    api.user.set(null);
    const { element } = await render(App, api);
    expect(element.querySelector('app-login')).not.toBeNull();
    expect(element.querySelector('header')).toBeNull();
  });
});

describe('The menu', () => {
  it('shows «Usuarios» and who is signed in only to an administrator', async () => {
    const api = new UsersApi();
    let { element } = await render(App, api);
    expect(element.querySelector('.sections')?.textContent).toContain('Usuarios');
    expect(element.querySelector('.account')?.textContent).toContain('Ana');
    expect(element.querySelector('.account')?.textContent).toContain('Administrador');

    api.user.set(LUIS);
    ({ element } = await render(App, api));
    expect(element.querySelector('.sections')?.textContent).not.toContain('Usuarios');
    expect(element.querySelector('.account')?.textContent).toContain('Empleado');
  });

  it('only lets administrators into the users screens', async () => {
    const api = new UsersApi();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: Api, useValue: api }],
    });
    expect(await TestBed.runInInjectionContext(onlyAdmins)).toBe(true);
    api.user.set(LUIS);
    const result = await TestBed.runInInjectionContext(onlyAdmins);
    expect(TestBed.inject(Router).serializeUrl(result as never)).toBe('/');
    // Opening the app at that address: it asks who is signed in first.
    api.user.set(undefined);
    api.session = async () => (api.user.set(ANA), ANA);
    expect(await TestBed.runInInjectionContext(onlyAdmins)).toBe(true);
  });
});

describe('What each employee may do', () => {
  it('administrators and users from before may do everything', () => {
    expect(permissionsOf({ ...ANA, permissions: SELLER })).toEqual(allPermissions());
    expect(permissionsOf(LUIS)).toEqual(allPermissions());
    expect(permissionsOf(PAULA)).toEqual(SELLER);
    expect(can(SELLER, 'sales', 'edit')).toBe(true);
    expect(can(SELLER, 'inventory', 'view')).toBe(true);
    expect(can(SELLER, 'inventory', 'edit')).toBe(false);
    expect(can(SELLER, 'cash', 'view')).toBe(false);
  });

  it('gives nothing when the permissions sent are not valid', () => {
    const nothing = Object.fromEntries(Object.keys(allPermissions()).map((s) => [s, 'none']));
    expect(noPermissions()).toEqual(nothing);
    for (const permissions of [
      'nada',
      [],
      { sales: 'banana' },
      { sales: null },
      { users: 'edit' },
    ]) {
      const user = { ...LUIS, permissions } as unknown as User;
      expect(permissionsOf(user)).toEqual(nothing);
    }
    expect(permissionsOf({ ...LUIS, permissions: { sales: 'view' } })).toEqual({
      ...allPermissions(),
      sales: 'view',
    });
  });

  it('shows in the menu only the sections they may see', async () => {
    const api = new UsersApi();
    api.user.set(PAULA);
    const { element } = await render(App, api);
    const menu = element.querySelector('.sections')?.textContent;
    expect(menu).toContain('Ventas');
    expect(menu).toContain('Inventario');
    expect(menu).not.toContain('Caja');
    expect(menu).not.toContain('Respaldos');
    expect(element.querySelector('.tabs')?.textContent).not.toContain('Pedidos');
  });

  it('lets them into a section only as far as they may go', async () => {
    const api = new UsersApi();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: Api, useValue: api }],
    });
    const home = (result: unknown) => TestBed.inject(Router).serializeUrl(result as never);
    api.user.set(PAULA);
    expect(await TestBed.runInInjectionContext(allowed('inventory'))).toBe(true);
    expect(home(await TestBed.runInInjectionContext(allowed('inventory', 'edit')))).toBe('/');
    expect(home(await TestBed.runInInjectionContext(allowed('cash')))).toBe('/');
    expect(TestBed.inject(Access).can('sales')).toBe(true);
    api.user.set(LUIS);
    expect(await TestBed.runInInjectionContext(allowed('cash', 'edit'))).toBe(true);
  });

  it('are chosen when changing an employee, and not for an administrator', async () => {
    const api = new UsersApi();
    api.list = [ANA, LUIS, PAULA];
    let { fixture, element } = await render(UserForm, api, { id: 'u4' });
    const level = (section: string, value: string) =>
      element.querySelector<HTMLInputElement>(
        `input[name="permission-${section}"][value="${value}"]`,
      );
    expect(level('inventory', 'view')?.checked).toBe(true);
    expect(level('reports', 'edit')).toBeNull();
    expect(element.querySelector('.permissions')?.textContent).toContain('Crear');
    level('cash', 'view')!.click();
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(api.updated.at(-1)).toEqual([
      'u4',
      { name: 'Paula', role: 'employee', permissions: { ...SELLER, cash: 'view' } },
    ]);

    ({ fixture, element } = await render(UserForm, api, { id: 'u4' }));
    element.querySelector<HTMLInputElement>('input[value="admin"]')!.click();
    fixture.detectChanges();
    expect(element.querySelector('.permissions')).toBeNull();
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(api.updated.at(-1)).toEqual(['u4', { name: 'Paula', role: 'admin' }]);
  });
});

@Component({
  imports: [Can],
  template: `<button *appCan="'cash'">Gasto</button><a *appCan="'cash'; level: 'view'">Caja</a>`,
})
class CashButtons {}

describe('The buttons of each section', () => {
  it('are shown only to who may use them', async () => {
    const api = new UsersApi();
    api.user.set({ ...PAULA, permissions: { ...SELLER, cash: 'view' } });
    const { fixture, element } = await render(CashButtons, api);
    expect(element.textContent).toBe('Caja');
    api.user.set(LUIS);
    fixture.detectChanges();
    expect(element.textContent).toBe('GastoCaja');
  });

  it('tell why the service refused what the permissions do not allow', async () => {
    const submission = new Submission();
    await submission.run(async () => {
      throw new NotAllowed(true);
    }, 'registrar el gasto');
    expect(submission.error()).toContain('No tienes permiso para registrar el gasto');
    await submission.run(async () => {
      throw new NotAllowed();
    }, 'restaurar');
    expect(submission.error()).toBe('Solo un administrador puede restaurar.');
  });
});

describe('The users screens', () => {
  it('lists the users and turns one off, but never oneself', async () => {
    const api = new UsersApi();
    const { fixture, element } = await render(UserList, api);
    const rows = [...element.querySelectorAll('tbody tr')];
    expect(rows.map((r) => r.querySelector('.username')?.textContent)).toEqual(['ana', 'luis']);
    expect(rows[0].textContent).toContain('(tú)');
    expect(rows[0].querySelector('[icon="power"]')).toBeNull();

    rows[1].querySelector<HTMLButtonElement>('[icon="power"]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.updated).toEqual([['u2', { active: false }]]);
    expect(element.querySelector('tbody tr.inactive')?.textContent).toContain('Luis');
  });

  it('checks a new user before adding it', async () => {
    const api = new UsersApi();
    const { fixture, element } = await render(UserForm, api);
    const save = async () => {
      element.querySelector('form')!.dispatchEvent(new Event('submit'));
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await save();
    expect(element.querySelector('#name-error')?.textContent).toContain('Escribe el nombre');
    expect(element.querySelector('#username-error')?.textContent).toContain('De 3 a 32');
    expect(element.querySelector('#password-error')?.textContent).toContain('al menos 8');

    type(element, '#name', ' Marta ');
    type(element, '#username', 'Marta');
    type(element, '#password', 'clave de marta');
    type(element, '#repeat', 'otra');
    await save();
    expect(element.querySelector('#repeat-error')?.textContent).toContain('No coincide');
    expect(api.created).toEqual([]);

    type(element, '#repeat', 'clave de marta');
    await save();
    expect(api.created).toEqual([
      {
        name: 'Marta',
        username: 'marta',
        role: 'employee',
        password: 'clave de marta',
        permissions: allPermissions(),
      },
    ]);
  });

  it('changes a user without asking for a password, and not one own role', async () => {
    const api = new UsersApi();
    let { fixture, element } = await render(UserForm, api, { id: 'u2' });
    expect(element.querySelector<HTMLInputElement>('#username')?.readOnly).toBe(true);
    type(element, '#name', 'Luis Pérez');
    element.querySelector<HTMLInputElement>('input[value="admin"]')!.click();
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(api.updated.at(-1)).toEqual(['u2', { name: 'Luis Pérez', role: 'admin' }]);

    ({ fixture, element } = await render(UserForm, api, { id: 'u1' }));
    expect(element.querySelector('fieldset')?.disabled).toBe(true);
    type(element, '#password', 'nueva clave larga');
    type(element, '#repeat', 'nueva clave larga');
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(api.updated.at(-1)).toEqual(['u1', { name: 'Ana', password: 'nueva clave larga' }]);
  });
});

describe('Who made each change', () => {
  it('the history shows who was signed in', async () => {
    const api = new TestApi();
    await open(api);
    await TestBed.inject(CategoriesService).add('Juguetes');
    const entry = TestBed.inject(HistoryService).entries().at(-1);
    expect(entry?.user).toBe('Ana');
    expect(entry?.username).toBe('ana');
  });
});

it('tells why the service refused a change', async () => {
  const submission = new Submission();
  await submission.run(async () => {
    throw new RequestError('taken', userError('taken'));
  });
  expect(submission.error()).toBe('Ya hay un usuario con ese nombre. Elige otro.');
  expect(userError('unknown')).toContain('No se pudo guardar');
});
