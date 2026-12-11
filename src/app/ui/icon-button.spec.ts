import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { IconButton } from './icon-button';

@Component({
  imports: [IconButton],
  template: `
    <button appIconButton icon="delete" tooltip="Eliminar" class="danger"></button>
    <button appIconButton icon="edit" tooltip="Modificar" label="Modificar la caja"></button>
    <button appIconButton icon="plus" tooltip="Guardar" type="submit"></button>
    <a appIconButton icon="plus" tooltip="Agregar" href="#new"></a>
  `,
})
class Host {}

describe('IconButton', () => {
  function render(): HTMLElement[] {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    return [...fixture.nativeElement.querySelectorAll('.icon-button')];
  }

  it('shows the icon, with the tooltip as its name', () => {
    const [remove] = render();
    expect(remove.querySelector('svg')).not.toBeNull();
    expect(remove.dataset['tooltip']).toBe('Eliminar');
    expect(remove.getAttribute('aria-label')).toBe('Eliminar');
    expect(remove.classList).toContain('danger');
  });

  it('uses the label as its name when given', () => {
    const [, edit] = render();
    expect(edit.dataset['tooltip']).toBe('Modificar');
    expect(edit.getAttribute('aria-label')).toBe('Modificar la caja');
  });

  it('does not submit forms unless asked to', () => {
    const [remove, , save, link] = render();
    expect(remove.getAttribute('type')).toBe('button');
    expect(save.getAttribute('type')).toBe('submit');
    expect(link.hasAttribute('type')).toBe(false);
  });
});
