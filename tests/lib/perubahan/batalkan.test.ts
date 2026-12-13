import { beforeEach, describe, expect, it, vi } from "vitest";
import { AksiRepo } from "../../../src/lib/aksi/repo";
import type { ConfigRepo } from "../../../src/lib/config/repo";
import type { Program } from "../../../src/lib/config/types";
import { resetEnvCacheForTests } from "../../../src/lib/env";
import { batalkanPerubahan } from "../../../src/lib/perubahan/batalkan";
import type { DepsPerubahan } from "../../../src/lib/perubahan/jalankan";
import { PerubahanRepo } from "../../../src/lib/perubahan/repo";
import type { PerubahanAgen } from "../../../src/lib/perubahan/types";
import { FakeSheetsGateway } from "../../../src/lib/sheets/fakeGateway";
import { AlurTidakBoleh } from "../../../src/lib/tugas/alur";

const CFG = "cfg";
const NOW = new Date("2026-12-13T01:00:00.000Z");

const program: Program = {
  id: "sudan", nama: "Sudan", spreadsheetId: "s", metaAdAccountId: "77", metaResultActionType: "x",
  metabaseCardIds: [1], metabaseProgramParam: "sudan-bantu", aktif: true, namaMitra: "", logoFileId: "",
  budgetIklan: 50_000_000, tanggalMulaiIklan: "2026-12-01", folderKontenId: "", metaPageId: "pg1", metaIgUserId: "",
  urlTujuan: "", agenUbahLangsung: false,
};

/** [metode, potongan URL, body, status] — URL dibandingkan setelah di-decode. */
type Rute = [string, string, unknown, number?];

function router(rute: Rute[]) {
  return vi.fn(async (u: unknown, init?: RequestInit) => {
    const url = decodeURIComponent(String(u));
    const metode = init?.method ?? "GET";
    const r = rute.find(([m, k]) => m === metode && (metode === "POST" ? url.endsWith(k) : url.includes(k)));
    if (!r) throw new Error(`tak terduga: ${metode} ${url}`);
    return new Response(JSON.stringify(r[2]), { status: r[3] ?? 200 });
  });
}

const MATA_UANG: Rute = ["GET", "act_77?fields=currency", { currency: "IDR" }];
const IKLAN_PAUSED: Rute = ["GET", "/701?fields=status", { status: "PAUSED" }];
const ANGGARAN_330: Rute = ["GET", "/1?fields=daily_budget,lifetime_budget", { daily_budget: "330000" }];
const POST_701: Rute = ["POST", "/701", { success: true }];
const POST_1: Rute = ["POST", "/1", { success: true }];

let gw: FakeSheetsGateway;
let d: DepsPerubahan;
let fetchMock: ReturnType<typeof router>;
let appendLog: ReturnType<typeof vi.fn>;

const posts = () => fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "POST");
const bodyPost = (i = 0) => String((posts()[i][1] as RequestInit).body);

function pasang(rute: Rute[]) {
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
  appendLog = vi.fn(async () => {});
  const config = {
    getProgram: vi.fn(async (id: string) => (id === program.id ? program : null)),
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
  pasang([MATA_UANG, IKLAN_PAUSED, ANGGARAN_330, POST_701, POST_1]);
});

const catatJeda = (status: PerubahanAgen["status"] = "berhasil") =>
  d.perubahan.tambah({
    programId: "sudan", jenis: "jeda", level: "ad", targetId: "701", namaTarget: "Iklan A",
    sebelum: "ACTIVE", sesudah: "PAUSED", alasan: "CPR 7 hari Rp61.000", status, pesan: "",
  });

const catatAnggaran = (status: PerubahanAgen["status"] = "berhasil") =>
  d.perubahan.tambah({
    programId: "sudan", jenis: "anggaran", level: "campaign", targetId: "1", namaTarget: "K1",
    sebelum: "300000", sesudah: "330000", alasan: "CPR 7 hari Rp18.900", status, pesan: "",
  });

