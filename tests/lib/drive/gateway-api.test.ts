import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = {
  files: { list: vi.fn(), create: vi.fn(), get: vi.fn() },
};
const auth = { request: vi.fn() };
vi.mock("googleapis", () => ({ google: { drive: () => api, auth: { OAuth2: class {} } } }));
vi.mock("../../../src/lib/google/client", async (orig) => ({
  ...(await orig<typeof import("../../../src/lib/google/client")>()),
  getGoogleAuth: async () => auth,
}));

import { Readable } from "node:stream";
import {
  BATAS_UNDUH_MS,
  BerkasTidakDitemukan,
  IzinDriveKurang,
  batasWaktuUnggah,
  createGoogleDriveGateway,
} from "../../../src/lib/drive/gateway";

/** Tiruan permintaan yang menggantung: hanya berakhir bila diberi timeout, seperti gaxios. */
function menggantung(opts?: { timeout?: number }): Promise<never> {
  return new Promise((_, reject) => {
    if (opts?.timeout) setTimeout(() => reject(new Error("The operation was aborted due to timeout")), opts.timeout);
  });
}

beforeEach(() => {
  api.files.list.mockReset().mockResolvedValue({ data: { files: [] } });
  api.files.create.mockReset().mockResolvedValue({ data: { id: "baru" } });
  api.files.get.mockReset();
  auth.request.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("daftarGambar", () => {
  it("hanya jpeg, png, webp (bukan contains image/) dan mendukung semua drive", async () => {
    const gw = await createGoogleDriveGateway();
    await gw.daftarGambar("f1", 10);
    const a = api.files.list.mock.calls[0][0];
    expect(a.q).toContain("(mimeType = 'image/jpeg' or mimeType = 'image/png' or mimeType = 'image/webp')");
    expect(a.q).not.toContain("contains 'image/'");
    expect(a.q).toContain("'f1' in parents");
    expect(a.q).toContain("trashed = false");
    expect(a.supportsAllDrives).toBe(true);
    expect(a.includeItemsFromAllDrives).toBe(true);
  });
});

describe("daftarSubfolder", () => {
  it("hanya folder langsung di bawahnya, urut nama, mendukung semua drive", async () => {
    api.files.list.mockResolvedValue({ data: { files: [{ id: "s1", name: "01. [Pangan]" }, { id: "s2" }] } });
    const gw = await createGoogleDriveGateway();
    const hasil = await gw.daftarSubfolder("f1", 20);
    const a = api.files.list.mock.calls[0][0];
    expect(a.q).toBe("'f1' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false");
    expect(a.orderBy).toBe("name");
    expect(a.pageSize).toBe(20);
    expect(a.supportsAllDrives).toBe(true);
    expect(a.includeItemsFromAllDrives).toBe(true);
    expect(hasil).toEqual([{ id: "s1", nama: "01. [Pangan]" }, { id: "s2", nama: "" }]);
  });
});

describe("daftarVideo", () => {
  it("hanya MP4 dan MOV, terbaru dulu, dengan durasi dari metadata video", async () => {
    api.files.list.mockResolvedValue({
      data: {
        files: [
          { id: "v1", name: "a.mp4", mimeType: "video/mp4", size: "10706629", modifiedTime: "2026-12-21T04:56:00Z", videoMediaMetadata: { durationMillis: "12345" } },
          { id: "v2", name: "b.mov", mimeType: "video/quicktime", size: "5" },
        ],
      },
    });
    const gw = await createGoogleDriveGateway();
    const hasil = await gw.daftarVideo("f1", 30);
    const a = api.files.list.mock.calls[0][0];
    expect(a.q).toBe("'f1' in parents and (mimeType = 'video/mp4' or mimeType = 'video/quicktime') and trashed = false");
    expect(a.fields).toBe("files(id,name,mimeType,size,modifiedTime,videoMediaMetadata(durationMillis))");
    expect(a.orderBy).toBe("modifiedTime desc");
    expect(a.pageSize).toBe(30);
    expect(a.supportsAllDrives).toBe(true);
    expect(a.includeItemsFromAllDrives).toBe(true);
    expect(hasil).toEqual([
      { id: "v1", nama: "a.mp4", mimeType: "video/mp4", ukuran: 10706629, diubah: "2026-12-21T04:56:00Z", durasi: 12.3 },
      { id: "v2", nama: "b.mov", mimeType: "video/quicktime", ukuran: 5, diubah: "", durasi: null },
    ]);
  });
});

describe("cariAtauBuatFolder", () => {
  it("hanya mencari folder buatan Difund dan menandai folder baru", async () => {
    const gw = await createGoogleDriveGateway();
    expect(await gw.cariAtauBuatFolder("Konten", "root")).toBe("baru");
    const l = api.files.list.mock.calls[0][0];
    expect(l.q).toContain("name = 'Konten'");
    expect(l.q).toContain("'root' in parents");
    expect(l.q).toContain("mimeType = 'application/vnd.google-apps.folder'");
    expect(l.q).toContain("appProperties has { key='difund' and value='1' }");
    expect(l.q).toContain("trashed = false");
    expect(l.supportsAllDrives).toBe(true);
    const c = api.files.create.mock.calls[0][0];
    expect(c.requestBody.appProperties).toEqual({ difund: "1" });
    expect(c.supportsAllDrives).toBe(true);
  });
  it("memakai ulang folder yang ditemukan", async () => {
    api.files.list.mockResolvedValue({ data: { files: [{ id: "ada" }] } });
    const gw = await createGoogleDriveGateway();
    expect(await gw.cariAtauBuatFolder("Konten", "root")).toBe("ada");
    expect(api.files.create).not.toHaveBeenCalled();
  });
});

describe("unduh", () => {
  it("berkas non-gambar ditolak tanpa mengunduh isi", async () => {
    api.files.get.mockResolvedValue({ data: { name: "a.pdf", mimeType: "application/pdf", size: "100" } });
    const gw = await createGoogleDriveGateway();
    await expect(gw.unduh("x")).rejects.toBeInstanceOf(BerkasTidakDitemukan);
    expect(api.files.get).toHaveBeenCalledTimes(1);
    expect(api.files.get.mock.calls[0][0].fields).toBe("name,mimeType,size");
  });
  it("berkas lebih dari 10 MB ditolak tanpa mengunduh isi", async () => {
    api.files.get.mockResolvedValue({ data: { name: "a.png", mimeType: "image/png", size: String(10 * 1024 * 1024 + 1) } });
    const gw = await createGoogleDriveGateway();
    await expect(gw.unduh("x")).rejects.toBeInstanceOf(BerkasTidakDitemukan);
    expect(api.files.get).toHaveBeenCalledTimes(1);
  });
  it("gambar sah diunduh", async () => {
    api.files.get
      .mockResolvedValueOnce({ data: { name: "a.png", mimeType: "image/png", size: "4" } })
      .mockResolvedValueOnce({ data: new Uint8Array([1, 2, 3, 4]).buffer });
    const gw = await createGoogleDriveGateway();
    const r = await gw.unduh("x");
    expect(r.mimeType).toBe("image/png");
    expect(r.nama).toBe("a.png");
    expect(r.data.length).toBe(4);
    expect(api.files.get.mock.calls[1][0]).toMatchObject({ alt: "media", supportsAllDrives: true });
  });
});

describe("unggah", () => {
  it("berkas 1 MB memakai files.create", async () => {
    const gw = await createGoogleDriveGateway();
    const r = await gw.unggah({ nama: "a.jpg", mimeType: "image/jpeg", data: Buffer.alloc(1024 * 1024), indukId: "f1" });
    expect(r).toEqual({ id: "baru" });
    expect(api.files.create).toHaveBeenCalledTimes(1);
    expect(auth.request).not.toHaveBeenCalled();
    const c = api.files.create.mock.calls[0][0];
    expect(c.requestBody).toEqual({ name: "a.jpg", parents: ["f1"], mimeType: "image/jpeg" });
    expect(c.media.mimeType).toBe("image/jpeg");
  });
  it.each(["image/jpeg", "audio/wav", "application/json"])("unggah sederhana menyimpan mimeType %s di metadata", async (m) => {
    const gw = await createGoogleDriveGateway();
    await gw.unggah({ nama: "x", mimeType: m, data: Buffer.from("isi"), indukId: "f1" });
    expect(api.files.create.mock.calls[0][0].requestBody.mimeType).toBe(m);
  });
  it("berkas 6 MB memakai unggah resumable: POST metadata lalu satu PUT ke Location", async () => {
    auth.request
      .mockResolvedValueOnce({ headers: new Headers({ location: "https://unggah.example/sesi1" }), data: {} })
      .mockResolvedValueOnce({ headers: new Headers(), data: { id: "vid1" } });
    const data = Buffer.alloc(6 * 1024 * 1024, 1);
    const gw = await createGoogleDriveGateway();
    const r = await gw.unggah({ nama: "v1-1080x1920.mp4", mimeType: "video/mp4", data, indukId: "f1" });
    expect(r).toEqual({ id: "vid1" });
    expect(api.files.create).not.toHaveBeenCalled();
    expect(auth.request).toHaveBeenCalledTimes(2);
    const [mulai] = auth.request.mock.calls[0];
    expect(mulai.url).toBe("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true");
    expect(mulai.method).toBe("POST");
    expect(mulai.data).toEqual({ name: "v1-1080x1920.mp4", parents: ["f1"], mimeType: "video/mp4" });
    expect(mulai.headers["X-Upload-Content-Type"]).toBe("video/mp4");
    expect(mulai.headers["X-Upload-Content-Length"]).toBe(String(data.length));
    expect(mulai.timeout).toBe(BATAS_UNDUH_MS);
    const [kirim] = auth.request.mock.calls[1];
    expect(kirim.url).toBe("https://unggah.example/sesi1");
    expect(kirim.method).toBe("PUT");
    expect(kirim.headers).toEqual({ "Content-Type": "video/mp4" });
    expect(kirim.data).toBe(data);
    expect(kirim.timeout).toBe(batasWaktuUnggah(data.length));
  });
  it("batas waktu PUT: minimal 120 detik, lalu sekitar 256 KB per detik", () => {
    expect(batasWaktuUnggah(6 * 1024 * 1024)).toBe(120_000);
    expect(batasWaktuUnggah(50 * 1024 * 1024)).toBe(204_800);
  });
  it("POST sesi yang menggantung ditolak setelah batas waktunya", async () => {
    vi.useFakeTimers();
    auth.request.mockImplementation(menggantung);
    const gw = await createGoogleDriveGateway();
    const p = gw.unggah({ nama: "a.mp4", mimeType: "video/mp4", data: Buffer.alloc(6 * 1024 * 1024), indukId: "f1" });
    const hasil = p.then(() => "selesai", (e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(BATAS_UNDUH_MS);
    expect(await hasil).toBe("The operation was aborted due to timeout");
  });
  it("PUT yang menggantung ditolak setelah batas waktunya, tidak lebih awal", async () => {
    vi.useFakeTimers();
    auth.request
      .mockResolvedValueOnce({ headers: new Headers({ location: "https://unggah.example/sesi1" }), data: {} })
      .mockImplementationOnce(menggantung);
    const gw = await createGoogleDriveGateway();
    let hasil: string | undefined;
    gw.unggah({ nama: "a.mp4", mimeType: "video/mp4", data: Buffer.alloc(6 * 1024 * 1024), indukId: "f1" }).then(
      () => (hasil = "selesai"),
      (e: Error) => (hasil = e.message),
    );
    await vi.advanceTimersByTimeAsync(119_000);
    expect(hasil).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(hasil).toBe("The operation was aborted due to timeout");
  });
  it("PUT ditolak Drive: 403 izin kurang menjadi IzinDriveKurang, 404 menjadi BerkasTidakDitemukan", async () => {
    const galat = (code: number, reason: string) =>
      Object.assign(new Error(reason), { code, response: { status: code, data: { error: { errors: [{ reason }] } } } });
    const sesi = { headers: new Headers({ location: "https://unggah.example/sesi1" }), data: {} };
    const gw = await createGoogleDriveGateway();
    const unggah = () => gw.unggah({ nama: "a.mp4", mimeType: "video/mp4", data: Buffer.alloc(6 * 1024 * 1024), indukId: "f1" });
    auth.request.mockResolvedValueOnce(sesi).mockRejectedValueOnce(galat(403, "insufficientPermissions"));
    await expect(unggah()).rejects.toBeInstanceOf(IzinDriveKurang);
    auth.request.mockResolvedValueOnce(sesi).mockRejectedValueOnce(galat(404, "notFound"));
    await expect(unggah()).rejects.toBeInstanceOf(BerkasTidakDitemukan);
  });
  it("tanpa Location: galat", async () => {
    auth.request.mockResolvedValueOnce({ headers: new Headers(), data: {} });
    const gw = await createGoogleDriveGateway();
    await expect(
      gw.unggah({ nama: "a.mp4", mimeType: "video/mp4", data: Buffer.alloc(6 * 1024 * 1024), indukId: "f1" }),
    ).rejects.toThrow("Google Drive tidak mengembalikan alamat unggah");
    expect(auth.request).toHaveBeenCalledTimes(1);
  });
});

describe("metaBerkas", () => {
  it("mengembalikan nama, jenis, dan ukuran", async () => {
    api.files.get.mockResolvedValue({ data: { name: "v1.mp4", mimeType: "video/mp4", size: "1234" } });
    const gw = await createGoogleDriveGateway();
    expect(await gw.metaBerkas("x")).toEqual({ nama: "v1.mp4", mimeType: "video/mp4", ukuran: 1234 });
    expect(api.files.get.mock.calls[0][0]).toMatchObject({ fileId: "x", fields: "name,mimeType,size", supportsAllDrives: true });
    expect(api.files.get.mock.calls[0][1]).toEqual({ timeout: BATAS_UNDUH_MS });
  });
  it("permintaan yang menggantung ditolak setelah batas waktunya", async () => {
    vi.useFakeTimers();
    api.files.get.mockImplementation((_p: unknown, o?: { timeout?: number }) => menggantung(o));
    const gw = await createGoogleDriveGateway();
    const hasil = gw.metaBerkas("x").then(() => "selesai", (e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(BATAS_UNDUH_MS);
    expect(await hasil).toBe("The operation was aborted due to timeout");
  });
  it("404 menjadi BerkasTidakDitemukan", async () => {
    api.files.get.mockRejectedValue(Object.assign(new Error("not found"), { code: 404 }));
    const gw = await createGoogleDriveGateway();
    await expect(gw.metaBerkas("x")).rejects.toBeInstanceOf(BerkasTidakDitemukan);
  });
});

describe("aliranBerkas", () => {
  const isi = async (s: ReadableStream<Uint8Array>) => Buffer.from(await new Response(s).arrayBuffer()).toString();
  it("meneruskan header Range dan mengembalikan Web stream", async () => {
    api.files.get.mockResolvedValue({ data: Readable.from([Buffer.from("abc")]) });
    const gw = await createGoogleDriveGateway();
    const s = await gw.aliranBerkas("x", { awal: 10, akhir: 19 });
    expect(await isi(s)).toBe("abc");
    const [p, o] = api.files.get.mock.calls[0];
    expect(p).toMatchObject({ fileId: "x", alt: "media", supportsAllDrives: true });
    expect(o.responseType).toBe("stream");
    expect(o.headers).toEqual({ Range: "bytes=10-19" });
  });
  it("tanpa rentang: tanpa header Range", async () => {
    api.files.get.mockResolvedValue({ data: Readable.from([Buffer.from("abc")]) });
    const gw = await createGoogleDriveGateway();
    expect(await isi(await gw.aliranBerkas("x"))).toBe("abc");
    expect(api.files.get.mock.calls[0][1].headers?.Range).toBeUndefined();
  });
});
