import { describe, expect, it } from "vitest";
import { bacaBiayaSejak, bacaHariSejak, hitungBudget, sisaBudgetDari } from "../../../src/lib/program/budget";
import { FakeSheetsGateway } from "../../../src/lib/sheets/fakeGateway";

describe("hitungBudget", () => {
  const hari = [
    { date: "2026-10-31", biaya: 999 },
    { date: "2026-11-01", biaya: 100.4 },
    { date: "2026-11-02", biaya: 200.4 },
    { date: "2026-11-03", biaya: 0 },
  ] as const;
  it("null bila total null atau mulai kosong", () => {
    expect(hitungBudget(null, "2026-11-01", [...hari])).toBeNull();
    expect(hitungBudget(1000, "", [...hari])).toBeNull();
  });
  it("mengabaikan hari sebelum mulai, membulatkan, sampai = hari terakhir berbiaya", () => {
    expect(hitungBudget(1000, "2026-11-01", [...hari])).toEqual({
      total: 1000, terpakai: 301, sisa: 699, sejak: "2026-11-01", sampai: "2026-11-02",
    });
  });
  it("sisa boleh negatif; sampai null bila tak ada biaya", () => {
    expect(hitungBudget(100, "2026-11-01", [...hari])?.sisa).toBe(-201);
    expect(hitungBudget(100, "2026-11-01", [])?.sampai).toBeNull();
  });
});

describe("bacaBiayaSejak", () => {
  it("hanya membaca tab bulan >= bulan mulai", async () => {
    const gw = new FakeSheetsGateway();
    const tab = (judul: string, biaya: number) => {
      const r = Array<string | number>(17).fill(0);
      r[0] = 1;
      r[16] = biaya;
      gw.seedTab("s", judul, [["Tanggal"], ["ket"], r]);
    };
    tab("Oktober 2026", 5);
    tab("November 2026", 7);
    tab("Desember 2026", 9);
    const baca: string[] = [];
    const orig = gw.read.bind(gw);
    gw.read = async (id, rng) => (baca.push(rng), orig(id, rng));
    const hari = await bacaBiayaSejak(gw, "s", "2026-11-15");
    expect(baca).toHaveLength(2);
    expect(baca.join()).not.toContain("Oktober");
    expect(hari.filter((h) => h.biaya > 0).map((h) => h.biaya).sort()).toEqual([7, 9]);
  });
});

describe("bacaHariSejak", () => {
  it("semua angka harian (termasuk transaksi) dari tab bulan >= bulan mulai", async () => {
    const gw = new FakeSheetsGateway();
    const r = Array<string | number>(17).fill(0);
    r[0] = 1;
    r[6] = 4; // G: transaksi
    r[16] = 9; // Q: biaya
    gw.seedTab("s", "November 2026", [["Tanggal"], ["ket"], r]);
    gw.seedTab("s", "Desember 2026", [["Tanggal"], ["ket"]]);
    const hari = await bacaHariSejak(gw, "s", "2026-11-15");
    expect(hari.find((h) => h.date === "2026-11-01")).toMatchObject({ transaksi: 4, biaya: 9 });
  });
});

describe("sisaBudgetDari", () => {
  const prog = (o: object) => ({ spreadsheetId: "s", budgetIklan: 1000, tanggalMulaiIklan: "2026-11-01", ...o }) as never;
  it("null bila budget atau tanggal mulai belum diisi, tanpa membaca sheet", async () => {
    const gw = new FakeSheetsGateway();
    await expect(sisaBudgetDari(gw)(prog({ budgetIklan: null }))).resolves.toBeNull();
    await expect(sisaBudgetDari(gw)(prog({ tanggalMulaiIklan: "" }))).resolves.toBeNull();
  });
});
