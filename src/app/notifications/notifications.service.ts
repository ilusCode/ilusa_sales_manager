import { Injectable, signal } from '@angular/core';

export interface Notice {
  id: number;
  message: string;
}

const DURATION_MS = 6000;

@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly _visible = signal<Notice[]>([]);
  readonly visible = this._visible.asReadonly();
  private nextId = 1;

  show(message: string): void {
    const id = this.nextId++;
    this._visible.update((list) => [...list, { id, message }]);
    setTimeout(() => this.close(id), DURATION_MS);
  }

  close(id: number): void {
    this._visible.update((list) => list.filter((n) => n.id !== id));
  }
}
