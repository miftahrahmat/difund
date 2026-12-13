import { z } from "zod";
import type { AksiRepo } from "../aksi/repo";
import { PESAN_PRIBADI, alasan, idTeks, isianAnggaran } from "../aksi/schema";
import type { AksiMeta, RincianAnggaran } from "../aksi/types";
import type { ConfigRepo } from "../config/repo";
import type { Program } from "../config/types";
import { addDays, yesterdayJakarta } from "../dates";
import { rupiah } from "../format";
import { memuatDataPribadi } from "../laporan/schema";
import { MetaApiError, getAll, getJson, graphUrl } from "../meta/graph";
import {
  AnggaranTidakDidukung, bacaKampanyeProgram, bacaMataUang, jumlahAnggaranAktif, kampanyeDari, tempatAnggaran,
  type TempatAnggaran,
} from "../meta/objek";
import { ubahAnggaranHarian, ubahStatus } from "../meta/tulis";
import { dariSatuanMeta, keSatuanMeta } from "../meta/uang";
import { safeMessage } from "../safeMessage";
import { berurutan } from "./kunci";
import type { PerubahanRepo } from "./repo";
import { waktuTerakhir, type PerubahanAgen } from "./types";

/**
 * Tulisan perubahan langsung ke Meta tidak jelas hasilnya (batas waktu, jaringan, kode 1/2, respons rusak): rute
 * menjawab 502. Pesan sudah diawali "Meta: ".
 */
export class GalatTulisMeta extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GalatTulisMeta";
  }
}

/** Perubahan langsung tidak boleh: `status` menjadi status HTTP rute. */
export class PerubahanDitolak extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 409,
  ) {
    super(message);
    this.name = "PerubahanDitolak";
  }
}

export type PermintaanPerubahan =
  | { jenis: "jeda"; adId: string; alasan: string }
  | { jenis: "anggaran"; level: "campaign" | "adset"; targetId: string; anggaranHarianBaru: number; alasan: string };

export type DepsPerubahan = {
  config: ConfigRepo;
  perubahan: PerubahanRepo;
  aksi: AksiRepo;
  /** Sisa budget iklan program; null bila budget atau tanggal mulai belum diisi. */
  sisaBudget: (p: Program) => Promise<number | null>;
  fetchImpl: typeof fetch;
  now: () => Date;
};

const PESAN_JENIS = "Jenis harus jeda atau anggaran";
const skema = z.discriminatedUnion(
  "jenis",
  [
    z.object({ jenis: z.literal("jeda"), adId: idTeks("ID iklan", true), alasan }),
    z.object({ jenis: z.literal("anggaran"), ...isianAnggaran }),
  ],
  { error: PESAN_JENIS },
);

/**
 * Permintaan yang bermakna tetapi di luar dua perubahan langsung (spec 5.1): jenis usulan yang harus dikirim,
 * atau null. Menyalakan kembali lewat usulan `jeda iklan` dengan `nyalakan`.
 */
function usulanUntuk(raw: unknown): string | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (r.jenis === "nyalakan" || r.jenis === "aktifkan" || r.nyalakan === true || r.status === "ACTIVE") return "jeda iklan";
  if (r.jenis === "target" || r.jenis === "ubah target") return "ubah target";
  if (r.jenis === "jeda" && r.level !== undefined && r.level !== "ad") return "jeda iklan";
  return null;
}

/**
 * Body POST perubahan langsung; `alasan` dijaga dari data pribadi. Body rusak → `ok: false` (400).
 * Perubahan yang perlu izin pemilik (menyalakan, jeda ad set/kampanye, target) → melempar PerubahanDitolak 403.
 */
export function parsePermintaanPerubahan(
  raw: unknown,
): { ok: true; data: PermintaanPerubahan } | { ok: false; error: string } {
  const usulan = usulanUntuk(raw);
  if (usulan) throw new PerubahanDitolak(`Perubahan ini perlu persetujuan pemilik: kirim usulan ${usulan}`, 403);
  const jenis = (raw as { jenis?: unknown } | null)?.jenis;
  if (jenis !== "jeda" && jenis !== "anggaran") return { ok: false, error: PESAN_JENIS };
  const parsed = skema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  if (memuatDataPribadi(parsed.data.alasan)) return { ok: false, error: PESAN_PRIBADI };
  return { ok: true, data: parsed.data };
}

