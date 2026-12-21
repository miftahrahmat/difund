import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/lib/config/createRepo", () => ({ createSheetsContext: vi.fn() }));
vi.mock("../../src/lib/drive/gateway", async (orig) => ({
  ...(await orig<typeof import("../../src/lib/drive/gateway")>()),
  createGoogleDriveGateway: vi.fn(),
}));
vi.mock("../../src/lib/program/halaman", () => ({ bacaHalamanProgram: vi.fn() }));

import { GET as DETAIL } from "../../src/app/api/agen/program/[id]/route";
import { GET as LIST } from "../../src/app/api/agen/program/route";
import { createSheetsContext } from "../../src/lib/config/createRepo";
import { BerkasTidakDitemukan, IzinDriveKurang, createGoogleDriveGateway } from "../../src/lib/drive/gateway";
import { resetEnvCacheForTests } from "../../src/lib/env";
import { bacaHalamanProgram } from "../../src/lib/program/halaman";
import { FakeSheetsGateway } from "../../src/lib/sheets/fakeGateway";

const MB = 1024 * 1024;
const TOKEN = "t".repeat(40);
const req = (t: string | null = TOKEN) =>
  new Request("http://x/api/agen/program/A", { headers: t ? { authorization: `Bearer ${t}` } : {} });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

const program = {
  id: "A", nama: "Prog A", spreadsheetId: "s", metaAdAccountId: "ACC-777", metaResultActionType: "x",
  metabaseCardIds: [1], metabaseProgramParam: "slug-a", aktif: true, namaMitra: "Mitra",
  logoFileId: "logo1", budgetIklan: 1000 as number | null, tanggalMulaiIklan: "2026-11-01",
  folderKontenId: "fold1",
  metaPageId: "",
  metaIgUserId: "",
  urlTujuan: "",
};
let gw: FakeSheetsGateway;
let repo: { getProgram: ReturnType<typeof vi.fn>; listPrograms: ReturnType<typeof vi.fn>; listKampanye: ReturnType<typeof vi.fn> };
const daftarGambar = vi.fn();
const daftarVideo = vi.fn();
const daftarSubfolder = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.id", AUTH_SECRET: "s", AUTH_GOOGLE_ID: "i", AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64), CONFIG_SPREADSHEET_ID: "cfg", META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://mb", METABASE_API_KEY: "k", CRON_SECRET: "c", AGENT_TOKEN: TOKEN,
  });
  delete process.env.DIFUND_URL;
  resetEnvCacheForTests();
  gw = new FakeSheetsGateway();
  const r = Array<string | number>(17).fill(0);
  r[0] = 1;
  r[16] = 300;
  gw.seedTab("s", "November 2026", [["Tanggal"], ["ket"], r]);
  repo = {
    getProgram: vi.fn(async (id: string) => (id === "A" ? program : null)),
    listPrograms: vi.fn().mockResolvedValue([program]),
    listKampanye: vi.fn().mockResolvedValue([{ programId: "A", metaCampaignId: "c1", nama: "K1" }]),
  };
  vi.mocked(createSheetsContext).mockResolvedValue({ gw, repo } as never);
  daftarVideo.mockResolvedValue([]);
  daftarGambar.mockResolvedValue([{ id: "f1", nama: "a.jpg", mimeType: "image/jpeg", ukuran: 1, diubah: "2026-12-01T00:00:00Z" }]);
  daftarSubfolder.mockResolvedValue([]);
  vi.mocked(createGoogleDriveGateway).mockResolvedValue({ daftarGambar, daftarVideo, daftarSubfolder } as never);
  vi.mocked(bacaHalamanProgram).mockResolvedValue({ halaman: { judul: "J" } as never, galat: "" });
});
afterEach(() => {
  delete process.env.AGENT_TOKEN;
  resetEnvCacheForTests();
});

describe("GET /api/agen/program", () => {
  it("menambah field baru", async () => {
    const res = await LIST(req());
    const { program: list } = await res.json();
    expect(list[0]).toMatchObject({
      namaMitra: "Mitra", slug: "slug-a", urlHalaman: "https://www.amalsholeh.com/slug-a",
      budgetIklan: 1000, tanggalMulaiIklan: "2026-11-01", adaLogo: true, adaLinkKonten: true,
    });
  });
});

