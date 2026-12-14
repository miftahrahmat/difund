import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hitungBudget } from "../../../src/lib/program/budget";
import { susunKartuMeta, type DepsKartu } from "../../../src/lib/aksi/kartu";
import { AksiRepo } from "../../../src/lib/aksi/repo";
import type { RincianAnggaran, RincianIklanBaru, RincianJeda, RincianKampanyeBaru, RincianTarget } from "../../../src/lib/aksi/types";
import type { Program } from "../../../src/lib/config/types";
import { resetEnvCacheForTests } from "../../../src/lib/env";
import { KontenRepo } from "../../../src/lib/konten/repo";
import { FakeSheetsGateway } from "../../../src/lib/sheets/fakeGateway";
import { TugasRepo } from "../../../src/lib/tugas/repo";
import type { JenisTugas, Tugas } from "../../../src/lib/tugas/types";

/** Biaya Rp300.000 pada 2026-12-05, tanpa membaca Sheets. */
const sisaBudgetPalsu = async (p: Program) =>
  hitungBudget(p.budgetIklan, p.tanggalMulaiIklan, [{ date: "2026-12-05", biaya: 300000 }])?.sisa ?? null;

const CFG = "cfg";
const saved = { ...process.env };

const program: Program = {
  id: "sudan", nama: "Sudan", spreadsheetId: "s", metaAdAccountId: "77", metaResultActionType: "x",
  metabaseCardIds: [1], metabaseProgramParam: "sudan-bantu", aktif: true, namaMitra: "", logoFileId: "",
  budgetIklan: null, tanggalMulaiIklan: "", folderKontenId: "", metaPageId: "pg1", metaIgUserId: "ig1", urlTujuan: "", agenUbahLangsung: false,
};

type Rute = [string, unknown, number?];
function routed(routes: Rute[]) {
  return vi.fn(async (u: unknown) => {
    const url = decodeURIComponent(String(u));
    const r = routes.find(([k]) => url.includes(k));
    if (!r) throw new Error(`tak terduga: ${url}`);
    return new Response(JSON.stringify(r[1]), { status: r[2] ?? 200 });
  });
}
const prev = (b: string) => ({ data: [{ body: `<iframe src="https://www.facebook.com/ads/api/preview_iframe.php?d=${b}" width="1"></iframe>` }] });
const RUTE: Rute[] = [
  ["/555?", { name: "AS 1", effective_status: "ACTIVE", campaign: { id: "1", name: "Kampanye 1" } }],
  ["/pg1?", { name: "Yayasan Sudan" }],
  ["/ig1?", { username: "sudan_id" }],
  ["me/permissions", { data: [{ permission: "ads_management", status: "granted" }] }],
  ["/cr1/previews?ad_format=MOBILE_FEED_STANDARD", prev("feed")],
  ["/cr1/previews?ad_format=INSTAGRAM_STORY", prev("story")],
  ["act_77?fields=currency", { currency: "IDR" }],
  ["/777?", { name: "AS anggaran", daily_budget: "50000", campaign: { id: "1", name: "K" } }],
  ["/888?", { name: "Iklan A", effective_status: "ACTIVE" }],
  ["/700?fields=name,campaign_id", { name: "Broad 25-65", campaign_id: "1", campaign: { id: "1", name: "Kampanye 1", objective: "OUTCOME_SALES" } }],
  ["/610?fields=name,effective_status,campaign_id,targeting", { name: "Broad", effective_status: "ACTIVE", campaign_id: "1", targeting: { age_min: 25, age_max: 65 } }],
  ["act_77?fields=currency", { currency: "IDR" }],
  ["ids=1", { "1": { id: "1", name: "Kampanye 1", effective_status: "ACTIVE", daily_budget: "100000" } }],
  ["/1/adsets", { data: [] }],
  ["/as9?", { name: "Sudan · Perempuan", effective_status: "PAUSED", campaign: { id: "1", name: "Kampanye 1" } }],
];

let gw: FakeSheetsGateway;
let d: DepsKartu;
let fetchMock: ReturnType<typeof routed>;
let kontenTugasId: string;

const tugasMeta = (jenis: JenisTugas): Tugas => ({
  id: "tgs_meta", keputusanId: "k", indukId: "", programId: "sudan", jenis, peran: "pengelola iklan", judul: "J", isi: "",
  status: "menunggu persetujuan", hasil: "", catatanPemilik: "", dibuat: "", diubah: "",
});
const iklan = (): RincianIklanBaru => ({
  kontenTugasId, versi: 1, adsetId: "555", namaIklan: "Iklan", urlTujuan: "https://www.amalsholeh.com/sudan-bantu", cta: "LEARN_MORE",
});

