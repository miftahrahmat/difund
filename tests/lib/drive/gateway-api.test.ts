import { beforeEach, describe, expect, it, vi } from "vitest";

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
import { BerkasTidakDitemukan, createGoogleDriveGateway } from "../../../src/lib/drive/gateway";

beforeEach(() => {
  api.files.list.mockReset().mockResolvedValue({ data: { files: [] } });
  api.files.create.mockReset().mockResolvedValue({ data: { id: "baru" } });
  api.files.get.mockReset();
  auth.request.mockReset();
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
    expect(mulai.data).toEqual({ name: "v1-1080x1920.mp4", parents: ["f1"] });
    expect(mulai.headers["X-Upload-Content-Type"]).toBe("video/mp4");
    const [kirim] = auth.request.mock.calls[1];
    expect(kirim.url).toBe("https://unggah.example/sesi1");
    expect(kirim.method).toBe("PUT");
    expect(kirim.data).toBe(data);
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
