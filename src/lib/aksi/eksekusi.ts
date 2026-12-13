import type { ConfigRepo } from "../config/repo";
import type { Program } from "../config/types";
import { addDays, yesterdayJakarta } from "../dates";
import type { DriveGateway } from "../drive/gateway";
import type { Konten, UkuranKonten } from "../konten/types";
import type { CtaMeta } from "../meta/creative";
import { MetaApiError } from "../meta/graph";
import { safeMessage } from "../safeMessage";
import { AlurTidakBoleh, ubahStatusTugasPemilik, type Repos } from "../tugas/alur";
import type { Tugas } from "../tugas/types";
import type { AksiRepo } from "./repo";
import { jenisMeta, type AksiMeta, type MetaIds } from "./types";
import type { DepsValidasi } from "./validasi";

export type DepsJalankan = {
  repos: Repos & { config: ConfigRepo };
  drive: DriveGateway;
  fetchImpl: typeof fetch;
  now: () => Date;
  sisaBudget: (p: Program) => Promise<number | null>;
};
/** Tayangkan dan jalankan tidak mengunduh dari Drive. */
export type DepsMeta = Omit<DepsJalankan, "drive">;
/** Pengarsipan hanya butuh tab AksiMeta, daftar kampanye program (kampanye baru), dan Meta. */
export type DepsArsip = {
  repos: { aksi: AksiRepo; config: Pick<ConfigRepo, "hapusKampanye"> };
  fetchImpl: typeof fetch;
  now: () => Date;
};

/** Umur kunci `diproses`; setelah itu kunci dianggap basi dan boleh diambil alih. */
const KUNCI_MS = 120_000;
export const SEDANG_DIPROSES = "Sedang diproses, tunggu sebentar";

export type Konteks = { tugas: Tugas; aksi: AksiMeta; program: Program };

/** `diproses` yang `diubah`-nya kurang dari 120 detik lalu: ada eksekusi yang masih berjalan. */
export function kunciAktif(a: AksiMeta, now: Date): boolean {
  if (a.status !== "diproses") return false;
  const umur = now.getTime() - Date.parse(a.diubah);
  return Number.isFinite(umur) && umur < KUNCI_MS;
}

/** rencana, gagal, atau diproses yang kuncinya sudah basi (kunci aktif sudah ditolak di `muat`). */
export const bolehMulai = (a: AksiMeta): boolean => a.status === "rencana" || a.status === "gagal" || a.status === "diproses";

export const depsValidasi = (d: DepsMeta): DepsValidasi => ({
  konten: d.repos.konten,
  tugas: d.repos.tugas,
  config: d.repos.config,
  fetchImpl: d.fetchImpl,
  sisaBudget: d.sisaBudget,
});

/** Prasyarat sebelum kunci: galat di sini dilempar sebagai AlurTidakBoleh, tanpa menyentuh Meta. */
export async function muat(d: DepsMeta, tugasId: string): Promise<Konteks> {
  const tugas = await d.repos.tugas.get(tugasId);
  if (!tugas) throw new AlurTidakBoleh("Tugas tidak ditemukan");
  if (!jenisMeta(tugas.jenis)) throw new AlurTidakBoleh("Tugas ini bukan tugas Meta");
  if (tugas.status !== "menunggu persetujuan") throw new AlurTidakBoleh("Tugas tidak sedang menunggu persetujuan");
  const aksi = await d.repos.aksi.getByTugas(tugasId);
  if (!aksi) throw new AlurTidakBoleh("Agen belum mengirim aksi untuk tugas ini");
  if (kunciAktif(aksi, d.now())) throw new AlurTidakBoleh(SEDANG_DIPROSES);
  const program = await d.repos.config.getProgram(tugas.programId);
  if (!program) throw new AlurTidakBoleh("Program tidak ditemukan");
  return { tugas, aksi, program };
}

export async function kunci(d: DepsMeta, aksi: AksiMeta): Promise<AksiMeta> {
  const a = await d.repos.aksi.ubah(aksi.id, { status: "diproses", pesan: "" });
  if (!a) throw new AlurTidakBoleh("Aksi tidak ditemukan");
  return a;
}

