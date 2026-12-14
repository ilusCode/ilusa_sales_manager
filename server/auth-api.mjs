/**
 * Signing in and the users can be handled by a separate service, the sign-in API (ilusia-auth-api,
 * in Python), which keeps the same `users` and `sessions` collections in the same format. When
 * `AUTH_API_URL` says where it is, this service forwards `/api/login`, `/api/logout`,
 * `/api/session`, `/api/password` and `/api/users` to it; the app keeps calling the same routes.
 * This service still checks the session of every other request, reading the same collection.
 */

const TIMEOUT_MS = 10_000;

/** The sign-in API could not be reached, or did not answer in time. */
export class AuthApiUnavailable extends Error {}

export function createAuthApi(base, request = fetch) {
  return {
    /**
     * Passes a request on: its method, path and body, the session cookie, which device sent it
     * (for the limits on wrong passwords) and whether the page uses HTTPS (for the cookie). Returns
     * the status, the body and the `Set-Cookie` and `Retry-After` headers.
     */
    async forward({ method, path, body, cookie, device, secure }) {
      const headers = {
        'X-Forwarded-For': device,
        'X-Forwarded-Proto': secure ? 'https' : 'http',
      };
      if (cookie) headers.Cookie = cookie;
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      let response;
      try {
        response = await request(new URL(path, base), {
          method,
          headers,
          body,
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      } catch (error) {
        throw new AuthApiUnavailable(error.cause?.message ?? error.message);
      }
      let answer;
      try {
        answer = await response.json();
      } catch {
        answer = { error: `The sign-in API answered ${response.status}.` };
      }
      return {
        status: response.status,
        body: answer,
        setCookie: response.headers.get('set-cookie') ?? undefined,
        retryAfter: response.headers.get('retry-after') ?? undefined,
      };
    },
  };
}