const HARI_PLAFON = 14;
const JEDA_ANGGARAN_MS = 72 * 3600_000;
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** "05 Des 09.00" dalam WIB. */
function waktuWib(ms: number): string {
  const w = new Date(ms + 7 * 3600_000);
  const dua = (n: number) => String(n).padStart(2, "0");
  return `${dua(w.getUTCDate())} ${BULAN[w.getUTCMonth()]} ${dua(w.getUTCHours())}.${dua(w.getUTCMinutes())}`;
}

/** ID kampanye kosong (field hilang di Meta) tidak pernah dianggap milik program. */
const milik = (kampanye: Set<string>, campaignId: string): boolean =>
  campaignId.trim() !== "" && kampanye.has(campaignId.trim());

/** Kode 100 = objek tidak ada atau tidak bisa dibaca: diperlakukan sebagai bukan milik program. */
async function baca<T>(f: () => Promise<T>, pesanBukanMilik: string): Promise<T> {
  try {
    return await f();
  } catch (e) {
    if (e instanceof MetaApiError && e.code === 100) throw new PerubahanDitolak(pesanBukanMilik, 403);
    throw e;
  }
}

type Rencana = {
  catatan: Omit<PerubahanAgen, "id" | "waktu" | "status" | "pesan" | "dibatalkanPada">;
  ringkas: string;
  tulis: () => Promise<void>;
  /** Keadaan objek di Meta sekarang, dalam bentuk yang sama dengan `catatan.sesudah`. */
  bacaKeadaan: () => Promise<string>;
};

const BUKAN_MILIK_IKLAN = "Iklan ini bukan milik program";
const BUKAN_MILIK_ANGGARAN = "Anggaran ini bukan milik program";

async function rencanaJeda(
  d: DepsPerubahan,
  program: Program,
  kampanye: Set<string>,
  p: Extract<PermintaanPerubahan, { jenis: "jeda" }>,
): Promise<Rencana> {
  const iklan = await baca(
    async () =>
      (await getJson(graphUrl(p.adId, { fields: "campaign_id,adset_id,name,effective_status" }), d.fetchImpl)) as Record<
        string,
        unknown
      >,
    BUKAN_MILIK_IKLAN,
  );
  if (!milik(kampanye, String(iklan.campaign_id ?? ""))) throw new PerubahanDitolak(BUKAN_MILIK_IKLAN, 403);
  if (iklan.effective_status !== "ACTIVE") throw new PerubahanDitolak("Iklan tidak sedang aktif", 409);
  const adsetId = String(iklan.adset_id ?? "").trim();
  const saudara = adsetId
    ? await getAll<{ effective_status?: string }>(graphUrl(`${adsetId}/ads`, { fields: "effective_status" }), d.fetchImpl)
    : [];
  if (saudara.filter((a) => a.effective_status === "ACTIVE").length <= 1) {
    throw new PerubahanDitolak("Ini iklan aktif terakhir di ad set; kirim usulan jeda iklan untuk ad set", 403);
  }
  const nama = String(iklan.name ?? "");
  return {
    catatan: {
      programId: program.id, jenis: "jeda", level: "ad", targetId: p.adId, namaTarget: nama,
      sebelum: "ACTIVE", sesudah: "PAUSED", alasan: p.alasan,
    },
    ringkas: `jeda iklan ${nama || p.adId}`,
    tulis: () => ubahStatus(p.adId, "PAUSED", d.fetchImpl),
    // `status` (bukan `effective_status`): yang diubah adalah status iklan itu sendiri, sama dengan Batalkan.
    bacaKeadaan: async () =>
      String(((await getJson(graphUrl(p.adId, { fields: "status" }), d.fetchImpl)) as { status?: unknown }).status ?? ""),
  };
}

/** Aksi `ubah anggaran` yang sudah atau sedang menulis ke Meta (`diproses`: tulisan bisa sudah terjadi). */
const aksiAnggaranTertulis = (a: AksiMeta): boolean =>
  a.jenis === "ubah anggaran" && (a.status === "selesai" || a.status === "diproses");