/** Galat setelah kunci: aksi gagal (bisa dicoba lagi) dan satu entri Log untuk beranda. */
export async function catatGagal(d: DepsMeta, k: Konteks, aksi: AksiMeta, e: unknown, meta?: MetaIds): Promise<AksiMeta> {
  const pesan = safeMessage(e);
  // `meta` ikut ditulis: bila penyimpanan ID baru gagal tepat setelah objek dibuat di Meta, ID itu tidak hilang
  // dan percobaan berikutnya tidak membuat objek ganda.
  const patch = meta ? { status: "gagal" as const, pesan, meta: { ...meta } } : { status: "gagal" as const, pesan };
  const gagal = (await d.repos.aksi.ubah(aksi.id, patch)) ?? { ...aksi, ...patch };
  const now = d.now();
  const hariIni = addDays(yesterdayJakarta(now), 1);
  try {
    await d.repos.config.appendLog([
      {
        waktu: now.toISOString(),
        jenis: "meta",
        programId: k.tugas.programId,
        tanggalMulai: hariIni,
        tanggalSelesai: hariIni,
        status: "gagal",
        pesan: `${k.tugas.judul}: ${pesan}`,
      },
    ]);
  } catch {
    // Log hanya pelengkap; pesan galat sudah tersimpan di aksi.
  }
  return gagal;
}

/** Tugas Meta disetujui oleh eksekusi; catatan riwayat = `aksi.pesan` dari langkah yang selesai. */
export async function setujuiTugas(d: DepsMeta, tugas: Tugas, aksi: AksiMeta): Promise<AksiMeta> {
  await ubahStatusTugasPemilik(d.repos, tugas.id, "disetujui", undefined, { olehEksekusiMeta: true, catatan: aksi.pesan });
  return aksi;
}

/**
 * Kunci, jalankan satu tulisan ke Meta, lalu aksi `selesai` (catatan disimpan di `pesan`) dan tugas `disetujui`.
 * Galat sebelum tulisan berhasil → aksi gagal. Galat Sheets sesudahnya dilempar; aksi `selesai` dengan tugas
 * yang masih menunggu dipulihkan pada klik berikutnya tanpa menulis ulang ke Meta.
 */
export async function eksekusi(d: DepsMeta, k: Konteks, kerja: () => Promise<string>): Promise<AksiMeta> {
  const a = await kunci(d, k.aksi);
  let catatan: string;
  try {
    catatan = await kerja();
  } catch (e) {
    return catatGagal(d, k, a, e);
  }
  const selesai = (await d.repos.aksi.ubah(a.id, { status: "selesai", pesan: catatan })) ?? {
    ...a,
    status: "selesai",
    pesan: catatan,
  };
  return setujuiTugas(d, k.tugas, selesai);
}

export const LABEL_CTA: Record<CtaMeta, string> = { DONATE_NOW: "Donasi Sekarang", LEARN_MORE: "Pelajari Selengkapnya", SIGN_UP: "Daftar" };

/** Meta menolak tipe tombol untuk tujuan kampanye ini di creative dinamis (kode 100, subkode 1885396). */
export function ctaDitolak(e: unknown): boolean {
  return e instanceof MetaApiError && e.code === 100 && e.subcode === 1885396;
}

/** Kode izin Meta: 10 dan 200–299. Beri tahu pemilik apa yang perlu dibuka untuk langkah itu. */
export function saranIzin(e: unknown, langkah: string): string {
  const kode = e instanceof MetaApiError ? e.code : undefined;
  if (kode == null || !(kode === 10 || (kode >= 200 && kode <= 299))) return "";
  if (langkah.startsWith("Buat creative")) {
    return ". Token Meta belum boleh beriklan atas nama Page/Instagram program: di Business Settings beri System User akses Page (Create ads) dan akun Instagram, dan pastikan token punya izin pages_read_engagement, pages_show_list, dan pages_manage_ads";
  }
  return ". Token Meta belum boleh mengubah akun iklan ini: pastikan token punya izin ads_management dan System User punya akses Manage campaigns di akun iklan";
}

/** Galat Meta diberi nama langkahnya, supaya jelas izin atau objek mana yang bermasalah. */
export function galatLangkah(e: unknown, langkah: string): unknown {
  return e instanceof MetaApiError ? new Error(`${langkah}: ${safeMessage(e)}${saranIzin(e, langkah)}`) : e;
}

/** Baris konten versi itu dengan ukuran tertentu; bila lebih dari satu, `namaFile` paling awal. */
function gambar(baris: Konten[], ukuran: UkuranKonten): Konten | undefined {
  return baris
    .filter((b) => b.ukuran === ukuran)
    .sort((a, b) => (a.namaFile < b.namaFile ? -1 : a.namaFile > b.namaFile ? 1 : 0))[0];
}

/** Gambar feed dan story dari baris konten satu versi. */
export function pilihGambar(baris: Konten[]): { feed?: Konten; story?: Konten } {
  // Feed memakai 4:5 (1080x1350) bila ada, karena memenuhi layar lebih banyak; 1:1 sebagai cadangan.
  const feed = gambar(baris, "1080x1350") ?? gambar(baris, "1080x1080");
  const story = gambar(baris, "1080x1920");
  return { feed, story };
}
