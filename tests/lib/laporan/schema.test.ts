import { describe, expect, it } from "vitest";
import { memuatDataPribadi, parseLaporanBaru, parseLaporanUbah } from "../../../src/lib/laporan/schema";

const valid = {
  programId: "sudan", dari: "2026-12-01", sampai: "2026-12-07", judul: "Analisis mingguan Sudan",
  isi: { ringkasan: "CTR turun.", temuan: [{ judul: "CTR turun", isi: "Dari 1,8% ke 1,2%.", angka: [{ label: "CTR", nilai: "1,2%" }] }], usulan: [] },
};

describe("parseLaporanBaru", () => {
  it("menerima laporan sah dengan status default", () => {
    expect(parseLaporanBaru(valid)).toEqual({ ok: true, data: { ...valid, status: "siap dibahas" } });
  });
  it("menolak status, tanggal, dan batas yang salah", () => {
    expect(parseLaporanBaru({ ...valid, status: "sudah dibahas" }).ok).toBe(false);
    expect(parseLaporanBaru({ ...valid, dari: "2026-12-08" }).ok).toBe(false);
    expect(parseLaporanBaru({ ...valid, sampai: "2026-02-30" }).ok).toBe(false);
    expect(parseLaporanBaru({ ...valid, isi: { ...valid.isi, temuan: [] } }).ok).toBe(false);
    expect(parseLaporanBaru({ ...valid, judul: "x".repeat(121) }).ok).toBe(false);
  });
  it("menolak data pribadi", () => {
    const pribadi = { ...valid, isi: { ...valid.isi, temuan: [{ ...valid.isi.temuan[0], isi: "Hubungi 0812-3456-7890" }] } };
    expect(parseLaporanBaru(pribadi)).toEqual({ ok: false, error: "Laporan tidak boleh memuat email atau nomor telepon" });
  });
  it("menolak laporan terlalu panjang", () => {
    const panjang = { ...valid, isi: { ...valid.isi, temuan: Array.from({ length: 12 }, () => ({ judul: "t", isi: "x".repeat(2000), angka: Array.from({ length: 8 }, () => ({ label: "l".repeat(60), nilai: "n".repeat(60) })) })), usulan: Array.from({ length: 12 }, () => ({ judul: "u", alasan: "a".repeat(1000) })) } };
    expect(parseLaporanBaru(panjang)).toEqual({ ok: false, error: "Laporan terlalu panjang" });
  });
});

describe("memuatDataPribadi", () => {
  it("mendeteksi email dan nomor HP", () => {
    expect(memuatDataPribadi("donatur a.b@contoh.org")).toBe(true);
    expect(memuatDataPribadi("+62 812 3456 7890")).toBe(true);
  });
  it("tidak menolak nominal rupiah dan angka biasa", () => {
    expect(memuatDataPribadi("Biaya Rp 1.250.000 dan Rp 812.345.678")).toBe(false);
    expect(memuatDataPribadi("Raihan Rp 16.281.234.567")).toBe(false);
    expect(memuatDataPribadi("CTR 0,8% pada 08.00")).toBe(false);
  });
});

describe("parseLaporanUbah", () => {
  it("minimal satu field", () => {
    expect(parseLaporanUbah({}).ok).toBe(false);
    expect(parseLaporanUbah({ status: "draf" })).toEqual({ ok: true, data: { status: "draf" } });
  });
  it("memeriksa data pribadi pada judul", () => {
    expect(parseLaporanUbah({ judul: "Hubungi a@b.co" }).ok).toBe(false);
  });
});
