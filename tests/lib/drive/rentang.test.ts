import { describe, expect, it } from "vitest";
import { bacaRentang } from "../../../src/lib/drive/rentang";

const sebagian = (awal: number, akhir: number) => ({ jenis: "sebagian", awal, akhir });

describe("bacaRentang (ukuran 1000)", () => {
  it.each([
    [null, { jenis: "utuh" }],
    ["bytes=0-", sebagian(0, 999)],
    ["bytes=100-199", sebagian(100, 199)],
    ["bytes=900-5000", sebagian(900, 999)],
    ["bytes=-200", sebagian(800, 999)],
    ["bytes=-5000", sebagian(0, 999)],
    ["bytes=1000-", { jenis: "tidak-terpenuhi" }],
    ["bytes=500-", sebagian(500, 999)],
    ["bytes=-0", { jenis: "tidak-terpenuhi" }],
    ["bytes=0-1,5-9", { jenis: "utuh" }],
    ["items=0-1", { jenis: "utuh" }],
    ["bytes=abc", { jenis: "utuh" }],
    ["bytes=-", { jenis: "utuh" }],
    ["bytes=200-100", { jenis: "utuh" }],
  ])("%s", (header, hasil) => {
    expect(bacaRentang(header, 1000)).toEqual(hasil);
  });
});
