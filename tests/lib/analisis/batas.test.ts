import { beforeEach, describe, expect, it } from "vitest";
import { catatPicu, cekBatas, JEDA_ANALISIS_MS, resetBatasUntukTes } from "../../../src/lib/analisis/batas";

beforeEach(() => resetBatasUntukTes());

describe("batas klik ganda", () => {
  it("0 sebelum dicatat", () => {
    expect(cekBatas("a|7 hari", 1000)).toBe(0);
  });
  it("setelah dicatat mengembalikan sisa waktu penuh, lalu 0 setelah jeda", () => {
    const t = 5_000_000;
    catatPicu("a|7 hari", t);
    expect(cekBatas("a|7 hari", t)).toBe(JEDA_ANALISIS_MS);
    expect(cekBatas("a|7 hari", t + 1000)).toBe(JEDA_ANALISIS_MS - 1000);
    expect(cekBatas("a|7 hari", t + JEDA_ANALISIS_MS)).toBe(0);
  });
  it("kunci lain tidak ikut terkunci", () => {
    catatPicu("a|7 hari", 100);
    expect(cekBatas("b|7 hari", 100)).toBe(0);
    expect(cekBatas("a|sejak tayang", 100)).toBe(0);
  });
  it("jeda 10 menit", () => {
    expect(JEDA_ANALISIS_MS).toBe(10 * 60 * 1000);
  });
});
