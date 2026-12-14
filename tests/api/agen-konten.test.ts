import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/lib/tugas/createRepo", () => ({ createKerjaRepo: vi.fn() }));
vi.mock("../../src/lib/drive/gateway", () => ({ createGoogleDriveGateway: vi.fn() }));
vi.mock("../../src/lib/konten/simpan", () => ({ simpanKonten: vi.fn() }));

import { GET, POST } from "../../src/app/api/agen/tugas/[id]/konten/route";
import { createGoogleDriveGateway } from "../../src/lib/drive/gateway";
import { resetEnvCacheForTests } from "../../src/lib/env";
import { KontenRepo } from "../../src/lib/konten/repo";
import { simpanKonten } from "../../src/lib/konten/simpan";
import { KontenDitolak } from "../../src/lib/konten/unduh";
import { FakeSheetsGateway } from "../../src/lib/sheets/fakeGateway";
import { AlurTidakBoleh } from "../../src/lib/tugas/alur";
import { createKerjaRepo } from "../../src/lib/tugas/createRepo";

const TOKEN = "t".repeat(40);
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const post = (body: unknown, t: string | null = TOKEN) =>
  new Request("http://x/api/agen/tugas/t1/konten", {
    method: "POST",
    body: JSON.stringify(body),
    headers: t ? { authorization: `Bearer ${t}` } : {},
  });
const get = () =>
  new Request("http://x/api/agen/tugas/t1/konten", { headers: { authorization: `Bearer ${TOKEN}` } });
const sah = {
  gambar: [{ urlEkspor: "https://export-download.canva.com/a.png", ukuran: "1080x1080", tautanDesain: "" }],
  teks: { utama: "U", judul: "J", cta: "C" },
};

let konten: KontenRepo;
beforeEach(async () => {
  vi.clearAllMocks();
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.id", AUTH_SECRET: "s", AUTH_GOOGLE_ID: "i", AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64), CONFIG_SPREADSHEET_ID: "cfg", META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://mb", METABASE_API_KEY: "k", CRON_SECRET: "c", AGENT_TOKEN: TOKEN,
    DIFUND_URL: "http://difund.test",
  });
  resetEnvCacheForTests();
  konten = new KontenRepo(new FakeSheetsGateway(), "cfg");
  vi.mocked(createKerjaRepo).mockResolvedValue({
    konten,
    tugas: { get: vi.fn().mockResolvedValue({ id: "t1" }) },
  } as never);
  vi.mocked(createGoogleDriveGateway).mockResolvedValue({} as never);
});
afterEach(() => {
  delete process.env.AGENT_TOKEN;
  resetEnvCacheForTests();
});

describe("POST /api/agen/tugas/[id]/konten", () => {
  it("tanpa token 401", async () => {
    expect((await POST(post(sah, null), params("t1"))).status).toBe(401);
  });
  it("body tidak sah 400", async () => {
    expect((await POST(post({ gambar: [] }), params("t1"))).status).toBe(400);
    expect(simpanKonten).not.toHaveBeenCalled();
  });
  it("tugas tidak ada 404", async () => {
    vi.mocked(simpanKonten).mockResolvedValue(null);
    expect((await POST(post(sah), params("t1"))).status).toBe(404);
  });
  it("KontenDitolak 400", async () => {
    vi.mocked(simpanKonten).mockRejectedValue(new KontenDitolak("Gambar lebih dari 8 MB"));
    const res = await POST(post(sah), params("t1"));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Gambar lebih dari 8 MB" });
  });
  it("AlurTidakBoleh 409", async () => {
    vi.mocked(simpanKonten).mockRejectedValue(new AlurTidakBoleh("x"));
    expect((await POST(post(sah), params("t1"))).status).toBe(409);
  });
  it("body besar (berkas base64) tidak ditolak 413", async () => {
    vi.mocked(simpanKonten).mockResolvedValue({ versi: 1, konten: [] });
    const besar = { ...sah, gambar: [{ berkas: "A".repeat(2_000_000), ukuran: "1080x1080" }] };
    expect((await POST(post(besar), params("t1"))).status).toBe(201);
  });
  it("berhasil 201", async () => {
    vi.mocked(simpanKonten).mockResolvedValue({ versi: 1, konten: [] });
    const res = await POST(post(sah), params("t1"));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ versi: 1, konten: [] });
  });
});

describe("GET /api/agen/tugas/[id]/konten", () => {
  it("terbaru dulu dengan url bertanda", async () => {
    const dasar = { tugasId: "t1", ukuran: "1080x1080" as const, namaFile: "n.png", tautanDesain: "", fotoDipakai: [], teksUtama: "t", judul: "j", deskripsi: "", cta: "c", media: "gambar" as const, sampulFileId: "", narasiFileId: "", kataFileId: "", storyboardId: "", durasi: 0, musik: "", suara: "" };
    await konten.appendMany([
      { ...dasar, id: "knt_1", versi: 1, driveFileId: "f1", dibuat: "2026-12-01T00:00:00.000Z" },
      { ...dasar, id: "knt_2", versi: 2, driveFileId: "f2", dibuat: "2026-12-02T00:00:00.000Z" },
    ]);
    const res = await GET(get(), params("t1"));
    const j = await res.json();
    expect(j.konten.map((k: { id: string }) => k.id)).toEqual(["knt_2", "knt_1"]);
    expect(j.konten[0].url).toMatch(/^http:\/\/difund\.test\/api\/berkas\/f2\?exp=\d+&sig=[0-9a-f]{64}$/);
  });
  it("baris video: url video, urlSampul lewat rute gambar, urlNarasi dan urlKata lewat rute video", async () => {
    const dasar = { tugasId: "t1", ukuran: "1080x1920" as const, namaFile: "v.mp4", tautanDesain: "", fotoDipakai: [], teksUtama: "t", judul: "j", deskripsi: "", cta: "c", storyboardId: "sb", durasi: 30, musik: "m", suara: "s" };
    await konten.appendMany([
      { ...dasar, id: "knt_v", versi: 1, driveFileId: "fv", media: "video" as const, sampulFileId: "fs", narasiFileId: "fn", kataFileId: "fk", dibuat: "2026-12-01T00:00:00.000Z" },
    ]);
    const j = await (await GET(get(), params("t1"))).json();
    const k = j.konten[0];
    expect(k.url).toContain("/api/berkas/video/fv?");
    expect(k.urlNarasi).toContain("/api/berkas/video/fn?");
    expect(k.urlKata).toContain("/api/berkas/video/fk?");
    expect(k.urlSampul).toMatch(/\/api\/berkas\/fs\?/);
    expect(k.urlSampul).not.toContain("/video/");
  });
});
