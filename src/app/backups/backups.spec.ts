import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../data/test-api';
import { Backup, ConnectionError } from '../data/api';
import { TestScreen } from '../data/test-screen';
import { NotificationsService } from '../notifications/notifications.service';
import { BackupsPage } from './backups';

describe('BackupsPage', () => {
  /** Where the backups are read from, without any yet. */
  class BackupsApi extends TestApi {
    list: Backup[] = [];
    folder = 'backups';
    failed = false;
    changed = true;
    restored: string[] = [];

    async backups() {
      if (this.offline) throw new ConnectionError();
      return { backups: this.list, folder: this.folder, failed: this.failed };
    }
    async createBackup() {
      if (this.offline) throw new ConnectionError();
      if (this.changed) this.list = [backup, ...this.list];
      return this.changed;
    }
    async restoreBackup(id: string) {
      if (this.offline) throw new ConnectionError();
      this.restored.push(id);
    }
  }
  const backup: Backup = {
    id: 'b1',
    date: new Date(2026, 11, 15, 12).toISOString(),
    products: 1200,
    sales: 1,
    customers: 0,
  };

  let api: BackupsApi;
  beforeEach(() => open((api = new BackupsApi())));

  const notice = () => TestBed.inject(NotificationsService).current();

  it('reads the backups when it is shown', async () => {
    const screen = await TestScreen.open(BackupsPage);
    expect(screen.text()).toContain('Aún no hay respaldos.');
    expect(screen.errors()).toEqual([]);
  });

  it('says so if they could not be read', async () => {
    api.offline = true;
    const screen = await TestScreen.open(BackupsPage);
    expect(screen.errors()[0]).toContain('No se pudo leer los respaldos');
    expect(screen.text()).not.toContain('Aún no hay respaldos.');
  });

  it('says what each one has, where they are, and whether the last one failed', async () => {
    api.list = [backup];
    api.folder = '/someone/Library/Mobile Documents/com~apple~CloudDocs/Ilusia';
    api.failed = true;
    const screen = await TestScreen.open(BackupsPage);
    expect(screen.texts()[0]).toContain('1,200 productos, 1 venta, 0 clientes');
    expect(screen.text()).toContain('Se guardan en iCloud Drive/Ilusia');
    expect(screen.text()).toContain('No se pudo hacer el último respaldo automático.');
  });

  it('makes one, only if something changed', async () => {
    const screen = await TestScreen.open(BackupsPage);
    await screen.press('Respaldar ahora');
    expect(notice()).toBe('Se hizo un respaldo.');
    expect(screen.texts()).toHaveLength(1);
    api.changed = false;
    await screen.press('Respaldar ahora');
    expect(notice()).toBe('No hay cambios desde el último respaldo.');
    expect(screen.texts()).toHaveLength(1);
  });

  it('says so if it could not be made', async () => {
    const screen = await TestScreen.open(BackupsPage);
    api.offline = true;
    await screen.press('Respaldar ahora');
    expect(screen.errors()[0]).toContain('No se pudo hacer el respaldo');
    expect(notice()).toBe('');
  });

  it('restores one only after confirming', async () => {
    api.list = [backup];
    const screen = await TestScreen.open(BackupsPage);
    const ask = async () => {
      screen.element.querySelector<HTMLButtonElement>('tbody button')!.click();
      await screen.settle();
    };
    await ask();
    expect(screen.text('#restore-text')).toContain('1,200 productos');
    await screen.press('Cancelar');
    expect(api.restored).toEqual([]);
    await ask();
    api.offline = true;
    await screen.press('Restaurar');
    expect(screen.errors()[0]).toContain('No se pudo restaurar');
    expect(screen.isOpen()).toBe(true);
    api.offline = false;
    await screen.press('Restaurar');
    expect(api.restored).toEqual(['b1']);
    expect(screen.isOpen()).toBe(false);
    expect(notice()).toBe('Se restauró el respaldo.');
  });

  it('lets only an administrator restore them', async () => {
    api.list = [backup];
    api.user.update((u) => ({ ...u!, role: 'employee' }));
    const screen = await TestScreen.open(BackupsPage);
    expect(screen.text()).toContain('Solo un administrador puede restaurarlos.');
    expect(screen.element.querySelector('tbody button')).toBeNull();
  });
});
