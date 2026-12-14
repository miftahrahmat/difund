import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { adalahWav, bacaMp4 } from "../../../src/lib/konten/media";

const baca = (n: string) => readFileSync(join(__dirname, "../../fixtures/video", n));

describe("bacaMp4", () => {
  it.each([
    ["uji-1080x1920-12s.mp4", 1080, 1920, 12],
    ["uji-1080x1920-12s-moovakhir.mp4", 1080, 1920, 12],
    ["uji-1080x1350-12s.mp4", 1080, 1350, 12],
    ["uji-1080x1920-5s.mp4", 1080, 1920, 5],
  ])("%s", (nama, lebar, tinggi, durasi) => {
    const r = bacaMp4(baca(nama));
    expect(r).not.toBeNull();
    expect(r!.lebar).toBe(lebar);
    expect(r!.tinggi).toBe(tinggi);
    expect(Math.abs(r!.durasi - durasi)).toBeLessThan(0.1);
  });

  it("moov di akhir dibaca sama dengan faststart", () => {
    expect(bacaMp4(baca("uji-1080x1920-12s-moovakhir.mp4"))).toEqual(
      bacaMp4(baca("uji-1080x1920-12s.mp4")),
    );
  });

  it("menolak PNG dan buffer kosong", () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
    expect(bacaMp4(png)).toBeNull();
    expect(bacaMp4(Buffer.alloc(0))).toBeNull();
  });

  it("null tanpa melempar untuk moov yang terpotong", () => {
    const b = baca("uji-1080x1920-12s.mp4");
    const awalMoov = b.indexOf("moov") - 4;
    for (const potong of [awalMoov + 12, awalMoov + 60, awalMoov + 200]) {
      expect(bacaMp4(b.subarray(0, potong))).toBeNull();
    }
  });

  it("moov yang terpotong di akhir berkas juga null", () => {
    const b = baca("uji-1080x1920-12s-moovakhir.mp4");
    expect(bacaMp4(b.subarray(0, b.length - 20))).toBeNull();
  });

  it("mvhd versi 1 dan kotak 64-bit", () => {
    const kotak = (t: string, isi: Buffer) => {
      const h = Buffer.alloc(8);
      h.writeUInt32BE(8 + isi.length, 0);
      h.write(t, 4, "ascii");
      return Buffer.concat([h, isi]);
    };
    const mvhd = Buffer.alloc(112);
    mvhd[0] = 1;
    mvhd.writeUInt32BE(1000, 20); // timescale
    mvhd.writeBigUInt64BE(BigInt(30000), 24); // durasi 30 detik
    const tkhd = Buffer.alloc(84);
    tkhd.writeUInt32BE(1080 * 65536, 76);
    tkhd.writeUInt32BE(1920 * 65536, 80);
    const hdlr = Buffer.alloc(24);
    hdlr.write("vide", 8, "ascii");
    const trak = kotak("trak", Buffer.concat([kotak("tkhd", tkhd), kotak("mdia", kotak("hdlr", hdlr))]));
    const moov = kotak("moov", Buffer.concat([kotak("mvhd", mvhd), trak]));
    // bungkus moov sebagai kotak 64-bit (size == 1)
    const h64 = Buffer.alloc(16);
    h64.writeUInt32BE(1, 0);
    h64.write("moov", 4, "ascii");
    h64.writeBigUInt64BE(BigInt(moov.length + 8), 8);
    const ftyp = kotak("ftyp", Buffer.from("isom\0\0\0\0isom"));
    const r = bacaMp4(Buffer.concat([ftyp, h64, moov.subarray(8)]));
    expect(r).toEqual({ lebar: 1080, tinggi: 1920, durasi: 30 });
  });
});

describe("adalahWav", () => {
  it("WAV benar, MP4 salah", () => {
    expect(adalahWav(baca("uji-narasi.wav"))).toBe(true);
    expect(adalahWav(baca("uji-1080x1920-12s.mp4"))).toBe(false);
    expect(adalahWav(Buffer.alloc(0))).toBe(false);
  });
});
