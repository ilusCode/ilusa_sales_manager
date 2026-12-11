import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RowLink } from './row-link';

@Component({
  imports: [RowLink],
  template: `
    <table>
      <tbody>
        <tr appRowLink>
          <td><a href="#detail" (click)="follow($event)">V-0001</a></td>
          <td class="cell">Text</td>
          <td><button type="button">Action</button></td>
        </tr>
      </tbody>
    </table>
  `,
})
class Host {
  followed = 0;

  follow(event: Event): void {
    event.preventDefault();
    this.followed++;
  }
}

describe('RowLink', () => {
  function click(selector: string): number {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    fixture.nativeElement.querySelector(selector).click();
    return fixture.componentInstance.followed;
  }

  it('follows the link from any cell', () => expect(click('.cell')).toBe(1));
  it('follows the link only once when clicking it', () => expect(click('a')).toBe(1));
  it('leaves the buttons alone', () => expect(click('button')).toBe(0));
});
