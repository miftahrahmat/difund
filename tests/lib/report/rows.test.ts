import { describe, expect, it } from "vitest";
import { buildRows } from "../../../src/lib/report/rows";

const metaDec1 = {
  date: "2026-12-01",
  reach: 100,
  impressions: 200,
  linkClicks: 30,
  result: 4,
  resultValue: 50000,
  spend: 12345,
};
const webDec1 = { date: "2026-12-01", isiForm: 5, transaksi: 3, donaturBaru: 2, raihanDonasi: 750000 };

describe("buildRows", () => {
  it("memetakan kolom dan mengisi 0 untuk tanggal tanpa data", () => {
    const rows = buildRows(["2026-12-01", "2026-12-02"], [metaDec1], [webDec1]);
    expect(rows[0]).toEqual({
      date: "2026-12-01", B: 100, C: 200, D: 30, E: 5, F: 4, G: 3, H: 2, O: 50000, P: 750000, Q: 12345,
    });
    expect(rows[1]).toEqual({
      date: "2026-12-02", B: 0, C: 0, D: 0, E: 0, F: 0, G: 0, H: 0, O: 0, P: 0, Q: 0,
    });
  });

  it("menjumlahkan entri ganda, mengabaikan tanggal di luar dates, urutan mengikuti dates", () => {
    const rows = buildRows(
      ["2026-12-02", "2026-12-01"],
      [metaDec1, metaDec1, { ...metaDec1, date: "2026-12-09" }],
      [webDec1, webDec1],
    );
    expect(rows.map((r) => r.date)).toEqual(["2026-12-02", "2026-12-01"]);
    expect(rows[1].B).toBe(200);
    expect(rows[1].Q).toBe(24690);
    expect(rows[1].E).toBe(10);
    expect(rows[1].P).toBe(1500000);
    expect(rows[0].B).toBe(0);
  });
});
