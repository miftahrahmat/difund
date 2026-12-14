// Pembaca MP4 dan WAV tanpa ffmpeg: server hanya memeriksa kepala berkas di memori.

type Kotak = { jenis: string; isi: number; akhir: number };

// Membaca kotak di posisi `pos` dalam rentang [pos, batas). `null` bila kotak tidak utuh
// (header terpotong, ukuran tidak masuk akal, atau melewati batas).
function bacaKotak(buf: Buffer, pos: number, batas: number): Kotak | null {
  if (pos + 8 > batas) return null;
  let ukuran = buf.readUInt32BE(pos);
  const jenis = buf.toString("latin1", pos + 4, pos + 8);
  let kepala = 8;
  if (ukuran === 1) {
    if (pos + 16 > batas) return null;
    const besar = buf.readBigUInt64BE(pos + 8);
    if (besar > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    ukuran = Number(besar);
    kepala = 16;
  } else if (ukuran === 0) {
    ukuran = batas - pos; // sampai akhir berkas
  }
  if (ukuran < kepala || pos + ukuran > batas) return null;
  return { jenis, isi: pos + kepala, akhir: pos + ukuran };
}

function anak(buf: Buffer, awal: number, akhir: number): Kotak[] | null {
  const hasil: Kotak[] = [];
  let pos = awal;
  while (pos < akhir) {
    const k = bacaKotak(buf, pos, akhir);
    if (!k) return null;
    hasil.push(k);
    pos = k.akhir;
  }
  return hasil;
}

function bacaMvhd(buf: Buffer, k: Kotak): number | null {
  if (k.akhir - k.isi < 20) return null;
  const versi = buf[k.isi];
  let skala: number;
  let durasi: number;
  if (versi === 1) {
    if (k.akhir - k.isi < 32) return null;
    skala = buf.readUInt32BE(k.isi + 20);
    durasi = Number(buf.readBigUInt64BE(k.isi + 24));
  } else {
    skala = buf.readUInt32BE(k.isi + 12);
    durasi = buf.readUInt32BE(k.isi + 16);
  }
  return skala > 0 ? durasi / skala : null;
}

function bacaTkhd(buf: Buffer, k: Kotak): { lebar: number; tinggi: number } | null {
  const o = buf[k.isi] === 1 ? 88 : 76;
  if (k.akhir - k.isi < o + 8) return null;
  return {
    lebar: Math.round(buf.readUInt32BE(k.isi + o) / 65536),
    tinggi: Math.round(buf.readUInt32BE(k.isi + o + 4) / 65536),
  };
}

function trekVideo(buf: Buffer, trak: Kotak): { lebar: number; tinggi: number } | null {
  const sub = anak(buf, trak.isi, trak.akhir);
  const tkhd = sub?.find((k) => k.jenis === "tkhd");
  const mdia = sub?.find((k) => k.jenis === "mdia");
  if (!tkhd || !mdia) return null;
  const hdlr = anak(buf, mdia.isi, mdia.akhir)?.find((k) => k.jenis === "hdlr");
  if (!hdlr || hdlr.akhir - hdlr.isi < 12) return null;
  if (buf.toString("latin1", hdlr.isi + 8, hdlr.isi + 12) !== "vide") return null;
  return bacaTkhd(buf, tkhd);
}

export function bacaMp4(buf: Buffer): { lebar: number; tinggi: number; durasi: number } | null {
  // ftyp wajib di awal berkas.
  const pertama = bacaKotak(buf, 0, buf.length);
  if (!pertama || pertama.jenis !== "ftyp") return null;

  // Telusuri kotak tingkat atas; mdat dilewati lewat ukurannya. moov boleh di mana saja.
  let pos = pertama.akhir;
  let moov: Kotak | null = null;
  while (pos + 8 <= buf.length) {
    const ukuran32 = buf.readUInt32BE(pos);
    const jenis = buf.toString("latin1", pos + 4, pos + 8);
    const k = bacaKotak(buf, pos, buf.length);
    if (!k) {
      // mdat yang terpotong tidak mengganggu; moov yang terpotong berarti berkas rusak.
      if (jenis === "moov") return null;
      if (ukuran32 === 0 || ukuran32 === 1) return null;
      pos += ukuran32;
      continue;
    }
    if (k.jenis === "moov") {
      moov = k;
      break;
    }
    pos = k.akhir;
  }
  if (!moov) return null;

  const sub = anak(buf, moov.isi, moov.akhir);
  if (!sub) return null;
  const mvhd = sub.find((k) => k.jenis === "mvhd");
  const durasi = mvhd ? bacaMvhd(buf, mvhd) : null;
  if (durasi === null) return null;
  for (const trak of sub.filter((k) => k.jenis === "trak")) {
    const ukuran = trekVideo(buf, trak);
    if (ukuran) return { ...ukuran, durasi };
  }
  return null;
}

export function adalahWav(buf: Buffer): boolean {
  return (
    buf.length >= 12 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WAVE"
  );
}
