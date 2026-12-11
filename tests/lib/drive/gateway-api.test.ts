import { beforeEach, describe, expect, it, vi } from "vitest";

const api = {
  files: { list: vi.fn(), create: vi.fn(), get: vi.fn() },
};
vi.mock("googleapis", () => ({ google: { drive: () => api, auth: { OAuth2: class {} } } }));
vi.mock("../../../src/lib/google/client", async (orig) => ({
  ...(await orig<typeof import("../../../src/lib/google/client")>()),
  getGoogleAuth: async () => ({}),
}));

import { BerkasTidakDitemukan, createGoogleDriveGateway } from "../../../src/lib/drive/gateway";

beforeEach(() => {
  api.files.list.mockReset().mockResolvedValue({ data: { files: [] } });
  api.files.create.mockReset().mockResolvedValue({ data: { id: "baru" } });
  api.files.get.mockReset();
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
