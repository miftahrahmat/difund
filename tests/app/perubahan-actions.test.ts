import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/auth", () => ({ auth: vi.fn() }));
vi.mock("../../src/lib/tugas/createRepo", () => ({ createKerjaRepo: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { revalidatePath } from "next/cache";
import { batalkanPerubahanAgen } from "../../src/app/(admin)/perubahan-actions";
import { auth } from "../../src/auth";
import { AksiRepo } from "../../src/lib/aksi/repo";
import type { Program } from "../../src/lib/config/types";
import { resetEnvCacheForTests } from "../../src/lib/env";
import { PerubahanRepo } from "../../src/lib/perubahan/repo";
import { FakeSheetsGateway } from "../../src/lib/sheets/fakeGateway";
import { createKerjaRepo } from "../../src/lib/tugas/createRepo";

const authMock = auth as unknown as ReturnType<typeof vi.fn>;
const createMock = createKerjaRepo as unknown as ReturnType<typeof vi.fn>;
const CFG = "cfg";
const saved = { ...process.env };

const program: Program = {
  id: "sudan", nama: "Sudan", spreadsheetId: "s", metaAdAccountId: "77", metaResultActionType: "x",
  metabaseCardIds: [1], metabaseProgramParam: "sudan-bantu", aktif: true, namaMitra: "", logoFileId: "",
  budgetIklan: null, tanggalMulaiIklan: "", folderKontenId: "", metaPageId: "pg1", metaIgUserId: "", urlTujuan: "", agenUbahLangsung: false,
};

let perubahan: PerubahanRepo;
let fetchMock: ReturnType<typeof vi.fn>;
let statusIklan: string;

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.id", AUTH_SECRET: "s", AUTH_GOOGLE_ID: "i", AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64), CONFIG_SPREADSHEET_ID: CFG, META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://mb", METABASE_API_KEY: "k", CRON_SECRET: "c",
  });
  resetEnvCacheForTests();
  const gw = new FakeSheetsGateway();
  perubahan = new PerubahanRepo(gw, CFG);
  statusIklan = "PAUSED";
  fetchMock = vi.fn(async (u: unknown, init?: RequestInit) => {
    if (init?.method === "POST") return new Response(JSON.stringify({ success: true }));
    if (String(u).includes("/701?")) return new Response(JSON.stringify({ status: statusIklan }));
    throw new Error(`tak terduga: ${String(u)}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  authMock.mockResolvedValue({ user: { email: "o@x.id" } });
  createMock.mockResolvedValue({
    perubahan,
    aksi: new AksiRepo(gw, CFG),
    config: { getProgram: vi.fn(async () => program), appendLog: vi.fn(async () => {}) },
    sheets: gw,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  process.env = { ...saved };
  resetEnvCacheForTests();
});

const catatJeda = () =>
  perubahan.tambah({
    programId: "sudan", jenis: "jeda", level: "ad", targetId: "701", namaTarget: "Iklan A",
    sebelum: "ACTIVE", sesudah: "PAUSED", alasan: "CPR tinggi", status: "berhasil", pesan: "",
  });

describe("batalkanPerubahanAgen", () => {
  it("bukan pemilik → Belum login, tanpa menyentuh repo atau Meta", async () => {
    authMock.mockResolvedValue({ user: { email: "lain@x.id" } });
    expect(await batalkanPerubahanAgen("prb_1")).toEqual({ ok: false, error: "Belum login" });
    expect(createMock).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("pemilik → iklan dinyalakan lagi, baris dibatalkan, beranda dan iklan disegarkan", async () => {
    const c = await catatJeda();
    expect(await batalkanPerubahanAgen(c.id)).toEqual({ ok: true });
    expect((await perubahan.get(c.id))?.status).toBe("dibatalkan");
    expect(revalidatePath).toHaveBeenCalledWith("/");
    expect(revalidatePath).toHaveBeenCalledWith("/iklan");
  });

  it("keadaan sudah berubah → pesan penolakan, tanpa POST", async () => {
    statusIklan = "ACTIVE";
    const c = await catatJeda();
    expect(await batalkanPerubahanAgen(c.id)).toEqual({
      ok: false, error: "Keadaan iklan sudah berubah sejak perubahan ini; tidak ada yang diubah",
    });
    expect(fetchMock.mock.calls.filter(([, i]) => (i as RequestInit | undefined)?.method === "POST")).toEqual([]);
  });
});
