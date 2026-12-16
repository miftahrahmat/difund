import { describe, expect, it } from "vitest";
import { parsePesanKonten, type PesanKontenInput } from "../../../src/lib/tugas/schema";
import { JENIS_PESANAN, susunPesanan } from "../../../src/lib/tugas/pesanan";

const brief = "x".repeat(20);
const dasar = { programId: "p1", jenis: "konten gambar", varian: 3, judul: "Konten Ramadan", brief };

function galat(raw: unknown): string {
  const h = parsePesanKonten(raw);
  if (h.ok) throw new Error("seharusnya ditolak");
  return h.error;
}

describe("parsePesanKonten", () => {
  it("menerima data sah dan memangkas spasi", () => {
    const h = parsePesanKonten({ ...dasar, judul: "  Konten Ramadan  ", brief: `  ${brief}  ` });
    expect(h).toEqual({ ok: true, data: { ...dasar, judul: "Konten Ramadan", brief } });
  });

  it("memuat tiga jenis pesanan persis", () => {
    expect([...JENIS_PESANAN]).toEqual(["copy saja", "konten gambar", "video"]);
  });

  it("menolak dengan pesan persis", () => {
    expect(galat({ ...dasar, jenis: "poster" })).toBe("Jenis pesanan tidak valid");
    expect(galat({ ...dasar, programId: "" })).toBe("Program wajib diisi");
    expect(galat({ ...dasar, judul: "" })).toBe("Judul pesanan wajib diisi");
    expect(galat({ ...dasar, judul: "x".repeat(121) })).toBe("Judul pesanan maksimal 120 karakter");
    expect(galat({ ...dasar, brief: "x".repeat(19) })).toBe("Brief minimal 20 karakter");
    expect(galat({ ...dasar, brief: "x".repeat(2001) })).toBe("Brief maksimal 2000 karakter");
    expect(galat({ ...dasar, brief: "hubungi 081234567890 segera ya" })).toBe(
      "Isi tidak boleh memuat email atau nomor telepon",
    );
    expect(galat({ ...dasar, judul: "Hubungi 081234567890" })).toBe(
      "Isi tidak boleh memuat email atau nomor telepon",
    );
  });

  it("menolak varian bukan bilangan bulat atau di luar rentang", () => {
    expect(galat({ ...dasar, varian: "2" })).toBe("Jumlah varian tidak valid");
    expect(galat({ ...dasar, varian: 1.5 })).toBe("Jumlah varian tidak valid");
    expect(galat({ ...dasar, varian: undefined })).toBe("Jumlah varian tidak valid");
    expect(galat({ ...dasar, varian: 0 })).toBe("Jumlah varian konten gambar 1–4");
    expect(galat({ ...dasar, varian: 5 })).toBe("Jumlah varian konten gambar 1–4");
    expect(galat({ ...dasar, jenis: "video", varian: 3 })).toBe("Jumlah varian video 1–2");
    expect(galat({ ...dasar, jenis: "video", varian: "1" })).toBe("Jumlah varian tidak valid");
    expect(galat({ ...dasar, jenis: "video", varian: undefined })).toBe("Jumlah varian tidak valid");
  });

  it("menerima batas varian gambar dan video", () => {
    for (const v of [1, 4]) expect(parsePesanKonten({ ...dasar, varian: v }).ok).toBe(true);
    for (const v of [1, 2]) expect(parsePesanKonten({ ...dasar, jenis: "video", varian: v }).ok).toBe(true);
  });

  it("copy saja mengabaikan varian dan selalu menyimpan 1", () => {
    for (const varian of [9, 0, "abc", 1.5, undefined, null]) {
      const h = parsePesanKonten({ ...dasar, jenis: "copy saja", varian });
      expect(h.ok).toBe(true);
      if (h.ok) expect(h.data.varian).toBe(1);
    }
  });

  it("tidak melempar untuk input bukan objek", () => {
    expect(parsePesanKonten(null).ok).toBe(false);
    expect(parsePesanKonten("x").ok).toBe(false);
    expect(parsePesanKonten(undefined).ok).toBe(false);
  });
});

