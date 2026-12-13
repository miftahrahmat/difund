import { beforeEach, describe, expect, it, vi } from "vitest";
import { AKSI_HEADER, AKSI_TAB, AksiRepo } from "../../../src/lib/aksi/repo";
import type { ConfigRepo } from "../../../src/lib/config/repo";
import type { Program } from "../../../src/lib/config/types";
import { resetEnvCacheForTests } from "../../../src/lib/env";
import {
  GalatTulisMeta,
  PerubahanDitolak,
  jalankanPerubahan,
  parsePermintaanPerubahan,
  type DepsPerubahan,
  type PermintaanPerubahan,
} from "../../../src/lib/perubahan/jalankan";
import { PerubahanRepo } from "../../../src/lib/perubahan/repo";
import { FakeSheetsGateway } from "../../../src/lib/sheets/fakeGateway";

const CFG = "cfg";
const NOW = new Date("2026-12-13T01:00:00.000Z"); // 13 Des 08.00 WIB

const program: Program = {
  id: "sudan", nama: "Sudan", spreadsheetId: "s", metaAdAccountId: "77", metaResultActionType: "x",
  metabaseCardIds: [1], metabaseProgramParam: "sudan-bantu", aktif: true, namaMitra: "", logoFileId: "",
  budgetIklan: 50_000_000, tanggalMulaiIklan: "2026-12-01", folderKontenId: "", metaPageId: "pg1", metaIgUserId: "",
  urlTujuan: "", agenUbahLangsung: true,
};

/** [metode, potongan URL, body, status] — URL dibandingkan setelah di-decode. */
type Rute = [string, string, unknown, number?];
const RUTE_DASAR: Rute[] = [
  ["GET", "act_77?fields=currency", { currency: "IDR" }],
  // Iklan
  ["GET", "/701?fields=campaign_id,adset_id,name,effective_status", { campaign_id: "1", adset_id: "801", name: "Iklan A", effective_status: "ACTIVE" }],
  ["GET", "/702?fields=campaign_id,adset_id,name,effective_status", { campaign_id: "9", adset_id: "809", name: "Iklan luar", effective_status: "ACTIVE" }],
  ["GET", "/703?fields=campaign_id,adset_id,name,effective_status", { campaign_id: "1", adset_id: "801", name: "Iklan B", effective_status: "PAUSED" }],
  ["GET", "/704?fields=campaign_id,adset_id,name,effective_status", { campaign_id: "1", adset_id: "802", name: "Iklan C", effective_status: "ACTIVE" }],
  ["GET", "/705?fields=campaign_id,adset_id,name,effective_status", { error: { message: "Unsupported get request", code: 100 } }, 400],
  ["GET", "801/ads?fields=effective_status", { data: [{ effective_status: "ACTIVE" }, { effective_status: "ACTIVE" }, { effective_status: "PAUSED" }] }],
  ["GET", "802/ads?fields=effective_status", { data: [{ effective_status: "ACTIVE" }, { effective_status: "PAUSED" }] }],
  // Anggaran: kampanye 1 (CBO Rp300.000, ACTIVE), kampanye 2 (ACTIVE, anggaran per ad set), kampanye 9 bukan milik program
  ["GET", "/1?fields=name,daily_budget,lifetime_budget", { name: "K1", daily_budget: "300000" }],
  ["GET", "/1?fields=id,name,effective_status", { id: "1", name: "K1", effective_status: "ACTIVE" }],
  ["GET", "/3?fields=name,daily_budget,lifetime_budget", { name: "K3", daily_budget: "240000" }],
  ["GET", "/3?fields=id,name,effective_status", { id: "3", name: "K3", effective_status: "ACTIVE" }],
  ["GET", "/4?fields=name,daily_budget,lifetime_budget", { name: "K4", daily_budget: "300000" }],
  ["GET", "/4?fields=id,name,effective_status", { id: "4", name: "K4", effective_status: "PAUSED" }],
  ["GET", "/9?fields=name,daily_budget,lifetime_budget", { name: "K9", daily_budget: "300000" }],
  ["GET", "/9?fields=id,name,effective_status", { id: "9", name: "K9", effective_status: "ACTIVE" }],
  ["GET", "/5?fields=name,daily_budget,lifetime_budget", { name: "K5", lifetime_budget: "9000000" }],
  ["GET", "/901?fields=name,daily_budget,lifetime_budget,campaign{", { name: "AS CBO", campaign: { id: "1", name: "K1", daily_budget: "300000" } }],
  ["GET", "/902?fields=name,daily_budget,lifetime_budget,campaign{", { name: "AS Mandiri", daily_budget: "100000", campaign: { id: "2", name: "K2" } }],
  ["GET", "/902?fields=campaign_id,name,effective_status", { campaign_id: "2", name: "AS Mandiri", effective_status: "ACTIVE" }],
  ["GET", "ids=1,2,3,4", {
    "1": { id: "1", name: "K1", effective_status: "ACTIVE", objective: "OUTCOME_SALES", daily_budget: "300000" },
    "2": { id: "2", name: "K2", effective_status: "ACTIVE", objective: "OUTCOME_SALES" },
    "3": { id: "3", name: "K3", effective_status: "ACTIVE", objective: "OUTCOME_SALES", daily_budget: "240000" },
    "4": { id: "4", name: "K4", effective_status: "PAUSED", objective: "OUTCOME_SALES", daily_budget: "300000" },
  }],
  ["GET", "1/adsets", { data: [] }],
  ["GET", "2/adsets", { data: [{ id: "902", name: "AS Mandiri", effective_status: "ACTIVE", daily_budget: "100000" }] }],
  ["GET", "3/adsets", { data: [] }],
  ["GET", "4/adsets", { data: [] }],
  ["POST", "/701", { success: true }],
  ["POST", "/1", { success: true }],
  ["POST", "/3", { success: true }],
  ["POST", "/902", { success: true }],
];

