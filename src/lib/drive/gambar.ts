export type JenisGambar = "image/png" | "image/jpeg" | "image/webp";

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export function jenisGambar(buf: Buffer): JenisGambar | null {
  if (buf.length >= 8 && PNG_SIG.every((b, i) => buf[i] === b)) return "image/png";
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (
    buf.length >= 12 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  )
    return "image/webp";
  return null;
}

export function ukuranGambar(buf: Buffer): { lebar: number; tinggi: number } | null {
  const jenis = jenisGambar(buf);
  if (jenis === "image/png") {
    if (buf.length < 24 || buf.toString("ascii", 12, 16) !== "IHDR") return null;
    return { lebar: buf.readUInt32BE(16), tinggi: buf.readUInt32BE(20) };
  }
  if (jenis === "image/jpeg") {
    let i = 2;
    while (i + 4 <= buf.length) {
      if (buf[i] !== 0xff) return null;
      const m = buf[i + 1];
      if (m === 0xff) {
        i++;
        continue;
      }
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) {
        i += 2;
        continue;
      }
      const len = buf.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
        if (i + 9 > buf.length) return null;
        return { lebar: buf.readUInt16BE(i + 7), tinggi: buf.readUInt16BE(i + 5) };
      }
      i += 2 + len;
    }
  }
  return null;
}
