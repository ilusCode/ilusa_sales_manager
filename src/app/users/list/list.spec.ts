import { ConnectionError } from '../../data/api';
import { open, TestApi } from '../../data/test-api';
import { TestScreen } from '../../data/test-screen';
import { User } from '../user';
import { UserList } from './list';

describe('UserList', () => {
  class UsersApi extends TestApi {
    list: User[] = [
      { id: 'u3', username: 'zoe', name: 'Zoe', role: 'employee', active: true },
      { id: 'u2', username: 'beto', name: 'Beto', role: 'employee', active: false },
      { id: 'u1', username: 'ana', name: 'Ana', role: 'admin', active: true },
    ];
    async users() {
      if (this.offline) throw new ConnectionError();
      return this.list;
    }
    async updateUser(id: string, changes: Partial<User>) {
      if (this.offline) throw new ConnectionError();
      return { ...this.list.find((u) => u.id === id)!, ...changes };
    }
  }

  async function prepare() {
    const api = new UsersApi();
    await open(api);
    return { api, screen: await TestScreen.open(UserList) };
  }

  it('lists the active ones first, by name, and says which one is you', async () => {
    const { screen } = await prepare();
    const names = screen.texts('tbody td:first-child');
    expect(names).toEqual(['Ana(tú)', 'Zoe', 'Beto']);
    expect(screen.texts()[0]).toContain('Administrador');
  });

  it('turns the others off and on, but not yourself', async () => {
    const { screen } = await prepare();
    expect(() => screen.button('Desactivar a Ana')).toThrow();
    await screen.press('Desactivar a Zoe');
    expect(screen.texts('tbody td:first-child')).toEqual(['Ana(tú)', 'Beto', 'Zoe']);
    await screen.press('Activar a Beto');
    expect(screen.button('Desactivar a Beto')).toBeDefined();
  });

  it('says so if they could not be read or changed', async () => {
    const { api, screen } = await prepare();
    api.offline = true;
    await screen.press('Desactivar a Zoe');
    expect(screen.errors()[0]).toContain('No se pudo guardar');
    const other = await TestScreen.open(UserList);
    expect(other.errors()[0]).toContain('No se pudo leer los usuarios');
    expect(other.texts()).toEqual([]);
  });
});