/**
 * Waktu perubahan anggaran terakhir oleh Difund (langsung atau tugas) pada tempat anggaran ini, dalam 72 jam.
 * Tugas pada ad set di kampanye beranggaran kampanye menulis anggaran kampanyenya: dicocokkan lewat
 * `meta.tempatAnggaranId`, atau untuk baris lama tanpa itu dengan membaca kampanye ad set tersebut.
 */
async function perubahanAnggaranTerakhir(
  d: DepsPerubahan,
  program: Program,
  tempat: TempatAnggaran,
  targetAsli: string,
): Promise<number | null> {
  const batas = d.now().getTime() - JEDA_ANGGARAN_MS;
  const dalam = (w: number) => Number.isFinite(w) && w > batas;
  const waktu: number[] = [];
  for (const x of await d.perubahan.list({ programId: program.id })) {
    // `dibatalkan` dan `belum pasti` tetap dihitung: perubahannya (mungkin) sudah terjadi; jam dihitung dari pembatalan.
    if (x.status !== "gagal" && x.jenis === "anggaran" && x.targetId === tempat.id) waktu.push(Date.parse(waktuTerakhir(x)));
  }
  const adsetLain = new Map<string, number>();
  for (const a of await d.aksi.list({ programId: program.id })) {
    const w = Date.parse(a.diubah);
    if (!aksiAnggaranTertulis(a) || !dalam(w)) continue;
    const r = a.rincian as RincianAnggaran;
    const t = String(r.targetId ?? "").trim();
    const tempatAksi = String(a.meta.tempatAnggaranId ?? "").trim();
    if (t === tempat.id || t === targetAsli || tempatAksi === tempat.id) waktu.push(w);
    else if (!tempatAksi && tempat.level === "campaign" && r.level === "adset" && t) {
      adsetLain.set(t, Math.max(w, adsetLain.get(t) ?? 0));
    }
  }
  for (const [adsetId, w] of adsetLain) {
    if (waktu.some((x) => dalam(x) && x >= w)) continue;
    let kampanyeId: string;
    try {
      kampanyeId = (await kampanyeDari("adset", adsetId, d.fetchImpl)).campaignId.trim();
    } catch {
      kampanyeId = tempat.id; // Tidak terbaca: dihitung, supaya batas 72 jam tidak terlewat.
    }
    if (kampanyeId === tempat.id) waktu.push(w);
  }
  const hasil = waktu.filter(dalam);
  return hasil.length ? Math.max(...hasil) : null;
}

