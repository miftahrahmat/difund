import type { ConfigRepo } from "../config/repo";
import type { Program } from "../config/types";
import { addDays, yesterdayJakarta } from "../dates";
import type { DriveGateway } from "../drive/gateway";
import { rupiah } from "../format";
import type { Konten, UkuranKonten } from "../konten/types";
import { susunCreative, type CtaMeta } from "../meta/creative";
import { bacaAcuanAdset, buatAdsetPaused, susunFormAdset } from "../meta/adset";
import { MetaApiError } from "../meta/graph";
import { bacaTargetAdset, ringkasTarget, terapkanTarget, ubahTargeting } from "../meta/target";
import { bacaMataUang, kampanyeDari, tempatAnggaran } from "../meta/objek";
import { buatCreative, buatIklanPaused, ubahAnggaranHarian, ubahStatus, unggahGambar } from "../meta/tulis";
import { keSatuanMeta } from "../meta/uang";
import { safeMessage } from "../safeMessage";
import { AlurTidakBoleh, ubahStatusTugasPemilik, type Repos } from "../tugas/alur";
import type { Tugas } from "../tugas/types";
import type { AksiRepo } from "./repo";
import { jenisMeta, type AksiMeta, type MetaIds, type RincianAnggaran, type RincianIklanBaru, type RincianJeda, type RincianTarget } from "./types";
import { validasiAksi, type DepsValidasi } from "./validasi";

export type DepsJalankan = {
  repos: Repos & { config: ConfigRepo };
  drive: DriveGateway;
  fetchImpl: typeof fetch;
  now: () => Date;
  sisaBudget: (p: Program) => Promise<number | null>;
};
/** Tayangkan dan jalankan tidak mengunduh dari Drive. */
export type DepsMeta = Omit<DepsJalankan, "drive">;
/** Pengarsipan hanya butuh tab AksiMeta dan Meta. */
export type DepsArsip = { repos: { aksi: AksiRepo }; fetchImpl: typeof fetch; now: () => Date };

/** Umur kunci `diproses`; setelah itu kunci dianggap basi dan boleh diambil alih. */
const KUNCI_MS = 120_000;
const SEDANG_DIPROSES = "Sedang diproses, tunggu sebentar";

type Konteks = { tugas: Tugas; aksi: AksiMeta; program: Program };

/** `diproses` yang `diubah`-nya kurang dari 120 detik lalu: ada eksekusi yang masih berjalan. */
export function kunciAktif(a: AksiMeta, now: Date): boolean {
  if (a.status !== "diproses") return false;
  const umur = now.getTime() - Date.parse(a.diubah);
  return Number.isFinite(umur) && umur < KUNCI_MS;
}

/** rencana, gagal, atau diproses yang kuncinya sudah basi (kunci aktif sudah ditolak di `muat`). */
const bolehMulai = (a: AksiMeta): boolean => a.status === "rencana" || a.status === "gagal" || a.status === "diproses";

const depsValidasi = (d: DepsMeta): DepsValidasi => ({
  konten: d.repos.konten,
  tugas: d.repos.tugas,
  config: d.repos.config,
  fetchImpl: d.fetchImpl,
  sisaBudget: d.sisaBudget,
});

