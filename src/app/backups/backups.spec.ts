import { open, TestApi } from '../data/test-api';
import { ConnectionError } from '../data/api';
import { TestScreen } from '../data/test-screen';
import { BackupsPage } from './backups';

describe('BackupsPage', () => {
  /** Where the backups are read from, without any yet. */
  class BackupsApi extends TestApi {
    async backups() {
      if (this.offline) throw new ConnectionError();
      return { backups: [], folder: 'backups', failed: false };
    }
  }

  it('reads the backups when it is shown', async () => {
    await open(new BackupsApi());
    const screen = await TestScreen.open(BackupsPage);
    expect(screen.text()).toContain('Aún no hay respaldos.');
    expect(screen.errors()).toEqual([]);
  });

  it('says so if they could not be read', async () => {
    const api = new BackupsApi();
    await open(api);
    api.offline = true;
    const screen = await TestScreen.open(BackupsPage);
    expect(screen.errors()[0]).toContain('No se pudo leer los respaldos');
    expect(screen.text()).not.toContain('Aún no hay respaldos.');
  });
});
