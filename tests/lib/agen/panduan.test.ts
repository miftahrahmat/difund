import { describe, expect, it } from "vitest";
import { PANDUAN } from "../../../src/lib/agen/panduan";
import { parseLaporanBaru } from "../../../src/lib/laporan/schema";

describe("PANDUAN", () => {
  it("memuat bagian wajib", () => {
    for (const judul of [
      "## Peranmu",
      "## Akses ke Difund",
      "## Analisis mingguan",
      "## Aturan isi laporan",
      "## Contoh body laporan",
      "## Sebelum mengirim",
      "## Akhir sesi",
    ]) {
      expect(PANDUAN).toContain(judul);
    }
  });
  it("menyebut semua endpoint yang dipakai", () => {
    for (const ep of ["/api/agen/program", "/api/agen/bahan", "/api/agen/laporan"]) {
      expect(PANDUAN).toContain(ep);
    }
  });
  it("tidak memuat token atau pola rahasia", () => {
    expect(PANDUAN).not.toMatch(/Bearer\s+[A-Za-z0-9]{16,}/);
    expect(PANDUAN).not.toMatch(/[a-f0-9]{32,}/);
  });
  it("contoh body lolos parseLaporanBaru", () => {
    const json = PANDUAN.split("```json")[1].split("```")[0];
    expect(parseLaporanBaru(JSON.parse(json)).ok).toBe(true);
  });
  it("memberi aturan format tanggal dan rupiah", () => {
    expect(PANDUAN).toContain("8 Des 2026");
    expect(PANDUAN).toContain("Rp 16.281.234.567");
  });
  it("memuat aturan penanganan galat per kode status", () => {
    expect(PANDUAN).toContain("409: jangan kirim ulang");
    expect(PANDUAN).toContain("404 \"Program tidak ditemukan\": lewati program itu");
    expect(PANDUAN).toContain("413 \"Body terlalu besar\": pendekkan isi lalu kirim ulang sekali");
    expect(PANDUAN).toContain("5xx: coba sekali lagi, lalu lewati dan laporkan");
    expect(PANDUAN).not.toContain("409 atau 400");
  });
  it("memuat aturan salah tolak penjaga nomor telepon", () => {
    expect(PANDUAN).toContain("Laporan tidak boleh memuat email atau nomor telepon");
    expect(PANDUAN).toContain("Rp 6,28 miliar");
    expect(PANDUAN).toContain("Rp 62,8 miliar");
    expect(PANDUAN).toContain("08-12-2026 12.30");
  });
  it("memuat aturan Keterbatasan data dan filter persis", () => {
    expect(PANDUAN).toContain("catatan\` menyebut data gagal dimuat");
    expect(PANDUAN).toContain("kecuali temuan Keterbatasan data");
    expect(PANDUAN).toContain("persis sama, bukan rentang");
  });
});