/** Prasyarat sebelum kunci: galat di sini dilempar sebagai AlurTidakBoleh, tanpa menyentuh Meta. */
async function muat(d: DepsMeta, tugasId: string): Promise<Konteks> {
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

async function kunci(d: DepsMeta, aksi: AksiMeta): Promise<AksiMeta> {
  const a = await d.repos.aksi.ubah(aksi.id, { status: "diproses", pesan: "" });
  if (!a) throw new AlurTidakBoleh("Aksi tidak ditemukan");
  return a;
}

/** Galat setelah kunci: aksi gagal (bisa dicoba lagi) dan satu entri Log untuk beranda. */
async function catatGagal(d: DepsMeta, k: Konteks, aksi: AksiMeta, e: unknown, meta?: MetaIds): Promise<AksiMeta> {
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
async function setujuiTugas(d: DepsMeta, tugas: Tugas, aksi: AksiMeta): Promise<AksiMeta> {
  await ubahStatusTugasPemilik(d.repos, tugas.id, "disetujui", undefined, { olehEksekusiMeta: true, catatan: aksi.pesan });
  return aksi;
}

/**
 * Kunci, jalankan satu tulisan ke Meta, lalu aksi `selesai` (catatan disimpan di `pesan`) dan tugas `disetujui`.
 * Galat sebelum tulisan berhasil → aksi gagal. Galat Sheets sesudahnya dilempar; aksi `selesai` dengan tugas
 * yang masih menunggu dipulihkan pada klik berikutnya tanpa menulis ulang ke Meta.
 */
async function eksekusi(d: DepsMeta, k: Konteks, kerja: () => Promise<string>): Promise<AksiMeta> {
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

const LABEL_CTA: Record<CtaMeta, string> = { DONATE_NOW: "Donasi Sekarang", LEARN_MORE: "Pelajari Selengkapnya", SIGN_UP: "Daftar" };

/** Meta menolak tipe tombol untuk tujuan kampanye ini di creative dinamis (kode 100, subkode 1885396). */
function ctaDitolak(e: unknown): boolean {
  return e instanceof MetaApiError && e.code === 100 && e.subcode === 1885396;
}

/** Kode izin Meta: 10 dan 200–299. Beri tahu pemilik apa yang perlu dibuka untuk langkah itu. */
function saranIzin(e: unknown, langkah: string): string {
  const kode = e instanceof MetaApiError ? e.code : undefined;
  if (kode == null || !(kode === 10 || (kode >= 200 && kode <= 299))) return "";
  if (langkah.startsWith("Buat creative")) {
    return ". Token Meta belum boleh beriklan atas nama Page/Instagram program: di Business Settings beri System User akses Page (Create ads) dan akun Instagram, dan pastikan token punya izin pages_read_engagement, pages_show_list, dan pages_manage_ads";
  }
  return ". Token Meta belum boleh mengubah akun iklan ini: pastikan token punya izin ads_management dan System User punya akses Manage campaigns di akun iklan";
}

/** Baris konten versi itu dengan ukuran tertentu; bila lebih dari satu, `namaFile` paling awal. */
function gambar(baris: Konten[], ukuran: UkuranKonten): Konten | undefined {
  return baris
    .filter((b) => b.ukuran === ukuran)
    .sort((a, b) => (a.namaFile < b.namaFile ? -1 : a.namaFile > b.namaFile ? 1 : 0))[0];
}

/**
 * Unggah gambar → creative → (ad set baru PAUSED, bila rincian memakai `adsetBaru`) → iklan PAUSED, menyimpan tiap ID segera agar bisa dilanjutkan bila gagal di tengah.
 * Hasil: aksi `disiapkan` (tugas tetap menunggu persetujuan) atau `gagal`.
 */
export async function siapkanIklan(d: DepsJalankan, tugasId: string): Promise<AksiMeta> {
  const k = await muat(d, tugasId);
  if (k.aksi.jenis !== "iklan baru") throw new AlurTidakBoleh("Aksi ini bukan iklan baru");
  if (k.aksi.status === "disiapkan") throw new AlurTidakBoleh("Iklan sudah disiapkan di Meta");
  if (!bolehMulai(k.aksi)) throw new AlurTidakBoleh("Aksi ini sudah tidak bisa disiapkan");

  let a = await kunci(d, k.aksi);
  const simpan = async (patch: Parameters<AksiRepo["ubah"]>[1]) => {
    a = (await d.repos.aksi.ubah(a.id, patch)) ?? { ...a, ...patch };
  };
  const meta: MetaIds = { ...a.meta };
  let langkah = "";
  try {
    const r = (await validasiAksi(depsValidasi(d), k.tugas, k.program, a.rincian)) as RincianIklanBaru;
    const baris = (await d.repos.konten.list({ tugasId: r.kontenTugasId })).filter((b) => b.versi === r.versi);
    // Feed memakai 4:5 (1080x1350) bila ada, karena memenuhi layar lebih banyak; 1:1 sebagai cadangan.
    const feed = gambar(baris, "1080x1350") ?? gambar(baris, "1080x1080");
    const story = gambar(baris, "1080x1920");
    if (!feed && !story) throw new Error("Versi konten tidak punya gambar feed (1080x1350 atau 1080x1080) atau story (1080x1920)");

    const akun = k.program.metaAdAccountId;
    const unggah = async (b: Konten) => unggahGambar(akun, (await d.drive.unduh(b.driveFileId)).data, d.fetchImpl);
    if (feed && !meta.hashFeed) {
      langkah = "Unggah gambar feed";
      meta.hashFeed = await unggah(feed);
      await simpan({ meta: { ...meta } });
    }
    if (story && !meta.hashStory) {
      langkah = "Unggah gambar story";
      meta.hashStory = await unggah(story);
      await simpan({ meta: { ...meta } });
    }
    const teks = (feed ?? story) as Konten;
    const buatCr = async (cta: CtaMeta) => {
      const spec = susunCreative({
        nama: `Difund ${k.tugas.id} v${r.versi}`,
        pageId: k.program.metaPageId,
        igUserId: k.program.metaIgUserId,
        hashFeed: feed ? (meta.hashFeed ?? null) : null,
        hashStory: story ? (meta.hashStory ?? null) : null,
        teks: { utama: teks.teksUtama, judul: teks.judul, deskripsi: teks.deskripsi },
        url: r.urlTujuan,
        cta,
      });
      meta.creativeId = await buatCreative(akun, spec, d.fetchImpl);
      meta.cta = cta;
      await simpan({ meta: { ...meta } });
    };
    if (!meta.creativeId) {
      langkah = "Buat creative (Page/Instagram)";
      await buatCr(r.cta);
    }
    if (r.adsetBaru && !meta.adsetBaruId) {
      langkah = "Buat ad set baru";
      const acuan = await bacaAcuanAdset(r.adsetBaru.acuanAdsetId, d.fetchImpl);
      const nilai =
        r.adsetBaru.anggaranHarian === null
          ? null
          : keSatuanMeta(r.adsetBaru.anggaranHarian, await bacaMataUang(akun, d.fetchImpl));
      meta.adsetBaruId = await buatAdsetPaused(akun, susunFormAdset(acuan, r.adsetBaru, nilai), d.fetchImpl);
      await simpan({ meta: { ...meta } });
    }
    if (!meta.adId) {
      langkah = "Buat iklan di ad set";
      const iklan = { nama: r.namaIklan.slice(0, 200), adsetId: r.adsetBaru ? (meta.adsetBaruId as string) : r.adsetId };
      try {
        meta.adId = await buatIklanPaused(akun, { ...iklan, creativeId: meta.creativeId as string }, d.fetchImpl);
      } catch (e) {
        // Gambar feed + story terpisah dihitung Meta sebagai dynamic creative; untuk sebagian tujuan kampanye
        // (mis. OUTCOME_SALES) tombol seperti DONATE_NOW ditolak. Buat ulang creative dengan LEARN_MORE, coba sekali lagi.
        if (!(ctaDitolak(e) && (meta.cta ?? r.cta) !== "LEARN_MORE")) throw e;
        langkah = "Buat ulang creative dengan tombol Pelajari Selengkapnya";
        await buatCr("LEARN_MORE");
        langkah = "Buat iklan di ad set";
        meta.adId = await buatIklanPaused(akun, { ...iklan, creativeId: meta.creativeId as string }, d.fetchImpl);
      }
      await simpan({ meta: { ...meta } });
    }
    const catatan =
      meta.cta && meta.cta !== r.cta
        ? `Tombol iklan memakai ${LABEL_CTA[meta.cta]}: Meta tidak menerima ${LABEL_CTA[r.cta]} untuk kampanye ini bila gambar feed dan story dipisah.`
        : "";
    await simpan({ status: "disiapkan", pesan: catatan });
    return a;
  } catch (e) {
    // galat Meta diberi nama langkahnya, supaya jelas izin atau objek mana yang bermasalah
    const galat = e instanceof MetaApiError ? new Error(`${langkah}: ${safeMessage(e)}${saranIzin(e, langkah)}`) : e;
    return catatGagal(d, k, a, galat, meta);
  }
}

/**
 * Iklan PAUSED → ACTIVE. Boleh dari `disiapkan`, atau dari `gagal`/kunci basi bila iklan dan creative sudah ada
 * (mis. tayang sebelumnya gagal di Meta). Hasil: aksi `selesai` + tugas `disetujui`, atau aksi `gagal`.
 */
export async function tayangkanIklan(d: DepsMeta, tugasId: string): Promise<AksiMeta> {
  const k = await muat(d, tugasId);
  if (k.aksi.jenis !== "iklan baru") throw new AlurTidakBoleh("Aksi ini bukan iklan baru");
  if (k.aksi.status === "selesai") return setujuiTugas(d, k.tugas, k.aksi);
  const { adId, creativeId, adsetBaruId } = k.aksi.meta;
  const perluAdsetBaru = !!(k.aksi.rincian as RincianIklanBaru).adsetBaru;
  const siap =
    (k.aksi.status === "disiapkan" || bolehMulai(k.aksi)) && !!adId && !!creativeId && (!perluAdsetBaru || !!adsetBaruId);
  if (!siap || !adId) throw new AlurTidakBoleh("Siapkan iklan di Meta dulu");
  return eksekusi(d, k, async () => {
    await validasiAksi(depsValidasi(d), k.tugas, k.program, k.aksi.rincian);
    // Ad set baru dulu: iklan aktif di ad set PAUSED belum memakai anggaran, sebaliknya juga tidak.
    if (perluAdsetBaru && adsetBaruId) await ubahStatus(adsetBaruId, "ACTIVE", d.fetchImpl);
    await ubahStatus(adId, "ACTIVE", d.fetchImpl);
    return perluAdsetBaru
      ? `Ad set baru dan iklan ditayangkan (ad set ID ${adsetBaruId}, iklan ID ${adId})`
      : `Iklan ditayangkan (ID ${adId})`;
  });
}

const nfUang = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });
function uang(n: number, kode: string): string {
  const k = kode.toUpperCase();
  return k === "IDR" ? rupiah(n) : `${k} ${nfUang.format(n)}`;
}

/** "umur 25–65+ → 25–44; penempatan Otomatis → Facebook Reels, Instagram Feed" (hanya bagian yang berubah). */
function bandingTarget(lama: Record<string, unknown>, baru: Record<string, unknown>): string {
  const a = ringkasTarget(lama);
  const b = ringkasTarget(baru);
  const bagian = (["umur", "gender", "penempatan"] as const)
    .filter((x) => a[x] !== b[x])
    .map((x) => `${x} ${a[x]} → ${b[x]}`);
  return bagian.length ? bagian.join("; ") : "tidak ada yang berubah";
}

/** Jeda iklan, ubah anggaran harian, atau ubah target ad set. Hasil: aksi `selesai` + tugas `disetujui`, atau aksi `gagal`. */
export async function jalankanAksi(d: DepsMeta, tugasId: string): Promise<AksiMeta> {
  const k = await muat(d, tugasId);
  if (k.aksi.jenis === "iklan baru") {
    throw new AlurTidakBoleh("Iklan baru dijalankan lewat Siapkan di Meta lalu Tayangkan");
  }
  // Sementara: Task 4 menggantinya dengan Siapkan dan Tayangkan kampanye baru.
  if (k.aksi.jenis === "kampanye baru") throw new AlurTidakBoleh("Belum didukung");
  if (k.aksi.status === "selesai") return setujuiTugas(d, k.tugas, k.aksi);
  if (!bolehMulai(k.aksi)) throw new AlurTidakBoleh("Aksi ini sudah tidak bisa dijalankan");
  return eksekusi(d, k, async () => {
    const r = await validasiAksi(depsValidasi(d), k.tugas, k.program, k.aksi.rincian);
    if (k.aksi.jenis === "jeda iklan") {
      const j = r as RincianJeda;
      const target = await kampanyeDari(j.level, j.targetId, d.fetchImpl);
      await ubahStatus(j.targetId, "PAUSED", d.fetchImpl);
      return `Dijeda: ${target.nama || j.targetId}`;
    }
    if (k.aksi.jenis === "ubah target") {
      const t = r as RincianTarget;
      // Targeting dibaca ulang tepat sebelum ditulis: lokasi, minat, dan audiens yang ada sekarang tetap.
      const adset = await bacaTargetAdset(t.adsetId, d.fetchImpl);
      const baru = terapkanTarget(adset.targeting, t.target);
      await ubahTargeting(t.adsetId, baru, d.fetchImpl);
      return `Target ${adset.nama || t.adsetId}: ${bandingTarget(adset.targeting, baru)}`;
    }
    const g = r as RincianAnggaran;
    // Anggaran bisa berada di kampanye (CBO) walau targetnya ad set: selalu baca ulang tempatnya.
    const mataUang = await bacaMataUang(k.program.metaAdAccountId, d.fetchImpl);
    const tempat = await tempatAnggaran(g.level, g.targetId, mataUang, d.fetchImpl);
    await ubahAnggaranHarian(tempat.id, keSatuanMeta(g.anggaranHarianBaru, mataUang), d.fetchImpl);
    return `Anggaran harian ${tempat.nama || tempat.id}: ${uang(tempat.harianSekarang, mataUang)} → ${uang(g.anggaranHarianBaru, mataUang)}`;
  });
}

/**
 * Sebelum revisi atau batal: iklan dan ad set baru yang sudah dibuat tetapi belum tayang (aksi punya `adId` atau
 * `adsetBaruId`, belum `selesai` atau `diarsipkan`) diarsipkan di Meta lalu aksi `diarsipkan`. Iklan yang sudah tidak ada (kode 100, subkode 33)
 * dianggap terarsip. Galat lain dilempar dan aksi tidak berubah.
 */
export async function arsipkanBilaPerlu(d: DepsArsip, tugasId: string): Promise<void> {
  const aksi = await d.repos.aksi.getByTugas(tugasId);
  if (!aksi) return;
  // Siapkan yang sedang berjalan bisa membuat iklan sebentar lagi: tunggu sampai selesai atau kuncinya basi.
  if (kunciAktif(aksi, d.now())) throw new AlurTidakBoleh(SEDANG_DIPROSES);
  if (aksi.status === "selesai" || aksi.status === "diarsipkan") return;
  // Iklan dulu, lalu ad set yang dibuat Difund untuk aksi ini (ad set yang sudah ada tidak pernah disentuh).
  const target = [aksi.meta.adId, aksi.meta.adsetBaruId].filter((id): id is string => !!id);
  if (target.length === 0) {
    // Kunci basi tanpa iklan: tidak ada yang perlu diarsipkan di Meta, tetapi aksi tidak boleh tergantung di `diproses`.
    if (aksi.status === "diproses") await d.repos.aksi.ubah(aksi.id, { status: "diarsipkan" });
    return;
  }
  for (const id of target) {
    try {
      await ubahStatus(id, "ARCHIVED", d.fetchImpl);
    } catch (e) {
      // Hanya "objek tidak ada" (kode 100, subkode 33) yang berarti objek sudah hilang; kode 100 lain adalah galat nyata.
      if (!(e instanceof MetaApiError && e.code === 100 && e.subcode === 33)) throw e;
    }
  }
  await d.repos.aksi.ubah(aksi.id, { status: "diarsipkan" });
}
