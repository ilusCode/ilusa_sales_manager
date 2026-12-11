const MAX_SIDE = 800;

/** Shrinks the photo and converts it to JPEG. Fails if the browser cannot read the file. */
export async function prepareImage(file: Blob): Promise<Blob> {
  const original = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(original.width, original.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(original.width * scale));
  canvas.height = Math.max(1, Math.round(original.height * scale));
  const drawing = canvas.getContext('2d')!;
  // JPEG does not support transparency; without this the background would be black.
  drawing.fillStyle = '#fff';
  drawing.fillRect(0, 0, canvas.width, canvas.height);
  drawing.imageSmoothingQuality = 'high';
  drawing.drawImage(original, 0, 0, canvas.width, canvas.height);
  original.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (image) => (image ? resolve(image) : reject(new Error('The image could not be converted.'))),
      'image/jpeg',
      0.85,
    ),
  );
}
