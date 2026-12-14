import { describe, expect, it } from "vitest";
import { materiIklan } from "../../../src/lib/aksi/types";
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
    expect(galat(parseAksiAgen("iklan baru", { ...iklan, adsetId: undefined }))).toBe(
      "Isi salah satu: adsetId (ad set yang sudah ada) atau adsetBaru (ad set baru)",
    );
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

describe("parseAksiAgen iklan baru dengan adsetBaru", () => {
  const tanpaAdset = { kontenTugasId: iklan.kontenTugasId, versi: iklan.versi, namaIklan: iklan.namaIklan };
  const baru = {
    kampanyeId: 1200,
    acuanAdsetId: "1201",
    nama: "Sudan · Perempuan 35–54",
    umurMin: 35,
    umurMaks: 54,
    gender: "wanita",
    alasan: "Perempuan 35–54 menyumbang 48% transaksi",
  };
  it("sah: default penempatan otomatis, anggaranHarian null, adsetId kosong", () => {
    const r = parseAksiAgen("iklan baru", { ...tanpaAdset, adsetBaru: baru });
    expect(r).toEqual({
      ok: true,
      data: {
        kontenTugasId: "tgs_abc",
        versi: 2,
        adsetId: "",
        namaIklan: "Sudan 35-54 v2",
        urlTujuan: "",
        cta: "DONATE_NOW",
        adsetBaru: { ...baru, kampanyeId: "1200", penempatan: "otomatis", anggaranHarian: null },
      },
    });
  });
  it("gender default semua, anggaranHarian diterima", () => {
    const tanpaGender = { ...baru, gender: undefined };
    const r = parseAksiAgen("iklan baru", { ...tanpaAdset, adsetBaru: { ...tanpaGender, anggaranHarian: 50000, penempatan: "instagram" } });
    expect(r.ok && r.data).toMatchObject({ adsetBaru: { gender: "semua", anggaranHarian: 50000, penempatan: "instagram" } });
  });
  it("tepat salah satu dari adsetId dan adsetBaru", () => {
    const pesan = "Isi salah satu: adsetId (ad set yang sudah ada) atau adsetBaru (ad set baru)";
    expect(galat(parseAksiAgen("iklan baru", { ...iklan, adsetBaru: baru }))).toBe(pesan);
    expect(galat(parseAksiAgen("iklan baru", tanpaAdset))).toBe(pesan);
  });
  it("umur 18–65 dan minimal ≤ maksimal", () => {
    const g = (o: object) => galat(parseAksiAgen("iklan baru", { ...tanpaAdset, adsetBaru: { ...baru, ...o } }));
    expect(g({ umurMin: 17 })).toBe("Umur minimal harus bilangan bulat 18–65");
    expect(g({ umurMaks: 66 })).toBe("Umur maksimal harus bilangan bulat 18–65");
    expect(g({ umurMin: 55, umurMaks: 54 })).toBe("Umur minimal tidak boleh lebih dari umur maksimal");
  });
  it("gender, penempatan, anggaran, dan ID diperiksa", () => {
    const g = (o: object) => galat(parseAksiAgen("iklan baru", { ...tanpaAdset, adsetBaru: { ...baru, ...o } }));
    expect(g({ gender: "lainnya" })).toBe("Gender harus semua, pria, atau wanita");
    expect(g({ penempatan: "audience_network" })).toMatch(/^Penempatan harus otomatis, instagram, facebook, atau daftar posisi/);
    expect(g({ penempatan: ["facebook_reels", "audience_network"] })).toMatch(/^Penempatan harus/);
    expect(g({ penempatan: [] })).toMatch(/^Penempatan harus/);
    expect(g({ anggaranHarian: 0 })).toBe("Anggaran harian ad set harus bilangan bulat > 0");
    expect(g({ acuanAdsetId: "x1" })).toBe("ID ad set acuan harus berupa angka");
    expect(g({ kampanyeId: "" })).toBe("ID kampanye wajib diisi");
    expect(g({ alasan: "" })).toBe("Alasan wajib diisi");
  });
  it("nama dan alasan ad set dengan data pribadi ditolak", () => {
    const g = (o: object) => galat(parseAksiAgen("iklan baru", { ...tanpaAdset, adsetBaru: { ...baru, ...o } }));
    expect(g({ nama: "hubungi 081234567890" })).toBe("Isi tidak boleh memuat email atau nomor telepon");
    expect(g({ alasan: "tanya a@b.co" })).toBe("Isi tidak boleh memuat email atau nomor telepon");
  });
});

