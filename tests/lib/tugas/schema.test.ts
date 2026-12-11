import { describe, expect, it } from "vitest";
import {
  MAKS_SUB_TUGAS,
  parseEditKeputusan,
  parseKeputusanAgen,
  parseKeputusanPemilik,
  parseSubTugasAgen,
  parseUbahTugasAgen,
} from "../../../src/lib/tugas/schema";

const ok = {
  programId: "p",
  rapatId: "m1",
  teks: "Tambah konten",
  rencana: [{ jenis: "umum", peran: "strategi", judul: "Tambah 3 konten" }],
};
const PRIBADI = { ok: false, error: "Isi tidak boleh memuat email atau nomor telepon" };

describe("parseKeputusanAgen", () => {
  it("menerima data sah dan membuang kunci asing", () => {
    const r = parseKeputusanAgen({ ...ok, status: "dikonfirmasi" });
    expect(r.ok).toBe(true);
    if (r.ok) expect("status" in r.data).toBe(false);
  });
  it("menolak rencana kosong, jenis tak dikenal, rencana > 6", () => {
    expect(parseKeputusanAgen({ ...ok, rencana: [] }).ok).toBe(false);
    expect(parseKeputusanAgen({ ...ok, rencana: [{ jenis: "terbang", peran: "strategi", judul: "x" }] }).ok).toBe(false);
    expect(parseKeputusanAgen({ ...ok, rencana: Array(7).fill(ok.rencana[0]) }).ok).toBe(false);
  });
  it("menjaga data pribadi di semua teks", () => {
    expect(parseKeputusanAgen({ ...ok, teks: "hubungi 0812-3456-7890" })).toEqual(PRIBADI);
    expect(parseKeputusanAgen({ ...ok, kutipan: "a@b.co" })).toEqual(PRIBADI);
    expect(
      parseKeputusanAgen({ ...ok, rencana: [{ jenis: "umum", peran: "strategi", judul: "kirim ke a@b.co" }] }),
    ).toEqual(PRIBADI);
  });
  it("tidak memeriksa pengenal (rapatId heksa dengan tanda hubung)", () => {
    expect(parseKeputusanAgen({ ...ok, rapatId: "2f1c-0812-3456-789a" }).ok).toBe(true);
    expect(parseKeputusanAgen({ ...ok, programId: "2f1c-0812-3456-789a", laporanId: "2f1c-0812-3456-789a" }).ok).toBe(true);
  });
  it("batas panjang", () => {
    expect(parseKeputusanAgen({ ...ok, teks: "x".repeat(501) }).ok).toBe(false);
    expect(parseKeputusanAgen({ ...ok, teks: "  " }).ok).toBe(false);
  });
});

describe("parseKeputusanPemilik", () => {
  it("rapatId opsional dan tanpa penjaga data pribadi", () => {
    expect(parseKeputusanPemilik({ ...ok, rapatId: undefined, teks: "WA 0812-3456-7890" }).ok).toBe(true);
  });
});

describe("parseEditKeputusan", () => {
  it("semua field opsional dan tidak diisi default", () => {
    expect(parseEditKeputusan({})).toEqual({ ok: true, data: {} });
    expect(parseEditKeputusan(undefined).ok).toBe(true);
  });
  it("menerima teks, kutipan, rencana dan tanpa penjaga data pribadi", () => {
    const r = parseEditKeputusan({ teks: " WA 0812-3456-7890 ", kutipan: "", rencana: ok.rencana });
    expect(r).toEqual({ ok: true, data: { teks: "WA 0812-3456-7890", kutipan: "", rencana: ok.rencana } });
  });
  it("batas sama dengan keputusan pemilik", () => {
    expect(parseEditKeputusan({ teks: "" })).toEqual({ ok: false, error: "Teks keputusan wajib diisi" });
    expect(parseEditKeputusan({ teks: "x".repeat(501) }).ok).toBe(false);
    expect(parseEditKeputusan({ kutipan: "x".repeat(1001) }).ok).toBe(false);
    expect(parseEditKeputusan({ rencana: [] }).ok).toBe(false);
    expect(parseEditKeputusan({ rencana: Array(7).fill(ok.rencana[0]) }).ok).toBe(false);
    expect(parseEditKeputusan({ rencana: [{ jenis: "x", peran: "strategi", judul: "a" }] }).ok).toBe(false);
  });
});

describe("parseSubTugasAgen", () => {
  it("wajib indukId", () => {
    expect(parseSubTugasAgen({ jenis: "brief", peran: "strategi", judul: "Brief" }).ok).toBe(false);
    expect(parseSubTugasAgen({ indukId: "tgs_aaaaaaaa", jenis: "brief", peran: "strategi", judul: "Brief" }).ok).toBe(true);
  });
  it("indukId tidak diperiksa penjaga data pribadi", () => {
    expect(
      parseSubTugasAgen({ indukId: "2f1c-0812-3456-789a", jenis: "brief", peran: "strategi", judul: "B" }).ok,
    ).toBe(true);
  });
  it("penjaga data pribadi pada isi", () => {
    expect(
      parseSubTugasAgen({ indukId: "t", jenis: "brief", peran: "strategi", judul: "B", isi: "a@b.co" }),
    ).toEqual(PRIBADI);
  });
  it("jenis umum ditolak", () => {
    expect(parseSubTugasAgen({ indukId: "tgs_aaaaaaaa", jenis: "umum", peran: "strategi", judul: "B" })).toEqual({
      ok: false,
      error: "Sub-tugas tidak boleh berjenis umum",
    });
  });
  it("konstanta", () => expect(MAKS_SUB_TUGAS).toBe(10));
});

describe("parseUbahTugasAgen", () => {
  it("aturan", () => {
    expect(parseUbahTugasAgen({ status: "disetujui" }).ok).toBe(false);
    expect(parseUbahTugasAgen({}).ok).toBe(false);
    expect(parseUbahTugasAgen({ hasil: "x".repeat(20001) }).ok).toBe(false);
    expect(parseUbahTugasAgen({ hasil: "kontak a@b.co" })).toEqual(PRIBADI);
    expect(parseUbahTugasAgen({ status: "menunggu persetujuan", oleh: "pemilik" })).toEqual({
      ok: true,
      data: { status: "menunggu persetujuan" },
    });
  });
});
