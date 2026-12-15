/**
 * A random UUID. `crypto.randomUUID` only exists over HTTPS or on `localhost`, so over plain HTTP, as
 * when opening the app by this computer's address, it is made here.
 */
export function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // Version 4: random.
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // The usual variant.
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}
