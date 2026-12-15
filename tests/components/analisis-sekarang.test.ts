import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../src/app/(admin)/laporan/actions", () => ({ jalankanAnalisis: vi.fn() }));

import { AnalisisSekarang, TombolPengingat } from "../../src/components/laporan/AnalisisSekarang";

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

  it("panel tertutup saat awal: pilihan program belum dirender", () => {
    const html = renderToStaticMarkup(createElement(AnalisisSekarang, { programs, siap: true }));
    expect(html).not.toContain("<select");
  });
});

describe("TombolPengingat", () => {
  it("memuat tombol Analisis sekarang yang aktif", () => {
    const html = renderToStaticMarkup(createElement(TombolPengingat, { program: "p1" }));
    expect(html).toContain("Analisis sekarang");
    expect(tombol(html, "Analisis sekarang")).not.toMatch(DISABLED);
  });
});
