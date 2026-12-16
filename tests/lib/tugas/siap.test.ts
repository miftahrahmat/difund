import { describe, expect, it } from "vitest";
import {
  JENIS_KONTEN,
  SEDANG_DIKERJAKAN_MS,
  alasanBelumSiap,
  copySaudaraDisetujui,
  storyboardSaudaraDisetujui,
  tugasSiapDikerjakan,
} from "../../../src/lib/tugas/siap";
import type { JenisTugas, Tugas, TugasStatus } from "../../../src/lib/tugas/types";

const NOW = new Date("2026-12-16T10:00:00.000Z");
const menitLalu = (m: number) => new Date(NOW.getTime() - m * 60_000).toISOString();

let n = 0;
function tugas(jenis: JenisTugas, status: TugasStatus, o: Partial<Tugas> = {}): Tugas {
  n += 1;
  return {
    id: `t${n}`,
    keputusanId: "k1",
    indukId: "",
    programId: "p1",
    jenis,
    peran: "copywriter",
    judul: "judul",
    isi: "",
    status,
    hasil: "",
    catatanPemilik: "",
    dibuat: menitLalu(600),
    diubah: menitLalu(600),
    ...o,
  };
}
const ids = (l: Tugas[]) => l.map((t) => t.id).sort();

describe("konstanta", () => {
  it("jenis konten dan batas 30 menit", () => {
    expect([...JENIS_KONTEN]).toEqual(["umum", "brief", "copy", "storyboard video", "konten gambar", "konten video"]);
    expect(SEDANG_DIKERJAKAN_MS).toBe(30 * 60 * 1000);
  });
});

describe("predikat saudara", () => {
  it("copySaudaraDisetujui: abaikan diri sendiri dan yang dibatalkan, tanpa copy = benar", () => {
    const t = tugas("konten gambar", "antre", { indukId: "i" });
    expect(copySaudaraDisetujui([t], t)).toBe(true);
    expect(copySaudaraDisetujui([t, tugas("copy", "disetujui"), tugas("copy", "dibatalkan")], t)).toBe(true);
    expect(copySaudaraDisetujui([t, tugas("copy", "disetujui"), tugas("copy", "revisi")], t)).toBe(false);
    const diri = tugas("copy", "antre");
    expect(copySaudaraDisetujui([diri], diri)).toBe(true);
  });
  it("storyboardSaudaraDisetujui: minimal satu, atau yang ditunjuk", () => {
    const t = tugas("konten video", "antre");
    const a = tugas("storyboard video", "disetujui");
    const b = tugas("storyboard video", "antre");
    expect(storyboardSaudaraDisetujui([t], t)).toBe(false);
    expect(storyboardSaudaraDisetujui([t, a, b], t)).toBe(true);
    expect(storyboardSaudaraDisetujui([t, a, b], t, b.id)).toBe(false);
    expect(storyboardSaudaraDisetujui([t, a, b], t, a.id)).toBe(true);
    expect(storyboardSaudaraDisetujui([t, a], t, "tidak-ada")).toBe(false);
  });
  it("storyboardSaudaraDisetujui: video varian hanya memakai storyboard sehuruf", () => {
    const vB = tugas("konten video", "antre", { judul: "Video varian B: Ramadan" });
    const sbA = tugas("storyboard video", "disetujui", { judul: "Storyboard varian A: Ramadan" });
    const sbB = tugas("storyboard video", "revisi", { judul: "Storyboard varian B: Ramadan" });
    expect(storyboardSaudaraDisetujui([vB, sbA, sbB], vB)).toBe(false);
    expect(storyboardSaudaraDisetujui([vB, sbA, sbB], vB, sbA.id)).toBe(false);
    sbB.status = "disetujui";
    expect(storyboardSaudaraDisetujui([vB, sbA, sbB], vB)).toBe(true);
    expect(storyboardSaudaraDisetujui([vB, sbA, sbB], vB, sbB.id)).toBe(true);
    const polos = tugas("konten video", "antre", { judul: "Video Ramadan" });
    expect(storyboardSaudaraDisetujui([polos, sbA], polos, sbA.id)).toBe(true);
  });
});

