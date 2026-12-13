import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSheetsGateway } from "../../../src/lib/sheets/fakeGateway";
import { ConfigRepo } from "../../../src/lib/config/repo";
import type { Kampanye, LogEntry, Program } from "../../../src/lib/config/types";

const CFG = "cfg";
const sudan: Program = {
  id: "sudan",
  nama: "Sudan",
  spreadsheetId: "sheet-sudan",
  metaAdAccountId: "123456",
  metaResultActionType: "lead",
  metabaseCardIds: [56],
  metabaseProgramParam: "",
  aktif: true,
  namaMitra: "",
  logoFileId: "",
  budgetIklan: null,
  tanggalMulaiIklan: "",
  folderKontenId: "",
  metaPageId: "",
  metaIgUserId: "",
  urlTujuan: "",
  agenUbahLangsung: false,
};
const k1: Kampanye = { programId: "sudan", metaCampaignId: "c1", nama: "Satu" };
const k2: Kampanye = { programId: "sudan", metaCampaignId: "c2", nama: "Dua" };

let gw: FakeSheetsGateway;
let repo: ConfigRepo;
beforeEach(async () => {
  gw = new FakeSheetsGateway();
  repo = new ConfigRepo(gw, CFG);
  await repo.ensureTabs();
});

describe("ConfigRepo", () => {
  it("ensureTabs membuat tab dan header, idempoten", async () => {
    await repo.ensureTabs();
    expect((await gw.listTabs(CFG)).map((t) => t.title)).toEqual(["Program", "Kampanye", "Log"]);
    expect(gw.snapshot(CFG, "Program")[0]).toEqual([
      "id", "nama", "spreadsheet_id", "meta_ad_account_id", "meta_result_action_type",
      "metabase_card_ids", "metabase_program_param", "aktif",
      "nama_mitra", "logo_file_id", "budget_iklan", "tanggal_mulai_iklan", "folder_konten_id",
      "meta_page_id", "meta_ig_user_id", "url_tujuan", "agen_ubah_langsung",
    ]);
    expect(gw.snapshot(CFG, "Kampanye")).toEqual([["program_id", "meta_campaign_id", "nama"]]);
    expect(gw.snapshot(CFG, "Log")[0]).toEqual([
      "waktu", "jenis", "program_id", "tanggal_mulai", "tanggal_selesai", "status", "pesan",
    ]);
  });

  it("ensureTabs hanya menambah tab yang belum ada", async () => {
    const g = new FakeSheetsGateway();
    const full = gw.snapshot(CFG, "Program")[0];
    g.seedTab(CFG, "Program", [full]);
    await new ConfigRepo(g, CFG).ensureTabs();
    expect((await g.listTabs(CFG)).map((t) => t.title)).toEqual(["Program", "Kampanye", "Log"]);
    expect(g.snapshot(CFG, "Program")).toEqual([full]);
  });

  it("ensureTabs melebarkan header Program yang lama", async () => {
    const g = new FakeSheetsGateway();
    const lama = ["id", "nama", "spreadsheet_id", "meta_ad_account_id", "meta_result_action_type", "metabase_card_ids", "metabase_program_param", "aktif"];
    const data = ["a", "A", "s", "1", "lead", "56", "", "TRUE"];
    g.seedTab(CFG, "Program", [lama, data]);
    const spy = vi.spyOn(g, "writeRanges");
    await new ConfigRepo(g, CFG).ensureTabs();
    const programCalls = spy.mock.calls.filter(([, d]) => d[0].range.startsWith("Program!"));
    expect(programCalls).toHaveLength(1);
    expect(programCalls[0][1]).toEqual([{ range: "Program!A1:Q1", values: [gw.snapshot(CFG, "Program")[0]] }]);
    expect(g.snapshot(CFG, "Program")[0]).toHaveLength(17);
    expect(g.snapshot(CFG, "Program")[1]).toEqual(data);
  });

  it("ensureTabs melebarkan header 13 kolom ke A1:Q1", async () => {
    const g = new FakeSheetsGateway();
    const lama = gw.snapshot(CFG, "Program")[0].slice(0, 13);
    const data = ["a", "A", "s", "1", "lead", "56", "", "TRUE", "", "", "", "", ""];
    g.seedTab(CFG, "Program", [lama, data]);
    const spy = vi.spyOn(g, "writeRanges");
    await new ConfigRepo(g, CFG).ensureTabs();
    const calls = spy.mock.calls.filter(([, d]) => d[0].range.startsWith("Program!"));
    expect(calls[0][1][0].range).toBe("Program!A1:Q1");
    expect(g.snapshot(CFG, "Program")[0]).toHaveLength(17);
    expect(g.snapshot(CFG, "Program")[1]).toEqual(data);
  });

  it("listPrograms membaca baris A-M lama dengan default kolom N-P kosong", async () => {
    await gw.appendRows(CFG, "Program", [
      ["a", "A", "s", "1", "lead", "56", "", "TRUE", "", "", "", "", ""],
    ]);
    expect((await repo.listPrograms())[0]).toMatchObject({ metaPageId: "", metaIgUserId: "", urlTujuan: "" });
  });

  it("listPrograms membaca kolom N-P", async () => {
    await gw.appendRows(CFG, "Program", [
      ["a", "A", "s", "1", "lead", "56", "", "TRUE", "", "", "", "", "", "1234567890", "17841400000000000",
        "https://www.amalsholeh.com/sedekahrutinsubuh?utm_source=meta"],
    ]);
    expect((await repo.listPrograms())[0]).toMatchObject({
      metaPageId: "1234567890", metaIgUserId: "17841400000000000",
      urlTujuan: "https://www.amalsholeh.com/sedekahrutinsubuh?utm_source=meta",
    });
  });

  it("agen_ubah_langsung: TRUE/ya/1 → true; kosong, FALSE, atau baris lama tanpa kolom → false", async () => {
    const baris = (id: string, v?: string) => {
      const r = [id, "P", "s", "1", "lead", "56", "", "TRUE", "", "", "", "", "", "", "", ""];
      return v === undefined ? r : [...r, v];
    };
    await gw.appendRows(CFG, "Program", [
      baris("a", "TRUE"), baris("b", "ya"), baris("c", "1"), baris("d", "FALSE"), baris("e", ""), baris("f"),
    ]);
    const hasil = Object.fromEntries((await repo.listPrograms()).map((p) => [p.id, p.agenUbahLangsung]));
    expect(hasil).toEqual({ a: true, b: true, c: true, d: false, e: false, f: false });
  });

  it("agen_ubah_langsung tersimpan lewat upsertProgram (TRUE/FALSE, kolom Q)", async () => {
    await repo.upsertProgram({ ...sudan, agenUbahLangsung: true });
    expect(gw.snapshot(CFG, "Program")[1][16]).toBe("TRUE");
    expect((await repo.getProgram("sudan"))!.agenUbahLangsung).toBe(true);
    await repo.upsertProgram({ ...sudan, agenUbahLangsung: false });
    expect(gw.snapshot(CFG, "Program")[1][16]).toBe("FALSE");
    expect((await repo.getProgram("sudan"))!.agenUbahLangsung).toBe(false);
  });

  it("ensureTabs melebarkan header Program lama (16 kolom) sampai agen_ubah_langsung", async () => {
    const g = new FakeSheetsGateway();
    const r = new ConfigRepo(g, CFG);
    g.seedTab(CFG, "Program", [["id", "nama", "spreadsheet_id", "meta_ad_account_id", "meta_result_action_type",
      "metabase_card_ids", "metabase_program_param", "aktif", "nama_mitra", "logo_file_id", "budget_iklan",
      "tanggal_mulai_iklan", "folder_konten_id", "meta_page_id", "meta_ig_user_id", "url_tujuan"]]);
    await r.ensureTabs();
    expect(g.snapshot(CFG, "Program")[0][16]).toBe("agen_ubah_langsung");
  });

  it("listPrograms membaca baris lama A-H dengan default kolom baru", async () => {
    await gw.appendRows(CFG, "Program", [["a", "A", "s", "1", "lead", "56", "", "TRUE"]]);
    expect(await repo.listPrograms()).toEqual([{ ...sudan, id: "a", nama: "A", spreadsheetId: "s", metaAdAccountId: "1" }]);
  });

  it("listPrograms membaca kolom I-M", async () => {
    await gw.appendRows(CFG, "Program", [
      ["a", "A", "s", "1", "lead", "56", "", "TRUE", "Sedekah Rutin", "1AbC", "50000000", "2026-11-01", "1FoLdEr"],
    ]);
    expect((await repo.listPrograms())[0]).toMatchObject({
      namaMitra: "Sedekah Rutin", logoFileId: "1AbC", budgetIklan: 50000000,
      tanggalMulaiIklan: "2026-11-01", folderKontenId: "1FoLdEr",
    });
  });

  it("tanggal_mulai_iklan hanya ISO sah; serial atau teks lain menjadi kosong", async () => {
    for (const [i, v] of [[1, 46327], [2, "01/11/2026"], [3, "2026-02-30"], [4, "2026-11-01"]] as const) {
      await gw.appendRows(CFG, "Program", [
        [`p${i}`, "P", "s", "1", "lead", "56", "", "TRUE", "", "", "", v, ""],
      ]);
    }
    const hasil = Object.fromEntries((await repo.listPrograms()).map((p) => [p.id, p.tanggalMulaiIklan]));
    expect(hasil).toMatchObject({ p1: "", p2: "", p3: "", p4: "2026-11-01" });
  });

  it("upsertProgram menulis A-Q, budget null jadi kosong", async () => {
    await repo.upsertProgram(sudan);
    const spy = vi.spyOn(gw, "writeRanges");
    await repo.upsertProgram({ ...sudan, namaMitra: "M", budgetIklan: 1000, metaPageId: "111", urlTujuan: "https://x.com" });
    expect(spy.mock.calls[0][1][0].range).toBe("Program!A2:Q2");
    const row = gw.snapshot(CFG, "Program")[1];
    expect(row.slice(8)).toEqual(["M", "", 1000, "", "", "111", "", "https://x.com", "FALSE"]);
    await repo.upsertProgram(sudan);
    expect(gw.snapshot(CFG, "Program")[1][10]).toBe("");
  });

  it("getLogoFileId membaca baris mentah meski kartu tidak valid", async () => {
    await gw.appendRows(CFG, "Program", [
      ["rusak", "R", "s", "1", "lead", "abc", "", "TRUE", "", " 1LoGo ", "", "", ""],
    ]);
    expect(await repo.listPrograms()).toEqual([]);
    expect(await repo.getLogoFileId("rusak")).toBe("1LoGo");
    expect(await repo.getLogoFileId("tidak-ada")).toBe("");
  });

  it("budget_iklan toleran: angka, desimal, teks Rp, dan tak terbaca", async () => {
    const mk = (id: string, b: string | number) => [id, id, "s", "1", "lead", "56", "", "TRUE", "", "", b, "", ""];
    await gw.appendRows(CFG, "Program", [mk("a", 50000000), mk("b", 1500.6), mk("c", "Rp 50.000.000"), mk("d", "lima juta")]);
    expect((await repo.listPrograms()).map((p) => p.budgetIklan)).toEqual([50000000, 1501, 50000000, null]);
  });

  it("getProgram mengembalikan program atau null untuk ID tak dikenal", async () => {
    await repo.upsertProgram(sudan);
    expect(await repo.getProgram("sudan")).toEqual(sudan);
    expect(await repo.getProgram("tidak-ada")).toBeNull();
  });

  it("programIds membaca semua ID di kolom A, termasuk baris yang tidak valid", async () => {
    await repo.upsertProgram(sudan);
    await gw.appendRows(CFG, "Program", [[" rusak ", "x", "s", "1", "lead", "bukan-angka"]]);
    expect(await repo.listPrograms()).toHaveLength(1);
    expect(await repo.programIds()).toEqual(["sudan", "rusak"]);
  });

  it("upsertProgram menyisipkan lalu memperbarui baris yang sama", async () => {
    await repo.upsertProgram(sudan);
    await repo.upsertProgram({ ...sudan, nama: "Sudan 2" });
    expect(await repo.listPrograms()).toEqual([{ ...sudan, nama: "Sudan 2" }]);
    expect(gw.snapshot(CFG, "Program")).toHaveLength(2);
    expect(gw.snapshot(CFG, "Program")[1][7]).toBe("TRUE");
  });

  it("menyimpan beberapa card id dan aktif=false", async () => {
    const p = { ...sudan, id: "b", metabaseCardIds: [701, 702], aktif: false, metabaseProgramParam: "x" };
    await repo.upsertProgram(sudan);
    await repo.upsertProgram(p);
    expect(gw.snapshot(CFG, "Program")[2][5]).toBe("701,702");
    expect(gw.snapshot(CFG, "Program")[2][7]).toBe("FALSE");
    expect(await repo.listPrograms()).toEqual([sudan, p]);
  });

  it("mengurai aktif, card id, dan melewati baris tidak valid tanpa melempar", async () => {
    await gw.appendRows(CFG, "Program", [
      ["a", "A", "s", "1", "lead", "56, 57", "", "true"],
      ["b", "B", "s", "1", "lead", "56", "", "FALSE"],
      ["c", "C", "s", "1", "lead", "56", "", ""],
      ["d", "D", "s", "1", "lead", "56", "", "ya"],
      ["e", "E", "s", "1", "lead", "56", "", 1],
      ["f", "F", "s", "1", "lead", "56,abc", "", "TRUE"],
      ["g", "G", "s", "1", "lead", "", "", "TRUE"],
      ["h", "H", "s", "1", "lead", "56,", "", "TRUE"],
      ["i", "I", "s", "act_1", "lead", 56, "p", "TRUE"],
    ]);
    const ps = await repo.listPrograms();
    expect(ps.map((p) => p.id)).toEqual(["a", "b", "c", "d", "e", "i"]);
    expect(ps.map((p) => p.aktif)).toEqual([true, false, false, true, true, true]);
    expect(ps[0].metabaseCardIds).toEqual([56, 57]);
    expect(ps[5].metabaseCardIds).toEqual([56]);
    expect(ps[5].metabaseProgramParam).toBe("p");
  });

  it("setKampanye mengganti, tidak menambah, dan tidak menyentuh program lain", async () => {
    const other: Kampanye = { programId: "lain", metaCampaignId: "z", nama: "Z" };
    await repo.setKampanye("lain", [other]);
    await repo.setKampanye("sudan", [k1, k2]);
    await repo.setKampanye("sudan", [k2]);
    expect(await repo.listKampanye("sudan")).toEqual([k2]);
    expect(await repo.listKampanye("lain")).toEqual([other]);
    expect(await repo.listKampanye()).toEqual([other, k2]);
    await repo.setKampanye("sudan", []);
    expect(await repo.listKampanye()).toEqual([other]);
  });

  it("setKampanye menulis dalam satu panggilan: gagal di tengah tidak menghapus pemetaan lama", async () => {
    const other: Kampanye = { programId: "lain", metaCampaignId: "z", nama: "Z" };
    await repo.setKampanye("sudan", [k1, k2]);
    await repo.setKampanye("lain", [other]);
    const write = vi.spyOn(gw, "writeRanges").mockRejectedValueOnce(new Error("Google 503"));
    const del = vi.spyOn(gw, "deleteRows");
    const append = vi.spyOn(gw, "appendRows");
    await expect(repo.setKampanye("sudan", [k2])).rejects.toThrow("Google 503");
    expect(write).toHaveBeenCalledTimes(1);
    expect(del).not.toHaveBeenCalled();
    expect(append).not.toHaveBeenCalled();
    expect(await repo.listKampanye()).toEqual([k1, k2, other]);
  });

  it("setKampanye merapikan baris kosong dan mengosongkan sisa baris lama", async () => {
    await repo.setKampanye("sudan", [k1, k2]);
    await gw.writeRanges(CFG, [{ range: "Kampanye!A4:C5", values: [["", "", ""], ["lain", "z", "Z"]] }]);
    await repo.setKampanye("sudan", []);
    expect(gw.snapshot(CFG, "Kampanye").slice(1).filter((r) => r.some((c) => c !== ""))).toEqual([
      ["lain", "z", "Z"],
    ]);
    expect(await repo.listKampanye()).toEqual([{ programId: "lain", metaCampaignId: "z", nama: "Z" }]);
  });

  it("tambahKampanye menambah di akhir daftar program dan idempoten", async () => {
    const other: Kampanye = { programId: "lain", metaCampaignId: "z", nama: "Z" };
    await repo.setKampanye("lain", [other]);
    await repo.setKampanye("sudan", [k1]);
    await repo.tambahKampanye("sudan", { metaCampaignId: "c2", nama: "Dua" });
    await repo.tambahKampanye("sudan", { metaCampaignId: "c2", nama: "Dua lagi" });
    expect(await repo.listKampanye("sudan")).toEqual([k1, k2]);
    expect(await repo.listKampanye("lain")).toEqual([other]);
  });

  it("tambahKampanye tanpa perubahan tidak menulis", async () => {
    await repo.setKampanye("sudan", [k1]);
    const write = vi.spyOn(gw, "writeRanges");
    await repo.tambahKampanye("sudan", { metaCampaignId: "c1", nama: "Satu" });
    expect(write).not.toHaveBeenCalled();
  });

  it("hapusKampanye menghapus satu kampanye program saja; yang tidak ada tidak menulis", async () => {
    const other: Kampanye = { programId: "lain", metaCampaignId: "c2", nama: "Z" };
    await repo.setKampanye("lain", [other]);
    await repo.setKampanye("sudan", [k1, k2]);
    await repo.hapusKampanye("sudan", "c2");
    expect(await repo.listKampanye("sudan")).toEqual([k1]);
    expect(await repo.listKampanye("lain")).toEqual([other]);
    const write = vi.spyOn(gw, "writeRanges");
    await repo.hapusKampanye("sudan", "c2");
    expect(write).not.toHaveBeenCalled();
  });

  it("appendLog dan recentLogs terbaru dulu", async () => {
    const base = {
      jenis: "manual" as const, programId: "sudan", tanggalMulai: "2026-12-01",
      tanggalSelesai: "2026-12-02", status: "berhasil" as const,
    };
    const log1: LogEntry = { ...base, waktu: "2026-12-03T01:00:00.000Z", pesan: "satu" };
    const log2: LogEntry = { ...base, waktu: "2026-12-03T02:00:00.000Z", status: "gagal", pesan: "dua" };
    await repo.appendLog([log1, log2]);
    expect(await repo.recentLogs(1)).toEqual([log2]);
    expect(await repo.recentLogs(10)).toEqual([log2, log1]);
  });
});
