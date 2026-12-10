/** Uncompressed ZIP file; enough to build an `.xlsx`. */
export function createZip(files: Record<string, string>): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const localFiles: Uint8Array<ArrayBuffer>[] = [];
  const index: Uint8Array<ArrayBuffer>[] = [];
  let position = 0;

  for (const [path, text] of Object.entries(files)) {
    const name = encoder.encode(path);
    const data = encoder.encode(text);
    // Version, flags, method (0 = stored), time and date (1/1/1980), CRC, sizes and name.
    const common = [
      ...u16(20, 0, 0, 0, 0x21),
      ...u32(crc32(data), data.length, data.length),
      ...u16(name.length, 0),
    ];
    const localHeader = Uint8Array.from([...u32(0x04034b50), ...common, ...name]);
    index.push(
      Uint8Array.from([
        ...u32(0x02014b50),
        ...u16(20),
        ...common,
        ...u16(0, 0, 0),
        ...u32(0, position),
        ...name,
      ]),
    );
    localFiles.push(localHeader, data);
    position += localHeader.length + data.length;
  }

  const quantity = index.length;
  const indexSize = index.reduce((total, e) => total + e.length, 0);
  const final = Uint8Array.from([
    ...u32(0x06054b50),
    ...u16(0, 0, quantity, quantity),
    ...u32(indexSize, position),
    ...u16(0),
  ]);
  return concat([...localFiles, ...index, final]);
}

function concat(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const result = new Uint8Array(parts.reduce((total, p) => total + p.length, 0));
  let position = 0;
  for (const part of parts) {
    result.set(part, position);
    position += part.length;
  }
  return result;
}

function u16(...values: number[]): number[] {
  return values.flatMap((v) => [v & 0xff, (v >>> 8) & 0xff]);
}

function u32(...values: number[]): number[] {
  return values.flatMap((v) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, v >>> 24]);
}

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
