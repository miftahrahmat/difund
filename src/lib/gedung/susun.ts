import type { Laporan } from "../laporan/types";
import { putaranBerikutnya } from "../tugas/putaran";
import { statusAktif } from "../tugas/status";
import { PERAN, type Keputusan, type Peran, type Riwayat, type Tugas } from "../tugas/types";

export type Ruang = "balkon" | "meja" | "rapat" | "studio";

export const RUANG_KERJA: Record<Peran, Exclude<Ruang, "balkon">> = {
  analis: "meja",
  copywriter: "meja",
  desainer: "meja",
  "video editor": "meja",
  strategi: "rapat",
  "pengelola iklan": "studio",
  developer: "studio",
};

export const LABEL_PERAN: Record<Peran, string> = {
  analis: "Analis",
  strategi: "Strategi",
  copywriter: "Copywriter",
  desainer: "Desainer",
  "video editor": "Video editor",
  "pengelola iklan": "Pengelola iklan",
  developer: "Developer",
};

export const LABEL_RUANG: Record<Ruang, string> = {
  balkon: "balkon",
  meja: "meja kerja",
  rapat: "ruang rapat",
  studio: "studio iklan & web",
};

export type KeadaanAgen = {
  peran: Peran;
  label: string;
  ruang: Ruang;
  gelembung: string;
  tautan: string | null;
  aktif: number;
  menunggu: number;
};

export const KOLOM_GEDUNG = ["Analisis", "Rapat", "Brief", "Produksi", "Setuju", "Tayang"] as const;
export type KolomGedung = (typeof KOLOM_GEDUNG)[number];

/** `judul` lengkap; papan kecil di gedung memotongnya sendiri (line-clamp). */
export type KartuPapan = { id: string; judul: string; label: string; tautan: string };
export type MejaKamu = { usulan: number; tugas: number; jumlah: number; teks: string; tautan: string };
export type LabelLantai = { judul: string; isi: string };
export type AktivitasItem = {
  waktu: string;
  judul: string;
  dari: string;
  ke: string;
  pelaku: string;
  catatan: string;
  tautan: string;
};
export type Gedung = {
  agen: KeadaanAgen[];
  papan: Record<KolomGedung, KartuPapan[]>;
  mejaKamu: MejaKamu;
  lantai: { l3: LabelLantai; l2: LabelLantai; l1: LabelLantai };
  ringkas: string;
  aktivitas: AktivitasItem[];
};

const HARI_MS = 24 * 60 * 60 * 1000;
const PRIORITAS: Record<string, number> = { dikerjakan: 3, revisi: 2, antre: 1 };

export function potong(teks: string, maks = 60): string {
  if (teks.length <= maks) return teks;
  return `${teks.slice(0, maks - 1).trimEnd()}…`;
}

const ms = (iso: string): number => {
  const n = Date.parse(iso);
  return Number.isNaN(n) ? 0 : n;
};
const terbaru = <T extends { diubah: string }>(a: T, b: T): number => ms(b.diubah) - ms(a.diubah);

const tautanTugas = (id: string) => `/tugas/${id}`;
const tautanKeputusan = (id: string) => `/tugas/keputusan/${id}`;
const tautanLaporan = (id: string) => `/laporan/${id}`;

type Data = { laporan: Laporan[]; keputusan: Keputusan[]; tugas: Tugas[]; riwayat: Riwayat[] };

function susunAgen(peran: Peran, d: Data, p: string): KeadaanAgen {
  const milik = d.tugas.filter((x) => x.peran === peran);
  const aktifList = milik.filter((x) => statusAktif(x.status));
  const menungguList = milik.filter((x) => x.status === "menunggu persetujuan");
  const dasar = { peran, label: LABEL_PERAN[peran], aktif: aktifList.length, menunggu: menungguList.length };

  const utama = [...aktifList].sort((a, b) => (PRIORITAS[b.status] ?? 0) - (PRIORITAS[a.status] ?? 0) || terbaru(a, b))[0];
  if (utama) {
    const judul = potong(utama.judul);
    // Judul yang berakhir "…" (terpotong) tidak diberi titik lagi.
    const titik = judul.endsWith("…") ? "" : ".";
    let g: string;
    if (utama.status === "dikerjakan") g = `Mengerjakan: ${judul}`;
    else if (utama.status === "revisi") g = `Merevisi: ${judul}${titik} Lanjut ${p}.`;
    else g = `Antre: ${judul}${titik} Mulai ${p}.`;
    if (aktifList.length > 1) g += ` (+${aktifList.length - 1} lagi)`;
    return { ...dasar, ruang: RUANG_KERJA[peran], gelembung: g, tautan: tautanTugas(utama.id) };
  }

  if (peran === "analis") {
    const draf = d.laporan.filter((x) => x.status === "draf").sort(terbaru)[0];
    if (draf) {
      return { ...dasar, ruang: "meja", gelembung: `Menyusun laporan: ${potong(draf.judul)}`, tautan: tautanLaporan(draf.id) };
    }
  }

  if (peran === "strategi") {
    const usulan = d.keputusan.filter((x) => x.status === "usulan").sort(terbaru);
    if (usulan.length > 0) {
      return {
        ...dasar,
        ruang: "rapat",
        gelembung: `${usulan.length} usulan keputusan menunggu konfirmasimu.`,
        tautan: usulan.length === 1 ? tautanKeputusan(usulan[0].id) : "/tugas",
      };
    }
    const siap = d.laporan.filter((x) => x.status === "siap dibahas").sort(terbaru)[0];
    if (siap) {
      return { ...dasar, ruang: "rapat", gelembung: `Laporan siap dibahas: ${potong(siap.judul)}`, tautan: tautanLaporan(siap.id) };
    }
  }

  if (menungguList.length > 0) {
    return {
      ...dasar,
      ruang: "balkon",
      gelembung: `Menunggu persetujuanmu: ${menungguList.length} tugas.`,
      tautan: menungguList.length === 1 ? tautanTugas(menungguList[0].id) : "/tugas",
    };
  }
  return { ...dasar, ruang: "balkon", gelembung: "Santai, belum ada tugas.", tautan: null };
}

