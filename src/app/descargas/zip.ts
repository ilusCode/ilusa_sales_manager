/** Archivo ZIP sin compresión; basta para armar un `.xlsx`. */
export function crearZip(archivos: Record<string, string>): Uint8Array<ArrayBuffer> {
  const codificador = new TextEncoder();
  const locales: Uint8Array<ArrayBuffer>[] = [];
  const indice: Uint8Array<ArrayBuffer>[] = [];
  let posicion = 0;

  for (const [ruta, texto] of Object.entries(archivos)) {
    const nombre = codificador.encode(ruta);
    const datos = codificador.encode(texto);
    // Versión, opciones, método (0 = sin comprimir), hora y fecha (1/1/1980), CRC, tamaños y nombre.
    const comun = [
      ...u16(20, 0, 0, 0, 0x21),
      ...u32(crc32(datos), datos.length, datos.length),
      ...u16(nombre.length, 0),
    ];
    const local = Uint8Array.from([...u32(0x04034b50), ...comun, ...nombre]);
    indice.push(
      Uint8Array.from([
        ...u32(0x02014b50),
        ...u16(20),
        ...comun,
        ...u16(0, 0, 0),
        ...u32(0, posicion),
        ...nombre,
      ]),
    );
    locales.push(local, datos);
    posicion += local.length + datos.length;
  }

  const cantidad = indice.length;
  const tamanoIndice = indice.reduce((total, e) => total + e.length, 0);
  const final = Uint8Array.from([
    ...u32(0x06054b50),
    ...u16(0, 0, cantidad, cantidad),
    ...u32(tamanoIndice, posicion),
    ...u16(0),
  ]);
  return unir([...locales, ...indice, final]);
}

function unir(partes: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const resultado = new Uint8Array(partes.reduce((total, p) => total + p.length, 0));
  let posicion = 0;
  for (const parte of partes) {
    resultado.set(parte, posicion);
    posicion += parte.length;
  }
  return resultado;
}

function u16(...valores: number[]): number[] {
  return valores.flatMap((v) => [v & 0xff, (v >>> 8) & 0xff]);
}

function u32(...valores: number[]): number[] {
  return valores.flatMap((v) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, v >>> 24]);
}

export function crc32(datos: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of datos) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