describe("tugasSiapDikerjakan", () => {
  it("hanya jenis konten dan status antre/dikerjakan/revisi; Meta dan web tidak pernah siap", () => {
    const c1 = tugas("copy", "antre");
    const c2 = tugas("copy", "dikerjakan");
    const c3 = tugas("copy", "revisi");
    const tidak = [
      tugas("copy", "menunggu persetujuan"),
      tugas("copy", "disetujui"),
      tugas("copy", "dibatalkan"),
      tugas("iklan baru", "antre"),
      tugas("kampanye baru", "revisi"),
      tugas("jeda iklan", "antre"),
      tugas("ubah anggaran", "antre"),
      tugas("ubah target", "antre"),
      tugas("web", "antre"),
    ];
    expect(ids(tugasSiapDikerjakan([c1, c2, c3, ...tidak], NOW))).toEqual(ids([c1, c2, c3]));
  });

  it("copy dan brief selalu siap", () => {
    const a = tugas("copy", "antre", { indukId: "i" });
    const b = tugas("brief", "antre", { indukId: "i" });
    expect(ids(tugasSiapDikerjakan([a, b], NOW))).toEqual(ids([a, b]));
  });

  it("gambar dan storyboard menunggu copy saudara disetujui", () => {
    const copy = tugas("copy", "menunggu persetujuan", { indukId: "i" });
    const g = tugas("konten gambar", "antre", { indukId: "i" });
    const s = tugas("storyboard video", "antre", { indukId: "i" });
    expect(tugasSiapDikerjakan([copy, g, s], NOW)).toEqual([]);
    copy.status = "disetujui";
    expect(ids(tugasSiapDikerjakan([copy, g, s], NOW))).toEqual(ids([g, s]));
  });

  it("copy saudara yang dibatalkan atau berinduk lain tidak menghalangi", () => {
    const g = tugas("konten gambar", "antre", { indukId: "i" });
    const batal = tugas("copy", "dibatalkan", { indukId: "i" });
    const lain = tugas("copy", "antre", { indukId: "j" });
    expect(ids(tugasSiapDikerjakan([g, batal, lain], NOW))).toEqual(ids([g, lain]));
  });

  it("konten video butuh copy dan storyboard disetujui", () => {
    const copy = tugas("copy", "disetujui", { indukId: "i" });
    const sb = tugas("storyboard video", "menunggu persetujuan", { indukId: "i" });
    const v = tugas("konten video", "antre", { indukId: "i" });
    expect(tugasSiapDikerjakan([copy, sb, v], NOW)).toEqual([]);
    sb.status = "disetujui";
    expect(ids(tugasSiapDikerjakan([copy, sb, v], NOW))).toEqual([v.id]);
    copy.status = "revisi";
    expect(ids(tugasSiapDikerjakan([copy, sb, v], NOW))).toEqual([copy.id]);
  });

  it("video varian menunggu storyboard sehuruf disetujui", () => {
    const i = { indukId: "i" };
    const copy = tugas("copy", "disetujui", i);
    const sbA = tugas("storyboard video", "disetujui", { ...i, judul: "Storyboard varian A: Ramadan" });
    const sbB = tugas("storyboard video", "revisi", { ...i, judul: "Storyboard varian B: Ramadan" });
    const vA = tugas("konten video", "antre", { ...i, judul: "Video varian A: Ramadan" });
    const vB = tugas("konten video", "antre", { ...i, judul: "Video varian B: Ramadan" });
    const siap = tugasSiapDikerjakan([copy, sbA, sbB, vA, vB], NOW).map((t) => t.judul);
    expect(siap).toContain("Video varian A: Ramadan");
    expect(siap).toContain("Storyboard varian B: Ramadan");
    expect(siap).not.toContain("Video varian B: Ramadan");
  });

  it("video tanpa label varian tetap memakai storyboard disetujui mana pun", () => {
    const i = { indukId: "i" };
    const copy = tugas("copy", "disetujui", i);
    const sbA = tugas("storyboard video", "disetujui", { ...i, judul: "Storyboard varian A: Ramadan" });
    const v = tugas("konten video", "antre", { ...i, judul: "Video Ramadan" });
    expect(ids(tugasSiapDikerjakan([copy, sbA, v], NOW))).toEqual([v.id]);
  });

  describe("umum", () => {
    it("tanpa sub-tugas siap", () => {
      const u = tugas("umum", "antre");
      expect(tugasSiapDikerjakan([u], NOW)).toEqual([u]);
    });
    it("status revisi siap walau sub-tugas belum selesai", () => {
      const u = tugas("umum", "revisi");
      const s = tugas("copy", "menunggu persetujuan", { indukId: u.id });
      expect(ids(tugasSiapDikerjakan([u, s], NOW))).toEqual([u.id]);
    });
    it("siap bila semua sub-tugas disetujui/dibatalkan dengan minimal satu disetujui", () => {
      const u = tugas("umum", "antre");
      const a = tugas("copy", "disetujui", { indukId: u.id });
      const b = tugas("konten gambar", "dibatalkan", { indukId: u.id });
      expect(ids(tugasSiapDikerjakan([u, a, b], NOW))).toEqual([u.id]);
    });
    it("tidak siap bila ada sub-tugas belum selesai atau semuanya dibatalkan", () => {
      const u = tugas("umum", "antre");
      const a = tugas("copy", "disetujui", { indukId: u.id });
      const b = tugas("konten gambar", "antre", { indukId: u.id });
      expect(ids(tugasSiapDikerjakan([u, a, b], NOW))).toEqual([b.id]);
      const u2 = tugas("umum", "antre");
      const c = tugas("copy", "dibatalkan", { indukId: u2.id });
      expect(tugasSiapDikerjakan([u2, c], NOW)).toEqual([]);
    });
  });

  describe("sedang dikerjakan sesi lain", () => {
    it("dikerjakan 29 menit lalu tidak siap, 31 menit lalu siap", () => {
      const baru = tugas("copy", "dikerjakan", { diubah: menitLalu(29) });
      const lama = tugas("copy", "dikerjakan", { diubah: menitLalu(31) });
      expect(ids(tugasSiapDikerjakan([baru, lama], NOW))).toEqual([lama.id]);
    });
    it("berlaku juga untuk umum", () => {
      const u = tugas("umum", "dikerjakan", { diubah: menitLalu(5) });
      expect(tugasSiapDikerjakan([u], NOW)).toEqual([]);
    });
    it("batas tepat 30 menit dihitung siap", () => {
      const t = tugas("copy", "dikerjakan", { diubah: menitLalu(30) });
      expect(tugasSiapDikerjakan([t], NOW)).toEqual([t]);
    });
    it("diubah yang tidak terbaca dianggap lama (siap)", () => {
      const t = tugas("copy", "dikerjakan", { diubah: "bukan tanggal" });
      expect(tugasSiapDikerjakan([t], NOW)).toEqual([t]);
    });
    it("status lain tidak terpengaruh waktu diubah", () => {
      const t = tugas("copy", "antre", { diubah: menitLalu(1) });
      expect(tugasSiapDikerjakan([t], NOW)).toEqual([t]);
    });
  });
});

