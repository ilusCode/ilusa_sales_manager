import { Component, input } from '@angular/core';
import { Icon } from '../icon';
import { Paginator } from './paginator';

@Component({
  selector: 'app-pagination',
  imports: [Icon],
  templateUrl: './pagination.html',
  styleUrl: './pagination.scss',
})
export class Pagination {
  readonly paginator = input.required<Paginator<unknown>>();
  protected readonly sizes = [5, 10, 25, 50];
}
