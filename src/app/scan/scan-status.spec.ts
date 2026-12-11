import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ScanFeedback } from './scan-feedback';
import { ScanStatus } from './scan-status';

@Component({
  imports: [ScanStatus],
  template: `
    <input />
    <button type="button">Agregar</button>
    <app-scan-status [feedback]="feedback" (scanned)="codes.push($event)" />
  `,
})
class Host {
  readonly feedback = new ScanFeedback();
  readonly codes: string[] = [];
}

describe('ScanStatus', () => {
  async function create() {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const type = (target: Element, text: string) => {
      const events = [...text].map((key) => new KeyboardEvent('keydown', { key, bubbles: true }));
      const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
      [...events, enter].forEach((e) => target.dispatchEvent(e));
      return enter.defaultPrevented;
    };
    return { fixture, host: fixture.componentInstance, element, type };
  }

  it('takes what the scanner types outside the fields', async () => {
    const { host, element, type } = await create();
    expect(type(element.querySelector('button')!, '7501234567890')).toBe(true);
    expect(type(document.body, 'CAJ-001')).toBe(true);
    expect(type(element.querySelector('input')!, 'ABC-1')).toBe(false);
    expect(type(document.body, 'ab')).toBe(false);
    expect(host.codes).toEqual(['7501234567890', 'CAJ-001']);
  });

  it('tells what happened', async () => {
    const { fixture, host, element } = await create();
    host.feedback.added({ id: 'a', name: 'Taza' }, 2, 'la venta');
    await fixture.whenStable();
    expect(element.textContent).toContain('Se agregó «Taza». Llevas 2 en la venta.');
    expect(host.feedback.highlighted()).toBe('a');
    host.feedback.failed('No hay ningún producto con el código 1.');
    await fixture.whenStable();
    expect(element.querySelector('.error')?.textContent).toContain('código 1.');
  });
});
