import { TestBed } from '@angular/core/testing';
import { RequestError } from '../data/api';
import { open, TestApi } from '../data/test-api';
import { TestScreen } from '../data/test-screen';
import { NotificationsService } from '../notifications/notifications.service';
import { PasswordDialog } from './password-dialog';

describe('PasswordDialog', () => {
  const changePassword = vi.fn<(current: string, password: string) => Promise<void>>();

  beforeEach(() => open(Object.assign(new TestApi(), { changePassword })));
  afterEach(() => changePassword.mockReset());

  async function prepare() {
    const screen = await TestScreen.open(PasswordDialog);
    screen.component.open();
    await screen.settle();
    const fill = async (current: string, password: string, repeat: string) => {
      await screen.write('#current-password', current);
      await screen.write('#new-password', password);
      await screen.write('#repeat-password', repeat);
      await screen.press('Cambiar contraseña');
    };
    return { screen, fill };
  }

  it('changes it, and forgets what was written', async () => {
    const { screen, fill } = await prepare();
    await fill('the old one', 'a new password', 'a new password');
    expect(changePassword).toHaveBeenCalledWith('the old one', 'a new password');
    expect(screen.isOpen()).toBe(false);
    expect(TestBed.inject(NotificationsService).current()).toBe('Tu contraseña cambió.');
    screen.component.open();
    await screen.settle();
    expect(screen.field('#current-password').value).toBe('');
    expect(screen.field('#new-password').value).toBe('');
  });

  it('says what is wrong before sending anything', async () => {
    const { screen, fill } = await prepare();
    await fill('', 'a new password', 'a new password');
    expect(screen.errors()).toEqual(['Escribe tu contraseña actual.']);
    await fill('the old one', 'short', 'short');
    expect(screen.errors()[0]).toContain('La contraseña nueva debe tener al menos');
    await fill('the old one', 'a new password', 'another password');
    expect(screen.errors()).toEqual(['La contraseña nueva no coincide.']);
    expect(changePassword).not.toHaveBeenCalled();
    await screen.press('Cancelar');
    expect(screen.isOpen()).toBe(false);
  });

  it('says why the service refused it', async () => {
    const { screen, fill } = await prepare();
    changePassword.mockRejectedValue(new RequestError('x', 'La contraseña actual no es correcta.'));
    await fill('not that one', 'a new password', 'a new password');
    expect(screen.errors()).toEqual(['La contraseña actual no es correcta.']);
    expect(screen.isOpen()).toBe(true);
  });
});
