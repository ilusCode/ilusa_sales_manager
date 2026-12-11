import { Component, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Dialog } from './dialog';

@Component({
  imports: [Dialog],
  template: `
    <app-dialog heading="¿Eliminar este cliente?" describedBy="text">
      <p id="text">No se puede deshacer.</p>
    </app-dialog>
  `,
})
class Host {
  readonly dialog = viewChild.required(Dialog);
}

describe('Dialog', () => {
  function render() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const element: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    // jsdom may lack them.
    element.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
    element.close ??= function (this: HTMLDialogElement) {
      this.open = false;
    };
    return { dialog: fixture.componentInstance.dialog(), element };
  }

  it('is named by its title and described by its text', () => {
    const { element } = render();
    const title = document.getElementById(element.getAttribute('aria-labelledby')!);
    expect(title?.textContent).toBe('¿Eliminar este cliente?');
    expect(element.getAttribute('aria-describedby')).toBe('text');
    expect(element.querySelector('#text')).not.toBeNull();
  });

  it('opens, and closes with its X', () => {
    const { dialog, element } = render();
    dialog.open();
    expect(element.open).toBe(true);
    element.querySelector<HTMLButtonElement>('.close')!.click();
    expect(element.open).toBe(false);
  });
});
