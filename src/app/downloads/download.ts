/** Starts a browser download of a file with that content. */
export function download(name: string, content: BlobPart, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  // Released later, so the download is not interrupted.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
