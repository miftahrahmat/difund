import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetEnvCacheForTests } from "../../src/lib/env";
import { BerkasTidakDitemukan } from "../../src/lib/drive/gateway";
import { GoogleNotConnectedError } from "../../src/lib/google/client";
import { buatTautanVideo } from "../../src/lib/drive/tautan";
import { createFakeDriveGateway } from "../../src/lib/drive/fakeGateway";

const metaBerkas = vi.fn();
const aliranBerkas = vi.fn();
let gateway: unknown = null;
vi.mock("../../src/lib/drive/gateway", async (orig) => ({
  ...(await orig<typeof import("../../src/lib/drive/gateway")>()),
  createGoogleDriveGateway: async () => gateway ?? { metaBerkas, aliranBerkas },
}));

import { GET } from "../../src/app/api/berkas/video/[fileId]/route";

const MB = 1024 * 1024;
const ctx = (id: string) => ({ params: Promise.resolve({ fileId: id }) });
const strim = (b: Uint8Array) =>
  new ReadableStream<Uint8Array>({ start(c) { c.enqueue(b); c.close(); } });
const req = (range?: string) =>
  new Request(buatTautanVideo("abc"), range ? { headers: { range } } : undefined);

beforeEach(() => {
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.id", AUTH_SECRET: "s", AUTH_GOOGLE_ID: "i", AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64), CONFIG_SPREADSHEET_ID: "cfg", META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://mb", METABASE_API_KEY: "k", CRON_SECRET: "c",
  });
  delete process.env.DIFUND_URL;
  resetEnvCacheForTests();
  metaBerkas.mockReset();
  aliranBerkas.mockReset();
  gateway = null;
});

