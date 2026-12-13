import { rupiah } from "../format";
import type { Konten } from "../konten/types";
import { susunCreative, type CtaMeta } from "../meta/creative";
import { bacaAcuanAdset, buatAdsetPaused, susunFormAdset } from "../meta/adset";
import { MetaApiError } from "../meta/graph";
import { bacaTargetAdset, ringkasTarget, terapkanTarget, ubahTargeting } from "../meta/target";
import { bacaMataUang, kampanyeDari, tempatAnggaran } from "../meta/objek";
import { buatCreative, buatIklanPaused, ubahAnggaranHarian, ubahStatus, unggahGambar } from "../meta/tulis";
import { keSatuanMeta } from "../meta/uang";
import { AlurTidakBoleh } from "../tugas/alur";
import {
  bolehMulai,
  catatGagal,
  ctaDitolak,
  depsValidasi,
  eksekusi,
  galatLangkah,
  kunci,
  kunciAktif,
  LABEL_CTA,
  muat,
  pilihGambar,
  SEDANG_DIPROSES,
  setujuiTugas,
  type DepsArsip,
  type DepsJalankan,
  type DepsMeta,
} from "./eksekusi";
import { siapkanKampanye, tayangkanKampanye } from "./kampanye";
import type { AksiRepo } from "./repo";
import type { AksiMeta, MetaIds, RincianAnggaran, RincianIklanBaru, RincianJeda, RincianTarget } from "./types";
import { validasiAksi } from "./validasi";

export { kunciAktif };
export type { DepsArsip, DepsJalankan, DepsMeta };

/**
 * Kampanye baru diteruskan ke `siapkanKampanye`.
 * Iklan baru: unggah gambar → creative → (ad set baru PAUSED, bila rincian memakai `adsetBaru`) → iklan PAUSED, menyimpan tiap ID segera agar bisa dilanjutkan bila gagal di tengah.
 * Hasil: aksi `disiapkan` (tugas tetap menunggu persetujuan) atau `gagal`.
 */
export async function siapkanIklan(d: DepsJalankan, tugasId: string): Promise<AksiMeta> {
  const k = await muat(d, tugasId);
  if (k.aksi.jenis === "kampanye baru") return siapkanKampanye(d, k);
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
    const { feed, story } = pilihGambar(baris);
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
    return catatGagal(d, k, a, galatLangkah(e, langkah), meta);
  }
}

/**
 * Kampanye baru diteruskan ke `tayangkanKampanye`.
 * Iklan PAUSED → ACTIVE. Boleh dari `disiapkan`, atau dari `gagal`/kunci basi bila iklan dan creative sudah ada
 * (mis. tayang sebelumnya gagal di Meta). Hasil: aksi `selesai` + tugas `disetujui`, atau aksi `gagal`.
 */
export async function tayangkanIklan(d: DepsMeta, tugasId: string): Promise<AksiMeta> {
  const k = await muat(d, tugasId);
  if (k.aksi.jenis === "kampanye baru") return tayangkanKampanye(d, k);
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

/** Jeda (atau nyalakan kembali) iklan, ubah anggaran harian, atau ubah target ad set. Hasil: aksi `selesai` + tugas `disetujui`, atau aksi `gagal`. */
export async function jalankanAksi(d: DepsMeta, tugasId: string): Promise<AksiMeta> {
  const k = await muat(d, tugasId);
  if (k.aksi.jenis === "iklan baru") {
    throw new AlurTidakBoleh("Iklan baru dijalankan lewat Siapkan di Meta lalu Tayangkan");
  }
  if (k.aksi.jenis === "kampanye baru") {
    throw new AlurTidakBoleh("Kampanye baru dijalankan lewat Siapkan di Meta lalu Tayangkan");
  }
  if (k.aksi.status === "selesai") return setujuiTugas(d, k.tugas, k.aksi);
  if (!bolehMulai(k.aksi)) throw new AlurTidakBoleh("Aksi ini sudah tidak bisa dijalankan");
  return eksekusi(d, k, async () => {
    const r = await validasiAksi(depsValidasi(d), k.tugas, k.program, k.aksi.rincian);
    if (k.aksi.jenis === "jeda iklan") {
      const j = r as RincianJeda;
      const target = await kampanyeDari(j.level, j.targetId, d.fetchImpl);
      // `nyalakan` diterima pada aksi `jeda iklan` mana pun (usulan pemantauan atau POST aksi biasa); ACTIVE hanya
      // ditulis di sini, setelah pemilik menyetujui di kartu.
      await ubahStatus(j.targetId, j.nyalakan ? "ACTIVE" : "PAUSED", d.fetchImpl);
      return `${j.nyalakan ? "Dinyalakan" : "Dijeda"}: ${target.nama || j.targetId}`;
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
    // Disimpan sebelum menulis: batas 72 jam perubahan langsung mencocokkan tempat anggaran ini, juga bila target
    // aksi adalah ad set di kampanye beranggaran kampanye.
    await d.repos.aksi.ubah(k.aksi.id, { meta: { ...k.aksi.meta, tempatAnggaranId: tempat.id } });
    await ubahAnggaranHarian(tempat.id, keSatuanMeta(g.anggaranHarianBaru, mataUang), d.fetchImpl);
    return `Anggaran harian ${tempat.nama || tempat.id}: ${uang(tempat.harianSekarang, mataUang)} → ${uang(g.anggaranHarianBaru, mataUang)}`;
  });
}

/**
 * Sebelum revisi atau batal: iklan dan ad set baru yang sudah dibuat tetapi belum tayang (aksi punya `adId` atau
 * `adsetBaruId`, belum `selesai` atau `diarsipkan`) diarsipkan di Meta lalu aksi `diarsipkan`. Iklan yang sudah tidak ada (kode 100, subkode 33)
 * dianggap terarsip. Galat lain dilempar dan aksi tidak berubah.
 * Kampanye baru: cukup kampanyenya yang diarsipkan (ad set dan iklannya ikut), lalu dihapus dari tab Kampanye.
 */
export async function arsipkanBilaPerlu(d: DepsArsip, tugasId: string): Promise<void> {
  const aksi = await d.repos.aksi.getByTugas(tugasId);
  if (!aksi) return;
  // Siapkan yang sedang berjalan bisa membuat iklan sebentar lagi: tunggu sampai selesai atau kuncinya basi.
  if (kunciAktif(aksi, d.now())) throw new AlurTidakBoleh(SEDANG_DIPROSES);
  if (aksi.status === "selesai" || aksi.status === "diarsipkan") return;
  // Iklan dulu, lalu ad set yang dibuat Difund untuk aksi ini (ad set yang sudah ada tidak pernah disentuh).
  const { kampanyeId } = aksi.meta;
  const target = kampanyeId ? [kampanyeId] : [aksi.meta.adId, aksi.meta.adsetBaruId].filter((id): id is string => !!id);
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
  if (kampanyeId) await d.repos.config.hapusKampanye(aksi.programId, kampanyeId);
  await d.repos.aksi.ubah(aksi.id, { status: "diarsipkan" });
}
