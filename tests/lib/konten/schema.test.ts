import { describe, expect, it } from "vitest";
import { parseKontenAgen } from "../../../src/lib/konten/schema";

type Rec = ReturnType<typeof ok>;
const ok = () => ({
  gambar: [{ urlEkspor: "https://export-download.canva.com/a.png", ukuran: "1080x1080", tautanDesain: "https://www.canva.com/design/x" }],
  teks: { utama: "Teks", judul: "Judul", cta: "Donasi" },
  fotoDipakai: ["a.jpg"],
});

describe("parseKontenAgen", () => {
  it("menerima input sah dan memberi default", () => {
    const r = parseKontenAgen({ ...ok(), fotoDipakai: undefined });
    expect(r).toMatchObject({ ok: true, data: { fotoDipakai: [], teks: { deskripsi: "" } } });
  });
  it("tautanDesain opsional", () => {
    const b = ok();
    b.gambar[0].tautanDesain = "";
    expect(parseKontenAgen(b).ok).toBe(true);
  });
  it.each([
    ["tautanDesain bukan canva", (b: Rec) => (b.gambar[0].tautanDesain = "https://evil.com/x")],
    ["gambar kosong", (b: Rec) => (b.gambar = [])],
    ["gambar 5", (b: Rec) => (b.gambar = Array(5).fill(b.gambar[0]))],
    ["ukuran salah", (b: Rec) => (b.gambar[0].ukuran = "1080x1200")],
    ["utama kosong", (b: Rec) => (b.teks.utama = "")],
    ["judul 256", (b: Rec) => (b.teks.judul = "a".repeat(256))],
    ["cta 41", (b: Rec) => (b.teks.cta = "a".repeat(41))],
    ["foto 11", (b: Rec) => (b.fotoDipakai = Array(11).fill("a"))],
    ["foto item 201", (b: Rec) => (b.fotoDipakai = ["a".repeat(201)])],
  ])("menolak %s", (_n, mut) => {
    const b = ok();
    mut(b);
    expect(parseKontenAgen(b).ok).toBe(false);
  });
  it("konten gambar dengan 11 foto tetap memakai pesan lama", () => {
    const b = { ...ok(), fotoDipakai: Array(11).fill("a") };
    expect(parseKontenAgen(b)).toEqual({ ok: false, error: "Foto dipakai maksimal 10 item" });
  });
  it("menolak email atau telepon di teks", () => {
    const b = ok();
    b.teks.utama = "hubungi a@b.com";
    expect(parseKontenAgen(b)).toEqual({ ok: false, error: "Isi tidak boleh memuat email atau nomor telepon" });
  });
  it("menerima berkas base64 tanpa urlEkspor", () => {
    const b = { ...ok(), gambar: [{ berkas: Buffer.from("isi").toString("base64"), ukuran: "1080x1920" }] };
    expect(parseKontenAgen(b)).toMatchObject({ ok: true, data: { gambar: [{ ukuran: "1080x1920", tautanDesain: "" }] } });
  });
  it.each([
    ["tanpa berkas dan urlEkspor", { ukuran: "1080x1080" }],
    ["berkas dan urlEkspor sekaligus", { berkas: "aXNp", urlEkspor: "https://export-download.canva.com/a.png", ukuran: "1080x1080" }],
  ])("menolak gambar %s", (_n, g) => {
    expect(parseKontenAgen({ ...ok(), gambar: [g] })).toEqual({
      ok: false,
      error: "Isi tepat satu: berkas (base64 PNG/JPEG) atau urlEkspor",
    });
  });
  it("menolak berkas yang bukan base64", () => {
    expect(parseKontenAgen({ ...ok(), gambar: [{ berkas: "bukan base64!", ukuran: "1080x1080" }] })).toEqual({
      ok: false,
      error: "Berkas harus berupa base64",
    });
  });
});
