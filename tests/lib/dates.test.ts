import { describe, expect, it } from "vitest";
import {
  addDays,
  daysInMonth,
  eachDate,
  groupByMonth,
  monthTabName,
  rowForDate,
  totalRow,
  yesterdayJakarta,
} from "../../src/lib/dates";

describe("dates", () => {
  it("yesterdayJakarta menghitung kemarin dalam WIB", () => {
    expect(yesterdayJakarta(new Date("2026-12-11T17:30:00Z"))).toBe("2026-12-11");
    expect(yesterdayJakarta(new Date("2026-12-11T01:00:00Z"))).toBe("2026-12-10");
  });

  it("eachDate inklusif dan melewati batas bulan", () => {
    expect(eachDate("2026-11-29", "2026-12-02")).toEqual([
      "2026-11-29",
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
    ]);
  });

  it("eachDate menolak rentang terbalik atau lebih dari 93 hari", () => {
    expect(() => eachDate("2026-12-02", "2026-12-01")).toThrow();
    expect(eachDate("2026-01-01", "2026-04-03")).toHaveLength(93);
    expect(() => eachDate("2026-01-01", "2026-04-04")).toThrow();
  });

  it("monthTabName memakai nama bulan Indonesia", () => {
    expect(monthTabName("2026-12-05")).toBe("Desember 2026");
    expect(monthTabName("2027-02-01")).toBe("Februari 2027");
  });

  it("daysInMonth menangani tahun kabisat", () => {
    expect(daysInMonth("2028-02-10")).toBe(29);
    expect(daysInMonth("2026-02-10")).toBe(28);
    expect(daysInMonth("2026-12-10")).toBe(31);
  });

  it("rowForDate dan totalRow", () => {
    expect(rowForDate("2026-11-01")).toBe(3);
    expect(rowForDate("2026-11-30")).toBe(32);
    expect(totalRow("2026-11-15")).toBe(33);
    expect(totalRow("2026-12-15")).toBe(34);
  });

  it("groupByMonth mengelompokkan menurut nama tab", () => {
    const g = groupByMonth(["2026-11-30", "2026-12-01", "2026-12-02"]);
    expect([...g.keys()]).toEqual(["November 2026", "Desember 2026"]);
    expect(g.get("Desember 2026")).toEqual(["2026-12-01", "2026-12-02"]);
  });

  it("addDays menggeser tanggal kalender", () => {
    expect(addDays("2026-12-01", -1)).toBe("2026-11-30");
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
  });
});