function router(rute: Rute[]) {
  return vi.fn(async (u: unknown, init?: RequestInit) => {
    const url = decodeURIComponent(String(u));
    const metode = init?.method ?? "GET";
    const r = rute.find(([m, k]) => m === metode && (metode === "POST" ? url.endsWith(k) : url.includes(k)));
    if (!r) throw new Error(`tak terduga: ${metode} ${url}`);
    return new Response(JSON.stringify(r[2]), { status: r[3] ?? 200 });
  });
}

let gw: FakeSheetsGateway;
let d: DepsPerubahan;
let fetchMock: ReturnType<typeof router>;
let appendLog: ReturnType<typeof vi.fn>;

const posts = () => fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "POST");
const bodyPost = (i = 0) => String((posts()[i][1] as RequestInit).body);

function pasang(rute: Rute[] = RUTE_DASAR) {
  fetchMock = router(rute);
  d.fetchImpl = fetchMock as unknown as typeof fetch;
}

beforeEach(() => {
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.id", AUTH_SECRET: "s", AUTH_GOOGLE_ID: "i", AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64), CONFIG_SPREADSHEET_ID: CFG, META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://mb", METABASE_API_KEY: "k", CRON_SECRET: "c", AGENT_TOKEN: "t".repeat(40),
  });
  resetEnvCacheForTests();
  gw = new FakeSheetsGateway();
  gw.seedTab(CFG, "Program", [["id"]]);
  appendLog = vi.fn(async () => {});
  const config = {
    listKampanye: vi.fn(async () => ["1", "2", "3", "4"].map((id) => ({ programId: "sudan", metaCampaignId: id }))),
    appendLog,
  } as unknown as ConfigRepo;
  d = {
    config,
    perubahan: new PerubahanRepo(gw, CFG, () => NOW),
    aksi: new AksiRepo(gw, CFG, () => NOW),
    sisaBudget: vi.fn(async () => 20_000_000),
    fetchImpl: fetch,
    now: () => NOW,
  };
  pasang();
});

const jeda = (adId: string): PermintaanPerubahan => ({ jenis: "jeda", adId, alasan: "CPR 7 hari Rp61.000" });
const anggaran = (targetId: string, baru: number, level: "campaign" | "adset" = "campaign"): PermintaanPerubahan => ({
  jenis: "anggaran", level, targetId, anggaranHarianBaru: baru, alasan: "CPR 7 hari Rp18.900",
});

async function ditolak(p: PermintaanPerubahan, status: number, pesan: string, prog: Program = program) {
  const e = await jalankanPerubahan(d, prog, p).then(
    () => null,
    (x: unknown) => x,
  );
  expect(e).toBeInstanceOf(PerubahanDitolak);
  expect((e as PerubahanDitolak).message).toBe(pesan);
  expect((e as PerubahanDitolak).status).toBe(status);
  expect(posts()).toEqual([]);
  expect(await d.perubahan.list()).toEqual([]);
}

