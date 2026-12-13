import { describe, expect, it } from "vitest";
import { potong, susunGedung } from "../../../src/lib/gedung/susun";
import type { Laporan } from "../../../src/lib/laporan/types";
import type { Keputusan, Riwayat, Tugas } from "../../../src/lib/tugas/types";

const now = new Date("2026-12-11T03:00:00Z"); // 10:00 WIB
const t = (id: string, o: Partial<Tugas> = {}): Tugas =>
  ({ id, judul: `Judul ${id}`, peran: "copywriter", jenis: "copy", status: "antre", diubah: "2026-12-11T01:00:00Z", ...o }) as Tugas;
const k = (id: string, o: Partial<Keputusan> = {}): Keputusan =>
  ({ id, teks: `Teks ${id}`, status: "usulan", diubah: "2026-12-11T01:00:00Z", ...o }) as Keputusan;
const l = (id: string, o: Partial<Laporan> = {}): Laporan =>
  ({ id, judul: `Laporan ${id}`, status: "draf", diubah: "2026-12-11T01:00:00Z", ...o }) as Laporan;
const kosong = { laporan: [], keputusan: [], tugas: [], riwayat: [] };
const agen = (g: ReturnType<typeof susunGedung>, p: string) => g.agen.find((a) => a.peran === p)!;