beforeEach(async () => {
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.id", AUTH_SECRET: "s", AUTH_GOOGLE_ID: "i", AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64), CONFIG_SPREADSHEET_ID: CFG, META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://mb", METABASE_API_KEY: "k", CRON_SECRET: "c",
  });
  resetEnvCacheForTests();
  gw = new FakeSheetsGateway();
  gw.seedTab(CFG, "Program", [["id"]]);
  fetchMock = routed(RUTE);
  d = {
    konten: new KontenRepo(gw, CFG),
    tugas: new TugasRepo(gw, CFG),
    config: { listKampanye: vi.fn(async () => [{ programId: "sudan", metaCampaignId: "1", nama: "K" }]) } as never,
    fetchImpl: fetchMock as unknown as typeof fetch,
    aksi: new AksiRepo(gw, CFG),
    sheets: gw,
    sisaBudget: sisaBudgetPalsu,
  };
  const [kt] = await d.tugas.createMany([
    { keputusanId: "k", indukId: "", programId: "sudan", jenis: "konten gambar", peran: "desainer", judul: "G", isi: "", status: "disetujui" },
  ]);
  kontenTugasId = kt.id;
  const baris = (versi: number, teks: string) => ({
    id: `knt_${versi}`, tugasId: kt.id, versi, ukuran: "1080x1080" as const, driveFileId: `f${versi}`, namaFile: `v${versi}.png`,
    tautanDesain: "", fotoDipakai: [], teksUtama: teks, judul: "j", deskripsi: "", cta: "c", media: "gambar" as const, sampulFileId: "", narasiFileId: "", kataFileId: "", storyboardId: "", durasi: 0, musik: "", suara: "", dibuat: "2026-12-10T00:00:00.000Z",
  });
  await d.konten.appendMany([baris(1, "teks v1"), baris(2, "teks v2")]);
});
afterEach(() => {
  process.env = { ...saved };
  resetEnvCacheForTests();
});

