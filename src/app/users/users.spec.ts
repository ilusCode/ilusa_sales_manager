import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from '../app';
import { Api, RequestError, WrongPassword } from '../data/api';
import { Submission } from '../data/submission';
import { open, TestApi } from '../data/test-api';
import { HistoryService } from '../history/history.service';
import { CategoriesService } from '../categories/categories.service';
import { Login } from '../login/login';
import { UserForm } from './form/form';
import { UserList } from './list/list';
import { userError, User } from './user';
import { onlyAdmins } from './users.routes';

const ANA: User = { id: 'u1', username: 'ana', name: 'Ana', role: 'admin', active: true };
const LUIS: User = { id: 'u2', username: 'luis', name: 'Luis', role: 'employee', active: true };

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
      { name: 'Marta', username: 'marta', role: 'employee', password: 'clave de marta' },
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