describe("alasanBelumSiap", () => {
  it("menunggu persetujuan paling diutamakan", () => {
    const l = [
      tugas("copy", "menunggu persetujuan"),
      tugas("copy", "dikerjakan", { diubah: menitLalu(1) }),
      tugas("iklan baru", "antre"),
    ];
    expect(alasanBelumSiap(l, NOW)).toBe("Menunggu persetujuanmu");
  });
  it("lalu sedang dikerjakan agen (kurang dari 30 menit)", () => {
    const l = [tugas("copy", "dikerjakan", { diubah: menitLalu(1) }), tugas("web", "antre")];
    expect(alasanBelumSiap(l, NOW)).toBe("Sedang dikerjakan agen");
  });
  it("dikerjakan lebih dari 30 menit tidak dihitung sebagai sedang dikerjakan", () => {
    expect(alasanBelumSiap([tugas("web", "dikerjakan", { diubah: menitLalu(60) })], NOW)).toBe(
      "Sisa tugas menunggu putaran Pekerja",
    );
  });
  it("lalu sisa Meta atau web aktif", () => {
    for (const j of ["iklan baru", "kampanye baru", "jeda iklan", "ubah anggaran", "ubah target", "web"] as const) {
      for (const s of ["antre", "dikerjakan", "revisi"] as const) {
        expect(alasanBelumSiap([tugas(j, s, { diubah: menitLalu(90) })], NOW)).toBe("Sisa tugas menunggu putaran Pekerja");
      }
    }
  });
  it("selain itu tidak ada tugas", () => {
    expect(alasanBelumSiap([], NOW)).toBe("Tidak ada tugas yang perlu dikerjakan");
    expect(alasanBelumSiap([tugas("copy", "disetujui"), tugas("web", "dibatalkan")], NOW)).toBe(
      "Tidak ada tugas yang perlu dikerjakan",
    );
  });
});
