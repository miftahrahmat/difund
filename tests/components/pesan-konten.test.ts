import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../src/app/(admin)/tugas/actions", () => ({
  pesanKonten: vi.fn(),
  batalkanTugas: vi.fn(),
  mintaRevisiTugas: vi.fn(),
  setujuiTugas: vi.fn(),
}));
vi.mock("../../src/app/(admin)/tugas/kerja-actions", () => ({ kerjakanSekarang: vi.fn() }));
vi.mock("../../src/app/(admin)/tugas/aksi-actions", () => ({
  setujuiDanJalankan: vi.fn(),
  siapkanDiMeta: vi.fn(),
  tayangkan: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

import { PesanKontenForm } from "../../src/components/tugas/PesanKontenForm";
import { TugasOverviewView } from "../../src/components/tugas/TugasView";

const programs = [
  { id: "p1", nama: "Sedekah Air" },
  { id: "p2", nama: "Wakaf Quran" },
];

const render = (programId: string) =>
  renderToStaticMarkup(createElement(PesanKontenForm, { programs, programId, putaran: "±13.00" }));

const tag = (html: string, re: RegExp) => {
  const m = html.match(re);
  if (!m) throw new Error(`Tidak ditemukan: ${re}`);
  return m[0];
};

describe("PesanKontenForm", () => {
  const html = render("");

  it("merender pilihan program dan opsi awal bila kosong", () => {
    expect(html).toContain("Pilih program");
    expect(html).toContain("Sedekah Air");
    expect(html).toContain("Wakaf Quran");
    expect(tag(html, /<select[^>]*>/)).toMatch(/\srequired/);
  });

  it("programId memilih program itu dan tanpa opsi Pilih program", () => {
    const h = render("p1");
    expect(h).toMatch(/<option value="p1" selected/);
    expect(h).not.toContain("Pilih program");
  });

  it("radio jenis: konten gambar tercentang", () => {
    const radios = [...html.matchAll(/<input[^>]*type="radio"[^>]*>/g)].map((m) => m[0]);
    expect(radios).toHaveLength(3);
    const dicentang = radios.filter((t) => /\schecked/.test(t));
    expect(dicentang).toHaveLength(1);
    expect(dicentang[0]).toContain('value="konten gambar"');
  });

  it("varian 1-4 dengan 2 terpilih", () => {
    const sel = html.match(/<select[^>]*name="varian"[\s\S]*?<\/select>/)?.[0] ?? "";
    expect(sel).toMatch(/<option value="1"/);
    expect(sel).toMatch(/<option value="4"/);
    expect(sel).not.toMatch(/<option value="5"/);
    expect(sel).toMatch(/<option value="2" selected/);
  });

  it("judul dan brief memakai batas dan wajib", () => {
    const judul = tag(html, /<input[^>]*name="judul"[^>]*>/);
    expect(judul).toContain('maxLength="120"');
    expect(judul).toMatch(/\srequired/);
    const brief = tag(html, /<textarea[^>]*>/);
    expect(brief).toContain('minLength="20"');
    expect(brief).toContain('maxLength="2000"');
    expect(brief).toMatch(/\srequired/);
  });

  it("label judul memakai nama spek", () => {
    expect(html).toMatch(/>Judul pesanan<input[^>]*name="judul"/);
  });

  it("brief memuat petunjuk tanggal dan nominal untuk penjaga data pribadi", () => {
    const brief = html.match(/<textarea[\s\S]*?<\/label>/)?.[0] ?? "";
    expect(brief).toContain(
      "Tulis tanggal seperti &quot;8 Desember&quot; dan nominal seperti &quot;Rp 6,28 miliar&quot;. Deretan angka panjang terbaca sebagai nomor telepon dan ditolak.",
    );
    expect(tag(brief, /<span[^>]*>Tulis tanggal/)).toContain("text-muted");
  });

  it("tombol dan teks bantuan", () => {
    expect(html).toContain("Kirim pesanan");
    expect(html).toContain("Copy perlu kamu setujui dulu sebelum gambar atau video dibuat.");
    expect(html).toContain("Tugas mulai dikerjakan pada putaran berikutnya, ±13.00");
  });
});

describe("TugasOverviewView", () => {
  it("kepala halaman memuat kedua tautan", () => {
    const html = renderToStaticMarkup(
      createElement(TugasOverviewView, {
        usulan: [],
        menunggu: [],
        papan: { Antre: [], Dikerjakan: [], Revisi: [], "Menunggu kamu": [], Selesai: [] },
        keputusan: [],
        namaProgram: {},
      }),
    );
    expect(html).toMatch(/<a[^>]*href="\/tugas\/pesan"[^>]*>Pesan konten<\/a>/);
    expect(html).toMatch(/<a[^>]*href="\/tugas\/keputusan\/baru"[^>]*>Catat keputusan<\/a>/);
  });
});