function susunPapanGedung(d: Data): Record<KolomGedung, KartuPapan[]> {
  const kartuTugas = (x: Tugas): KartuPapan => ({
    id: x.id,
    judul: x.judul,
    label: LABEL_PERAN[x.peran],
    tautan: tautanTugas(x.id),
  });
  const urut = (arr: Tugas[]) => [...arr].sort(terbaru).map(kartuTugas);
  const aktif = d.tugas.filter((x) => statusAktif(x.status));
  const brief = (x: Tugas) => x.jenis === "brief" || x.jenis === "umum";

  const analisis = d.laporan
    .filter((x) => x.status === "draf")
    .map((x) => ({ diubah: x.diubah, kartu: { id: x.id, judul: x.judul, label: "Laporan draf", tautan: tautanLaporan(x.id) } }));
  const rapat = [
    ...d.laporan
      .filter((x) => x.status === "siap dibahas")
      .map((x) => ({ diubah: x.diubah, kartu: { id: x.id, judul: x.judul, label: "Laporan siap dibahas", tautan: tautanLaporan(x.id) } })),
    ...d.keputusan
      .filter((x) => x.status === "usulan")
      .map((x) => ({ diubah: x.diubah, kartu: { id: x.id, judul: x.teks, label: "Usulan keputusan", tautan: tautanKeputusan(x.id) } })),
  ];
  const kartu = (a: { diubah: string; kartu: KartuPapan }[]) => a.sort(terbaru).map((x) => x.kartu);

  return {
    Analisis: kartu(analisis),
    Rapat: kartu(rapat),
    Brief: urut(aktif.filter(brief)),
    Produksi: urut(aktif.filter((x) => !brief(x))),
    Setuju: urut(d.tugas.filter((x) => x.status === "menunggu persetujuan")),
    Tayang: [],
  };
}

function susunMeja(d: Data): MejaKamu {
  const usulan = d.keputusan.filter((x) => x.status === "usulan");
  const tugas = d.tugas.filter((x) => x.status === "menunggu persetujuan");
  const jumlah = usulan.length + tugas.length;
  const bagian: string[] = [];
  if (tugas.length > 0) bagian.push(`${tugas.length} tugas`);
  if (usulan.length > 0) bagian.push(`${usulan.length} usulan`);
  let tautan = "/tugas";
  if (jumlah === 1) tautan = usulan.length === 1 ? tautanKeputusan(usulan[0].id) : tautanTugas(tugas[0].id);
  return {
    usulan: usulan.length,
    tugas: tugas.length,
    jumlah,
    teks: jumlah === 0 ? "Tidak ada yang menunggu kamu." : `${bagian.join(" dan ")} menunggu persetujuanmu.`,
    tautan,
  };
}

function susunAktivitas(d: Data): AktivitasItem[] {
  const tugasById = new Map(d.tugas.map((x) => [x.id, x]));
  const keputusanById = new Map(d.keputusan.map((x) => [x.id, x]));
  const item: { idx: number; w: number; a: AktivitasItem }[] = [];
  d.riwayat.forEach((r, idx) => {
    let judul: string;
    let tautan: string;
    if (r.objek === "tugas") {
      const o = tugasById.get(r.objekId);
      if (!o) return;
      judul = o.judul;
      tautan = tautanTugas(o.id);
    } else {
      const o = keputusanById.get(r.objekId);
      if (!o) return;
      judul = o.teks;
      tautan = tautanKeputusan(o.id);
    }
    item.push({
      idx,
      w: ms(r.waktu),
      a: {
        waktu: r.waktu,
        judul,
        dari: r.dari,
        ke: r.ke,
        pelaku: r.pelaku === "pemilik" ? "Kamu" : LABEL_PERAN[r.pelaku],
        catatan: r.catatan,
        tautan,
      },
    });
  });
  return item
    .sort((a, b) => b.w - a.w || b.idx - a.idx)
    .slice(0, 12)
    .map((x) => x.a);
}

export function susunGedung(d: Data, now: Date): Gedung {
  const p = putaranBerikutnya(now);
  const agen = PERAN.map((peran) => susunAgen(peran, d, p));
  const mejaKamu = susunMeja(d);
  const nAktif = d.tugas.filter((x) => statusAktif(x.status)).length;
  const selesai = d.tugas.filter((x) => {
    if (x.status !== "disetujui") return false;
    const sel = now.getTime() - ms(x.diubah);
    return sel <= 7 * HARI_MS;
  }).length;
  const balkon = agen.filter((a) => a.ruang === "balkon").length;
  const bekerja = agen.filter((a) => a.ruang === "meja" || a.ruang === "rapat").length;
  const diStudio = agen.filter((a) => a.ruang === "studio").length;
  return {
    agen,
    papan: susunPapanGedung(d),
    mejaKamu,
    lantai: {
      l3: { judul: "Balkon & Kopi Difund", isi: `Santai: ${balkon} · menunggu kamu: ${mejaKamu.jumlah}` },
      l2: { judul: "Area kerja & rapat", isi: `Bekerja: ${bekerja} · selesai: ${selesai}` },
      l1: { judul: "Studio & ruang tamu", isi: `Bekerja di studio: ${diStudio}` },
    },
    ringkas: `${nAktif} tugas berjalan · putaran berikutnya ${p}`,
    aktivitas: susunAktivitas(d),
  };
}
