/**
 * The backups can be made by a separate service, the backups API (ilusia-backups-api, in Python),
 * which writes the same files in the same folder. When `BACKUPS_API_URL` says where it is, this
 * service forwards `/api/backups` and `/api/restore` to it and makes no backups of its own; the app
 * keeps calling the same routes.
 */

/** A little less than the app waits, so the app hears why. */
const TIMEOUT_MS = 110_000;

/** The backups API could not be reached, or did not answer in time. */
export class BackupsApiUnavailable extends Error {}

export function createBackupsApi(base, request = fetch) {
  async function call(path, body) {
    const options = body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {};
    let response;
    try {
      response = await request(new URL(path, base), {
        ...options,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      throw new BackupsApiUnavailable(error.cause?.message ?? error.message);
    }
    try {
      return { status: response.status, body: await response.json() };
    } catch {
      return {
        status: response.status,
        body: { error: `The backups API answered ${response.status}.` },
      };
    }
  }

  return {
    /** The status and `{ folder, failed, backups }`, or `{ error }`. */
    list: () => call('/api/backups'),
    /** The status and `{ created }`, or `{ error }`. */
    create: () => call('/api/backups', {}),
    /** The status and `{ revision }`, or `{ error }`. */
    restore: (id) => call('/api/restore', { id }),
  };
}