describe("parsePermintaanPerubahan", () => {
  it("jeda dan anggaran sah; ID angka jadi teks", () => {
    expect(parsePermintaanPerubahan({ jenis: "jeda", adId: 701, alasan: " CPR tinggi " })).toEqual({
      ok: true, data: { jenis: "jeda", adId: "701", alasan: "CPR tinggi" },
    });
    expect(
      parsePermintaanPerubahan({ jenis: "anggaran", level: "adset", targetId: "902", anggaranHarianBaru: 110000, alasan: "x" }),
    ).toEqual({ ok: true, data: { jenis: "anggaran", level: "adset", targetId: "902", anggaranHarianBaru: 110000, alasan: "x" } });
  });

  it("jenis lain, alasan kosong, anggaran bukan bilangan bulat ditolak", () => {
    expect(parsePermintaanPerubahan({ jenis: "lain", adId: "1", alasan: "x" })).toEqual({ ok: false, error: "Jenis harus jeda atau anggaran" });
    expect(parsePermintaanPerubahan(null)).toEqual({ ok: false, error: "Jenis harus jeda atau anggaran" });
    expect(parsePermintaanPerubahan({ jenis: "jeda", adId: "1", alasan: "  " })).toEqual({ ok: false, error: "Alasan wajib diisi" });
    expect(parsePermintaanPerubahan({ jenis: "jeda", adId: "abc", alasan: "x" })).toEqual({ ok: false, error: "ID iklan harus berupa angka" });
    expect(
      parsePermintaanPerubahan({ jenis: "anggaran", level: "ad", targetId: "1", anggaranHarianBaru: 1, alasan: "x" }),
    ).toEqual({ ok: false, error: "Level harus campaign atau adset" });
    expect(
      parsePermintaanPerubahan({ jenis: "anggaran", level: "campaign", targetId: "1", anggaranHarianBaru: 1.5, alasan: "x" }),
    ).toEqual({ ok: false, error: "Anggaran harian baru harus bilangan bulat > 0" });
  });

  it.each([
    [{ jenis: "jeda", level: "adset", targetId: "801", alasan: "x" }, "jeda iklan"],
    [{ jenis: "jeda", level: "campaign", targetId: "1", alasan: "x" }, "jeda iklan"],
    [{ jenis: "nyalakan", adId: "701", alasan: "x" }, "jeda iklan"],
    [{ jenis: "aktifkan", adId: "701", alasan: "x" }, "jeda iklan"],
    [{ jenis: "jeda", adId: "701", alasan: "x", nyalakan: true }, "jeda iklan"],
    [{ jenis: "jeda", adId: "701", alasan: "x", status: "ACTIVE" }, "jeda iklan"],
    [{ jenis: "anggaran", level: "campaign", targetId: "1", anggaranHarianBaru: 330000, alasan: "x", status: "ACTIVE" }, "jeda iklan"],
    [{ jenis: "target", adsetId: "801", target: { umurMin: 25 }, alasan: "x" }, "ubah target"],
  ])("perubahan yang perlu izin pemilik → 403 kirim usulan (%j)", (raw, usulan) => {
    let e: unknown = null;
    try {
      parsePermintaanPerubahan(raw);
    } catch (x) {
      e = x;
    }
    expect(e).toBeInstanceOf(PerubahanDitolak);
    expect((e as PerubahanDitolak).status).toBe(403);
    expect((e as PerubahanDitolak).message).toBe(`Perubahan ini perlu persetujuan pemilik: kirim usulan ${usulan}`);
  });

  it("jeda level ad dan nyalakan false tetap diproses seperti biasa", () => {
    expect(parsePermintaanPerubahan({ jenis: "jeda", level: "ad", adId: "701", alasan: "x", nyalakan: false })).toEqual({
      ok: true, data: { jenis: "jeda", adId: "701", alasan: "x" },
    });
  });

  it("alasan dengan email atau nomor telepon ditolak", () => {
    expect(parsePermintaanPerubahan({ jenis: "jeda", adId: "1", alasan: "hubungi a@b.co" })).toEqual({
      ok: false, error: "Isi tidak boleh memuat email atau nomor telepon",
    });
    expect(
      parsePermintaanPerubahan({ jenis: "anggaran", level: "campaign", targetId: "1", anggaranHarianBaru: 1000, alasan: "telp 081234567890" }),
    ).toEqual({ ok: false, error: "Isi tidak boleh memuat email atau nomor telepon" });
  });
});

