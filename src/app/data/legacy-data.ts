/** The Spanish field names used by the first versions of the app. */
const FIELDS: Record<string, string> = {
  activo: 'active',
  alcance: 'scope',
  antes: 'before',
  archivos: 'files',
  cambios: 'changes',
  campo: 'field',
  cancelada: 'canceledAt',
  cantidad: 'quantity',
  categoria: 'category',
  cliente: 'customer',
  compraMinima: 'minPurchase',
  correo: 'email',
  costo: 'cost',
  creado: 'createdAt',
  descripcion: 'description',
  descuento: 'discount',
  desde: 'from',
  despues: 'after',
  detalle: 'detail',
  direccion: 'address',
  existencia: 'stock',
  existenciaMinima: 'minStock',
  fecha: 'date',
  formaPago: 'paymentMethod',
  hasta: 'to',
  icono: 'icon',
  importe: 'amount',
  lineas: 'lines',
  modificado: 'updatedAt',
  nombre: 'name',
  pagos: 'payments',
  precio: 'price',
  productoId: 'productId',
  productos: 'products',
  recibido: 'received',
  telefono: 'phone',
  tipo: 'type',
  valor: 'value',
  venta: 'sale',
};

const PRODUCT_FIELD_VALUES = [
  'nombre',
  'categoria',
  'descripcion',
  'costo',
  'precio',
  'existencia',
  'existenciaMinima',
];

/** The Spanish values used by some of those fields. */
const VALUES: Record<string, Record<string, string>> = {
  alcance: { venta: 'sale', categoria: 'category', productos: 'products' },
  campo: {
    ...Object.fromEntries(PRODUCT_FIELD_VALUES.map((field) => [field, FIELDS[field]])),
    imagenes: 'images',
  },
  formaPago: {
    efectivo: 'cash',
    tarjeta: 'card',
    transferencia: 'transfer',
    pendiente: 'pending',
  },
  icono: {
    etiqueta: 'tag',
    ropa: 'clothing',
    hogar: 'home',
    electronica: 'electronics',
    papeleria: 'stationery',
    accesorios: 'accessories',
    alimentos: 'food',
    bebidas: 'drinks',
    belleza: 'beauty',
    salud: 'health',
    deportes: 'sports',
    regalos: 'gifts',
    herramientas: 'tools',
    vehiculos: 'vehicles',
  },
  /** Discount and history entry types. */
  tipo: {
    porcentaje: 'percentage',
    monto: 'amount',
    costo: 'cost',
    agregar: 'add',
    modificar: 'update',
    existencias: 'stock',
    eliminar: 'remove',
    imagen: 'image',
    imagenQuitada: 'imageRemoved',
    venta: 'sale',
    cancelacion: 'cancellation',
    pago: 'payment',
    pagoQuitado: 'paymentRemoved',
    descuentoAgregado: 'discountAdded',
    descuentoModificado: 'discountUpdated',
    descuentoActivado: 'discountEnabled',
    descuentoDesactivado: 'discountDisabled',
    descuentoEliminado: 'discountRemoved',
    clienteAgregado: 'customerAdded',
    clienteModificado: 'customerUpdated',
    clienteEliminado: 'customerRemoved',
    categoria: 'category',
  },
};

/** Converts data saved by the first versions of the app to the current names. */
export function fromLegacy(data: unknown): unknown {
  if (Array.isArray(data)) return data.map(fromLegacy);
  if (typeof data !== 'object' || data === null) return data;
  return Object.fromEntries(
    Object.entries(data).map(([field, value]) => [
      rename(FIELDS, field),
      typeof value === 'string' ? rename(VALUES[field] ?? {}, value) : fromLegacy(value),
    ]),
  );
}

function rename(names: Record<string, string>, name: string): string {
  return Object.hasOwn(names, name) ? names[name] : name;
}
