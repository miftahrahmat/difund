import { describe, expect, it } from "vitest";
import { FakeSheetsGateway } from "../../../src/lib/sheets/fakeGateway";
import { monthTabs, readMonth } from "../../../src/lib/report/readMonth";

const SID = "s";

describe("monthTabs", () => {
  it("hanya tab bulan, terbaru dulu", () => {
    const tabs = [{ title: "Oktober 2026" }, { title: "Sheet1" }, { title: "Desember 2026" }, { title: "Januari 2025" }];
    expect(monthTabs(tabs)).toEqual([
      { title: "Desember 2026", month: "2026-12-01" },
      { title: "Oktober 2026", month: "2026-10-01" },
      { title: "Januari 2025", month: "2025-01-01" },
    ]);
  });
});

describe("readMonth", () => {
  it("membaca angka harian, menjumlahkan, dan jangkauan bulanan dari baris TOTAL", async () => {
    const gw = new FakeSheetsGateway();
    const rows: (string | number)[][] = [["Tanggal"], ["ket"]];
    for (let d = 1; d <= 30; d++) {
      const r = Array<string | number>(17).fill(0);
      r[0] = d;
      if (d === 2) {
        Object.assign(r, { 1: 100, 2: 1000, 3: 50, 4: 10, 5: 4, 6: 3, 7: 2, 14: 300000, 15: "250000", 16: 120000 });
      }
      if (d === 3) Object.assign(r, { 16: 80000, 8: '=IFERROR(D5/C5,"")' });
      rows.push(r);
    }
    rows.push(["TOTAL", 900]);
    gw.seedTab(SID, "November 2026", rows);

    const m = await readMonth(gw, SID, { title: "November 2026", month: "2026-11-01" });
    expect(m.days).toHaveLength(30);
    expect(m.days[1]).toEqual({
      date: "2026-11-02",
      day: 2,
      jangkauan: 100,
      tayangan: 1000,
      klik: 50,
      isiForm: 10,
      result: 4,
      transaksi: 3,
      donaturBaru: 2,
      raihanMeta: 300000,
      raihanWeb: 250000,
      biaya: 120000,
    });
    expect(m.sums.biaya).toBe(200000);
    expect(m.sums.raihanWeb).toBe(250000);
    expect(m.jangkauanBulanan).toBe(900);
  });

  it("tab pendek atau kosong dibaca sebagai nol, tanpa error", async () => {
    const gw = new FakeSheetsGateway();
    gw.seedTab(SID, "Februari 2027", [["Tanggal"]]);
    const m = await readMonth(gw, SID, { title: "Februari 2027", month: "2027-02-01" });
    expect(m.days).toHaveLength(28);
    expect(m.sums.biaya).toBe(0);
    expect(m.jangkauanBulanan).toBe(0);
  });
});

import { combineDays, loadProgramMonth } from "../../../src/lib/report/dashboard";
import type { Program } from "../../../src/lib/config/types";

const prog = (spreadsheetId: string): Program => ({
  id: "p",
  nama: "P",
  spreadsheetId,
  metaAdAccountId: "1",
  metaResultActionType: "lead",
  metabaseCardIds: [1],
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
});

describe("loadProgramMonth / combineDays", () => {
  it("memilih tab terbaru, atau tab bulan yang diminta; spreadsheet tanpa tab bulan -> month null", async () => {
    const gw = new FakeSheetsGateway();
    gw.seedTab("a", "November 2026", [[], [], [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 500]]);
    gw.seedTab("a", "Desember 2026", [[], [], [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 700]]);
    gw.seedTab("b", "Sheet1", [["x"]]);

    const latest = await loadProgramMonth(gw, prog("a"), null);
    expect(latest.month?.tab).toBe("Desember 2026");
    const nov = await loadProgramMonth(gw, prog("a"), "2026-11-01");
    expect(nov.month?.sums.biaya).toBe(500);
    const none = await loadProgramMonth(gw, prog("b"), null);
    expect(none.month).toBeNull();
    expect(none.error).toBeUndefined();

    const both = combineDays([latest.month!, latest.month!]);
    expect(both.days[0].biaya).toBe(1400);
    expect(both.sums.biaya).toBe(1400);
  });

  it("spreadsheet tidak bisa dibaca -> error, tidak dilempar", async () => {
    const gw = new FakeSheetsGateway();
    const r = await loadProgramMonth(gw, prog("tidak-ada"), null);
    expect(r.month).toBeNull();
    expect(typeof r.error === "string" || r.tabs.length === 0).toBe(true);
  });
});
