/** Inicia en el navegador la descarga de un archivo con ese contenido. */
export function descargar(nombre: string, contenido: BlobPart, tipo: string): void {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  // Se libera después, para no interrumpir la descarga.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
