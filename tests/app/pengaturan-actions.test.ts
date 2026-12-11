import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/auth", () => ({ auth: vi.fn() }));
vi.mock("../../src/lib/config/createRepo", () => ({ createConfigRepo: vi.fn() }));
vi.mock("../../src/lib/drive/gateway", async (orig) => ({
  ...(await orig<typeof import("../../src/lib/drive/gateway")>()),
  createGoogleDriveGateway: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { hapusLogo, saveKampanye, saveProgram, unggahLogo } from "../../src/app/(admin)/pengaturan/actions";
import { auth } from "../../src/auth";
import { createConfigRepo } from "../../src/lib/config/createRepo";
import { revalidatePath } from "next/cache";
import { createGoogleDriveGateway, IzinDriveKurang } from "../../src/lib/drive/gateway";
import { resetFolderCacheForTests } from "../../src/lib/drive/folder";
import { resetEnvCacheForTests } from "../../src/lib/env";

const authMock = auth as unknown as ReturnType<typeof vi.fn>;
const repo = { getProgram: vi.fn(), getLogoFileId: vi.fn(async () => ""), upsertProgram: vi.fn(), setKampanye: vi.fn(), programIds: vi.fn(async () => [] as string[]) };
const valid = {
  id: "sudan",
  nama: "Sudan",
  spreadsheet_url: "https://docs.google.com/spreadsheets/d/1Mmj_abc/edit",
  meta_ad_account_id: "act_123",
  meta_result_action_type: "lead",
  metabase_card_ids: "56",
  metabase_program_param: "",
  aktif: "on",
  mode: "tambah",
};
const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.id",
    AUTH_SECRET: "s",
    AUTH_GOOGLE_ID: "i",
    AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64),
    CONFIG_SPREADSHEET_ID: "cfg",
    META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://mb",
    METABASE_API_KEY: "k",
    CRON_SECRET: "c",
  });
  resetEnvCacheForTests();
  repo.programIds.mockReset().mockResolvedValue([]);
  authMock.mockResolvedValue({ user: { email: "o@x.id" } });
  (createConfigRepo as ReturnType<typeof vi.fn>).mockResolvedValue(repo);
});

describe("saveProgram", () => {
  it("menolak jika bukan pemilik", async () => {
    authMock.mockResolvedValue(null);
    expect(await saveProgram(fd(valid))).toEqual({ ok: false, error: "Belum login" });
    expect(repo.upsertProgram).not.toHaveBeenCalled();
  });
  it("mengembalikan error validasi tanpa menyentuh repo", async () => {
    expect(await saveProgram(fd({ ...valid, id: "" }))).toEqual({ ok: false, error: expect.stringContaining("ID") });
    expect(await saveProgram(fd({ ...valid, metabase_card_ids: "abc" }))).toEqual({
      ok: false,
      error: expect.stringContaining("question Metabase"),
    });
    expect(repo.upsertProgram).not.toHaveBeenCalled();
  });
  it("menyimpan nilai terurai dan revalidate", async () => {
    expect(await saveProgram(fd(valid))).toEqual({ ok: true });
    expect(repo.upsertProgram).toHaveBeenCalledWith(
      expect.objectContaining({ id: "sudan", spreadsheetId: "1Mmj_abc", metaAdAccountId: "123", metabaseCardIds: [56], aktif: true }),
    );
    expect(revalidatePath).toHaveBeenCalledWith("/pengaturan");
  });
  it("mode tambah menolak ID yang sudah dipakai tanpa menimpa", async () => {
    repo.programIds.mockResolvedValueOnce(["lain", "sudan"]);
    expect(await saveProgram(fd(valid))).toEqual({ ok: false, error: "ID program sudah dipakai" });
    expect(repo.upsertProgram).not.toHaveBeenCalled();
  });
  it("tanpa field mode diperlakukan sebagai tambah (aman)", async () => {
    repo.programIds.mockResolvedValueOnce(["sudan"]);
    const { mode, ...noMode } = valid;
    void mode;
    expect(await saveProgram(fd(noMode))).toEqual({ ok: false, error: "ID program sudah dipakai" });
    expect(repo.upsertProgram).not.toHaveBeenCalled();
  });
  it("mode ubah memperbarui program yang sudah ada", async () => {
    repo.programIds.mockResolvedValue(["sudan"]);
    expect(await saveProgram(fd({ ...valid, mode: "ubah" }))).toEqual({ ok: true });
    expect(repo.upsertProgram).toHaveBeenCalledWith(expect.objectContaining({ id: "sudan" }));
  });
  it("mode ubah mempertahankan logoFileId yang sudah ada", async () => {
    repo.programIds.mockResolvedValue(["sudan"]);
    repo.getLogoFileId.mockResolvedValueOnce("1Logo");
    expect(await saveProgram(fd({ ...valid, mode: "ubah", logo_file_id: "1Hack" }))).toEqual({ ok: true });
    expect(repo.upsertProgram).toHaveBeenCalledWith(expect.objectContaining({ id: "sudan", logoFileId: "1Logo" }));
  });
  it("meneruskan error repo", async () => {
    repo.upsertProgram.mockRejectedValueOnce(new Error("Sheets down"));
    expect(await saveProgram(fd(valid))).toEqual({ ok: false, error: "Sheets down" });
  });
});