describe("susunGedung", () => {
  it("data kosong: 7 agen di balkon, papan kosong, meja kamu kosong, aktivitas []", () => {
    const g = susunGedung(kosong, now);
    expect(g.agen).toHaveLength(7);
    for (const a of g.agen) {
      expect(a.ruang).toBe("balkon");
      expect(a.gelembung).toBe("Santai, belum ada tugas.");
      expect(a.tautan).toBeNull();
    }
    expect(Object.values(g.papan).every((c) => c.length === 0)).toBe(true);
    expect(Object.keys(g.papan)).toEqual(["Analisis", "Rapat", "Brief", "Produksi", "Setuju", "Tayang"]);
    expect(g.mejaKamu.teks).toBe("Tidak ada yang menunggu kamu.");
    expect(g.mejaKamu.tautan).toBe("/tugas");
    expect(g.aktivitas).toEqual([]);
    expect(g.ringkas).toBe("0 tugas berjalan · putaran berikutnya ±13.00");
  });

  it("copywriter dengan tugas antre → meja", () => {
    const g = susunGedung({ ...kosong, tugas: [t("a")] }, now);
    const a = agen(g, "copywriter");
    expect(a.ruang).toBe("meja");
    expect(a.gelembung).toBe("Antre: Judul a. Mulai ±13.00.");
    expect(a.tautan).toBe("/tugas/a");
    expect(a.label).toBe("Copywriter");
  });

  it("prioritas dikerjakan > revisi > antre dan (+2 lagi)", () => {
    const g = susunGedung(
      { ...kosong, tugas: [t("a"), t("b", { status: "revisi" }), t("c", { status: "dikerjakan" })] },
      now,
    );
    const a = agen(g, "copywriter");
    expect(a.gelembung).toBe("Mengerjakan: Judul c (+2 lagi)");
    expect(a.aktif).toBe(3);
    const g2 = susunGedung({ ...kosong, tugas: [t("a"), t("b", { status: "revisi" })] }, now);
    expect(agen(g2, "copywriter").gelembung).toBe("Merevisi: Judul b. Lanjut ±13.00. (+1 lagi)");
  });

  it("potong", () => {
    expect(potong("a".repeat(61))).toBe("a".repeat(59) + "…");
    expect(potong("a".repeat(60))).toBe("a".repeat(60));
  });

  it("judul panjang terpotong: tanpa titik ganda setelah …, dan dengan (+N lagi)", () => {
    const panjang = "a".repeat(61);
    const terpotong = "a".repeat(59) + "…";
    const rev = susunGedung({ ...kosong, tugas: [t("a", { judul: panjang, status: "revisi" })] }, now);
    expect(agen(rev, "copywriter").gelembung).toBe(`Merevisi: ${terpotong} Lanjut ±13.00.`);
    const ant = susunGedung({ ...kosong, tugas: [t("a", { judul: panjang })] }, now);
    expect(agen(ant, "copywriter").gelembung).toBe(`Antre: ${terpotong} Mulai ±13.00.`);
    const ker = susunGedung(
      { ...kosong, tugas: [t("a", { judul: panjang, status: "dikerjakan" }), t("b"), t("c", { status: "revisi" })] },
      now,
    );
    expect(agen(ker, "copywriter").gelembung).toBe(`Mengerjakan: ${terpotong} (+2 lagi)`);
    const revLagi = susunGedung({ ...kosong, tugas: [t("a", { judul: panjang, status: "revisi" }), t("b")] }, now);
    expect(agen(revLagi, "copywriter").gelembung).toBe(`Merevisi: ${terpotong} Lanjut ±13.00. (+1 lagi)`);
    // Judul pendek yang kebetulan berakhir "…" tidak dipotong, tetapi juga tidak diberi titik lagi.
    const elipsis = susunGedung({ ...kosong, tugas: [t("a", { judul: "Tunggu dulu…" })] }, now);
    expect(agen(elipsis, "copywriter").gelembung).toBe("Antre: Tunggu dulu… Mulai ±13.00.");
  });

  it("prioritas sama: tugas yang paling baru diubah menang", () => {
    const g = susunGedung(
      {
        ...kosong,
        tugas: [
          t("lama", { diubah: "2026-12-10T01:00:00Z" }),
          t("baru", { diubah: "2026-12-11T02:00:00Z" }),
          t("tengah", { diubah: "2026-12-11T00:00:00Z" }),
        ],
      },
      now,
    );
    expect(agen(g, "copywriter")).toMatchObject({ gelembung: "Antre: Judul baru. Mulai ±13.00. (+2 lagi)", tautan: "/tugas/baru" });
  });

  it("tugas aktif mengalahkan laporan draf (analis) dan usulan (strategi)", () => {
    const g = susunGedung(
      {
        ...kosong,
        laporan: [l("d1")],
        keputusan: [k("k1")],
        tugas: [
          t("ta", { peran: "analis", jenis: "umum", status: "dikerjakan" }),
          t("ts", { peran: "strategi", jenis: "brief" }),
        ],
      },
      now,
    );
    expect(agen(g, "analis")).toMatchObject({ ruang: "meja", gelembung: "Mengerjakan: Judul ta", tautan: "/tugas/ta" });
    expect(agen(g, "strategi")).toMatchObject({ ruang: "rapat", gelembung: "Antre: Judul ts. Mulai ±13.00.", tautan: "/tugas/ts" });
  });

  it("papan memakai judul lengkap; gelembung tetap dipotong", () => {
    const panjang = "b".repeat(80);
    const g = susunGedung(
      {
        ...kosong,
        laporan: [l("d1", { judul: panjang }), l("s1", { judul: panjang, status: "siap dibahas" })],
        keputusan: [k("k1", { teks: panjang })],
        tugas: [
          t("b1", { judul: panjang, jenis: "brief", peran: "strategi" }),
          t("c1", { judul: panjang }),
          t("m1", { judul: panjang, status: "menunggu persetujuan", peran: "desainer" }),
        ],
      },
      now,
    );
    for (const kol of ["Analisis", "Rapat", "Brief", "Produksi", "Setuju"] as const) {
      expect(g.papan[kol].length).toBeGreaterThan(0);
      for (const c of g.papan[kol]) expect(c.judul).toBe(panjang);
    }
    expect(agen(g, "copywriter").gelembung).toBe(`Antre: ${"b".repeat(59)}… Mulai ±13.00.`);
    expect(agen(g, "analis").gelembung).toBe(`Menyusun laporan: ${"b".repeat(59)}…`);
  });

  it("strategi: usulan, banyak usulan, laporan siap dibahas", () => {
    const g1 = susunGedung({ ...kosong, keputusan: [k("k1")] }, now);
    expect(agen(g1, "strategi")).toMatchObject({
      ruang: "rapat",
      gelembung: "1 usulan keputusan menunggu konfirmasimu.",
      tautan: "/tugas/keputusan/k1",
    });
    const g2 = susunGedung({ ...kosong, keputusan: [k("k1"), k("k2")] }, now);
    expect(agen(g2, "strategi").gelembung).toBe("2 usulan keputusan menunggu konfirmasimu.");
    expect(agen(g2, "strategi").tautan).toBe("/tugas");
    const g3 = susunGedung({ ...kosong, laporan: [l("x", { status: "siap dibahas" })] }, now);
    expect(agen(g3, "strategi")).toMatchObject({
      ruang: "rapat",
      gelembung: "Laporan siap dibahas: Laporan x",
      tautan: "/laporan/x",
    });
  });

  it("analis tanpa tugas dengan laporan draf → meja", () => {
    const g = susunGedung({ ...kosong, laporan: [l("a"), l("b", { diubah: "2026-12-11T02:00:00Z" })] }, now);
    expect(agen(g, "analis")).toMatchObject({ ruang: "meja", gelembung: "Menyusun laporan: Laporan b", tautan: "/laporan/b" });
  });

  it("hanya menunggu persetujuan → balkon", () => {
    const g = susunGedung(
      { ...kosong, tugas: [t("a", { status: "menunggu persetujuan" }), t("b", { status: "menunggu persetujuan" })] },
      now,
    );
    const a = agen(g, "copywriter");
    expect(a).toMatchObject({ ruang: "balkon", gelembung: "Menunggu persetujuanmu: 2 tugas.", tautan: "/tugas", menunggu: 2 });
    const g1 = susunGedung({ ...kosong, tugas: [t("a", { status: "menunggu persetujuan" })] }, now);
    expect(agen(g1, "copywriter").tautan).toBe("/tugas/a");
  });

  it("pengelola iklan → studio", () => {
    const g = susunGedung({ ...kosong, tugas: [t("a", { peran: "pengelola iklan", jenis: "iklan baru" })] }, now);
    expect(agen(g, "pengelola iklan").ruang).toBe("studio");
  });

  it("papan", () => {
    const g = susunGedung(
      {
        ...kosong,
        laporan: [l("d1"), l("s1", { status: "siap dibahas" }), l("z", { status: "sudah dibahas" })],
        keputusan: [k("k1"), k("k2", { status: "dikonfirmasi" })],
        tugas: [
          t("b1", { jenis: "brief", peran: "strategi", diubah: "2026-12-11T01:00:00Z" }),
          t("u1", { jenis: "umum", peran: "strategi", status: "dikerjakan", diubah: "2026-12-11T02:00:00Z" }),
          t("c1"),
          t("m1", { status: "menunggu persetujuan" }),
          t("ok", { status: "disetujui" }),
          t("x", { status: "dibatalkan" }),
        ],
      },
      now,
    );
    expect(g.papan.Brief.map((c) => c.id)).toEqual(["u1", "b1"]);
    expect(g.papan.Produksi.map((c) => c.id)).toEqual(["c1"]);
    expect(g.papan.Setuju.map((c) => c.id)).toEqual(["m1"]);
    expect(g.papan.Analisis.map((c) => c.id)).toEqual(["d1"]);
    expect(g.papan.Rapat.map((c) => c.id).sort()).toEqual(["k1", "s1"]);
    expect(g.papan.Tayang).toEqual([]);
    expect(g.papan.Analisis[0].tautan).toBe("/laporan/d1");
    expect(g.papan.Rapat.find((c) => c.id === "k1")!.tautan).toBe("/tugas/keputusan/k1");
    expect(g.papan.Setuju[0].tautan).toBe("/tugas/m1");
  });

  it("meja kamu", () => {
    const g = susunGedung(
      {
        ...kosong,
        keputusan: [k("k1")],
        tugas: [t("a", { status: "menunggu persetujuan" }), t("b", { status: "menunggu persetujuan" })],
      },
      now,
    );
    expect(g.mejaKamu).toMatchObject({
      usulan: 1,
      tugas: 2,
      jumlah: 3,
      teks: "2 tugas dan 1 usulan menunggu persetujuanmu.",
      tautan: "/tugas",
    });
    const g1 = susunGedung({ ...kosong, tugas: [t("a", { status: "menunggu persetujuan" })] }, now);
    expect(g1.mejaKamu.tautan).toBe("/tugas/a");
    expect(g1.mejaKamu.teks).toBe("1 tugas menunggu persetujuanmu.");
    const g2 = susunGedung({ ...kosong, keputusan: [k("k1")] }, now);
    expect(g2.mejaKamu.tautan).toBe("/tugas/keputusan/k1");
  });

  it("lantai: selesai hanya disetujui ≤ 7 hari", () => {
    const g = susunGedung(
      {
        ...kosong,
        tugas: [
          t("a", { status: "disetujui", diubah: "2026-12-05T03:00:00Z" }),
          t("b", { status: "disetujui", diubah: "2026-12-04T02:59:00Z" }),
          t("c", { status: "dibatalkan", diubah: "2026-12-10T03:00:00Z" }),
          t("d", { peran: "desainer" }),
        ],
      },
      now,
    );
    expect(g.lantai.l2).toEqual({ judul: "Area kerja & rapat", isi: "Bekerja: 1 · selesai: 1" });
    expect(g.lantai.l3).toEqual({ judul: "Balkon & Kopi Difund", isi: "Santai: 6 · menunggu kamu: 0" });
    expect(g.lantai.l1).toEqual({ judul: "Studio & ruang tamu", isi: "Bekerja di studio: 0" });
    expect(g.ringkas).toBe("1 tugas berjalan · putaran berikutnya ±13.00");
  });

  it("aktivitas: objekId tak dikenal dilewati, maks 12, terbaru dulu", () => {
    const rw = (i: number, o: Partial<Riwayat> = {}): Riwayat =>
      ({ waktu: `2026-12-10T${String(i).padStart(2, "0")}:00:00Z`, objek: "tugas", objekId: "a", dari: "antre", ke: "dikerjakan", pelaku: "copywriter", catatan: `c${i}`, ...o }) as Riwayat;
    const riwayat = Array.from({ length: 14 }, (_, i) => rw(i));
    riwayat.push(rw(20, { objekId: "tak-ada" }));
    riwayat.push(rw(5, { objek: "keputusan", objekId: "k1", pelaku: "pemilik", catatan: "sama" }));
    const g = susunGedung({ ...kosong, tugas: [t("a")], keputusan: [k("k1")], riwayat }, now);
    expect(g.aktivitas).toHaveLength(12);
    expect(g.aktivitas[0].catatan).toBe("c13");
    expect(g.aktivitas.every((x) => x.catatan !== "c20")).toBe(true);
    // sama waktu: urutan asli dibalik (keputusan ditambahkan setelah tugas jam 5)
    const idx = g.aktivitas.findIndex((x) => x.catatan === "sama");
    expect(g.aktivitas[idx + 1].catatan).toBe("c5");
    expect(g.aktivitas[idx]).toMatchObject({ judul: "Teks k1", tautan: "/tugas/keputusan/k1" });
    expect(g.aktivitas[0]).toMatchObject({ judul: "Judul a", tautan: "/tugas/a" });
  });
});
