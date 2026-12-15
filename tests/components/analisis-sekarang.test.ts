import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../src/app/(admin)/laporan/actions", () => ({ jalankanAnalisis: vi.fn() }));

import { AnalisisSekarang, kunciPilihan, TombolPengingat } from "../../src/components/laporan/AnalisisSekarang";

const programs = [
  { id: "p1", nama: "Sedekah Air" },
  { id: "p2", nama: "Wakaf Quran" },
];

/** Tag pembuka tombol yang berisi teks tertentu. */
function tombol(html: string, teks: string): string {
  const cocok = [...html.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].find((m) => m[1].includes(teks));
  if (!cocok) throw new Error(`Tombol "${teks}" tidak ditemukan di: ${html}`);
  return cocok[0].slice(0, cocok[0].indexOf(">") + 1);
}

/** Apakah radio periode dengan nilai tertentu tercentang (urutan atribut bebas). */
function tercentang(html: string, nilai: string): boolean {
  const tag = [...html.matchAll(/<input[^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`value="${nilai}"`));
  if (!tag) throw new Error(`Radio "${nilai}" tidak ditemukan`);
  return /\schecked(=""|(?=[\s/>]))/.test(tag);
}

/** Atribut `disabled`, bukan kelas Tailwind `disabled:...`. */
const DISABLED = /\sdisabled(=""|(?=[\s>]))/;

describe("AnalisisSekarang", () => {
  it("siap false: tombol nonaktif dan menjelaskan belum disiapkan", () => {
    const html = renderToStaticMarkup(createElement(AnalisisSekarang, { programs, siap: false }));
    expect(tombol(html, "Analisis sekarang")).toMatch(DISABLED);
    expect(html).toContain("Belum disiapkan");
    expect(html).toContain("docs/agen-setup.md");
  });

  it("siap true: tombol aktif", () => {
    const html = renderToStaticMarkup(createElement(AnalisisSekarang, { programs, siap: true }));
    expect(tombol(html, "Analisis sekarang")).not.toMatch(DISABLED);
    expect(html).not.toContain("Belum disiapkan");
  });

  it("panel tertutup saat awal: form panel tersembunyi", () => {
    const html = renderToStaticMarkup(createElement(AnalisisSekarang, { programs, siap: true }));
    expect(html).toMatch(/<form[^>]*id="panel-analisis"[^>]*hidden/);
    expect(html).toContain('aria-expanded="false"');
  });

  it("bawaan dengan program aktif: sejak tayang, program pertama, tanpa opsi semua", () => {
    const html = renderToStaticMarkup(createElement(AnalisisSekarang, { programs, siap: true }));
    expect(tercentang(html, "sejak tayang")).toBe(true);
    expect(tercentang(html, "7 hari")).toBe(false);
    expect(html).not.toContain("Semua program aktif");
    expect(html).toMatch(/<option value="p1" selected/);
  });

  it("bawaan tanpa program aktif: 7 hari dan semua program", () => {
    const html = renderToStaticMarkup(createElement(AnalisisSekarang, { programs: [], siap: true }));
    expect(tercentang(html, "7 hari")).toBe(true);
    expect(tercentang(html, "sejak tayang")).toBe(false);
    expect(html).toMatch(/<option value="semua" selected[^>]*>Semua program aktif/);
  });
});

describe("TombolPengingat", () => {
  it("memuat tombol Analisis sekarang yang aktif", () => {
    const html = renderToStaticMarkup(createElement(TombolPengingat, { program: "p1" }));
    expect(html).toContain("Analisis sekarang");
    expect(tombol(html, "Analisis sekarang")).not.toMatch(DISABLED);
  });
});

describe("kunciPilihan", () => {
  it("kunci per program dan periode, sama bentuknya dengan kunci server", () => {
    expect(kunciPilihan({ program: "p1", periode: "sejak tayang" })).toBe("p1|sejak tayang");
    expect(kunciPilihan({ program: "p1", periode: "7 hari" })).not.toBe(kunciPilihan({ program: "p2", periode: "7 hari" }));
  });
});
