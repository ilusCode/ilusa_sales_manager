import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EmptyState } from './empty-state';

@Component({
  imports: [EmptyState],
  template: `
    <app-empty-state>Aún no hay ventas.</app-empty-state>
    <app-empty-state clearText="Quitar búsqueda" (clear)="cleared = cleared + 1">
      Ninguna venta coincide con la búsqueda.
    </app-empty-state>
  `,
})
class Host {
  cleared = 0;
}

describe('EmptyState', () => {
  it('shows the message, with the button only when asked for', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const [empty, noMatch]: HTMLElement[] = [
      ...fixture.nativeElement.querySelectorAll('app-empty-state'),
    ];
    expect(empty.textContent?.trim()).toBe('Aún no hay ventas.');
    expect(empty.querySelector('button')).toBeNull();
    const button = noMatch.querySelector('button')!;
    expect(button.textContent?.trim()).toBe('Quitar búsqueda');
    button.click();
    expect(fixture.componentInstance.cleared).toBe(1);
  });
});