async function rencanaAnggaran(
  d: DepsPerubahan,
  program: Program,
  kampanye: Set<string>,
  p: Extract<PermintaanPerubahan, { jenis: "anggaran" }>,
): Promise<Rencana> {
  const mataUang = await bacaMataUang(program.metaAdAccountId, d.fetchImpl);
  let tempat: TempatAnggaran;
  try {
    tempat = await baca(() => tempatAnggaran(p.level, p.targetId, mataUang, d.fetchImpl), BUKAN_MILIK_ANGGARAN);
  } catch (e) {
    if (e instanceof AnggaranTidakDidukung) throw new PerubahanDitolak(e.message, 400);
    throw e;
  }
  const k = await baca(() => kampanyeDari(tempat.level, tempat.id, d.fetchImpl), BUKAN_MILIK_ANGGARAN);
  if (!milik(kampanye, k.campaignId)) throw new PerubahanDitolak(BUKAN_MILIK_ANGGARAN, 403);
  const nama = k.nama || tempat.nama || tempat.id;
  if (k.status !== "ACTIVE") throw new PerubahanDitolak(`${nama} tidak sedang aktif`, 409);

  const sekarang = tempat.harianSekarang;
  const baru = p.anggaranHarianBaru;
  // ±20% dari anggaran sekarang, dibulatkan ke dalam ke ribuan (×12/10 dan ×8/10 agar tetap bilangan bulat).
  // Pembulatan ke ribuan mengandaikan rupiah (IDR). Untuk akun bermata uang lain (mis. USD 50/hari) batas atasnya
  // menjadi 0 dan batas bawahnya 1.000, jadi setiap perubahan anggaran langsung ditolak dan harus lewat usulan.
  const maks = Math.floor((sekarang * 12) / 10 / 1000) * 1000;
  const min = Math.ceil((sekarang * 8) / 10 / 1000) * 1000;
  if (baru === sekarang) throw new PerubahanDitolak("Anggaran baru sama dengan sekarang", 400);
  if (baru > maks || baru < min) {
    throw new PerubahanDitolak(
      `Perubahan anggaran lebih dari 20% (${rupiah(sekarang)} → ${rupiah(baru)}): kirim usulan ubah anggaran`,
      403,
    );
  }

  const terakhir = await perubahanAnggaranTerakhir(d, program, tempat, p.targetId);
  if (terakhir !== null) {
    throw new PerubahanDitolak(
      `Anggaran ${nama} sudah diubah dalam 72 jam terakhir; boleh lagi setelah ${waktuWib(terakhir + JEDA_ANGGARAN_MS)} WIB`,
      409,
    );
  }

  if (baru > sekarang) {
    const sisa = await d.sisaBudget(program);
    if (sisa === null) throw new PerubahanDitolak("Isi budget iklan program dulu sebelum agen boleh menaikkan anggaran", 403);
    const aktif = jumlahAnggaranAktif(await bacaKampanyeProgram(program.metaAdAccountId, [...kampanye], d.fetchImpl));
    const kebutuhan = (aktif - sekarang + baru) * HARI_PLAFON;
    if (kebutuhan > sisa) {
      throw new PerubahanDitolak(
        `Anggaran melewati sisa budget program: (${rupiah(aktif)} aktif − ${rupiah(sekarang)} sekarang + ${rupiah(baru)} baru) × ${HARI_PLAFON} hari = ${rupiah(kebutuhan)}, sisa ${rupiah(sisa)}`,
        403,
      );
    }
  }

  return {
    catatan: {
      programId: program.id, jenis: "anggaran", level: tempat.level, targetId: tempat.id, namaTarget: nama,
      sebelum: String(sekarang), sesudah: String(baru), alasan: p.alasan,
    },
    ringkas: `anggaran harian ${nama} ${rupiah(sekarang)} → ${rupiah(baru)}`,
    tulis: () => ubahAnggaranHarian(tempat.id, keSatuanMeta(baru, mataUang), d.fetchImpl),
    bacaKeadaan: async () => {
      const o = (await getJson(graphUrl(tempat.id, { fields: "daily_budget" }), d.fetchImpl)) as { daily_budget?: unknown };
      return o.daily_budget === undefined || o.daily_budget === null ? "" : String(dariSatuanMeta(String(o.daily_budget), mataUang));
    },
  };
}

/**
 * Perubahan langsung oleh agen: semua batas diperiksa dengan membaca Meta (GET) sebelum satu tulisan.
 * Ditolak → PerubahanDitolak tanpa menulis apa pun. Sebelum menulis, baris `belum pasti` dicatat; hasil tulisan
 * mengubahnya menjadi `berhasil` atau `gagal` (lihat `catatHasil`). Berjalan di kunci per program (kunci.ts).
 */
export function jalankanPerubahan(d: DepsPerubahan, program: Program, p: PermintaanPerubahan): Promise<PerubahanAgen> {
  return berurutan(program.id, () => periksaTulisCatat(d, program, p));
}

/**
 * Penolakan Meta yang pasti tidak menerapkan tulisan: galat Graph dengan kode positif selain 1 (galat tak
 * terduga) dan 2 (layanan sementara tidak tersedia), mis. 100 parameter, 10/200–299 izin, 190 token, 4/17/613
 * batas permintaan. Galat tanpa kode (respons rusak, HTTP 5xx tanpa badan galat), batas waktu, dan galat jaringan
 * bisa datang setelah Meta menerapkan tulisan, jadi tidak pasti.
 */
function ditolakPasti(e: unknown): boolean {
  return e instanceof MetaApiError && typeof e.code === "number" && e.code > 0 && e.code !== 1 && e.code !== 2;
}

const BELUM_TERCATAT = "Hasil di Meta belum tercatat";
const STATUS_IKLAN: Record<string, string> = { ACTIVE: "Aktif", PAUSED: "Dijeda" };

function tampil(r: Rencana, v: string): string {
  if (r.catatan.jenis === "jeda") return STATUS_IKLAN[v] ?? (v || "tidak terbaca");
  const n = Number(v);
  return v !== "" && Number.isFinite(n) ? rupiah(n) : "tidak terbaca";
}

