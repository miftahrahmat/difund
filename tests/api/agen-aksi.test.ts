import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/lib/tugas/createRepo", () => ({ createKerjaRepo: vi.fn() }));

import { GET, POST } from "../../src/app/api/agen/tugas/[id]/aksi/route";
import { AksiRepo } from "../../src/lib/aksi/repo";
import { resetEnvCacheForTests } from "../../src/lib/env";
import { KontenRepo } from "../../src/lib/konten/repo";
import { LaporanRepo } from "../../src/lib/laporan/repo";
import { FakeSheetsGateway } from "../../src/lib/sheets/fakeGateway";
import { createKerjaRepo } from "../../src/lib/tugas/createRepo";
import { KeputusanRepo, RiwayatRepo, TugasRepo } from "../../src/lib/tugas/repo";
import type { JenisTugas, TugasStatus } from "../../src/lib/tugas/types";

const TOKEN = "t".repeat(40);
const CFG = "cfg";
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const post = (id: string, body: unknown, t: string | null = TOKEN) =>
  new Request(`http://x/api/agen/tugas/${id}/aksi`, {
    method: "POST",
    body: JSON.stringify(body),
    headers: t ? { authorization: `Bearer ${t}` } : {},
  });
const get = (id: string, t: string | null = TOKEN) =>
  new Request(`http://x/api/agen/tugas/${id}/aksi`, { headers: t ? { authorization: `Bearer ${t}` } : {} });

const program = {
  id: "sudan", nama: "Sudan", spreadsheetId: "s", metaAdAccountId: "77", metaResultActionType: "x",
  metabaseCardIds: [1], metabaseProgramParam: "sudan-bantu", aktif: true, namaMitra: "", logoFileId: "",
  budgetIklan: null, tanggalMulaiIklan: "", folderKontenId: "", metaPageId: "pg1", metaIgUserId: "", urlTujuan: "",
};

const RUTE: [string, unknown, number?][] = [
  ["/555?", { campaign_id: "1", is_dynamic_creative: false, name: "AS 1", effective_status: "ACTIVE" }],
  ["/556?", { campaign_id: "9", is_dynamic_creative: false, name: "AS lain", effective_status: "ACTIVE" }],
  ["/500?", { error: { message: "Service temporarily unavailable", code: 2 } }, 400],
  ["/888?", { campaign_id: "1", name: "Iklan A", effective_status: "ACTIVE" }],
  ["/560?fields=campaign_id", { campaign_id: "1", name: "Ad", effective_status: "ACTIVE" }],
  ["/560?fields=name,daily_budget", { error: { message: "Tried accessing nonexisting field (daily_budget)", code: 100 } }, 400],
  ["act_77?fields=currency", { currency: "IDR" }],
];
const fetchMock = vi.fn(async (u: unknown, init?: RequestInit) => {
  const url = decodeURIComponent(String(u));
  const r = RUTE.find(([k]) => url.includes(k));
  if (!r) throw new Error(`tak terduga: ${url} ${init?.method ?? "GET"}`);
  return new Response(JSON.stringify(r[1]), { status: r[2] ?? 200 });
});

let repos: {
  keputusan: KeputusanRepo; tugas: TugasRepo; riwayat: RiwayatRepo; laporan: LaporanRepo;
  konten: KontenRepo; aksi: AksiRepo; config: { getProgram: ReturnType<typeof vi.fn>; listKampanye: ReturnType<typeof vi.fn> };
};
let kontenId: string;

async function tugas(jenis: JenisTugas, status: TugasStatus = "dikerjakan") {
  const [t] = await repos.tugas.createMany([
    { keputusanId: "k", indukId: "", programId: "sudan", jenis, peran: "pengelola iklan", judul: "J", isi: "", status },
  ]);
  return t;
}

