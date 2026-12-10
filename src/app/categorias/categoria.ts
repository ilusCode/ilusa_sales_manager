import { NombreIcono } from '../icono';
import { normalizar } from '../texto';

export interface Categoria {
  nombre: string;
  icono: NombreIcono;
}

/** Iconos que se pueden elegir, con las palabras que los sugieren (sin acentos). */
export const ICONOS_CATEGORIA: { icono: NombreIcono; nombre: string; palabras?: RegExp }[] = [
  { icono: 'etiqueta', nombre: 'General' },
  { icono: 'ropa', nombre: 'Ropa', palabras: /\b(ropa|vesti|playera|camis|pantal|moda)/ },
  { icono: 'hogar', nombre: 'Hogar', palabras: /\b(hogar|casa|mueble|cocina|jardin)/ },
  {
    icono: 'electronica',
    nombre: 'Electrónica',
    palabras: /\b(electr|comput|celular|tecnolog)/,
  },
  { icono: 'papeleria', nombre: 'Papelería', palabras: /\b(papel|libro|oficina|escol)/ },
  { icono: 'accesorios', nombre: 'Accesorios', palabras: /\b(accesor|bolsa|mochila|joyer)/ },
  { icono: 'alimentos', nombre: 'Alimentos', palabras: /\b(aliment|comida|abarrot|fruta)/ },
  { icono: 'bebidas', nombre: 'Bebidas', palabras: /\b(bebida|cafe|refresco)/ },
  { icono: 'belleza', nombre: 'Belleza', palabras: /\b(bellez|cosmet|perfum|limpieza)/ },
  { icono: 'salud', nombre: 'Salud', palabras: /\b(salud|farmac|medic)/ },
  { icono: 'deportes', nombre: 'Deportes', palabras: /\b(deport|gimnas|fitness)/ },
  { icono: 'regalos', nombre: 'Regalos', palabras: /\b(regalo|juguet|fiesta)/ },
  { icono: 'herramientas', nombre: 'Herramientas', palabras: /\b(herram|ferret|construc)/ },
  { icono: 'vehiculos', nombre: 'Vehículos', palabras: /\b(autos?\b|vehic|carro|moto|refacc)/ },
];

/** Icono según el nombre de la categoría; si no reconoce ninguno, usa la etiqueta. */
export function sugerirIcono(nombre: string): NombreIcono {
  const texto = normalizar(nombre);
  return ICONOS_CATEGORIA.find((i) => i.palabras?.test(texto))?.icono ?? 'etiqueta';
}
