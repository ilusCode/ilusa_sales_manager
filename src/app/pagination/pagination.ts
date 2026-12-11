import { Component, input } from '@angular/core';
import { IconButton } from '../ui/icon-button';
import { Paginator } from './paginator';

@Component({
  selector: 'app-pagination',
  imports: [IconButton],
  templateUrl: './pagination.html',
  styleUrl: './pagination.scss',
})
export class Pagination {
  readonly paginator = input.required<Paginator<unknown>>();
  protected readonly sizes = [5, 10, 25, 50];
}