describe("GET /api/agen/program/[id]", () => {
  it("401 tanpa token", async () => {
    expect((await DETAIL(req(null), ctx("A"))).status).toBe(401);
  });
  it("404 program tak dikenal", async () => {
    const res = await DETAIL(req(), ctx("Z"));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Program tidak ditemukan" });
  });
  it("lengkap", async () => {
    const res = await DETAIL(req(), ctx("A"));
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j.program.kampanye).toEqual([{ id: "c1", nama: "K1" }]);
    expect(j.budget).toEqual({ total: 1000, terpakai: 300, sisa: 700, sejak: "2026-11-01", sampai: "2026-11-01" });
    expect(j.foto[0].url.startsWith("https://indit.amalsholeh.com/api/berkas/")).toBe(true);
    expect(j.foto[0].folder).toBe("");
    expect(j.fotoGalat).toBe("");
    expect(j.halaman).toEqual({ judul: "J" });
    expect(j.logo.amalsholeh).toBe("https://indit.amalsholeh.com/aset/logo-amalsholeh.png");
    expect(j.logo.mitra).toContain("/api/berkas/logo1?");
    expect(Object.keys(j.program).sort()).toEqual(
      [
        "adaLinkKonten", "adaLogo", "aktif", "budgetIklan", "id", "kampanye", "metaResultActionType",
        "nama", "namaMitra", "slug", "tanggalMulaiIklan", "urlHalaman",
      ].sort(),
    );
    expect(JSON.stringify(j)).not.toContain("fold1");
    expect(JSON.stringify(j)).not.toContain("ACC-777");
    expect(daftarGambar).toHaveBeenCalledWith("fold1", 60);
    expect(daftarSubfolder).toHaveBeenCalledWith("fold1", 20);
  });
  it("foto di subfolder Link konten ikut, dengan nama folder asal; id folder tidak bocor", async () => {
    daftarGambar.mockImplementation(async (id: string) =>
      id === "sub1" ? [{ id: "f9", nama: "p.jpg", mimeType: "image/jpeg", ukuran: 1, diubah: "2026-12-02T00:00:00Z" }] : [],
    );
    daftarSubfolder.mockResolvedValue([{ id: "sub1", nama: "01. [Pangan]" }]);
    const j = await (await DETAIL(req(), ctx("A"))).json();
    expect(j.fotoGalat).toBe("");
    expect(j.foto).toHaveLength(1);
    expect(j.foto[0]).toMatchObject({ id: "f9", nama: "p.jpg", folder: "01. [Pangan]" });
    expect(JSON.stringify(j)).not.toContain("sub1");
  });
  it("fotoWeb: foto halaman program jadi tautan bertanda Difund; alamat CDN tidak ikut di halaman", async () => {
    const src = "https://amalsholeh-s3.imgix.net/content/Abc_1.jpg";
    vi.mocked(bacaHalamanProgram).mockResolvedValue({ halaman: { judul: "J", foto: [src] } as never, galat: "" });
    const j = await (await DETAIL(req(), ctx("A"))).json();
    expect(j.halaman).toEqual({ judul: "J" });
    expect(j.fotoWeb).toHaveLength(1);
    expect(j.fotoWeb[0].nama).toBe("web-Abc_1.jpg");
    expect(j.fotoWeb[0].url).toMatch(/^https:\/\/indit\.amalsholeh\.com\/api\/berkas\/web\?u=https%3A%2F%2Famalsholeh-s3/);
  });
  it("Drive kurang izin: 200, foto kosong, logo.mitra tetap tautan", async () => {
    daftarGambar.mockRejectedValue(new IzinDriveKurang());
    const j = await (await DETAIL(req(), ctx("A"))).json();
    expect(j.foto).toEqual([]);
    expect(j.klip).toEqual([]);
    expect(j.klipGalat).toBe(j.fotoGalat);
    expect(j.fotoGalat).toContain("izin Google Drive");
    expect(j.logo.mitra).toContain("/api/berkas/logo1?");
  });
  it("berkas tidak ditemukan: 200, foto kosong, fotoGalat terisi", async () => {
    daftarGambar.mockRejectedValue(new BerkasTidakDitemukan());
    const res = await DETAIL(req(), ctx("A"));
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j.foto).toEqual([]);
    expect(j.fotoGalat).not.toBe("");
    expect(j.klip).toEqual([]);
    expect(j.klipGalat).not.toBe("");
  });
  it("folder tanpa gambar: fotoGalat menjelaskan", async () => {
    daftarGambar.mockResolvedValue([]);
    const j = await (await DETAIL(req(), ctx("A"))).json();
    expect(j.foto).toEqual([]);
    expect(j.fotoGalat).toBe(
      "Folder Link konten dan subfolder langsungnya tidak berisi foto JPG, PNG, atau WebP (subfolder yang lebih dalam tidak dibaca).",
    );
  });
  it("klip Link konten: tautan aliran bertanda, folder, durasi", async () => {
    daftarVideo.mockResolvedValue([
      { id: "v1", nama: "k.mp4", mimeType: "video/mp4", ukuran: 10 * MB, diubah: "2026-12-03T00:00:00Z", durasi: 12.3 },
    ]);
    const j = await (await DETAIL(req(), ctx("A"))).json();
    expect(j.klipGalat).toBe("");
    expect(j.klip).toHaveLength(1);
    expect(j.klip[0]).toMatchObject({
      id: "v1", nama: "k.mp4", folder: "", durasi: 12.3, ukuran: 10 * MB, diubah: "2026-12-03T00:00:00Z", catatan: "",
    });
    expect(j.klip[0].url).toMatch(/\/api\/berkas\/video\/v1\?exp=\d+&sig=[0-9a-f]{64}$/);
  });
  it("catatan ukuran dibulatkan ke atas: 200 MB + 1 byte", async () => {
    daftarVideo.mockResolvedValue([
      { id: "v3", nama: "pas.mov", mimeType: "video/quicktime", ukuran: 200 * MB + 1, diubah: "2026-12-03T00:00:00Z", durasi: null },
    ]);
    const j = await (await DETAIL(req(), ctx("A"))).json();
    expect(j.klip[0].catatan.startsWith("Terlalu besar (201 MB)")).toBe(true);
  });
  it("klip di atas 200 MB: tanpa tautan, dengan catatan", async () => {
    daftarVideo.mockResolvedValue([
      { id: "v2", nama: "besar.mov", mimeType: "video/quicktime", ukuran: 250 * MB, diubah: "2026-12-03T00:00:00Z", durasi: null },
    ]);
    const j = await (await DETAIL(req(), ctx("A"))).json();
    expect(j.klip[0].url).toBeNull();
    expect(j.klip[0].catatan.startsWith("Terlalu besar (250 MB)")).toBe(true);
    expect(j.klip[0].durasi).toBeNull();
  });
  it("folder hanya berisi video: foto kosong, klip terisi", async () => {
    daftarGambar.mockResolvedValue([]);
    daftarVideo.mockResolvedValue([
      { id: "v1", nama: "k.mp4", mimeType: "video/mp4", ukuran: MB, diubah: "2026-12-03T00:00:00Z", durasi: 5 },
    ]);
    const j = await (await DETAIL(req(), ctx("A"))).json();
    expect(j.foto).toEqual([]);
    expect(j.fotoGalat).not.toBe("");
    expect(j.klip).toHaveLength(1);
    expect(j.klipGalat).toBe("");
  });
  it("tanpa video: klipGalat menjelaskan", async () => {
    const j = await (await DETAIL(req(), ctx("A"))).json();
    expect(j.klip).toEqual([]);
    expect(j.klipGalat).toBe(
      "Folder Link konten dan subfolder langsungnya tidak berisi video MP4 atau MOV (subfolder yang lebih dalam tidak dibaca).",
    );
  });
  it("galat daftar video saja: foto tetap, klipGalat terisi", async () => {
    daftarVideo.mockRejectedValue(new Error("video mati"));
    const j = await (await DETAIL(req(), ctx("A"))).json();
    expect(j.foto).toHaveLength(1);
    expect(j.klip).toEqual([]);
    expect(j.klipGalat).not.toBe("");
  });
  it("tanpa logo: mitra null", async () => {
    repo.getProgram.mockResolvedValue({ ...program, logoFileId: "" });
    expect((await (await DETAIL(req(), ctx("A"))).json()).logo.mitra).toBeNull();
  });
  it("tanpa link konten", async () => {
    repo.getProgram.mockResolvedValue({ ...program, folderKontenId: "" });
    const j = await (await DETAIL(req(), ctx("A"))).json();
    expect(j.foto).toEqual([]);
    expect(j.fotoGalat).toBe("Link konten belum diisi di Pengaturan");
    expect(j.klip).toEqual([]);
    expect(j.klipGalat).toBe("Link konten belum diisi di Pengaturan");
    expect(createGoogleDriveGateway).not.toHaveBeenCalled();
  });
  it("halaman gagal", async () => {
    vi.mocked(bacaHalamanProgram).mockResolvedValue({ halaman: null, galat: "gagal baca" });
    const j = await (await DETAIL(req(), ctx("A"))).json();
    expect(j.halaman).toBeNull();
    expect(j.halamanGalat).toBe("gagal baca");
  });
  it("budget gagal dibaca: null + budgetGalat", async () => {
    gw.listTabs = async () => { throw new Error("sheets mati"); };
    const j = await (await DETAIL(req(), ctx("A"))).json();
    expect(j.budget).toBeNull();
    expect(j.budgetGalat).toBe("sheets mati");
    expect(j.foto).toHaveLength(1);
  });
  it("iklan: belum siap tanpa Page", async () => {
    const j = await (await DETAIL(req(), ctx("A"))).json();
    expect(j.iklan).toEqual({
      siap: false, alasan: "Isi ID Page Facebook program di Pengaturan dulu", pageId: "", igUserId: "",
      urlTujuan: "https://www.amalsholeh.com/slug-a",
    });
  });
  it("iklan: belum siap tanpa kampanye", async () => {
    repo.getProgram.mockResolvedValue({ ...program, metaPageId: "pg1" });
    repo.listKampanye.mockResolvedValue([]);
    const j = await (await DETAIL(req(), ctx("A"))).json();
    expect(j.iklan).toMatchObject({ siap: false, alasan: "Tambahkan kampanye Meta program di Pengaturan dulu", pageId: "pg1" });
  });
  it("iklan: siap dengan Page dan kampanye; urlTujuan program dipakai", async () => {
    repo.getProgram.mockResolvedValue({ ...program, metaPageId: "pg1", metaIgUserId: "ig1", urlTujuan: "https://donasi.mitra.org/a" });
    const j = await (await DETAIL(req(), ctx("A"))).json();
    expect(j.iklan).toEqual({ siap: true, alasan: "", pageId: "pg1", igUserId: "ig1", urlTujuan: "https://donasi.mitra.org/a" });
  });
  it("web: repo dari host URL tujuan program; host lain null", async () => {
    repo.getProgram.mockResolvedValue({ ...program, urlTujuan: "https://ads.amalsholeh.com/" });
    let j = await (await DETAIL(req(), ctx("A"))).json();
    expect(j.web).toEqual({ url: "https://ads.amalsholeh.com/", host: "ads.amalsholeh.com", repo: "miftahrahmat/rutin-subuh" });
    repo.getProgram.mockResolvedValue({ ...program, urlTujuan: "https://donasi.mitra.org/a" });
    j = await (await DETAIL(req(), ctx("A"))).json();
    expect(j.web).toEqual({ url: "https://donasi.mitra.org/a", host: "donasi.mitra.org", repo: null });
  });
  it("budget kosong tanpa budgetIklan", async () => {
    repo.getProgram.mockResolvedValue({ ...program, budgetIklan: null });
    const j = await (await DETAIL(req(), ctx("A"))).json();
    expect(j.budget).toBeNull();
    expect(j.budgetGalat).toBeUndefined();
  });
});
