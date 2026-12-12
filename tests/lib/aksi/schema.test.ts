import { describe, expect, it } from "vitest";
import { parseAksiAgen } from "../../../src/lib/aksi/schema";

const iklan = { kontenTugasId: "tgs_abc", versi: 2, adsetId: "120001", namaIklan: "Sudan 35-54 v2" };
const galat = (r: ReturnType<typeof parseAksiAgen>) => (r.ok ? null : r.error);

describe("parseAksiAgen iklan baru", () => {
  it("sah: cta default DONATE_NOW, urlTujuan default kosong, ID angka jadi teks", () => {
    const r = parseAksiAgen("iklan baru", { ...iklan, adsetId: 120001 });
    expect(r).toEqual({
      ok: true,
      data: { kontenTugasId: "tgs_abc", versi: 2, adsetId: "120001", namaIklan: "Sudan 35-54 v2", urlTujuan: "", cta: "DONATE_NOW" },
    });
  });
  it("cta dan urlTujuan https diterima", () => {
    const r = parseAksiAgen("iklan baru", { ...iklan, cta: "LEARN_MORE", urlTujuan: "https://www.amalsholeh.com/sudan" });
    expect(r.ok && r.data).toMatchObject({ cta: "LEARN_MORE", urlTujuan: "https://www.amalsholeh.com/sudan" });
  });
  it("versi harus bilangan bulat ≥ 1", () => {
    expect(galat(parseAksiAgen("iklan baru", { ...iklan, versi: 0 }))).toBe("Versi harus bilangan bulat ≥ 1");
    expect(galat(parseAksiAgen("iklan baru", { ...iklan, versi: 1.5 }))).toBe("Versi harus bilangan bulat ≥ 1");
    expect(galat(parseAksiAgen("iklan baru", { ...iklan, versi: "2" }))).toBe("Versi harus bilangan bulat ≥ 1");
  });
  it("namaIklan 1–200 karakter", () => {
    expect(galat(parseAksiAgen("iklan baru", { ...iklan, namaIklan: "  " }))).toBe("Nama iklan wajib diisi");
    expect(galat(parseAksiAgen("iklan baru", { ...iklan, namaIklan: "x".repeat(201) }))).toBe("Nama iklan maksimal 200 karakter");
    expect(parseAksiAgen("iklan baru", { ...iklan, namaIklan: "x".repeat(200) }).ok).toBe(true);
  });
  it("cta harus di CTA_META", () => {
    expect(galat(parseAksiAgen("iklan baru", { ...iklan, cta: "SHOP_NOW" }))).toBe(
      "CTA harus DONATE_NOW, LEARN_MORE, atau SIGN_UP",
    );
  });
  it("urlTujuan harus https", () => {
    expect(galat(parseAksiAgen("iklan baru", { ...iklan, urlTujuan: "http://www.amalsholeh.com/sudan" }))).toBe(
      "URL tujuan harus berupa URL https://",
    );
    expect(galat(parseAksiAgen("iklan baru", { ...iklan, urlTujuan: "bukan url" }))).toBe("URL tujuan harus berupa URL https://");
  });
  it("adsetId dan kontenTugasId wajib", () => {
    expect(galat(parseAksiAgen("iklan baru", { ...iklan, adsetId: "" }))).toBe("ID ad set wajib diisi");
    expect(galat(parseAksiAgen("iklan baru", { ...iklan, adsetId: undefined }))).toBe("ID ad set wajib diisi");
    expect(galat(parseAksiAgen("iklan baru", { ...iklan, adsetId: "12a" }))).toBe("ID ad set harus berupa angka");
    expect(galat(parseAksiAgen("iklan baru", { ...iklan, kontenTugasId: " " }))).toBe("ID tugas konten wajib diisi");
    expect(galat(parseAksiAgen("iklan baru", { ...iklan, kontenTugasId: null }))).toBe("ID tugas konten wajib diisi");
  });
  it("namaIklan dengan data pribadi ditolak", () => {
    expect(galat(parseAksiAgen("iklan baru", { ...iklan, namaIklan: "hubungi 081234567890" }))).toBe(
      "Isi tidak boleh memuat email atau nomor telepon",
    );
  });
  it("body bukan objek ditolak", () => {
    expect(parseAksiAgen("iklan baru", null).ok).toBe(false);
    expect(parseAksiAgen("iklan baru", [1]).ok).toBe(false);
  });
});

describe("parseAksiAgen jeda iklan", () => {
  const jeda = { level: "ad", targetId: "999", alasan: "Frekuensi tinggi" };
  it("sah", () => {
    expect(parseAksiAgen("jeda iklan", jeda)).toEqual({ ok: true, data: jeda });
    expect(parseAksiAgen("jeda iklan", { ...jeda, targetId: 999 })).toEqual({ ok: true, data: jeda });
  });
  it("level, targetId digit, alasan 1–1000", () => {
    expect(galat(parseAksiAgen("jeda iklan", { ...jeda, level: "akun" }))).toBe("Level harus campaign, adset, atau ad");
    expect(galat(parseAksiAgen("jeda iklan", { ...jeda, targetId: "99x" }))).toBe("ID target harus berupa angka");
    expect(galat(parseAksiAgen("jeda iklan", { ...jeda, targetId: "" }))).toBe("ID target wajib diisi");
    expect(galat(parseAksiAgen("jeda iklan", { ...jeda, alasan: "" }))).toBe("Alasan wajib diisi");
    expect(galat(parseAksiAgen("jeda iklan", { ...jeda, alasan: "x".repeat(1001) }))).toBe("Alasan maksimal 1000 karakter");
  });
  it("alasan dengan data pribadi ditolak", () => {
    expect(galat(parseAksiAgen("jeda iklan", { ...jeda, alasan: "kata a@b.co" }))).toBe(
      "Isi tidak boleh memuat email atau nomor telepon",
    );
  });
});

describe("parseAksiAgen ubah anggaran", () => {
  const ang = { level: "adset", targetId: "123", anggaranHarianBaru: 75000, alasan: "ROAS bagus" };
  it("sah", () => {
    expect(parseAksiAgen("ubah anggaran", ang)).toEqual({ ok: true, data: ang });
  });
  it("anggaran bilangan bulat > 0, level campaign|adset", () => {
    expect(galat(parseAksiAgen("ubah anggaran", { ...ang, anggaranHarianBaru: 0 }))).toBe(
      "Anggaran harian baru harus bilangan bulat > 0",
    );
    expect(galat(parseAksiAgen("ubah anggaran", { ...ang, anggaranHarianBaru: 10.5 }))).toBe(
      "Anggaran harian baru harus bilangan bulat > 0",
    );
    expect(galat(parseAksiAgen("ubah anggaran", { ...ang, level: "ad" }))).toBe("Level harus campaign atau adset");
    expect(galat(parseAksiAgen("ubah anggaran", { ...ang, alasan: "telp 0812-3456-7890" }))).toBe(
      "Isi tidak boleh memuat email atau nomor telepon",
    );
  });
});
