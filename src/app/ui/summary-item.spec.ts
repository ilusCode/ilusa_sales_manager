import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SummaryItem } from './summary-item';

@Component({
  imports: [SummaryItem],
  template: `
    <dl class="summary">
      <div appSummaryItem label="Debe" value="$500.00" [warning]="true">2 ventas pendientes</div>
    </dl>
  `,
})
class Host {}

describe('SummaryItem', () => {
  it('shows the name, the figure and the note', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const item: HTMLElement = fixture.nativeElement.querySelector('[appSummaryItem]');
    expect(item.querySelector('dt')?.textContent).toBe('Debe');
    expect(item.querySelector('dd strong')?.textContent).toBe('$500.00');
    expect(item.querySelector('dd')?.textContent).toContain('2 ventas pendientes');
    expect(item.classList).toContain('warning');
  });
});