async function ditolak(id: string, pesan: string) {
  const sebelum = await d.perubahan.get(id);
  const e = await batalkanPerubahan(d, id).then(
    () => null,
    (x: unknown) => x,
  );
  expect(e).toBeInstanceOf(AlurTidakBoleh);
  expect((e as Error).message).toBe(pesan);
  expect(posts()).toEqual([]);
  expect(await d.perubahan.get(id)).toEqual(sebelum);
  expect(appendLog).not.toHaveBeenCalled();
}

const BERUBAH = "Keadaan iklan sudah berubah sejak perubahan ini; tidak ada yang diubah";

describe("batalkanPerubahan", () => {
  it("batalkan jeda: iklan masih PAUSED → ACTIVE, status dibatalkan, pesan 'Dibatalkan pemilik', satu entri Log", async () => {
    const c = await catatJeda();
    const hasil = await batalkanPerubahan(d, c.id);

    expect(posts()).toHaveLength(1);
    expect(String(posts()[0][0])).toContain("/701");
    expect(bodyPost()).toContain("status=ACTIVE");
    expect(hasil).toEqual({ ...c, status: "dibatalkan", pesan: "Dibatalkan pemilik", dibatalkanPada: NOW.toISOString() });
    expect(await d.perubahan.get(c.id)).toEqual(hasil);
    expect(appendLog).toHaveBeenCalledTimes(1);
    expect(appendLog.mock.calls[0][0]).toEqual([
      {
        waktu: NOW.toISOString(), jenis: "meta", programId: "sudan", tanggalMulai: "2026-12-13", tanggalSelesai: "2026-12-13",
        status: "berhasil", pesan: "Pemilik membatalkan perubahan agen: iklan Iklan A dinyalakan lagi",
      },
    ]);
  });

  it("batalkan anggaran: harian sekarang == sesudah → kembali ke sebelum", async () => {
    const c = await catatAnggaran();
    const hasil = await batalkanPerubahan(d, c.id);

    expect(posts()).toHaveLength(1);
    expect(String(posts()[0][0])).toMatch(/\/1$/);
    expect(bodyPost()).toBe("daily_budget=300000");
    expect(hasil.status).toBe("dibatalkan");
    expect(hasil.pesan).toBe("Dibatalkan pemilik");
    expect(appendLog).toHaveBeenCalledTimes(1);
    expect(appendLog.mock.calls[0][0][0].pesan).toBe(
      "Pemilik membatalkan perubahan agen: anggaran harian K1 Rp330.000 → Rp300.000",
    );
  });

  it("anggaran akun non-IDR memakai satuan terkecil Meta", async () => {
    pasang([["GET", "act_77?fields=currency", { currency: "USD" }], ["GET", "/1?fields=daily_budget", { daily_budget: "33000" }], POST_1]);
    const c = await d.perubahan.tambah({
      programId: "sudan", jenis: "anggaran", level: "campaign", targetId: "1", namaTarget: "K1",
      sebelum: "300", sesudah: "330", alasan: "x", status: "berhasil", pesan: "",
    });
    await batalkanPerubahan(d, c.id);
    expect(bodyPost()).toBe("daily_budget=30000");
  });

  it("batalkan tidak terkena batas 72 jam (perubahan baru saja terjadi)", async () => {
    // Catatan anggaran lain pada objek yang sama, beberapa menit lalu.
    await catatAnggaran();
    const c = await catatAnggaran();
    await expect(batalkanPerubahan(d, c.id)).resolves.toMatchObject({ status: "dibatalkan" });
  });

  it("keadaan sudah berubah (anggaran Meta ≠ sesudah) → menolak tanpa POST", async () => {
    pasang([MATA_UANG, ["GET", "/1?fields=daily_budget,lifetime_budget", { daily_budget: "350000" }], POST_1]);
    const c = await catatAnggaran();
    await ditolak(c.id, BERUBAH);
  });

  it("anggaran sekarang lifetime atau kosong → keadaan sudah berubah", async () => {
    const c = await catatAnggaran();
    pasang([MATA_UANG, ["GET", "/1?fields=daily_budget,lifetime_budget", { lifetime_budget: "9000000" }], POST_1]);
    await ditolak(c.id, BERUBAH);
    pasang([MATA_UANG, ["GET", "/1?fields=daily_budget,lifetime_budget", { daily_budget: "330000", lifetime_budget: "9000000" }], POST_1]);
    await ditolak(c.id, BERUBAH);
    pasang([MATA_UANG, ["GET", "/1?fields=daily_budget,lifetime_budget", {}], POST_1]);
    await ditolak(c.id, BERUBAH);
  });

  it("iklan sudah tidak PAUSED atau sudah dihapus → keadaan sudah berubah", async () => {
    const c = await catatJeda();
    pasang([["GET", "/701?fields=status", { status: "ACTIVE" }], POST_701]);
    await ditolak(c.id, BERUBAH);
    pasang([["GET", "/701?fields=status", { status: "ARCHIVED" }], POST_701]);
    await ditolak(c.id, BERUBAH);
    pasang([["GET", "/701?fields=status", { error: { message: "Unsupported get request", code: 100 } }, 400], POST_701]);
    await ditolak(c.id, BERUBAH);
  });

  it("`belum pasti`: dibatalkan bila keadaan Meta sama dengan sesudah", async () => {
    const c = await catatJeda("belum pasti");
    await expect(batalkanPerubahan(d, c.id)).resolves.toMatchObject({ status: "dibatalkan" });
    expect(bodyPost()).toContain("status=ACTIVE");
  });

  it("`belum pasti`: keadaan Meta bukan sesudah (perubahan tidak terjadi) → menolak tanpa POST", async () => {
    const c = await catatAnggaran("belum pasti");
    pasang([MATA_UANG, ["GET", "/1?fields=daily_budget,lifetime_budget", { daily_budget: "300000" }], POST_1]);
    await ditolak(c.id, BERUBAH);
  });

  it("status bukan berhasil → 'Perubahan ini tidak bisa dibatalkan', tanpa membaca Meta", async () => {
    const gagal = await catatJeda("gagal");
    const batal = await catatAnggaran("dibatalkan");
    await ditolak(gagal.id, "Perubahan ini tidak bisa dibatalkan");
    await ditolak(batal.id, "Perubahan ini tidak bisa dibatalkan");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("id tidak dikenal → 'Perubahan tidak ditemukan'", async () => {
    await ditolak("prb_tidakada", "Perubahan tidak ditemukan");
  });

  it("dua klik bersamaan: hanya satu tulisan ke Meta, yang kedua ditolak", async () => {
    const c = await catatJeda();
    const [a, b] = await Promise.allSettled([batalkanPerubahan(d, c.id), batalkanPerubahan(d, c.id)]);
    expect(posts()).toHaveLength(1);
    expect(a.status).toBe("fulfilled");
    expect(b.status).toBe("rejected");
    expect((b as PromiseRejectedResult).reason).toBeInstanceOf(AlurTidakBoleh);
    expect(((b as PromiseRejectedResult).reason as Error).message).toBe("Perubahan ini tidak bisa dibatalkan");
    expect(appendLog).toHaveBeenCalledTimes(1);
  });

  it("tulisan Meta gagal → galat dilempar, baris tetap berhasil, Log gagal", async () => {
    pasang([IKLAN_PAUSED, ["POST", "/701", { error: { message: "Server sibuk", code: 2 } }, 500]]);
    const c = await catatJeda();
    await expect(batalkanPerubahan(d, c.id)).rejects.toThrow("Server sibuk");
    expect(await d.perubahan.get(c.id)).toEqual(c);
    expect(appendLog).toHaveBeenCalledTimes(1);
    expect(appendLog.mock.calls[0][0][0]).toMatchObject({ jenis: "meta", status: "gagal", programId: "sudan" });
    expect(appendLog.mock.calls[0][0][0].pesan).toMatch(/^Pemilik gagal membatalkan perubahan agen \(iklan Iklan A\): .*Server sibuk/);
  });
});
