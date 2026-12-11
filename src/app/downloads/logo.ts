import { PdfImage } from './pdf';

/** The logo for the receipts, over white. */
export const LOGO = { src: 'receipt-logo.jpg', width: 640, height: 261 } as const;

let loaded: PdfImage | undefined;

/** For the PDF; `undefined` if it could not be loaded. */
export async function loadLogo(): Promise<PdfImage | undefined> {
  if (loaded) return loaded;
  try {
    const response = await fetch(LOGO.src);
    // If it were missing, the server would answer with the app's page.
    if (!response.ok || response.headers.get('Content-Type') !== 'image/jpeg') return undefined;
    loaded = { ...LOGO, jpeg: new Uint8Array(await response.arrayBuffer()) };
  } catch {
    // Without a connection, it goes without it.
  }
  return loaded;
}
