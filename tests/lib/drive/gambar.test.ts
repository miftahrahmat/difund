import { describe, expect, it } from "vitest";
import { jenisGambar, ukuranGambar } from "../../../src/lib/drive/gambar";

function png(w: number, h: number): Buffer {
  const b = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write("IHDR", 12, "ascii");
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
}
function jpeg(w: number, h: number): Buffer {
  const soi = Buffer.from([0xff, 0xd8]);
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
  const sof = Buffer.alloc(19);
  sof.set([0xff, 0xc0, 0x00, 0x11, 8], 0);
  sof.writeUInt16BE(h, 5);
  sof.writeUInt16BE(w, 7);
  sof[9] = 3;
  return Buffer.concat([soi, app0, sof]);
}

describe("jenisGambar", () => {
  it("mengenali PNG, JPEG, WebP", () => {
    expect(jenisGambar(png(1, 1))).toBe("image/png");
    expect(jenisGambar(jpeg(1, 1))).toBe("image/jpeg");
    const webp = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBPVP8 ")]);
    expect(jenisGambar(webp)).toBe("image/webp");
  });
  it("null untuk bukan gambar", () => {
    expect(jenisGambar(Buffer.from("<!DOCTYPE html>"))).toBeNull();
  });
});

describe("ukuranGambar", () => {
  it("membaca PNG dan JPEG", () => {
    expect(ukuranGambar(png(1080, 1080))).toEqual({ lebar: 1080, tinggi: 1080 });
    expect(ukuranGambar(jpeg(1080, 1920))).toEqual({ lebar: 1080, tinggi: 1920 });
  });
  it("null untuk buffer terpotong", () => {
    expect(ukuranGambar(png(1, 1).subarray(0, 20))).toBeNull();
    expect(ukuranGambar(jpeg(1, 1).subarray(0, 25))).toBeNull();
    expect(ukuranGambar(Buffer.alloc(0))).toBeNull();
  });
});