describe("saveKampanye", () => {
  it("menolak jika bukan pemilik", async () => {
    authMock.mockResolvedValue({ user: { email: "x@y.z" } });
    expect(await saveKampanye("sudan", "1")).toEqual({ ok: false, error: "Belum login" });
    expect(repo.setKampanye).not.toHaveBeenCalled();
  });
  it("menyimpan 2 kampanye, baris kosong diabaikan", async () => {
    expect(await saveKampanye("sudan", "120201,Sudan Video\n\n120202 \n")).toEqual({ ok: true });
    expect(repo.setKampanye).toHaveBeenCalledWith("sudan", [
      { programId: "sudan", metaCampaignId: "120201", nama: "Sudan Video" },
      { programId: "sudan", metaCampaignId: "120202", nama: "" },
    ]);
    expect(revalidatePath).toHaveBeenCalledWith("/pengaturan");
  });
  it("meneruskan error repo", async () => {
    repo.setKampanye.mockRejectedValueOnce(new Error("gagal"));
    expect(await saveKampanye("sudan", "1")).toEqual({ ok: false, error: "gagal" });
  });
});

describe("saveKampanye validasi", () => {
  it("menolak ID non-angka dengan menyebut barisnya", async () => {
    const r = await saveKampanye("sudan", "120201,A\nabc,B");
    expect(r).toEqual({ ok: false, error: expect.stringContaining("baris 2") });
    expect(repo.setKampanye).not.toHaveBeenCalled();
  });
  it("menyamarkan token di pesan error repo", async () => {
    repo.setKampanye.mockRejectedValueOnce(new Error("gagal Bearer abc123"));
    expect(await saveKampanye("sudan", "1")).toEqual({ ok: false, error: "gagal [disembunyikan]" });
  });
});

