import { describe, expect, it, vi } from "vitest";
import { alamatUnduhFotoWeb, namaFotoWeb, sahFotoWeb, unduhFotoWeb } from "../../../src/lib/program/fotoWeb";
import { fotoDariHtml } from "../../../src/lib/program/halaman";

const A = "https://amalsholeh-s3.imgix.net/content/II4L6D6U.jpg";
const B = "https://amalsholeh-s3.imgix.net/content/waOYa1MR.png";

describe("fotoDariHtml", () => {
  it("mengambil foto konten dari HTML dan JSON ber-escape, cerita dulu, tanpa duplikat, sampul/avatar/host lain", () => {
    const cerita = `<img src="${B}?ar=16:9&w=720"> {content:"\\u003Cimg src=\\"${A}?w=720\\"\\u003E"}`;
    const utama = `<img src="${A}?ar=16:9"><img src="https://reimg.kresek.site/s3/amalsholehfiles/files/cover/X.jpg">
      <img src="https://reimg.kresek.site/s3/amalsholehfiles/files/avatar/Y.jpg">
      <img src="https://act-sites.s3-ap-southeast-1.amazonaws.com/x/large/z.jpg">`;
    expect(fotoDariHtml(cerita, utama)).toEqual([B, A]);
    expect(fotoDariHtml(null, utama)).toEqual([A]);
  });
  it("maksimal 20", () => {
    const html = Array.from({ length: 25 }, (_, i) => `https://amalsholeh-s3.imgix.net/content/f${i}.jpg`).join(" ");
    expect(fotoDariHtml(html)).toHaveLength(20);
  });
});

describe("fotoWeb", () => {
  it("sahFotoWeb hanya CDN konten amalsholeh", () => {
    expect(sahFotoWeb(A)).toBe(true);
    expect(sahFotoWeb(`${A}?w=1`)).toBe(false);
    expect(sahFotoWeb("https://amalsholeh-s3.imgix.net/content/../x.jpg")).toBe(false);
    expect(sahFotoWeb("https://evil.example/content/x.jpg")).toBe(false);
    expect(sahFotoWeb("http://amalsholeh-s3.imgix.net/content/x.jpg")).toBe(false);
  });
  it("nama dan alamat unduh", () => {
    expect(namaFotoWeb(A)).toBe("web-II4L6D6U.jpg");
    expect(alamatUnduhFotoWeb(A)).toBe(`${A}?w=1600&q=85&fm=jpg`);
  });
  it("unduh: alamat tak sah ditolak tanpa fetch; HTTP gagal jadi galat; berhasil mengembalikan byte", async () => {
    const f = vi.fn(async () => new Response(new Uint8Array([0xff, 0xd8, 0xff, 1]), { status: 200 }));
    await expect(unduhFotoWeb("https://evil.example/x.jpg", f as unknown as typeof fetch)).rejects.toThrow("tidak diizinkan");
    expect(f).not.toHaveBeenCalled();
    expect(Array.from(await unduhFotoWeb(A, f as unknown as typeof fetch))).toEqual([0xff, 0xd8, 0xff, 1]);
    expect(String((f.mock.calls[0] as unknown[])[0])).toBe(`${A}?w=1600&q=85&fm=jpg`);
    const g = vi.fn(async () => new Response("x", { status: 404 }));
    await expect(unduhFotoWeb(A, g as unknown as typeof fetch)).rejects.toThrow("HTTP 404");
  });
});
