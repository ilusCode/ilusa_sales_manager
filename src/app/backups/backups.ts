import { DatePipe, formatNumber } from '@angular/common';
import { Component, computed, inject, LOCALE_ID, OnInit, signal, viewChild } from '@angular/core';
import { EmptyState } from '../ui/empty-state';
import { Dialog } from '../ui/dialog';
import { IconButton } from '../ui/icon-button';
import { Api, Backup, BackupList } from '../data/api';
import { Submission } from '../data/submission';
import { NotificationsService } from '../notifications/notifications.service';
import { Pagination } from '../pagination/pagination';
import { Paginator } from '../pagination/paginator';
import { Can } from '../users/access';

@Component({
  selector: 'app-backups',
  imports: [Can, EmptyState, Dialog, IconButton, DatePipe, Pagination],
  templateUrl: './backups.html',
  styleUrl: './backups.scss',
})
export class BackupsPage implements OnInit {
  private readonly api = inject(Api);
  private readonly notifications = inject(NotificationsService);
  private readonly locale = inject(LOCALE_ID);
  private readonly dialog = viewChild.required<Dialog>('dialog');

  /** `undefined` until it is read. */
  protected readonly list = signal<BackupList | undefined>(undefined);
  protected readonly paginator = new Paginator(
    computed(() => this.list()?.backups ?? []),
    () => null,
  );
  protected readonly reading = new Submission();
  protected readonly creating = new Submission();
  protected readonly restoring = new Submission();
  protected readonly toRestore = signal<Backup | undefined>(undefined);
  protected readonly isAdmin = computed(() => this.api.user()?.role === 'admin');

  ngOnInit(): void {
    void this.read();
  }

  protected read(): Promise<boolean> {
    return this.reading.run(
      async () => this.list.set(await this.api.backups()),
      'leer los respaldos',
    );
  }

  protected async create(): Promise<void> {
    let created = false;
    const action = async () => (created = await this.api.createBackup());
    if (await this.creating.run(action, 'hacer el respaldo')) {
      this.notifications.show(
        created ? 'Se hizo un respaldo.' : 'No hay cambios desde el último respaldo.',
      );
    }
    await this.read();
  }

  protected confirm(backup: Backup): void {
    this.toRestore.set(backup);
    this.restoring.error.set('');
    this.dialog().open();
  }

  protected close(): void {
    this.dialog().close();
  }

  protected async restore(): Promise<void> {
    const backup = this.toRestore();
    if (!backup) return;
    const action = () => this.api.restoreBackup(backup.id);
    if (!(await this.restoring.run(action, 'restaurar'))) return;
    this.close();
    this.notifications.show('Se restauró el respaldo.');
    await this.read();
  }

  /** iCloud's real path is not the one the user knows. */
  protected folderName(folder: string): string {
    const [, inCloud] = folder.split('/com~apple~CloudDocs/');
    return inCloud ? `iCloud Drive/${inCloud}` : folder;
  }

  protected content({ products, sales, customers }: Backup): string {
    const count = (n: number, one: string, many: string) =>
      `${formatNumber(n, this.locale)} ${n === 1 ? one : many}`;
    return [
      count(products, 'producto', 'productos'),
      count(sales, 'venta', 'ventas'),
      count(customers, 'cliente', 'clientes'),
    ].join(', ');
  }
}
