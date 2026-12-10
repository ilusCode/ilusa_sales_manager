export interface DatosCliente {
  nombre: string;
  /** Solo los 10 dígitos, o vacío. */
  telefono: string;
  correo: string;
  direccion: string;
}

export interface Cliente extends DatosCliente {
  id: string;
  creado: string;
  modificado: string;
}

export const CAMPOS_CLIENTE: Record<keyof DatosCliente, string> = {
  nombre: 'Nombre',
  telefono: 'Teléfono',
  correo: 'Correo',
  direccion: 'Dirección',
};

/** Los 10 dígitos de un teléfono de México, como sea que se escriba, o `undefined` si no es uno. */
export function leerTelefono(texto: string): string | undefined {
  const limpio = texto.replace(/[\s().-]/g, '');
  return /^(?:\+?52)?(\d{10})$/.exec(limpio)?.[1];
}

/** `5512345678` → `55 1234 5678`; las demás ciudades tienen clave de tres dígitos. */
export function textoTelefono(telefono: string): string {
  return /^(55|56|33|81)/.test(telefono)
    ? telefono.replace(/^(\d{2})(\d{4})(\d{4})$/, '$1 $2 $3')
    : telefono.replace(/^(\d{3})(\d{3})(\d{4})$/, '$1 $2 $3');
}

export function esCorreo(texto: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto);
}
