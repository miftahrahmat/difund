import { describe, expect, it, vi } from "vitest";
import { bacaBerkas, KontenDitolak, unduhEkspor } from "../../../src/lib/konten/unduh";
import { png, respons } from "./gambarUji";

const URL_OK = "https://export-download.canva.com/abc/x.png?X-Amz-Signature=zz";
const PESAN_HOST = "Hanya tautan ekspor Canva (export-download.canva.com) yang diterima";

describe("unduhEkspor", () => {
  it.each([
    "https://example.com/x.png",
    "http://export-download.canva.com/x.png",
    "https://export-download.canva.com.evil.com/x.png",
    "https://export-download.canva.com:8443/x.png",
    "https://u:p@export-download.canva.com/x.png",
    "bukan url",
  ])("menolak %s tanpa fetch", async (u) => {
    const f = vi.fn();
    await expect(unduhEkspor(u, "1080x1080", f as never)).rejects.toThrow(PESAN_HOST);
    expect(f).not.toHaveBeenCalled();
  });

  it("memakai redirect manual", async () => {
    const f = vi.fn().mockResolvedValue(respons(png(1080, 1080)));
    await unduhEkspor(URL_OK, "1080x1080", f);
    expect(f.mock.calls[0][1]).toMatchObject({ redirect: "manual" });
  });

  it.each([302, 403])("status %i ditolak", async (s) => {
    const f = vi.fn().mockResolvedValue(new Response("", { status: s }));
    await expect(unduhEkspor(URL_OK, "1080x1080", f)).rejects.toThrow(
      `Tautan ekspor Canva tidak bisa diunduh (${s}). Ekspor ulang desainnya lalu kirim tautan baru.`,
    );
  });

  it("content-length 9 MB ditolak", async () => {
    const f = vi.fn().mockResolvedValue(respons(png(1080, 1080), { headers: { "content-length": String(9 * 1024 * 1024) } }));
    await expect(unduhEkspor(URL_OK, "1080x1080", f)).rejects.toThrow("Gambar lebih dari 8 MB");
  });

  it("aliran melewati 8 MB ditolak walau tanpa content-length", async () => {
    const f = vi.fn().mockResolvedValue(respons(png(1080, 1080, 9 * 1024 * 1024)));
    await expect(unduhEkspor(URL_OK, "1080x1080", f)).rejects.toThrow("Gambar lebih dari 8 MB");
  });

  it("aliran chunked melewati 8 MB dibatalkan", async () => {
    const cancel = vi.fn();
    const chunk = new Uint8Array(1024 * 1024);
    const body = new ReadableStream<Uint8Array>({
      pull(c) {
        c.enqueue(chunk);
      },
      cancel,
    });
    const f = vi.fn().mockResolvedValue(new Response(body, { status: 200 }));
    await expect(unduhEkspor(URL_OK, "1080x1080", f)).rejects.toThrow("Gambar lebih dari 8 MB");
    expect(cancel).toHaveBeenCalled();
  });

  it("HTML ditolak", async () => {
    const f = vi.fn().mockResolvedValue(respons("<html>hai</html>"));
    await expect(unduhEkspor(URL_OK, "1080x1080", f)).rejects.toThrow("Berkas dari Canva bukan PNG atau JPEG");
  });

  it("ukuran tidak sesuai ditolak", async () => {
    const f = vi.fn().mockResolvedValue(respons(png(1080, 1350)));
    const p = unduhEkspor(URL_OK, "1080x1080", f);
    await expect(p).rejects.toThrow("Ukuran gambar 1080×1350 tidak sesuai 1080x1080");
    await expect(p).rejects.toBeInstanceOf(KontenDitolak);
  });

  it("PNG sah", async () => {
    const f = vi.fn().mockResolvedValue(respons(png(1080, 1080)));
    expect(await unduhEkspor(URL_OK, "1080x1080", f)).toMatchObject({ ext: "png", mimeType: "image/png" });
  });
});

describe("bacaBerkas", () => {
  const b64 = (b: Buffer) => b.toString("base64");
  it("PNG sah", () => {
    const r = bacaBerkas(b64(png(1080, 1920)), "1080x1920");
    expect(r).toMatchObject({ ext: "png", mimeType: "image/png" });
    expect(r.data.length).toBe(24);
  });
  it("ukuran tidak sesuai ditolak", () => {
    expect(() => bacaBerkas(b64(png(1080, 1080)), "1080x1920")).toThrow("Ukuran gambar 1080×1080 tidak sesuai 1080x1920");
  });
  it("bukan gambar ditolak", () => {
    expect(() => bacaBerkas(b64(Buffer.from("<html>")), "1080x1080")).toThrow("Berkas bukan PNG atau JPEG");
  });
  it("lebih dari 8 MB ditolak", () => {
    expect(() => bacaBerkas(b64(png(1080, 1080, 8 * 1024 * 1024)), "1080x1080")).toThrow(KontenDitolak);
  });
});
