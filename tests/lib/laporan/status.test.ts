import { describe, expect, it } from "vitest";
import { bolehUbahIsi, bolehUbahStatus, labelStatus } from "../../../src/lib/laporan/status";

describe("aturan status laporan", () => {
  it("agen hanya bergerak antara draf dan siap dibahas", () => {
    expect(bolehUbahStatus("draf", "siap dibahas", "agen")).toBe(true);
    expect(bolehUbahStatus("siap dibahas", "draf", "agen")).toBe(true);
    expect(bolehUbahStatus("siap dibahas", "sudah dibahas", "agen")).toBe(false);
    expect(bolehUbahStatus("sudah dibahas", "siap dibahas", "agen")).toBe(false);
  });
  it("pemilik boleh ke mana saja", () => {
    expect(bolehUbahStatus("sudah dibahas", "draf", "pemilik")).toBe(true);
    expect(bolehUbahStatus("draf", "sudah dibahas", "pemilik")).toBe(true);
  });
  it("isi", () => {
    expect(bolehUbahIsi("sudah dibahas", "agen")).toBe(false);
    expect(bolehUbahIsi("siap dibahas", "agen")).toBe(true);
    expect(bolehUbahIsi("sudah dibahas", "pemilik")).toBe(true);
  });
  it("label", () => {
    expect(labelStatus("siap dibahas")).toBe("Siap dibahas");
    expect(labelStatus("draf")).toBe("Draf");
    expect(labelStatus("sudah dibahas")).toBe("Sudah dibahas");
  });
});
