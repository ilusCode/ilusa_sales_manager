import { Injectable } from '@angular/core';
import type { Changes, AppData } from './data';

const TIMEOUT_MS = 15_000;
const LONG_TIMEOUT_MS = 120_000;

/** The database could not be used. */
export class ConnectionError extends Error {}

/** Someone else saved changes since the data was last read. */
export class Conflict extends Error {}

/** A copy of everything stored, made by the service. */
export interface Backup {
  id: string;
  date: string;
  products: number;
  sales: number;
  customers: number;
}

export interface BackupList {
  /** From newest to oldest. */
  backups: Backup[];
  folder: string;
  /** Whether the last attempt to make one failed. */
  failed: boolean;
}

/** Communication with the service in the `server` folder, which saves to MongoDB. */
@Injectable({ providedIn: 'root' })
export class Api {
  async read(): Promise<{ revision: number; data: AppData }> {
    return (await send('/api/data')).json();
  }

  /** Saves all the changes or none, and returns the new revision. */
  async save(revision: number, changes: Changes): Promise<number> {
    return (await post('/api/changes', { revision, changes })).revision;
  }

  async backups(): Promise<BackupList> {
    return (await send('/api/backups')).json();
  }

  /** Returns whether it was needed: nothing is done if there were no changes since the last one. */
  async createBackup(): Promise<boolean> {
    return (await post('/api/backups', {}, LONG_TIMEOUT_MS)).created;
  }

  /** Leaves everything as it was in that backup; `listen` will report it. */
  async restoreBackup(id: string): Promise<void> {
    await post('/api/restore', { id }, LONG_TIMEOUT_MS);
  }

  /** Saves an image and returns its id. */
  async upload(image: Blob): Promise<string> {
    const response = await send('/api/files', {
      method: 'POST',
      headers: { 'Content-Type': image.type || 'image/jpeg' },
      body: image,
    });
    return (await response.json()).id;
  }

  /** Reports the current revision on connect and every time the data changes. */
  listen(onChange: (revision: number) => void): void {
    const notices = new EventSource('/api/events');
    notices.onmessage = (event) => onChange(Number(event.data));
  }
}

export function fileUrl(id: string): string {
  return `/api/files/${id}`;
}

async function post(url: string, content: unknown, timeout?: number) {
  const options = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(content),
  };
  return (await send(url, options, timeout)).json();
}

async function send(url: string, options?: RequestInit, timeout = TIMEOUT_MS): Promise<Response> {
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(timeout),
  }).catch(() => {
    throw new ConnectionError();
  });
  if (response.status === 409) throw new Conflict();
  if (!response.ok) throw new ConnectionError();
  return response;
}
