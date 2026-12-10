const LADO_MAXIMO = 800;

/** Reduce la foto y la convierte a JPEG. Falla si el navegador no puede leer el archivo. */
export async function prepararImagen(archivo: Blob): Promise<Blob> {
  const original = await createImageBitmap(archivo);
  const escala = Math.min(1, LADO_MAXIMO / Math.max(original.width, original.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.max(1, Math.round(original.width * escala));
  lienzo.height = Math.max(1, Math.round(original.height * escala));
  const dibujo = lienzo.getContext('2d')!;
  // JPEG no admite transparencia; sin esto el fondo quedaría negro.
  dibujo.fillStyle = '#fff';
  dibujo.fillRect(0, 0, lienzo.width, lienzo.height);
  dibujo.imageSmoothingQuality = 'high';
  dibujo.drawImage(original, 0, 0, lienzo.width, lienzo.height);
  original.close();
  return new Promise((resolver, rechazar) =>
    lienzo.toBlob(
      (imagen) =>
        imagen ? resolver(imagen) : rechazar(new Error('No se pudo convertir la imagen.')),
      'image/jpeg',
      0.85,
    ),
  );
}