/** Perbarui baris; bila Sheets gagal, baris tetap seperti `awal` (`belum pasti`, tetap dihitung batas 72 jam). */
async function perbarui(
  d: DepsPerubahan,
  awal: PerubahanAgen,
  patch: Pick<PerubahanAgen, "status" | "pesan">,
): Promise<PerubahanAgen> {
  try {
    return (await d.perubahan.ubah(awal.id, patch)) ?? awal;
  } catch {
    return awal;
  }
}

/**
 * Tulisan gagal. Penolakan pasti → `gagal`, galat Meta dilempar lagi. Selain itu keadaan Meta dibaca ulang:
 * sudah sama dengan `sesudah` → `berhasil` (dikembalikan); belum → `gagal` dengan pesan sudah diperiksa; pembacaan
 * ulang juga gagal → baris tetap `belum pasti` (dihitung batas 72 jam; Batalkan hanya bila Meta sama dengan
 * `sesudah`). Dua yang terakhir melempar GalatTulisMeta (502).
 */
async function catatHasil(d: DepsPerubahan, r: Rencana, awal: PerubahanAgen, e: unknown): Promise<PerubahanAgen> {
  const pesan = safeMessage(e);
  if (ditolakPasti(e)) {
    await perbarui(d, awal, { status: "gagal", pesan });
    throw e;
  }
  const singkat = pesan.replace(/^Meta API: /, "");
  let keadaan: string;
  try {
    keadaan = await r.bacaKeadaan();
  } catch (e2) {
    await perbarui(d, awal, {
      status: "belum pasti",
      pesan: `Hasil tidak pasti: ${pesan}. Keadaan di Meta tidak terbaca: ${safeMessage(e2)}`,
    });
    throw new GalatTulisMeta(
      `Meta: hasil tidak pasti (${singkat}). Perubahan dicatat belum pasti dan dihitung dalam batas 72 jam`,
    );
  }
  if (keadaan === r.catatan.sesudah) {
    return perbarui(d, awal, {
      status: "berhasil",
      pesan: "Meta tidak menjawab dengan jelas; keadaan di Meta sudah diperiksa dan sudah berubah",
    });
  }
  await perbarui(d, awal, {
    status: "gagal",
    pesan: `${pesan}. Keadaan di Meta sudah diperiksa: masih ${tampil(r, keadaan)}, perubahan tidak terjadi`,
  });
  throw new GalatTulisMeta(`Meta: ${singkat}. Keadaan di Meta sudah diperiksa: perubahan tidak terjadi`);
}

async function periksaTulisCatat(d: DepsPerubahan, program: Program, p: PermintaanPerubahan): Promise<PerubahanAgen> {
  if (!program.agenUbahLangsung) {
    throw new PerubahanDitolak(
      `Agen belum diizinkan mengubah iklan program ini secara langsung. Kirim usulan lewat POST /api/agen/program/${program.id}/usulan`,
      403,
    );
  }
  const kampanye = new Set(
    (await d.config.listKampanye(program.id)).map((k) => k.metaCampaignId.trim()).filter((id) => id !== ""),
  );
  const r = p.jenis === "jeda" ? await rencanaJeda(d, program, kampanye, p) : await rencanaAnggaran(d, program, kampanye, p);

  // Dicatat sebelum menulis: bila hasil tulisan tidak pernah tercatat (proses mati, Sheets gagal), baris
  // `belum pasti` ini tetap terlihat oleh pemilik, batas 72 jam, dan perubahanTerakhir di pemantauan.
  const awal = await d.perubahan.tambah({ ...r.catatan, status: "belum pasti", pesan: BELUM_TERCATAT });
  const hasil = await r.tulis().then(
    () => perbarui(d, awal, { status: "berhasil", pesan: "" }),
    (e: unknown) => catatHasil(d, r, awal, e),
  );
  const now = d.now();
  const hariIni = addDays(yesterdayJakarta(now), 1);
  try {
    await d.config.appendLog([
      {
        waktu: now.toISOString(), jenis: "meta", programId: program.id, tanggalMulai: hariIni, tanggalSelesai: hariIni,
        status: "berhasil", pesan: `Agen: ${r.ringkas}`,
      },
    ]);
  } catch {
    // Log hanya pelengkap; perubahan sudah tercatat di PerubahanAgen.
  }
  return hasil;
}
