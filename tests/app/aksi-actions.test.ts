import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/auth", () => ({ auth: vi.fn() }));
vi.mock("../../src/lib/tugas/createRepo", () => ({ createKerjaRepo: vi.fn() }));
vi.mock("../../src/lib/drive/gateway", () => ({ createGoogleDriveGateway: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { revalidatePath } from "next/cache";
import { setujuiDanJalankan, siapkanDiMeta, tayangkan } from "../../src/app/(admin)/tugas/aksi-actions";
import { auth } from "../../src/auth";
import { AksiRepo } from "../../src/lib/aksi/repo";
import type { Program } from "../../src/lib/config/types";
import { createGoogleDriveGateway } from "../../src/lib/drive/gateway";
import { resetEnvCacheForTests } from "../../src/lib/env";
import { KontenRepo } from "../../src/lib/konten/repo";
import { LaporanRepo } from "../../src/lib/laporan/repo";
import { FakeSheetsGateway } from "../../src/lib/sheets/fakeGateway";
import { createKerjaRepo } from "../../src/lib/tugas/createRepo";
import { KeputusanRepo, RiwayatRepo, TugasRepo } from "../../src/lib/tugas/repo";

const authMock = auth as unknown as ReturnType<typeof vi.fn>;
const createMock = createKerjaRepo as unknown as ReturnType<typeof vi.fn>;
const driveMock = createGoogleDriveGateway as unknown as ReturnType<typeof vi.fn>;
const CFG = "cfg";
const saved = { ...process.env };

const program: Program = {
  id: "sudan", nama: "Sudan", spreadsheetId: "s", metaAdAccountId: "77", metaResultActionType: "x",
  metabaseCardIds: [1], metabaseProgramParam: "sudan-bantu", aktif: true, namaMitra: "", logoFileId: "",
  budgetIklan: null, tanggalMulaiIklan: "", folderKontenId: "", metaPageId: "pg1", metaIgUserId: "", urlTujuan: "", agenUbahLangsung: false,
};

let repos: {
  keputusan: KeputusanRepo;
  tugas: TugasRepo;
  riwayat: RiwayatRepo;
  laporan: LaporanRepo;
  konten: KontenRepo;
  aksi: AksiRepo;
  config: object;
};
let fetchMock: ReturnType<typeof vi.fn>;
let postJeda: { status: number; body: unknown };

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.id", AUTH_SECRET: "s", AUTH_GOOGLE_ID: "i", AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64), CONFIG_SPREADSHEET_ID: CFG, META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://mb", METABASE_API_KEY: "k", CRON_SECRET: "c",
  });
  resetEnvCacheForTests();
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
      listKampanye: vi.fn(async () => [{ programId: "sudan", metaCampaignId: "2", nama: "K2" }]),
      appendLog: vi.fn(async () => {}),
    },
  };
  postJeda = { status: 200, body: { success: true } };
  fetchMock = vi.fn(async (u: unknown, init?: RequestInit) => {
    if (init?.method === "POST") return new Response(JSON.stringify(postJeda.body), { status: postJeda.status });
    if (String(u).includes("/888?")) {
      return new Response(JSON.stringify({ campaign_id: "2", name: "Iklan A", effective_status: "ACTIVE" }));
    }
    throw new Error(`tak terduga: ${String(u)}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  authMock.mockResolvedValue({ user: { email: "o@x.id" } });
  createMock.mockResolvedValue(repos);
  driveMock.mockResolvedValue({ unduh: vi.fn() });
});
afterEach(() => {
  vi.unstubAllGlobals();
  process.env = { ...saved };
  resetEnvCacheForTests();
});

async function tugasJeda() {
  const [t] = await repos.tugas.createMany([
    {
      keputusanId: "k", indukId: "", programId: "sudan", jenis: "jeda iklan", peran: "pengelola iklan",
      judul: "Jeda iklan A", isi: "", status: "menunggu persetujuan",
    },
  ]);
  await repos.aksi.simpanRencana({
    tugasId: t.id, programId: "sudan", jenis: "jeda iklan", rincian: { level: "ad", targetId: "888", alasan: "CPA tinggi" },
  });
  return t;
}

describe("aksi-actions", () => {
  it("tanpa sesi pemilik → Belum login; tidak ada repo, Drive, atau panggilan Meta", async () => {
    authMock.mockResolvedValue({ user: { email: "lain@x.id" } });
    for (const r of [await siapkanDiMeta("tgs_a"), await tayangkan("tgs_a"), await setujuiDanJalankan("tgs_a")]) {
      expect(r).toEqual({ ok: false, error: "Belum login" });
    }
    authMock.mockResolvedValue(null);
    expect(await setujuiDanJalankan("tgs_a")).toEqual({ ok: false, error: "Belum login" });
    expect(createMock).not.toHaveBeenCalled();
    expect(driveMock).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("setujuiDanJalankan sukses → ok, tugas disetujui, revalidasi /tugas, /tugas/<id>, /", async () => {
    const t = await tugasJeda();
    expect(await setujuiDanJalankan(t.id)).toEqual({ ok: true });
    expect((await repos.tugas.get(t.id))?.status).toBe("disetujui");
    expect(revalidatePath).toHaveBeenCalledWith("/tugas");
    expect(revalidatePath).toHaveBeenCalledWith(`/tugas/${t.id}`);
    expect(revalidatePath).toHaveBeenCalledWith("/");
    expect(driveMock).not.toHaveBeenCalled();
  });

  it("aksi gagal di Meta → ok:false dengan pesan aksi, halaman tetap disegarkan", async () => {
    postJeda = { status: 400, body: { error: { message: "Invalid parameter", code: 100 } } };
    const t = await tugasJeda();
    expect(await setujuiDanJalankan(t.id)).toEqual({ ok: false, error: "Meta API: Invalid parameter (kode 100)" });
    expect((await repos.aksi.getByTugas(t.id))?.status).toBe("gagal");
    expect(revalidatePath).toHaveBeenCalledWith(`/tugas/${t.id}`);
  });

  it("AlurTidakBoleh → pesannya; tayangkan sebelum disiapkan ditolak", async () => {
    const [t] = await repos.tugas.createMany([
      {
        keputusanId: "k", indukId: "", programId: "sudan", jenis: "iklan baru", peran: "pengelola iklan",
        judul: "Iklan", isi: "", status: "menunggu persetujuan",
      },
    ]);
    await repos.aksi.simpanRencana({
      tugasId: t.id, programId: "sudan", jenis: "iklan baru",
      rincian: { kontenTugasId: "tgs_k", versi: 1, adsetId: "555", namaIklan: "Iklan", urlTujuan: "", cta: "DONATE_NOW" },
    });
    expect(await tayangkan(t.id)).toEqual({ ok: false, error: "Siapkan iklan di Meta dulu" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("siapkanDiMeta memakai Drive; galat lain → pesan aman tanpa rahasia", async () => {
    createMock.mockRejectedValue(new Error("boom Bearer abcSECRET123"));
    const r = await siapkanDiMeta("tgs_a");
    expect(r.ok).toBe(false);
    expect(JSON.stringify(r)).not.toContain("SECRET123");
  });
});