beforeEach(async () => {
  vi.clearAllMocks();
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.id", AUTH_SECRET: "s", AUTH_GOOGLE_ID: "i", AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64), CONFIG_SPREADSHEET_ID: CFG, META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://mb", METABASE_API_KEY: "k", CRON_SECRET: "c", AGENT_TOKEN: TOKEN,
  });
  resetEnvCacheForTests();
  vi.stubGlobal("fetch", fetchMock);
  const gw = new FakeSheetsGateway();
  gw.seedTab(CFG, "Program", [["id"]]);
  repos = {
    keputusan: new KeputusanRepo(gw, CFG),
    tugas: new TugasRepo(gw, CFG),
    riwayat: new RiwayatRepo(gw, CFG),
    laporan: new LaporanRepo(gw, CFG),
    konten: new KontenRepo(gw, CFG),
    aksi: new AksiRepo(gw, CFG),
    config: {
      getProgram: vi.fn(async (id: string) => (id === "sudan" ? program : null)),
      listKampanye: vi.fn(async () => [{ programId: "sudan", metaCampaignId: "1", nama: "K1" }]),
    },
  };
  vi.mocked(createKerjaRepo).mockResolvedValue(repos as never);
  const kt = await tugas("konten gambar", "disetujui");
  kontenId = kt.id;
  await repos.konten.appendMany([
    {
      id: "knt_1", tugasId: kt.id, versi: 1, ukuran: "1080x1080", driveFileId: "f", namaFile: "v1-1080x1080-1.png",
      tautanDesain: "", fotoDipakai: [], teksUtama: "t", judul: "j", deskripsi: "", cta: "c", media: "gambar" as const, sampulFileId: "", narasiFileId: "", kataFileId: "", storyboardId: "", durasi: 0, musik: "", suara: "", dibuat: "2026-12-10T00:00:00.000Z",
    },
  ]);
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.AGENT_TOKEN;
  resetEnvCacheForTests();
});

const iklan = () => ({ kontenTugasId: kontenId, versi: 1, adsetId: "555", namaIklan: "Sudan v1" });
const semuaGetKeMeta = () =>
  fetchMock.mock.calls.every(
    ([u, init]) => String(u).startsWith("https://graph.facebook.com/") && (init?.method ?? "GET") === "GET",
  );

