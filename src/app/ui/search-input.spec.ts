import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SearchInput } from './search-input';

@Component({
  imports: [SearchInput],
  template: `<input appSearch [(query)]="search" placeholder="Buscar por nombre" />`,
})
class Host {
  readonly search = signal('caja');
}

describe('SearchInput', () => {
  function render() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    return { fixture, input };
  }

  it('is a search field named by its placeholder', () => {
    const { input } = render();
    expect(input.type).toBe('search');
    expect(input.getAttribute('aria-label')).toBe('Buscar por nombre');
  });

  it('keeps the text and the signal in step', () => {
    const { fixture, input } = render();
    expect(input.value).toBe('caja');
    input.value = 'tapa';
    input.dispatchEvent(new Event('input'));
    expect(fixture.componentInstance.search()).toBe('tapa');
    fixture.componentInstance.search.set('');
    fixture.detectChanges();
    expect(input.value).toBe('');
  });
});
