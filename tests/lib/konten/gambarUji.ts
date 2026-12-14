export function png(w: number, h: number, ekstra = 0): Buffer {
  const b = Buffer.alloc(24 + ekstra);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write("IHDR", 12, "ascii");
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
}
export const respons = (data: Buffer | string, init: ResponseInit = {}): Response =>
  new Response(new Uint8Array(typeof data === "string" ? Buffer.from(data) : data), { status: 200, ...init });
/** JPEG minimal: SOI lalu SOF0 berisi tinggi dan lebar (cukup untuk ukuranGambar). */
export function jpeg(w: number, h: number, ekstra = 0): Buffer {
  const b = Buffer.alloc(11 + ekstra);
  Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08]).copy(b, 0);
  b.writeUInt16BE(h, 7);
  b.writeUInt16BE(w, 9);
  return b;
}
