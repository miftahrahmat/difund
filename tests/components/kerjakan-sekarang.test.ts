import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("../../src/app/(admin)/tugas/actions", () => ({
  catatKeputusan: vi.fn(),
  konfirmasiKeputusanAction: vi.fn(),
  tolakKeputusanAction: vi.fn(),
}));
vi.mock("../../src/app/(admin)/tugas/kerja-actions", () => ({ kerjakanSekarang: vi.fn() }));

import { KerjakanSekarang } from "../../src/components/tugas/KerjakanSekarang";
import { KeputusanDetailView } from "../../src/components/tugas/KeputusanView";
import type { Keputusan } from "../../src/lib/tugas/types";

const DISABLED = /\sdisabled(=""|(?=[\s>]))/;

function tombol(html: string, teks: string): string {
  const cocok = [...html.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].find((m) => m[1].includes(teks));
  if (!cocok) throw new Error(`Tombol "${teks}" tidak ditemukan di: ${html}`);
  return cocok[0].slice(0, cocok[0].indexOf(">") + 1);
}

const render = (p: { siap: boolean; jumlahSiap: number; alasan: string }) =>
  renderToStaticMarkup(createElement(KerjakanSekarang, { keputusanId: "k1", ...p }));

describe("KerjakanSekarang", () => {
  it("siap false: tombol nonaktif dan belum disiapkan", () => {
    const html = render({ siap: false, jumlahSiap: 3, alasan: "" });
    expect(tombol(html, "Kerjakan sekarang")).toMatch(DISABLED);
    expect(html).toContain("Belum disiapkan. Lihat docs/agen-setup.md");
    expect(html).not.toContain("tugas siap");
  });

  it("tidak ada tugas siap: tanpa tombol, alasan tampil", () => {
    const html = render({ siap: true, jumlahSiap: 0, alasan: "Menunggu persetujuanmu" });
    expect(html).not.toContain("<button");
    expect(html).toContain("Menunggu persetujuanmu");
  });

  it("ada tugas siap: tombol aktif dengan jumlah dan teks bantu", () => {
    const html = render({ siap: true, jumlahSiap: 3, alasan: "" });
    expect(tombol(html, "Kerjakan sekarang (3 tugas siap)")).not.toMatch(DISABLED);
    expect(html).toContain(
      "Agen mengerjakan copy, gambar, dan video keputusan ini sekarang. Tugas iklan dan web tetap menunggu putaran Pekerja.",
    );
  });
});

describe("KeputusanDetailView dengan kerja", () => {
  const dasar = {
    id: "k1", teks: "Pesan konten: X", kutipan: "", laporanId: "", rapatId: "", rapatJudul: "",
    oleh: "pemilik", rencana: [], dibuat: "2026-12-16T00:00:00.000Z", diubah: "2026-12-16T00:00:00.000Z",
    programId: "p1",
  } as unknown as Keputusan;
  const kerja = { siap: true, jumlahSiap: 2, alasan: "" };
  const lihat = (status: string) =>
    renderToStaticMarkup(
      createElement(KeputusanDetailView, {
        keputusan: { ...dasar, status } as Keputusan,
        namaProgram: "Prog", tugas: [], lewat: [], belum: [], putaran: "x", kerja,
      }),
    );

  it("dikonfirmasi: tombol tampil", () => {
    expect(lihat("dikonfirmasi")).toContain("Kerjakan sekarang (2 tugas siap)");
  });
  it("usulan: tidak tampil", () => {
    expect(lihat("usulan")).not.toContain("Kerjakan sekarang");
  });
});