describe("susunKartuMeta", () => {
  it("kunciBasi: hanya true untuk aksi diproses yang diubah lebih dari 120 detik lalu", async () => {
    const t = tugasMeta("jeda iklan");
    const a = await d.aksi.simpanRencana({
      tugasId: t.id, programId: "sudan", jenis: "jeda iklan", rincian: { level: "ad", targetId: "888", alasan: "x" },
    });
    expect((await susunKartuMeta(d, t, program)).kunciBasi).toBe(false);
    const diproses = (await d.aksi.ubah(a.id, { status: "diproses" }))!;
    const pada = (detik: number) => () => new Date(Date.parse(diproses.diubah) + detik * 1000);
    expect((await susunKartuMeta({ ...d, now: pada(30) }, t, program)).kunciBasi).toBe(false);
    expect((await susunKartuMeta({ ...d, now: pada(200) }, t, program)).kunciBasi).toBe(true);
    await d.aksi.ubah(a.id, { status: "gagal" });
    expect((await susunKartuMeta({ ...d, now: pada(200) }, t, program)).kunciBasi).toBe(false);
  });

  it("tanpa aksi: aksi null, galat kosong, Meta tidak dipanggil", async () => {
    for (const j of ["iklan baru", "kampanye baru", "jeda iklan", "ubah anggaran"] as const) {
      const k = await susunKartuMeta(d, tugasMeta(j), program);
      expect(k.jenis).toBe(j);
      expect(k.aksi).toBeNull();
      expect(k.galat).toEqual([]);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("iklan baru rencana: paket = versi terkunci (bukan terbaru), adset dari Meta, pratinjau kosong", async () => {
    await d.aksi.simpanRencana({ tugasId: "tgs_meta", programId: "sudan", jenis: "iklan baru", rincian: iklan() });
    const k = await susunKartuMeta(d, tugasMeta("iklan baru"), program);
    if (k.jenis !== "iklan baru") throw new Error("jenis");
    expect(k.paket?.versi).toBe(1);
    expect(k.paket?.teks.utama).toBe("teks v1");
    expect(k.adset).toEqual({ nama: "AS 1", status: "ACTIVE", kampanye: "Kampanye 1" });
    expect(k.page).toBe("Yayasan Sudan");
    expect(k.instagram).toBe("@sudan_id");
    expect(k.url).toBe("https://www.amalsholeh.com/sudan-bantu");
    expect(k.cta).toBe("LEARN_MORE");
    expect(k.pratinjau).toEqual({});
    expect(k.galat).toEqual([]);
  });

  it("iklan baru disiapkan: pratinjau feed, story hanya bila ada hashStory", async () => {
    const a = await d.aksi.simpanRencana({ tugasId: "tgs_meta", programId: "sudan", jenis: "iklan baru", rincian: iklan() });
    await d.aksi.ubah(a.id, { status: "disiapkan", meta: { hashFeed: "h", creativeId: "cr1", adId: "ad1" } });
    let k = await susunKartuMeta(d, tugasMeta("iklan baru"), program);
    if (k.jenis !== "iklan baru") throw new Error("jenis");
    expect(k.pratinjau.feed).toContain("facebook.com");
    expect(k.pratinjau.story).toBeUndefined();

    await d.aksi.ubah(a.id, { meta: { hashFeed: "h", hashStory: "hs", creativeId: "cr1", adId: "ad1" } });
    k = await susunKartuMeta(d, tugasMeta("iklan baru"), program);
    if (k.jenis !== "iklan baru") throw new Error("jenis");
    expect(k.pratinjau.feed).toBeDefined();
    expect(k.pratinjau.story).toContain("d=story");
  });

  it("Page kosong, dan galat Page jatuh ke ID mentah", async () => {
    await d.aksi.simpanRencana({ tugasId: "tgs_meta", programId: "sudan", jenis: "iklan baru", rincian: iklan() });
    let k = await susunKartuMeta(d, tugasMeta("iklan baru"), { ...program, metaPageId: "", metaIgUserId: "" });
    if (k.jenis !== "iklan baru") throw new Error("jenis");
    expect(k.page).toBe("Belum diisi di Pengaturan");
    fetchMock.mockImplementation(async (u: unknown) => {
      const url = decodeURIComponent(String(u));
      if (url.includes("/pg1?")) return new Response(JSON.stringify({ error: { message: "x", code: 190 } }), { status: 400 });
      return new Response(JSON.stringify({ name: "n", effective_status: "ACTIVE", campaign: { id: "1", name: "K" } }));
    });
    k = await susunKartuMeta(d, tugasMeta("iklan baru"), program);
    if (k.jenis !== "iklan baru") throw new Error("jenis");
    expect(k.page).toBe("pg1");
  });

  it("Meta galat saat membaca ad set: adset null, galat berisi pesan, tidak melempar", async () => {
    await d.aksi.simpanRencana({ tugasId: "tgs_meta", programId: "sudan", jenis: "iklan baru", rincian: iklan() });
    fetchMock.mockImplementation(async (u: unknown) => {
      const url = decodeURIComponent(String(u));
      if (url.includes("/555?")) return new Response(JSON.stringify({ error: { message: "Service unavailable", code: 2 } }), { status: 400 });
      return new Response(JSON.stringify({ name: "x" }));
    });
    const k = await susunKartuMeta(d, tugasMeta("iklan baru"), program);
    if (k.jenis !== "iklan baru") throw new Error("jenis");
    expect(k.adset).toBeNull();
    expect(k.galat.length).toBeGreaterThan(0);
    expect(k.galat.join(" ")).toContain("Service unavailable");
    expect(k.paket?.versi).toBe(1);
  });

  it("jeda iklan: target nama dan status; galat Meta masuk galat", async () => {
    const r: RincianJeda = { level: "ad", targetId: "888", alasan: "CPA tinggi" };
    await d.aksi.simpanRencana({ tugasId: "tgs_meta", programId: "sudan", jenis: "jeda iklan", rincian: r });
    let k = await susunKartuMeta(d, tugasMeta("jeda iklan"), program);
    expect(k).toMatchObject({ jenis: "jeda iklan", tindakan: "Jeda", target: { nama: "Iklan A", status: "ACTIVE" }, galat: [] });
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ error: { message: "mati", code: 2 } }), { status: 400 }));
    k = await susunKartuMeta(d, tugasMeta("jeda iklan"), program);
    expect(k).toMatchObject({ jenis: "jeda iklan", target: null });
    expect(k.galat.join(" ")).toContain("mati");
  });

  it("jeda iklan dengan nyalakan: tindakan Nyalakan kembali", async () => {
    const r: RincianJeda = { level: "ad", targetId: "888", alasan: "Iklan terbaik", nyalakan: true };
    await d.aksi.simpanRencana({ tugasId: "tgs_meta", programId: "sudan", jenis: "jeda iklan", rincian: r });
    const k = await susunKartuMeta(d, tugasMeta("jeda iklan"), program);
    expect(k).toMatchObject({ jenis: "jeda iklan", tindakan: "Nyalakan kembali", target: { nama: "Iklan A" } });
  });

  it("iklan baru dengan ad set baru: rencana dari acuan; ad set Meta hanya dibaca setelah dibuat", async () => {
    const r: RincianIklanBaru = {
      ...iklan(),
      adsetId: "",
      adsetBaru: {
        kampanyeId: "1", acuanAdsetId: "700", nama: "Sudan · Perempuan", umurMin: 35, umurMaks: 54, gender: "wanita",
        penempatan: "otomatis", anggaranHarian: 50000, alasan: "a",
      },
    };
    const a = await d.aksi.simpanRencana({ tugasId: "tgs_meta", programId: "sudan", jenis: "iklan baru", rincian: r });
    const p = { ...program, budgetIklan: 1000000, tanggalMulaiIklan: "2026-12-01" };
    let k = await susunKartuMeta(d, tugasMeta("iklan baru"), p);
    if (k.jenis !== "iklan baru") throw new Error("jenis");
    expect(k.adset).toBeNull();
    expect(k.adsetBaru).toEqual({
      rincian: r.adsetBaru, kampanye: "Kampanye 1", objective: "OUTCOME_SALES", acuan: "Broad 25-65", mataUang: "IDR",
      sisaBudgetProgram: 700000,
    });
    expect(k.galat).toEqual([]);
    expect(fetchMock.mock.calls.some(([u]) => decodeURIComponent(String(u)).includes("/as9?"))).toBe(false);

    await d.aksi.ubah(a.id, { status: "disiapkan", meta: { creativeId: "cr1", adsetBaruId: "as9", adId: "ad1" } });
    k = await susunKartuMeta(d, tugasMeta("iklan baru"), p);
    if (k.jenis !== "iklan baru") throw new Error("jenis");
    expect(k.adset).toEqual({ nama: "Sudan · Perempuan", status: "PAUSED", kampanye: "Kampanye 1" });
  });

  it("ubah target: target sekarang dan usulan dari Meta; galat Meta masuk galat", async () => {
    const r: RincianTarget = { adsetId: "610", target: { umurMaks: 44, penempatan: ["instagram_feed"] }, alasan: "x" };
    await d.aksi.simpanRencana({ tugasId: "tgs_meta", programId: "sudan", jenis: "ubah target", rincian: r });
    const k = await susunKartuMeta(d, tugasMeta("ubah target"), program);
    if (k.jenis !== "ubah target") throw new Error("jenis");
    expect(k.adset).toEqual({ nama: "Broad", status: "ACTIVE" });
    expect(k.sekarang).toEqual({ umur: "25–65+", gender: "Semua", penempatan: "Otomatis (Advantage+)" });
    expect(k.usulan).toEqual({ umur: "25–44", gender: "Semua", penempatan: "Instagram Feed" });
    expect(k.galat).toEqual([]);

    d.fetchImpl = routed([["/610?", { error: { message: "Unsupported get request", code: 100 } }, 400]]) as unknown as typeof fetch;
    const k2 = await susunKartuMeta(d, tugasMeta("ubah target"), program);
    if (k2.jenis !== "ubah target") throw new Error("jenis");
    expect(k2.sekarang).toBeNull();
    expect(k2.galat[0]).toContain("Unsupported get request");
  });

  it("ubah anggaran: tempat dan usulan; sisa budget dari hitungBudget atau null", async () => {
    const r: RincianAnggaran = { level: "adset", targetId: "777", anggaranHarianBaru: 75000, alasan: "naik" };
    await d.aksi.simpanRencana({ tugasId: "tgs_meta", programId: "sudan", jenis: "ubah anggaran", rincian: r });
    let k = await susunKartuMeta(d, tugasMeta("ubah anggaran"), program);
    if (k.jenis !== "ubah anggaran") throw new Error("jenis");
    expect(k.tempat).toEqual({ level: "adset", id: "777", nama: "AS anggaran", harianSekarang: 50000 });
    expect(k.usulan).toBe(75000);
    expect(k.mataUang).toBe("IDR");
    expect(k.sisaBudgetProgram).toBeNull();
    expect(k.galat).toEqual([]);

    k = await susunKartuMeta(d, tugasMeta("ubah anggaran"), { ...program, budgetIklan: 1000000, tanggalMulaiIklan: "2026-12-01" });
    if (k.jenis !== "ubah anggaran") throw new Error("jenis");
    expect(k.sisaBudgetProgram).toBe(700000);
  });

  const kampanyeBaru = (): RincianKampanyeBaru => ({
    kampanye: { nama: "Sudan Des", anggaranHarian: 150000, acuanAdsetId: "700", alasan: "uji audiens" },
    adset: [{ nama: "AS Wanita", umurMin: 35, umurMaks: 54, gender: "wanita", penempatan: "otomatis" }],
    iklan: [
      { kontenTugasId, versi: 1, namaIklan: "Iklan 1", cta: "LEARN_MORE" },
      { kontenTugasId: "tgs_hilang", versi: 1, namaIklan: "Iklan 2", cta: "LEARN_MORE" },
    ],
    urlTujuan: "",
  });

  it("kampanye baru rencana: acuan, anggaran aktif, sisa budget, ad set, judul tugas, tanpa pratinjau", async () => {
    const r = kampanyeBaru();
    await d.aksi.simpanRencana({ tugasId: "tgs_meta", programId: "sudan", jenis: "kampanye baru", rincian: r });
    const p = { ...program, budgetIklan: 1000000, tanggalMulaiIklan: "2026-12-01" };
    const k = await susunKartuMeta(d, tugasMeta("kampanye baru"), p);
    if (k.jenis !== "kampanye baru") throw new Error("jenis");
    expect(k.acuan).toEqual({ nama: "Broad 25-65", kampanye: "Kampanye 1" });
    expect(k.mataUang).toBe("IDR");
    expect(k.sisaBudgetProgram).toBe(700000);
    expect(k.anggaranAktif).toBe(100000);
    expect(k.adset).toEqual(r.adset);
    expect(k.iklan).toEqual([
      { rencana: r.iklan[0], judulTugas: "G", pratinjau: {} },
      { rencana: r.iklan[1], judulTugas: "", pratinjau: {} },
    ]);
    expect(k.page).toBe("Yayasan Sudan");
    expect(k.instagram).toBe("@sudan_id");
    expect(k.url).toBe("https://www.amalsholeh.com/sudan-bantu");
    expect(k.galat).toEqual([]);
  });

  it("kampanye baru disiapkan: pratinjau per konten dari materi; story hanya bila ada hashStory", async () => {
    const r = kampanyeBaru();
    const a = await d.aksi.simpanRencana({ tugasId: "tgs_meta", programId: "sudan", jenis: "kampanye baru", rincian: r });
    await d.aksi.ubah(a.id, {
      status: "disiapkan",
      meta: { kampanyeId: "1", materi: { [kontenTugasId]: { hashFeed: "h", hashStory: "hs", creativeId: "cr1" } } },
    });
    const k = await susunKartuMeta(d, tugasMeta("kampanye baru"), program);
    if (k.jenis !== "kampanye baru") throw new Error("jenis");
    expect(k.iklan[0].pratinjau.feed).toContain("d=feed");
    expect(k.iklan[0].pratinjau.story).toContain("d=story");
    expect(k.iklan[1].pratinjau).toEqual({});
  });

  it("kampanye baru selesai: kampanyenya sendiri (sudah ACTIVE) tidak ikut anggaran aktif, plafon tidak dihitung dua kali", async () => {
    const a = await d.aksi.simpanRencana({ tugasId: "tgs_meta", programId: "sudan", jenis: "kampanye baru", rincian: kampanyeBaru() });
    await d.aksi.ubah(a.id, { status: "selesai", meta: { kampanyeId: "1" } });
    const k = await susunKartuMeta(d, tugasMeta("kampanye baru"), program);
    if (k.jenis !== "kampanye baru") throw new Error("jenis");
    expect(k.anggaranAktif).toBe(0);
  });

  it("kampanye baru: Meta gagal dibaca masuk galat, tidak melempar", async () => {
    await d.aksi.simpanRencana({ tugasId: "tgs_meta", programId: "sudan", jenis: "kampanye baru", rincian: kampanyeBaru() });
    d.fetchImpl = routed([["act_77", { error: { message: "Meta mati", code: 2 } }, 400]]) as unknown as typeof fetch;
    const k = await susunKartuMeta(d, tugasMeta("kampanye baru"), program);
    if (k.jenis !== "kampanye baru") throw new Error("jenis");
    expect(k.acuan).toBeNull();
    expect(k.anggaranAktif).toBeNull();
    expect(k.galat.join(" ")).toContain("Meta mati");
    expect(k.adset).toHaveLength(1);
  });
});
