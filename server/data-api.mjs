/**
 * The store's data can be read and saved by a separate service, the data API (ilusia-data-api, in
 * Python), which reads and writes the same collections in the same way. When `DATA_API_URL` says
 * where it is, this service forwards `GET /api/data` and `POST /api/changes` to it, and asks it for
 * the revision it sends to the live notices; the app keeps calling the same routes. This service
 * still checks every request's session and sends the live notices.
 */

/** Long enough for a save of 15 MB. */
const TIMEOUT_MS = 30_000;

/** The data API could not be reached, or did not answer in time. */
export class DataApiUnavailable extends Error {}

export function createDataApi(base, request = fetch) {
  return {
    /**
     * Passes a request on, with its method, path, body and the session cookie. Returns the status
     * and the answer as it came, a JSON text, without reading it: the data can be large.
     */
    async forward({ method, path, body, cookie }) {
      const headers = {};
      if (cookie) headers.Cookie = cookie;
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      try {
        const response = await request(new URL(path, base), {
          method,
          headers,
          body,
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        return { status: response.status, text: await response.text() };
      } catch (error) {
        throw new DataApiUnavailable(error.cause?.message ?? error.message);
      }
    },
  };
}