const input = (jenis: PesanKontenInput["jenis"], varian: number, judul = "Konten Ramadan"): PesanKontenInput => ({
  programId: "p1",
  jenis,
  varian,
  judul,
  brief,
});
const akhiran = `\n\nBrief pemilik:\n${brief}`;

describe("susunPesanan", () => {
  it("copy saja: satu sub copy", () => {
    const r = susunPesanan(input("copy saja", 1));
    expect(r.teks).toBe("Pesan konten: Konten Ramadan");
    expect(r.induk).toEqual({ judul: "Konten Ramadan", isi: brief });
    expect(r.sub).toEqual([
      {
        jenis: "copy",
        peran: "copywriter",
        judul: "Copy: Konten Ramadan",
        isi: "Tulis varian copy sesuai SOP copywriting.\n\nBrief pemilik:\n" + brief,
      },
    ]);
  });

  it("gambar 2 varian: copy lalu gambar A dan B", () => {
    const r = susunPesanan(input("konten gambar", 2));
    expect(r.sub.map((s) => [s.jenis, s.peran, s.judul])).toEqual([
      ["copy", "copywriter", "Copy: Konten Ramadan"],
      ["konten gambar", "desainer", "Gambar varian A: Konten Ramadan"],
      ["konten gambar", "desainer", "Gambar varian B: Konten Ramadan"],
    ]);
    expect(r.sub[0].isi.startsWith("Tulis 2 varian copy berlabel Varian A dan Varian B sesuai SOP copywriting.")).toBe(true);
    expect(r.sub[1].isi.startsWith("Pakai copy Varian A yang disetujui.")).toBe(true);
    expect(r.sub[2].isi.startsWith("Pakai copy Varian B yang disetujui.")).toBe(true);
  });

  it("label copy untuk 1, 3, dan 4 varian", () => {
    expect(susunPesanan(input("konten gambar", 1)).sub[0].isi).toContain(
      "Tulis 1 varian copy berlabel Varian A sesuai SOP copywriting.",
    );
    expect(susunPesanan(input("konten gambar", 3)).sub[0].isi).toContain(
      "Tulis 3 varian copy berlabel Varian A, Varian B, dan Varian C sesuai SOP copywriting.",
    );
    expect(susunPesanan(input("konten gambar", 4)).sub[0].isi).toContain(
      "Tulis 4 varian copy berlabel Varian A, Varian B, Varian C, dan Varian D sesuai SOP copywriting.",
    );
  });

  it("video 2 varian: copy, lalu storyboard dan video per varian", () => {
    const r = susunPesanan(input("video", 2));
    expect(r.sub).toHaveLength(5);
    expect(r.sub.map((s) => [s.jenis, s.peran, s.judul])).toEqual([
      ["copy", "copywriter", "Copy: Konten Ramadan"],
      ["storyboard video", "video editor", "Storyboard varian A: Konten Ramadan"],
      ["konten video", "video editor", "Video varian A: Konten Ramadan"],
      ["storyboard video", "video editor", "Storyboard varian B: Konten Ramadan"],
      ["konten video", "video editor", "Video varian B: Konten Ramadan"],
    ]);
    expect(r.sub[1].isi.startsWith("Pakai copy Varian A yang disetujui.")).toBe(true);
    expect(r.sub[2].isi.startsWith("Pakai copy Varian A dan storyboard varian A yang disetujui.")).toBe(true);
    expect(r.sub[4].isi.startsWith("Pakai copy Varian B dan storyboard varian B yang disetujui.")).toBe(true);
  });

  it("setiap isi sub diakhiri brief dan judul tetap maksimal 160 karakter", () => {
    const panjang = "j".repeat(120);
    for (const [jenis, varian] of [["copy saja", 1], ["konten gambar", 4], ["video", 2]] as const) {
      const r = susunPesanan(input(jenis, varian, panjang));
      for (const s of r.sub) {
        expect(s.isi.endsWith(akhiran)).toBe(true);
        expect(s.judul.length).toBeLessThanOrEqual(160);
      }
    }
  });
});