describe("parseAksiAgen ubah target", () => {
  const t = { adsetId: "120", target: { umurMaks: 44, penempatan: ["facebook_reels", "instagram_feed", "facebook_reels"] }, alasan: "45+ tanpa result" };
  it("sah: hanya isian yang dikirim, posisi ganda dibuang", () => {
    expect(parseAksiAgen("ubah target", t)).toEqual({
      ok: true,
      data: { adsetId: "120", target: { umurMaks: 44, penempatan: ["facebook_reels", "instagram_feed"] }, alasan: "45+ tanpa result" },
    });
    expect(parseAksiAgen("ubah target", { ...t, target: { gender: "pria" } }).ok).toBe(true);
    expect(parseAksiAgen("ubah target", { ...t, target: { penempatan: "otomatis" } }).ok).toBe(true);
  });
  it("target kosong, umur terbalik, posisi asing, alasan pribadi ditolak", () => {
    expect(galat(parseAksiAgen("ubah target", { ...t, target: {} }))).toBe("Isi minimal satu dari umurMin, umurMaks, gender, atau penempatan");
    expect(galat(parseAksiAgen("ubah target", { ...t, target: { umurMin: 45, umurMaks: 44 } }))).toBe(
      "Umur minimal tidak boleh lebih dari umur maksimal",
    );
    expect(galat(parseAksiAgen("ubah target", { ...t, target: { penempatan: ["messenger_inbox"] } }))).toMatch(/^Penempatan harus/);
    expect(galat(parseAksiAgen("ubah target", { ...t, adsetId: "x" }))).toBe("ID ad set harus berupa angka");
    expect(galat(parseAksiAgen("ubah target", { ...t, alasan: "a@b.co" }))).toBe("Isi tidak boleh memuat email atau nomor telepon");
  });
});

describe("parseAksiAgen jeda iklan", () => {
  const jeda = { level: "ad", targetId: "999", alasan: "Frekuensi tinggi" };
  it("sah", () => {
    expect(parseAksiAgen("jeda iklan", jeda)).toEqual({ ok: true, data: { ...jeda, nyalakan: false } });
    expect(parseAksiAgen("jeda iklan", { ...jeda, targetId: 999 })).toEqual({ ok: true, data: { ...jeda, nyalakan: false } });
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

describe("parseAksiAgen kampanye baru", () => {
  const sah = {
    kampanye: { nama: "SS · Uji", anggaranHarian: 300000, acuanAdsetId: "1203", alasan: "CPR Rp24.800" },
    adset: [{ nama: "SS · Luas", umurMin: 25, umurMaks: 54 }],
    iklan: [
      { kontenTugasId: "tgs_a", versi: 2, namaIklan: "SS · A · v2" },
      { kontenTugasId: "tgs_b", versi: 1, namaIklan: "SS · B · v1" },
    ],
  };
  it("sah; bawaan gender semua, penempatan otomatis, cta LEARN_MORE, urlTujuan ''", () => {
    expect(parseAksiAgen("kampanye baru", sah)).toEqual({
      ok: true,
      data: {
        kampanye: sah.kampanye,
        adset: [{ nama: "SS · Luas", umurMin: 25, umurMaks: 54, gender: "semua", penempatan: "otomatis" }],
        iklan: sah.iklan.map((i) => ({ ...i, cta: "LEARN_MORE" })),
        urlTujuan: "",
      },
    });
  });
  it.each([
    [{ ...sah, adset: [] }, "Minimal 1 ad set"],
    [{ ...sah, adset: Array(4).fill(sah.adset[0]) }, "Maksimal 3 ad set"],
    [{ ...sah, iklan: [sah.iklan[0]] }, "Minimal 2 iklan"],
    [{ ...sah, iklan: Array(7).fill(sah.iklan[0]) }, "Maksimal 6 iklan"],
    [{ ...sah, iklan: [sah.iklan[0], sah.iklan[0]] }, "Konten iklan tidak boleh ganda"],
    [
      { ...sah, kampanye: { ...sah.kampanye, anggaranHarian: 99000 }, adset: [sah.adset[0], sah.adset[0]] },
      "Anggaran harian kampanye minimal Rp 50.000 per ad set",
    ],
    [{ ...sah, kampanye: { ...sah.kampanye, alasan: "hubungi 081234567890" } }, "Isi tidak boleh memuat email atau nomor telepon"],
    [{ ...sah, adset: [{ ...sah.adset[0], nama: "hubungi 081234567890" }] }, "Isi tidak boleh memuat email atau nomor telepon"],
    [{ ...sah, kampanye: { ...sah.kampanye, nama: "a@b.com" } }, "Isi tidak boleh memuat email atau nomor telepon"],
    [{ ...sah, iklan: [{ ...sah.iklan[0], namaIklan: "081234567890" }, sah.iklan[1]] }, "Isi tidak boleh memuat email atau nomor telepon"],
  ])("menolak %#", (raw, pesan) => {
    expect(parseAksiAgen("kampanye baru", raw)).toEqual({ ok: false, error: pesan });
  });
});

describe("parseAksiAgen jeda iklan nyalakan", () => {
  const jeda = { level: "ad", targetId: "123", alasan: "CPR tinggi" };
  it("menerima nyalakan: true; bawaan false", () => {
    expect(parseAksiAgen("jeda iklan", { ...jeda, nyalakan: true })).toMatchObject({ ok: true, data: { nyalakan: true } });
    expect(parseAksiAgen("jeda iklan", jeda)).toMatchObject({ ok: true, data: { nyalakan: false } });
  });
});

describe("materiIklan", () => {
  it("hanya konten gambar yang jadi materi iklan; konten video tidak", () => {
    expect(materiIklan("konten gambar")).toBe("gambar");
    expect(materiIklan("konten video")).toBeNull();
    expect(materiIklan("storyboard video")).toBeNull();
  });
});