describe("GET /api/berkas/video/[fileId]", () => {
  it("tanda salah: 403 tanpa menyentuh Drive", async () => {
    const res = await GET(new Request("http://x/api/berkas/video/abc?exp=1&sig=00"), ctx("abc"));
    expect(res.status).toBe(403);
    expect(metaBerkas).not.toHaveBeenCalled();
  });
  it("tanda gambar tidak sah di rute video", async () => {
    const { buatTautanBerkas } = await import("../../src/lib/drive/tautan");
    const res = await GET(new Request(buatTautanBerkas("abc")), ctx("abc"));
    expect(res.status).toBe(403);
  });
  it("MP4 tanpa Range: 200 utuh", async () => {
    metaBerkas.mockResolvedValue({ nama: "v.mp4", mimeType: "video/mp4", ukuran: 1000 });
    aliranBerkas.mockResolvedValue(strim(new Uint8Array(1000)));
    const res = await GET(req(), ctx("abc"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-length")).toBe("1000");
    expect(res.headers.get("accept-ranges")).toBe("bytes");
    expect(res.headers.get("content-type")).toBe("video/mp4");
    expect(res.headers.get("cache-control")).toBe("private, max-age=300");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(aliranBerkas).toHaveBeenCalledWith("abc");
    expect((await res.arrayBuffer()).byteLength).toBe(1000);
  });
  it("Range bytes=0-99: 206 dengan 100 byte", async () => {
    metaBerkas.mockResolvedValue({ nama: "v.mp4", mimeType: "video/mp4", ukuran: 1000 });
    aliranBerkas.mockResolvedValue(strim(new Uint8Array(100)));
    const res = await GET(req("bytes=0-99"), ctx("abc"));
    expect(res.status).toBe(206);
    expect(res.headers.get("content-range")).toBe("bytes 0-99/1000");
    expect(res.headers.get("content-length")).toBe("100");
    expect(res.headers.get("accept-ranges")).toBe("bytes");
    expect(aliranBerkas).toHaveBeenCalledWith("abc", { awal: 0, akhir: 99 });
    expect((await res.arrayBuffer()).byteLength).toBe(100);
  });
  it("akhiran bytes=-500 dan bytes=0-: 206", async () => {
    metaBerkas.mockResolvedValue({ nama: "v.mp4", mimeType: "video/mp4", ukuran: 1000 });
    aliranBerkas.mockResolvedValue(strim(new Uint8Array(500)));
    const a = await GET(req("bytes=-500"), ctx("abc"));
    expect(a.status).toBe(206);
    expect(a.headers.get("content-range")).toBe("bytes 500-999/1000");
    aliranBerkas.mockResolvedValue(strim(new Uint8Array(1000)));
    const b = await GET(req("bytes=0-"), ctx("abc"));
    expect(b.status).toBe(206);
    expect(b.headers.get("content-range")).toBe("bytes 0-999/1000");
  });
  it("Range di luar ukuran: 416", async () => {
    metaBerkas.mockResolvedValue({ nama: "v.mp4", mimeType: "video/mp4", ukuran: 1000 });
    const res = await GET(req("bytes=1000-"), ctx("abc"));
    expect(res.status).toBe(416);
    expect(res.headers.get("content-range")).toBe("bytes */1000");
    expect(aliranBerkas).not.toHaveBeenCalled();
  });
  it("beberapa rentang: 200 berkas utuh", async () => {
    metaBerkas.mockResolvedValue({ nama: "v.mp4", mimeType: "video/mp4", ukuran: 1000 });
    aliranBerkas.mockResolvedValue(strim(new Uint8Array(1000)));
    const res = await GET(req("bytes=0-1,5-9"), ctx("abc"));
    expect(res.status).toBe(200);
    expect(aliranBerkas).toHaveBeenCalledWith("abc");
  });
  it("jenis di luar daftar: 404", async () => {
    metaBerkas.mockResolvedValue({ nama: "a.png", mimeType: "image/png", ukuran: 1000 });
    const res = await GET(req(), ctx("abc"));
    expect(res.status).toBe(404);
    expect(aliranBerkas).not.toHaveBeenCalled();
  });
  it("MP4 150 MB: 200", async () => {
    metaBerkas.mockResolvedValue({ nama: "v.mp4", mimeType: "video/mp4", ukuran: 150 * MB });
    aliranBerkas.mockResolvedValue(strim(new Uint8Array(4)));
    const res = await GET(req(), ctx("abc"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("video/mp4");
  });
  it("MP4 tepat 200 MB: 200", async () => {
    metaBerkas.mockResolvedValue({ nama: "v.mp4", mimeType: "video/mp4", ukuran: 200 * MB });
    aliranBerkas.mockResolvedValue(strim(new Uint8Array(4)));
    const res = await GET(req(), ctx("abc"));
    expect(res.status).toBe(200);
  });
  it("MOV 20 MB: 200 dengan Content-Type video/quicktime dan Accept-Ranges bytes", async () => {
    metaBerkas.mockResolvedValue({ nama: "v.mov", mimeType: "video/quicktime", ukuran: 20 * MB });
    aliranBerkas.mockResolvedValue(strim(new Uint8Array(4)));
    const res = await GET(req(), ctx("abc"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("video/quicktime");
    expect(res.headers.get("accept-ranges")).toBe("bytes");
  });
  it("MP4 dan MOV di atas 200 MB: 404; WAV dan JSON di atas 10 MB: 404", async () => {
    metaBerkas.mockResolvedValue({ nama: "v.mp4", mimeType: "video/mp4", ukuran: 200 * MB + 1 });
    expect((await GET(req(), ctx("abc"))).status).toBe(404);
    metaBerkas.mockResolvedValue({ nama: "v.mov", mimeType: "video/quicktime", ukuran: 200 * MB + 1 });
    expect((await GET(req(), ctx("abc"))).status).toBe(404);
    metaBerkas.mockResolvedValue({ nama: "n.wav", mimeType: "audio/wav", ukuran: 11 * MB });
    expect((await GET(req(), ctx("abc"))).status).toBe(404);
    metaBerkas.mockResolvedValue({ nama: "k.json", mimeType: "application/json", ukuran: 11 * MB });
    expect((await GET(req(), ctx("abc"))).status).toBe(404);
  });
  it("audio/wav 1 MB: 200 dengan jenis wav", async () => {
    metaBerkas.mockResolvedValue({ nama: "n.wav", mimeType: "audio/wav", ukuran: MB });
    aliranBerkas.mockResolvedValue(strim(new Uint8Array(4)));
    const res = await GET(req(), ctx("abc"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("audio/wav");
  });
  it.each(["audio/x-wav", "audio/wave"])("alias WAV %s: 200, dan di atas 10 MB 404", async (jenis) => {
    metaBerkas.mockResolvedValue({ nama: "n.wav", mimeType: jenis, ukuran: MB });
    aliranBerkas.mockResolvedValue(strim(new Uint8Array(4)));
    const res = await GET(req(), ctx("abc"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe(jenis);
    metaBerkas.mockResolvedValue({ nama: "n.wav", mimeType: jenis, ukuran: 11 * MB });
    expect((await GET(req(), ctx("abc"))).status).toBe(404);
  });
  it.each(["constructor", "__proto__", "toString"])("jenis %s dari Drive: 404 tanpa mengalirkan isi", async (jenis) => {
    metaBerkas.mockResolvedValue({ nama: "x", mimeType: jenis, ukuran: 10 });
    const res = await GET(req(), ctx("abc"));
    expect(res.status).toBe(404);
    expect(aliranBerkas).not.toHaveBeenCalled();
  });
  it("Drive 404: 404", async () => {
    metaBerkas.mockRejectedValue(new BerkasTidakDitemukan());
    const res = await GET(req(), ctx("abc"));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Berkas tidak ditemukan" });
  });
  it("Google belum tersambung: 503 tanpa petunjuk login", async () => {
    metaBerkas.mockRejectedValue(new GoogleNotConnectedError());
    const res = await GET(req(), ctx("abc"));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "Berkas sedang tidak bisa diambil" });
  });
  it("narasi yang dicatat Drive sebagai audio/x-wav tetap tersaji utuh", async () => {
    const drive = createFakeDriveGateway({ jenisDrive: { "audio/wav": "audio/x-wav" } });
    gateway = drive;
    const { id } = await drive.unggah({ nama: "v1-narasi.wav", mimeType: "audio/wav", data: Buffer.from("RIFFisi"), indukId: "f" });
    const res = await GET(new Request(buatTautanVideo(id)), ctx(id));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("audio/x-wav");
    expect(Buffer.from(await res.arrayBuffer()).toString()).toBe("RIFFisi");
  });
});
