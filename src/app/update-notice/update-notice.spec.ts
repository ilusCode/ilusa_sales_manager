import { ConnectionError } from '../data/api';
import { open, TestApi } from '../data/test-api';
import { TestScreen } from '../data/test-screen';
import { VERSION } from '../version';
import { UpdateNotice } from './update-notice';

describe('UpdateNotice', () => {
  let api: TestApi;
  let screen: TestScreen<UpdateNotice>;
  beforeEach(async () => {
    await open((api = new TestApi()));
    screen = await TestScreen.open(UpdateNotice);
  });

  /** The live notices connect, with that version in the service. */
  const connect = async (version: string) => {
    api.latestVersion = version;
    api.connections.update((n) => n + 1);
    await screen.settle();
  };

  it('asks nothing if it is the version that is open, or it cannot be known', async () => {
    await connect(VERSION);
    expect(screen.isOpen()).toBe(false);
    vi.spyOn(api, 'version').mockRejectedValueOnce(new ConnectionError());
    await connect('99.0.0');
    expect(screen.isOpen()).toBe(false);
  });

  it('updates only once it is confirmed', async () => {
    await connect('99.0.0');
    expect(screen.isOpen()).toBe(true);
    expect(screen.text('#update-text')).toContain('99.0.0');
    expect(screen.text('#update-text')).toContain(VERSION);
    expect(api.reloads).toBe(0);
    await screen.press('Actualizar');
    expect(api.reloads).toBe(1);
  });

  it('asks only once for each version', async () => {
    await connect('99.0.0');
    await screen.press('Ahora no');
    expect(screen.isOpen()).toBe(false);
    await connect('99.0.0');
    expect(screen.isOpen()).toBe(false);
    await connect('99.0.1');
    expect(screen.isOpen()).toBe(true);
    expect(api.reloads).toBe(0);
  });
});
