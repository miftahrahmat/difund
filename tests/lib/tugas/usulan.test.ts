import { describe, expect, it } from "vitest";
import { MAKS_KUTIPAN, MAKS_TEKS, gabungUsulan } from "../../../src/lib/tugas/usulan";

const kosong = { teks: "", kutipan: "", rencana: [] };
const u1 = { judul: "Audit event pembelian pixel", alasan: "Pixel 18 result, Metabase 6 transaksi." };
const u2 = { judul: "Uji ad set baru usia 25–44", alasan: "Usia 45+ tanpa result dua pekan." };

describe("gabungUsulan", () => {
  it("formulir kosong: judul ke keputusan, alasan ke kutipan, satu tugas umum strategi", () => {
    expect(gabungUsulan(kosong, u1, 6)).toEqual({
      teks: "Audit event pembelian pixel",
      kutipan: "Usulan laporan: Pixel 18 result, Metabase 6 transaksi.",
      rencana: [{ jenis: "umum", peran: "strategi", judul: "Audit event pembelian pixel" }],
    });
  });
  it("usulan kedua ditambahkan per baris; rencana bertambah", () => {
    const r = gabungUsulan(gabungUsulan(kosong, u1, 6), u2, 6);
    expect(r.teks).toBe("Audit event pembelian pixel\nUji ad set baru usia 25–44");
    expect(r.kutipan.split("\n")).toHaveLength(2);
    expect(r.rencana.map((x) => x.judul)).toEqual([u1.judul, u2.judul]);
  });
  it("batas: teks 500, kutipan 1000, judul 160, rencana maksimal, judul ganda tidak menambah baris", () => {
    const panjang = { judul: "J".repeat(300), alasan: "A".repeat(1200) };
    const r = gabungUsulan({ teks: "x".repeat(400), kutipan: "", rencana: [] }, panjang, 6);
    expect(r.teks.length).toBe(MAKS_TEKS);
    expect(r.kutipan.length).toBe(MAKS_KUTIPAN);
    expect(r.rencana[0].judul.length).toBe(160);
    const penuh = Array.from({ length: 6 }, (_, i) => ({ jenis: "umum" as const, peran: "strategi" as const, judul: `T${i}` }));
    expect(gabungUsulan({ ...kosong, rencana: penuh }, u1, 6).rencana).toHaveLength(6);
    expect(gabungUsulan(gabungUsulan(kosong, u1, 6), u1, 6).rencana).toHaveLength(1);
  });
});