describe("unggahLogo", () => {
  const program = { id: "sudan", nama: "Sudan", logoFileId: "", namaMitra: "Mitra" };
  const gw = { cariAtauBuatFolder: vi.fn(async (n: string) => `folder-${n}`), unggah: vi.fn(async () => ({ id: "1Baru" })) };
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const logoFd = (data: Uint8Array | string, name = "x.png", programId = "sudan") => {
    const f = new FormData();
    f.set("programId", programId);
    f.set("logo", new File([data as BlobPart], name));
    return f;
  };
  beforeEach(() => {
    resetFolderCacheForTests();
    gw.cariAtauBuatFolder.mockClear();
    gw.unggah.mockClear().mockResolvedValue({ id: "1Baru" });
    repo.getProgram.mockReset().mockResolvedValue(program);
    (createGoogleDriveGateway as ReturnType<typeof vi.fn>).mockResolvedValue(gw);
  });

  it("menolak jika bukan pemilik", async () => {
    authMock.mockResolvedValue(null);
    expect(await unggahLogo(logoFd(png))).toEqual({ ok: false, error: "Belum login" });
  });
  it("menolak program tak dikenal", async () => {
    repo.getProgram.mockResolvedValue(null);
    expect(await unggahLogo(logoFd(png))).toEqual({ ok: false, error: "Program tidak ditemukan" });
  });
  it("menolak berkas teks", async () => {
    expect(await unggahLogo(logoFd("halo dunia"))).toEqual({ ok: false, error: "Logo harus PNG, JPEG, atau WebP" });
    expect(gw.unggah).not.toHaveBeenCalled();
  });
  it("menolak berkas tanpa isi atau bukan berkas", async () => {
    const f = new FormData();
    f.set("programId", "sudan");
    expect(await unggahLogo(f)).toEqual({ ok: false, error: "Logo harus PNG, JPEG, atau WebP" });
  });
  it("menolak berkas lebih dari 2 MB", async () => {
    const big = new Uint8Array(2 * 1024 * 1024 + 1);
    big.set(png);
    expect(await unggahLogo(logoFd(big))).toEqual({ ok: false, error: "Logo maksimal 2 MB" });
    expect(gw.unggah).not.toHaveBeenCalled();
  });
  it("mengunggah PNG sah ke Difund/Logo dan menyimpan logoFileId", async () => {
    expect(await unggahLogo(logoFd(png, "apa-saja.jpg"))).toEqual({ ok: true });
    expect(gw.unggah).toHaveBeenCalledWith(
      expect.objectContaining({ nama: "sudan-logo.png", mimeType: "image/png", indukId: "folder-Logo" }),
    );
    expect(repo.upsertProgram).toHaveBeenCalledWith({ ...program, logoFileId: "1Baru" });
    expect(revalidatePath).toHaveBeenCalledWith("/pengaturan");
  });
  it("meneruskan pesan IzinDriveKurang", async () => {
    gw.unggah.mockRejectedValueOnce(new IzinDriveKurang());
    expect(await unggahLogo(logoFd(png))).toEqual({ ok: false, error: new IzinDriveKurang().message });
    expect(repo.upsertProgram).not.toHaveBeenCalled();
  });
});

describe("hapusLogo", () => {
  const program = { id: "sudan", nama: "Sudan", logoFileId: "1Lama", namaMitra: "Mitra" };
  const gw = { cariAtauBuatFolder: vi.fn(), unggah: vi.fn(), unduh: vi.fn(), hapus: vi.fn() };
  beforeEach(() => {
    repo.getProgram.mockReset().mockResolvedValue(program);
    (createGoogleDriveGateway as ReturnType<typeof vi.fn>).mockResolvedValue(gw);
  });
  it("menolak jika bukan pemilik", async () => {
    authMock.mockResolvedValue(null);
    expect(await hapusLogo(fd({ programId: "sudan" }))).toEqual({ ok: false, error: "Belum login" });
    expect(repo.upsertProgram).not.toHaveBeenCalled();
  });
  it("menolak program tak dikenal", async () => {
    repo.getProgram.mockResolvedValue(null);
    expect(await hapusLogo(fd({ programId: "x" }))).toEqual({ ok: false, error: "Program tidak ditemukan" });
    expect(repo.upsertProgram).not.toHaveBeenCalled();
  });
  it("mengosongkan logoFileId tanpa menyentuh Drive", async () => {
    expect(await hapusLogo(fd({ programId: "sudan" }))).toEqual({ ok: true });
    expect(repo.upsertProgram).toHaveBeenCalledWith({ ...program, logoFileId: "" });
    expect(revalidatePath).toHaveBeenCalledWith("/pengaturan");
    expect(createGoogleDriveGateway).not.toHaveBeenCalled();
  });
});
