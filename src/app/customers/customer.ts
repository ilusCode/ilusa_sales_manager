export interface CustomerData {
  name: string;
  /** Only the 10 digits, or empty. */
  phone: string;
  email: string;
  address: string;
}

export interface Customer extends CustomerData {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export const CUSTOMER_FIELDS: Record<keyof CustomerData, string> = {
  name: 'Nombre',
  phone: 'Teléfono',
  email: 'Correo',
  address: 'Dirección',
};

/**
 * The 10 digits of a Mexican phone number, however it is written, or `undefined` if it is not one.
 */
export function parsePhone(text: string): string | undefined {
  const cleaned = text.replace(/[\s().-]/g, '');
  return /^(?:\+?52)?(\d{10})$/.exec(cleaned)?.[1];
}

/** `5512345678` → `55 1234 5678`; the other cities have three-digit area codes. */
export function phoneText(phone: string): string {
  return /^(55|56|33|81)/.test(phone)
    ? phone.replace(/^(\d{2})(\d{4})(\d{4})$/, '$1 $2 $3')
    : phone.replace(/^(\d{3})(\d{3})(\d{4})$/, '$1 $2 $3');
}

export function isEmail(text: string): boolean {
  const domain = /^[^\s@]+@([^\s@]+)$/.exec(text)?.[1];
  // With a dot that is neither the first nor the last character.
  return !!domain?.slice(1, -1).includes('.');
}