describe("izin", () => {
  it("izin mati → 403, tanpa membaca atau menulis Meta", async () => {
    await ditolak(
      jeda("701"),
      403,
      "Agen belum diizinkan mengubah iklan program ini secara langsung. Kirim usulan lewat POST /api/agen/program/sudan/usulan",
      { ...program, agenUbahLangsung: false },
    );
    await ditolak(
      anggaran("1", 330000),
      403,
      "Agen belum diizinkan mengubah iklan program ini secara langsung. Kirim usulan lewat POST /api/agen/program/sudan/usulan",
      { ...program, agenUbahLangsung: false },
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("jeda", () => {
  it("iklan ACTIVE milik program, bukan terakhir → PAUSED, dicatat, satu Log", async () => {
    const p = await jalankanPerubahan(d, program, jeda("701"));
    expect(posts()).toHaveLength(1);
    expect(String(posts()[0][0])).toMatch(/\/701$/);
    expect(bodyPost()).toBe("status=PAUSED");
    expect(p).toMatchObject({
      programId: "sudan", jenis: "jeda", level: "ad", targetId: "701", namaTarget: "Iklan A",
      sebelum: "ACTIVE", sesudah: "PAUSED", alasan: "CPR 7 hari Rp61.000", status: "berhasil", pesan: "",
      waktu: NOW.toISOString(),
    });
    expect(p.id).toMatch(/^prb_/);
    expect(await d.perubahan.list()).toEqual([p]);
    expect(appendLog).toHaveBeenCalledTimes(1);
    expect(appendLog.mock.calls[0][0]).toEqual([
      {
        waktu: NOW.toISOString(), jenis: "meta", programId: "sudan", tanggalMulai: "2026-12-13", tanggalSelesai: "2026-12-13",
        status: "berhasil", pesan: "Agen: jeda iklan Iklan A",
      },
    ]);
  });

  it("iklan bukan milik program → 403", async () => {
    await ditolak(jeda("702"), 403, "Iklan ini bukan milik program");
  });

  it("iklan tidak bisa dibaca (kode 100) → 403 bukan milik program", async () => {
    await ditolak(jeda("705"), 403, "Iklan ini bukan milik program");
  });

  it("iklan tidak ACTIVE → 409", async () => {
    await ditolak(jeda("703"), 409, "Iklan tidak sedang aktif");
  });

  it("iklan ACTIVE terakhir di ad set → 403", async () => {
    await ditolak(jeda("704"), 403, "Ini iklan aktif terakhir di ad set; kirim usulan jeda iklan untuk ad set");
  });

  it("Meta menolak dengan pasti (kode 100) → dicatat gagal dengan pesan, galat dilempar lagi, tanpa Log berhasil", async () => {
    pasang([["POST", "/701", { error: { message: "Invalid parameter", code: 100 } }, 400], ...RUTE_DASAR]);
    await expect(jalankanPerubahan(d, program, jeda("701"))).rejects.toThrow("Invalid parameter");
    const semua = await d.perubahan.list();
    expect(semua).toHaveLength(1);
    expect(semua[0]).toMatchObject({ jenis: "jeda", targetId: "701", status: "gagal" });
    expect(semua[0].pesan).toContain("Invalid parameter");
    expect(appendLog).not.toHaveBeenCalled();
  });
});

describe("anggaran", () => {
  it("Rp300.000 → Rp360.000 (+20%) diterima: POST daily_budget, dicatat, Log", async () => {
    const p = await jalankanPerubahan(d, program, anggaran("1", 360000));
    expect(posts()).toHaveLength(1);
    expect(String(posts()[0][0])).toMatch(/\/1$/);
    expect(bodyPost()).toBe("daily_budget=360000");
    expect(p).toMatchObject({
      jenis: "anggaran", level: "campaign", targetId: "1", namaTarget: "K1", sebelum: "300000", sesudah: "360000", status: "berhasil",
    });
    expect(appendLog.mock.calls[0][0][0]).toMatchObject({
      jenis: "meta", status: "berhasil", pesan: "Agen: anggaran harian K1 Rp300.000 → Rp360.000",
    });
  });

  it("Rp300.000 → Rp361.000 ditolak 403", async () => {
    await ditolak(
      anggaran("1", 361000),
      403,
      "Perubahan anggaran lebih dari 20% (Rp300.000 → Rp361.000): kirim usulan ubah anggaran",
    );
  });

  it("Rp300.000 → Rp240.000 (−20%) diterima tanpa memeriksa budget", async () => {
    d.sisaBudget = vi.fn(async () => null);
    const p = await jalankanPerubahan(d, program, anggaran("1", 240000));
    expect(bodyPost()).toBe("daily_budget=240000");
    expect(p).toMatchObject({ sebelum: "300000", sesudah: "240000", status: "berhasil" });
    expect(d.sisaBudget).not.toHaveBeenCalled();
  });

  it("Rp300.000 → Rp239.000 ditolak 403", async () => {
    await ditolak(
      anggaran("1", 239000),
      403,
      "Perubahan anggaran lebih dari 20% (Rp300.000 → Rp239.000): kirim usulan ubah anggaran",
    );
  });

  it("batas dibulatkan ke ribuan: Rp240.000 → maks Rp288.000, min Rp192.000", async () => {
    await ditolak(anggaran("3", 289000), 403, "Perubahan anggaran lebih dari 20% (Rp240.000 → Rp289.000): kirim usulan ubah anggaran");
    await ditolak(anggaran("3", 191000), 403, "Perubahan anggaran lebih dari 20% (Rp240.000 → Rp191.000): kirim usulan ubah anggaran");
    await jalankanPerubahan(d, program, anggaran("3", 288000));
    expect(bodyPost()).toBe("daily_budget=288000");
  });

  it("anggaran baru sama dengan sekarang → 400", async () => {
    await ditolak(anggaran("1", 300000), 400, "Anggaran baru sama dengan sekarang");
  });

  it("anggaran lifetime → 400 dengan pesan AnggaranTidakDidukung", async () => {
    await ditolak(anggaran("5", 300000), 400, "Anggaran total (lifetime) tidak bisa diubah dari Difund. Ubah di Ads Manager.");
  });

  it("anggaran bukan milik program → 403", async () => {
    await ditolak(anggaran("9", 330000), 403, "Anggaran ini bukan milik program");
  });

  it("objek anggaran tidak ACTIVE → 409 dengan nama", async () => {
    await ditolak(anggaran("4", 330000), 409, "K4 tidak sedang aktif");
  });

  it("ad set dengan anggaran kampanye: tempat = kampanye, target asli dicatat sebagai kampanye", async () => {
    const p = await jalankanPerubahan(d, program, anggaran("901", 330000, "adset"));
    expect(String(posts()[0][0])).toMatch(/\/1$/);
    expect(p).toMatchObject({ level: "campaign", targetId: "1", namaTarget: "K1" });
  });

  it("ad set dengan anggaran sendiri: tulis ke ad set", async () => {
    const p = await jalankanPerubahan(d, program, anggaran("902", 110000, "adset"));
    expect(String(posts()[0][0])).toMatch(/\/902$/);
    expect(bodyPost()).toBe("daily_budget=110000");
    expect(p).toMatchObject({ level: "adset", targetId: "902", sebelum: "100000", sesudah: "110000" });
  });

  describe("batas 72 jam", () => {
    it("perubahan langsung berhasil 71 jam lalu → 409 dengan waktu boleh lagi (WIB)", async () => {
      // 2026-12-10T02:00Z + 72 jam = 2026-12-13T02:00Z = 13 Des 09.00 WIB
      const lama = new PerubahanRepo(gw, CFG, () => new Date("2026-12-10T02:00:00.000Z"));
      await lama.tambah({
        programId: "sudan", jenis: "anggaran", level: "campaign", targetId: "1", namaTarget: "K1",
        sebelum: "250000", sesudah: "300000", alasan: "x", status: "berhasil", pesan: "",
      });
      fetchMock.mockClear();
      const e = await jalankanPerubahan(d, program, anggaran("1", 330000)).catch((x: unknown) => x);
      expect(e).toBeInstanceOf(PerubahanDitolak);
      expect((e as PerubahanDitolak).status).toBe(409);
      expect((e as PerubahanDitolak).message).toBe(
        "Anggaran K1 sudah diubah dalam 72 jam terakhir; boleh lagi setelah 13 Des 09.00 WIB",
      );
      expect(posts()).toEqual([]);
    });

    it("perubahan langsung yang sudah dibatalkan pemilik tetap dihitung → 409", async () => {
      const lama = new PerubahanRepo(gw, CFG, () => new Date("2026-12-12T01:00:00.000Z"));
      await lama.tambah({
        programId: "sudan", jenis: "anggaran", level: "campaign", targetId: "1", namaTarget: "K1",
        sebelum: "300000", sesudah: "360000", alasan: "x", status: "dibatalkan", pesan: "Dibatalkan pemilik",
      });
      const e = await jalankanPerubahan(d, program, anggaran("1", 330000)).catch((x: unknown) => x);
      expect(e).toBeInstanceOf(PerubahanDitolak);
      expect((e as PerubahanDitolak).status).toBe(409);
      expect((e as PerubahanDitolak).message).toBe(
        "Anggaran K1 sudah diubah dalam 72 jam terakhir; boleh lagi setelah 15 Des 08.00 WIB",
      );
      expect(posts()).toEqual([]);
    });

    it("dibatalkan pemilik kurang dari 72 jam lalu → 409 dihitung dari waktu pembatalan, walau perubahannya lebih lama", async () => {
      const lama = new PerubahanRepo(gw, CFG, () => new Date("2026-12-09T00:00:00.000Z")); // 97 jam lalu
      const p = await lama.tambah({
        programId: "sudan", jenis: "anggaran", level: "campaign", targetId: "1", namaTarget: "K1",
        sebelum: "300000", sesudah: "360000", alasan: "x", status: "berhasil", pesan: "",
      });
      await lama.ubah(p.id, { status: "dibatalkan", dibatalkanPada: "2026-12-12T00:00:00.000Z" });
      const e = await jalankanPerubahan(d, program, anggaran("1", 330000)).catch((x: unknown) => x);
      expect(e).toBeInstanceOf(PerubahanDitolak);
      expect((e as PerubahanDitolak).status).toBe(409);
      // 2026-12-12T00:00Z + 72 jam = 15 Des 07.00 WIB
      expect((e as PerubahanDitolak).message).toBe(
        "Anggaran K1 sudah diubah dalam 72 jam terakhir; boleh lagi setelah 15 Des 07.00 WIB",
      );
      expect(posts()).toEqual([]);
    });

    it("perubahan langsung gagal, berjenis jeda, objek lain, program lain, atau tepat 72 jam lalu tidak menghalangi", async () => {
      const dasar = {
        programId: "sudan", jenis: "anggaran" as const, level: "campaign" as const, targetId: "1", namaTarget: "K1",
        sebelum: "250000", sesudah: "300000", alasan: "x", status: "berhasil" as const, pesan: "",
      };
      await new PerubahanRepo(gw, CFG, () => new Date("2026-12-12T00:00:00.000Z")).tambah({ ...dasar, status: "gagal" });
      await new PerubahanRepo(gw, CFG, () => new Date("2026-12-12T00:00:00.000Z")).tambah({ ...dasar, jenis: "jeda", level: "ad" });
      await new PerubahanRepo(gw, CFG, () => new Date("2026-12-12T00:00:00.000Z")).tambah({ ...dasar, targetId: "3" });
      await new PerubahanRepo(gw, CFG, () => new Date("2026-12-10T01:00:00.000Z")).tambah(dasar); // tepat 72 jam lalu
      await new PerubahanRepo(gw, CFG, () => new Date("2026-12-12T00:00:00.000Z")).tambah({ ...dasar, programId: "lain" });
      const p = await jalankanPerubahan(d, program, anggaran("1", 330000));
      expect(p.status).toBe("berhasil");
    });

    function aksiRow(
      id: string, targetId: string, level: string, status: string, diubah: string, programId = "sudan", jenis = "ubah anggaran",
      meta: Record<string, unknown> = {},
    ) {
      return [
        id, `tgs_${id}`, programId, jenis,
        JSON.stringify({ level, targetId, anggaranHarianBaru: 300000, alasan: "x" }), JSON.stringify(meta), status, "", diubah, diubah,
      ];
    }

    const PESAN_72_AKSI = "Anggaran K1 sudah diubah dalam 72 jam terakhir; boleh lagi setelah 15 Des 17.30 WIB";

    it("AksiMeta pada ad set lain di kampanye beranggaran kampanye (baris lama) menghalangi perubahan kampanye", async () => {
      pasang([["GET", "/903?fields=campaign_id,name,effective_status", { campaign_id: "1", name: "AS CBO 2", effective_status: "ACTIVE" }], ...RUTE_DASAR]);
      gw.seedTab(CFG, AKSI_TAB, [AKSI_HEADER, aksiRow("aks_1", "903", "adset", "selesai", "2026-12-12T10:30:00.000Z")]);
      await ditolak(anggaran("1", 330000), 409, PESAN_72_AKSI);
    });

    it("AksiMeta dengan tempat anggaran tersimpan menghalangi tanpa membaca ad set-nya", async () => {
      gw.seedTab(CFG, AKSI_TAB, [
        AKSI_HEADER,
        aksiRow("aks_1", "903", "adset", "selesai", "2026-12-12T10:30:00.000Z", "sudan", "ubah anggaran", { tempatAnggaranId: "1" }),
      ]);
      await ditolak(anggaran("1", 330000), 409, PESAN_72_AKSI);
      expect(fetchMock.mock.calls.some(([u]) => String(u).includes("/903"))).toBe(false);
    });

    it("AksiMeta pada ad set beranggaran sendiri di kampanye lain tidak menghalangi kampanye ini", async () => {
      gw.seedTab(CFG, AKSI_TAB, [AKSI_HEADER, aksiRow("aks_1", "902", "adset", "selesai", "2026-12-12T10:30:00.000Z")]);
      const p = await jalankanPerubahan(d, program, anggaran("1", 330000));
      expect(p.status).toBe("berhasil");
    });

    it("AksiMeta ubah anggaran yang masih diproses juga menghalangi", async () => {
      gw.seedTab(CFG, AKSI_TAB, [AKSI_HEADER, aksiRow("aks_1", "1", "campaign", "diproses", "2026-12-12T10:30:00.000Z")]);
      await ditolak(anggaran("1", 330000), 409, PESAN_72_AKSI);
    });

    it("AksiMeta ubah anggaran selesai pada objek yang sama dalam 72 jam → 409", async () => {
      gw.seedTab(CFG, AKSI_TAB, [AKSI_HEADER, aksiRow("aks_1", "1", "campaign", "selesai", "2026-12-12T10:30:00.000Z")]);
      await ditolak(
        anggaran("1", 330000),
        409,
        "Anggaran K1 sudah diubah dalam 72 jam terakhir; boleh lagi setelah 15 Des 17.30 WIB",
      );
    });

    it("AksiMeta dengan target asli ad set (anggaran di kampanye) juga menghalangi", async () => {
      gw.seedTab(CFG, AKSI_TAB, [AKSI_HEADER, aksiRow("aks_1", "901", "adset", "selesai", "2026-12-12T10:30:00.000Z")]);
      await ditolak(
        anggaran("901", 330000, "adset"),
        409,
        "Anggaran K1 sudah diubah dalam 72 jam terakhir; boleh lagi setelah 15 Des 17.30 WIB",
      );
    });

    it("AksiMeta belum selesai, lebih dari 72 jam, program lain, atau jenis lain tidak menghalangi", async () => {
      gw.seedTab(CFG, AKSI_TAB, [
        AKSI_HEADER,
        aksiRow("aks_1", "1", "campaign", "gagal", "2026-12-12T10:30:00.000Z"),
        aksiRow("aks_2", "1", "campaign", "selesai", "2026-12-10T00:00:00.000Z"),
        aksiRow("aks_3", "1", "campaign", "selesai", "2026-12-12T10:30:00.000Z", "lain"),
        aksiRow("aks_4", "1", "campaign", "selesai", "2026-12-12T10:30:00.000Z", "sudan", "jeda iklan"),
      ]);
      const p = await jalankanPerubahan(d, program, anggaran("1", 330000));
      expect(p.status).toBe("berhasil");
    });
  });

  describe("kenaikan dan budget program", () => {
    it("budget program belum diisi → kenaikan 403", async () => {
      d.sisaBudget = vi.fn(async () => null);
      await ditolak(anggaran("1", 330000), 403, "Isi budget iklan program dulu sebelum agen boleh menaikkan anggaran");
    });

    it("(aktif − sekarang + baru) × 14 melewati sisa → 403", async () => {
      // Aktif: K1 300.000 + AS Mandiri 100.000 + K3 240.000 = 640.000 (K4 PAUSED tidak dihitung).
      // (640.000 − 300.000 + 360.000) × 14 = 9.800.000
      d.sisaBudget = vi.fn(async () => 9_799_999);
      await ditolak(
        anggaran("1", 360000),
        403,
        "Anggaran melewati sisa budget program: (Rp640.000 aktif − Rp300.000 sekarang + Rp360.000 baru) × 14 hari = Rp9.800.000, sisa Rp9.799.999",
      );
    });

    it("tepat di sisa budget diterima", async () => {
      d.sisaBudget = vi.fn(async () => 9_800_000);
      const p = await jalankanPerubahan(d, program, anggaran("1", 360000));
      expect(p.status).toBe("berhasil");
    });
  });

  it("tulisan Meta gagal → dicatat gagal dan dilempar lagi", async () => {
    pasang([["POST", "/1", { error: { message: "Invalid parameter", code: 100 } }, 400], ...RUTE_DASAR]);
    await expect(jalankanPerubahan(d, program, anggaran("1", 330000))).rejects.toThrow("Invalid parameter");
    const [g] = await d.perubahan.list();
    expect(g).toMatchObject({ jenis: "anggaran", targetId: "1", sebelum: "300000", sesudah: "330000", status: "gagal" });
    expect(g.pesan).toContain("Invalid parameter");
    expect(appendLog).not.toHaveBeenCalled();
  });
});

describe("tulisan Meta yang hasilnya tidak pasti", () => {
  /** Router dengan POST yang melempar (batas waktu / jaringan) sebelum ada respons. */
  function pasangLempar(postAkhiran: string, galat: unknown, rute: Rute[] = RUTE_DASAR) {
    const dasar = router(rute);
    fetchMock = vi.fn(async (u: unknown, init?: RequestInit) => {
      if (init?.method === "POST" && decodeURIComponent(String(u)).endsWith(postAkhiran)) throw galat;
      return dasar(u, init);
    });
    d.fetchImpl = fetchMock as unknown as typeof fetch;
  }
  const batasWaktu = () => new DOMException("The operation was aborted due to timeout", "TimeoutError");

  it("baris dicatat `belum pasti` sebelum tulisan Meta dikirim", async () => {
    const saatPost: unknown[] = [];
    const dasar = router(RUTE_DASAR);
    fetchMock = vi.fn(async (u: unknown, init?: RequestInit) => {
      if (init?.method === "POST") saatPost.push(...(await d.perubahan.list()));
      return dasar(u, init);
    });
    d.fetchImpl = fetchMock as unknown as typeof fetch;
    const p = await jalankanPerubahan(d, program, jeda("701"));
    expect(saatPost).toHaveLength(1);
    expect(saatPost[0]).toMatchObject({ id: p.id, targetId: "701", status: "belum pasti" });
    expect(await d.perubahan.list()).toEqual([p]);
    expect(p.status).toBe("berhasil");
  });

  it("batas waktu, lalu Meta dibaca ulang sudah sama dengan sesudah → berhasil, Log berhasil", async () => {
    pasangLempar("/1", batasWaktu(), [["GET", "/1?fields=daily_budget", { daily_budget: "330000" }], ...RUTE_DASAR]);
    const p = await jalankanPerubahan(d, program, anggaran("1", 330000));
    expect(p).toMatchObject({ targetId: "1", sesudah: "330000", status: "berhasil" });
    expect(await d.perubahan.list()).toEqual([p]);
    expect(appendLog).toHaveBeenCalledTimes(1);
    expect(appendLog.mock.calls[0][0][0]).toMatchObject({ status: "berhasil" });
  });

  it("kode 2, lalu Meta dibaca ulang belum berubah → gagal dengan pesan sudah diperiksa, 502", async () => {
    pasang([
      ["POST", "/701", { error: { message: "Service temporarily unavailable", code: 2 } }, 500],
      ["GET", "/701?fields=status", { status: "ACTIVE" }],
      ...RUTE_DASAR,
    ]);
    const e = await jalankanPerubahan(d, program, jeda("701")).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(GalatTulisMeta);
    expect((e as Error).message).toBe(
      "Meta: Service temporarily unavailable (kode 2). Keadaan di Meta sudah diperiksa: perubahan tidak terjadi",
    );
    const semua = await d.perubahan.list();
    expect(semua).toHaveLength(1);
    expect(semua[0]).toMatchObject({ targetId: "701", status: "gagal" });
    expect(semua[0].pesan).toBe(
      "Meta API: Service temporarily unavailable (kode 2). Keadaan di Meta sudah diperiksa: masih Aktif, perubahan tidak terjadi",
    );
    expect(appendLog).not.toHaveBeenCalled();
  });

  it("galat jaringan dan pembacaan ulang juga gagal → baris tetap `belum pasti`, 502, dan menghalangi 72 jam", async () => {
    pasangLempar("/1", new TypeError("fetch failed"), [
      ["GET", "/1?fields=daily_budget", { error: { message: "Service temporarily unavailable", code: 2 } }, 500],
      ...RUTE_DASAR,
    ]);
    const e = await jalankanPerubahan(d, program, anggaran("1", 330000)).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(GalatTulisMeta);
    expect((e as Error).message).toBe(
      "Meta: hasil tidak pasti (fetch failed). Perubahan dicatat belum pasti dan dihitung dalam batas 72 jam",
    );
    const [b] = await d.perubahan.list();
    expect(b).toMatchObject({ targetId: "1", sebelum: "300000", sesudah: "330000", status: "belum pasti" });
    expect(b.pesan).toContain("fetch failed");
    expect(b.pesan).toContain("Service temporarily unavailable");

    pasang();
    const kedua = await jalankanPerubahan(d, program, anggaran("1", 330000)).catch((x: unknown) => x);
    expect(kedua).toBeInstanceOf(PerubahanDitolak);
    expect((kedua as PerubahanDitolak).status).toBe(409);
    expect(posts()).toEqual([]);
  });

  it("Meta berhasil tetapi catatan gagal diperbarui → baris tetap `belum pasti` dan tetap menghalangi 72 jam", async () => {
    d.perubahan.ubah = vi.fn(async () => {
      throw new Error("Sheets mati");
    });
    const p = await jalankanPerubahan(d, program, anggaran("1", 330000));
    expect(p.status).toBe("belum pasti");
    expect(await d.perubahan.list()).toEqual([p]);
    const kedua = await jalankanPerubahan(d, program, anggaran("1", 330000)).catch((x: unknown) => x);
    expect((kedua as PerubahanDitolak).status).toBe(409);
  });
});

describe("serialisasi per program", () => {
  it("dua jeda bersamaan pada dua iklan ACTIVE terakhir di satu ad set → satu berhasil, satu 403, satu POST", async () => {
    const status: Record<string, string> = { "711": "ACTIVE", "712": "ACTIVE" };
    fetchMock = vi.fn(async (u: unknown, init?: RequestInit) => {
      const url = decodeURIComponent(String(u));
      const metode = init?.method ?? "GET";
      // Jeda sebentar agar kedua permintaan benar-benar berjalan bersamaan tanpa kunci.
      await new Promise((r) => setTimeout(r, 5));
      if (metode === "POST") {
        const id = url.split("/").pop()!;
        status[id] = new URLSearchParams(String(init?.body)).get("status")!;
        return new Response(JSON.stringify({ success: true }));
      }
      const m = /\/(71[12])\?fields=campaign_id/.exec(url);
      if (m) {
        return new Response(JSON.stringify({ campaign_id: "1", adset_id: "811", name: `Iklan ${m[1]}`, effective_status: status[m[1]] }));
      }
      if (url.includes("811/ads?fields=effective_status")) {
        return new Response(JSON.stringify({ data: Object.values(status).map((s) => ({ effective_status: s })) }));
      }
      throw new Error(`tak terduga: ${metode} ${url}`);
    });
    d.fetchImpl = fetchMock as unknown as typeof fetch;

    const hasil = await Promise.allSettled([
      jalankanPerubahan(d, program, jeda("711")),
      jalankanPerubahan(d, program, jeda("712")),
    ]);
    const ok = hasil.filter((h) => h.status === "fulfilled");
    const tolak = hasil.filter((h): h is PromiseRejectedResult => h.status === "rejected");
    expect(ok).toHaveLength(1);
    expect(tolak).toHaveLength(1);
    expect(tolak[0].reason).toBeInstanceOf(PerubahanDitolak);
    expect((tolak[0].reason as PerubahanDitolak).status).toBe(403);
    expect(posts()).toHaveLength(1);
    expect(Object.values(status).filter((s) => s === "ACTIVE")).toHaveLength(1);
  });

  it("kunci dilepas setelah galat: permintaan yang mengantre di belakang permintaan gagal tetap berjalan", async () => {
    const [gagal, berhasil] = await Promise.allSettled([
      jalankanPerubahan(d, program, jeda("703")),
      jalankanPerubahan(d, program, jeda("701")),
    ]);
    expect(gagal.status).toBe("rejected");
    expect((gagal as PromiseRejectedResult).reason).toBeInstanceOf(PerubahanDitolak);
    expect(berhasil).toMatchObject({ status: "fulfilled", value: { targetId: "701", status: "berhasil" } });
    // Antrean kosong lagi: permintaan berikutnya langsung berjalan.
    pasang();
    await expect(jalankanPerubahan(d, program, jeda("701"))).resolves.toMatchObject({ status: "berhasil" });
  });
});