describe("POST /api/agen/tugas/[id]/aksi", () => {
  it("401 tanpa token", async () => {
    const t = await tugas("iklan baru");
    expect((await POST(post(t.id, iklan(), null), params(t.id))).status).toBe(401);
  });
  it("404 tugas tidak ada", async () => {
    const res = await POST(post("tgs_hilang", iklan()), params("tgs_hilang"));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Tugas tidak ditemukan" });
  });
  it.each(["menunggu persetujuan", "disetujui", "dibatalkan"] as const)("409 bila tugas %s", async (status) => {
    const t = await tugas("iklan baru", status);
    const res = await POST(post(t.id, iklan()), params(t.id));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "Aksi hanya bisa dikirim saat tugas antre, dikerjakan, atau revisi" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("400 tugas bukan Meta", async () => {
    const t = await tugas("copy");
    const res = await POST(post(t.id, iklan()), params(t.id));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Tugas ini bukan tugas Meta" });
  });
  it("400 body tidak sah atau jenis berbeda", async () => {
    const t = await tugas("iklan baru");
    const r1 = await POST(post(t.id, { ...iklan(), versi: 0 }), params(t.id));
    expect(r1.status).toBe(400);
    expect(await r1.json()).toEqual({ error: "Versi harus bilangan bulat ≥ 1" });
    const r2 = await POST(post(t.id, { ...iklan(), jenis: "jeda iklan" }), params(t.id));
    expect(r2.status).toBe(400);
    expect(await r2.json()).toEqual({ error: "Jenis aksi harus sama dengan jenis tugas (iklan baru)" });
    expect(await repos.aksi.getByTugas(t.id)).toBeNull();
  });
  it("400 dari AksiDitolak, aksi tidak disimpan", async () => {
    const t = await tugas("iklan baru");
    const res = await POST(post(t.id, { ...iklan(), adsetId: "556" }), params(t.id));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Ad set bukan milik kampanye program ini" });
    expect(await repos.aksi.getByTugas(t.id)).toBeNull();
  });
  it("502 bila Meta galat", async () => {
    const t = await tugas("iklan baru");
    const res = await POST(post(t.id, { ...iklan(), adsetId: "500" }), params(t.id));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "Meta: Service temporarily unavailable (kode 2)" });
  });
  it("ubah anggaran: kode 100 saat membaca tempat anggaran → 400, bukan 502", async () => {
    const t = await tugas("ubah anggaran");
    const res = await POST(
      post(t.id, { level: "adset", targetId: "560", anggaranHarianBaru: 75000, alasan: "x" }),
      params(t.id),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Target bukan milik kampanye program ini" });
  });
  it("201 berisi aksi; urlTujuan terisi; hanya GET ke Meta; kiriman ulang menimpa", async () => {
    const t = await tugas("iklan baru", "revisi");
    const res = await POST(post(t.id, { jenis: "iklan baru", ...iklan() }), params(t.id));
    expect(res.status).toBe(201);
    const { aksi } = await res.json();
    expect(aksi).toMatchObject({
      tugasId: t.id, programId: "sudan", jenis: "iklan baru", status: "rencana", meta: {}, pesan: "",
      rincian: { ...iklan(), cta: "DONATE_NOW", urlTujuan: "https://www.amalsholeh.com/sudan-bantu" },
    });
    expect(aksi.id).toMatch(/^aks_[0-9a-f]{8}$/);
    const res2 = await POST(post(t.id, { ...iklan(), namaIklan: "Nama baru" }), params(t.id));
    expect(res2.status).toBe(201);
    const b = (await res2.json()).aksi;
    expect(b.id).toBe(aksi.id);
    expect(b.rincian.namaIklan).toBe("Nama baru");
    expect(fetchMock).toHaveBeenCalled();
    expect(semuaGetKeMeta()).toBe(true);
  });
  it("jeda iklan 201", async () => {
    const t = await tugas("jeda iklan", "antre");
    const res = await POST(post(t.id, { level: "ad", targetId: "888", alasan: "CPA tinggi" }), params(t.id));
    expect(res.status).toBe(201);
    expect((await res.json()).aksi.rincian).toEqual({ level: "ad", targetId: "888", alasan: "CPA tinggi", nyalakan: false });
    expect(semuaGetKeMeta()).toBe(true);
  });
  it("409 bila aksi lama disiapkan atau diproses", async () => {
    const t = await tugas("jeda iklan");
    const a = await repos.aksi.simpanRencana({
      tugasId: t.id, programId: "sudan", jenis: "jeda iklan", rincian: { level: "ad", targetId: "888", alasan: "x" },
    });
    await repos.aksi.ubah(a.id, { status: "disiapkan" });
    const body = { level: "ad", targetId: "888", alasan: "y" };
    const r1 = await POST(post(t.id, body), params(t.id));
    expect(r1.status).toBe(409);
    expect(await r1.json()).toEqual({ error: "Iklan sudah disiapkan di Meta; tunggu keputusan pemilik" });
    await repos.aksi.ubah(a.id, { status: "diproses" });
    const r2 = await POST(post(t.id, body), params(t.id));
    expect(r2.status).toBe(409);
    expect(await r2.json()).toEqual({ error: "Sedang diproses, tunggu sebentar" });
    expect((await repos.aksi.getByTugas(t.id))!.rincian).toEqual({ level: "ad", targetId: "888", alasan: "x" });
  });
  it("kunci diproses yang sudah basi (lebih dari 120 detik) tidak lagi memblokir kiriman ulang", async () => {
    const t = await tugas("jeda iklan");
    const a = await repos.aksi.simpanRencana({
      tugasId: t.id, programId: "sudan", jenis: "jeda iklan", rincian: { level: "ad", targetId: "888", alasan: "x" },
    });
    await repos.aksi.ubah(a.id, { status: "diproses" });
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(Date.now() + 200_000);
      const res = await POST(post(t.id, { level: "ad", targetId: "888", alasan: "y" }), params(t.id));
      expect(res.status).toBe(201);
    } finally {
      vi.useRealTimers();
    }
    expect((await repos.aksi.getByTugas(t.id))!.status).toBe("rencana");
  });
});

describe("GET /api/agen/tugas/[id]/aksi", () => {
  it("401 tanpa token, 404 tugas tidak ada", async () => {
    expect((await GET(get("x", null), params("x"))).status).toBe(401);
    expect((await GET(get("tgs_hilang"), params("tgs_hilang"))).status).toBe(404);
  });
  it("{aksi: null} lalu aksi", async () => {
    const t = await tugas("jeda iklan");
    expect(await (await GET(get(t.id), params(t.id))).json()).toEqual({ aksi: null });
    const a = await repos.aksi.simpanRencana({
      tugasId: t.id, programId: "sudan", jenis: "jeda iklan", rincian: { level: "ad", targetId: "888", alasan: "x" },
    });
    const res = await GET(get(t.id), params(t.id));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ aksi: a });
  });
});
