import { IconName } from '../icon';
import { normalize } from '../text';

export interface Category {
  name: string;
  icon: IconName;
}

/** Icons to choose from, with the words that suggest them (without accents). */
export const CATEGORY_ICONS: { icon: IconName; name: string; keywords?: RegExp }[] = [
  { icon: 'tag', name: 'General' },
  { icon: 'clothing', name: 'Ropa', keywords: /\b(ropa|vesti|playera|camis|pantal|moda)/ },
  { icon: 'home', name: 'Hogar', keywords: /\b(hogar|casa|mueble|cocina|jardin)/ },
  {
    icon: 'electronics',
    name: 'Electrónica',
    keywords: /\b(electr|comput|celular|tecnolog)/,
  },
  { icon: 'stationery', name: 'Papelería', keywords: /\b(papel|libro|oficina|escol)/ },
  { icon: 'accessories', name: 'Accesorios', keywords: /\b(accesor|bolsa|mochila|joyer)/ },
  { icon: 'food', name: 'Alimentos', keywords: /\b(aliment|comida|abarrot|fruta)/ },
  { icon: 'drinks', name: 'Bebidas', keywords: /\b(bebida|cafe|refresco)/ },
  { icon: 'beauty', name: 'Belleza', keywords: /\b(bellez|cosmet|perfum|limpieza)/ },
  { icon: 'health', name: 'Salud', keywords: /\b(salud|farmac|medic)/ },
  { icon: 'sports', name: 'Deportes', keywords: /\b(deport|gimnas|fitness)/ },
  { icon: 'gifts', name: 'Regalos', keywords: /\b(regalo|juguet|fiesta)/ },
  { icon: 'tools', name: 'Herramientas', keywords: /\b(herram|ferret|construc)/ },
  { icon: 'vehicles', name: 'Vehículos', keywords: /\b(autos?\b|vehic|carro|moto|refacc)/ },
];

/** Icon for a category name; falls back to the tag if nothing matches. */
export function suggestIcon(name: string): IconName {
  const text = normalize(name);
  return CATEGORY_ICONS.find((i) => i.keywords?.test(text))?.icon ?? 'tag';
}
