import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../../data/test-api';
import { TestScreen } from '../../data/test-screen';
import { CategoriesService } from '../categories.service';
import { CreateCategory } from './create-category';

describe('CreateCategory', () => {
  let api: TestApi;
  beforeEach(() => open((api = new TestApi())));

  async function prepare() {
    const screen = await TestScreen.open(CreateCategory);
    const created = vi.fn();
    screen.component.created.subscribe(created);
    screen.component.open();
    await screen.settle();
    return { screen, created, categories: TestBed.inject(CategoriesService) };
  }

  it('creates it without the spaces around its name', async () => {
    const { screen, created, categories } = await prepare();
    await screen.write('#category-name', '  Juguetes ');
    await screen.press('Crear');
    expect(categories.exists('Juguetes')).toBe(true);
    expect(created).toHaveBeenCalledWith('Juguetes');
    expect(screen.isOpen()).toBe(false);
  });

  it('uses the icon chosen instead of the one suggested', async () => {
    const { screen, categories } = await prepare();
    await screen.write('#category-name', 'Juguetes');
    const icons = [
      ...screen.element.querySelectorAll<HTMLInputElement>('input[name=category-icon]'),
    ];
    expect(icons.filter((i) => i.checked)).toHaveLength(1);
    const suggested = categories.icon('Juguetes');
    icons.find((i) => !i.checked)!.click();
    await screen.settle();
    await screen.press('Crear');
    expect(api.data.categories.at(-1)).toMatchObject({ name: 'Juguetes' });
    expect(categories.icon('Juguetes')).not.toBe(suggested);
  });

  it('needs a name that is not too long nor already used', async () => {
    const { screen, created } = await prepare();
    await screen.press('Crear');
    expect(screen.errors()).toEqual(['Escribe el nombre de la categoría.']);
    await screen.write('#category-name', 'x'.repeat(61));
    expect(screen.errors()).toEqual([]);
    await screen.press('Crear');
    expect(screen.errors()).toEqual(['Máximo 60 caracteres.']);
    await TestBed.inject(CategoriesService).add('Cocina');
    await screen.write('#category-name', 'cocina');
    await screen.press('Crear');
    expect(screen.errors()).toEqual(['Ya existe una categoría con este nombre.']);
    expect(created).not.toHaveBeenCalled();
  });

  it('says so if it could not be created, and starts over the next time', async () => {
    const { screen, created } = await prepare();
    await screen.write('#category-name', 'Juguetes');
    api.offline = true;
    await screen.press('Crear');
    expect(screen.errors()[0]).toContain('No se pudo guardar');
    expect(created).not.toHaveBeenCalled();
    await screen.press('Cancelar');
    screen.component.open();
    await screen.settle();
    expect(screen.field('#category-name').value).toBe('');
    expect(screen.errors()).toEqual([]);
  });
});
