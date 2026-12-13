import type { ConfigRepo } from "../config/repo";
import { urlTujuanProgram } from "../config/slug";
import type { Program } from "../config/types";
import type { KontenRepo } from "../konten/repo";
import { bacaAcuanAdset } from "../meta/adset";
import { MetaApiError, getJson, graphUrl } from "../meta/graph";
import { bacaTargetAdset, terapkanTarget } from "../meta/target";
import { AnggaranTidakDidukung, bacaMataUang, kampanyeDari, tempatAnggaran, type Level } from "../meta/objek";
import type { TugasRepo } from "../tugas/repo";
import type { Tugas } from "../tugas/types";
import { jenisMeta, jenisRincian, type AdsetBaru, type AksiMeta, type RincianAnggaran, type RincianIklanBaru, type RincianJeda, type RincianTarget } from "./types";

export class AksiDitolak extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AksiDitolak";
  }
}

export type DepsValidasi = { konten: KontenRepo; tugas: TugasRepo; config: ConfigRepo; fetchImpl: typeof fetch };

const HOST_AMALSHOLEH = ["amalsholeh.com", "www.amalsholeh.com"];
const BUKAN_MILIK_ADSET = "Ad set bukan milik kampanye program ini";
const BUKAN_MILIK_TARGET = "Target bukan milik kampanye program ini";
const BUKAN_MILIK_KAMPANYE = "Kampanye bukan milik program ini";
const ACUAN_BEDA = "Ad set acuan harus berada di kampanye yang sama";

/** Kode 100 = objek tidak ada / tidak bisa dibaca / field tidak cocok (mis. ID salah ketik atau level salah). */
async function bacaTarget<T>(baca: () => Promise<T>, pesanBukanMilik: string): Promise<T> {
  try {
    return await baca();
  } catch (e) {
    if (e instanceof MetaApiError && e.code === 100) throw new AksiDitolak(pesanBukanMilik);
    throw e;
  }
}

/** ID kampanye kosong (field hilang di Meta) tidak pernah dianggap milik program. */
const milikProgram = (kampanye: Set<string>, campaignId: string): boolean =>
  campaignId.trim() !== "" && kampanye.has(campaignId.trim());

function hostDiizinkan(program: Program): string[] {
  const hosts = [...HOST_AMALSHOLEH];
  try {
    if (program.urlTujuan) hosts.push(new URL(program.urlTujuan).hostname);
  } catch {
    // url_tujuan rusak: hanya amalsholeh.com yang diizinkan
  }
  return hosts;
}

function periksaUrl(url: string, program: Program): void {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new AksiDitolak("URL tujuan harus di amalsholeh.com atau URL tujuan program");
  }
  if (u.protocol !== "https:" || !hostDiizinkan(program).includes(u.hostname)) {
    throw new AksiDitolak("URL tujuan harus di amalsholeh.com atau URL tujuan program");
  }
}

async function validasiIklanBaru(
  d: DepsValidasi,
  program: Program,
  kampanye: Set<string>,
  r: RincianIklanBaru,
): Promise<RincianIklanBaru> {
  const kt = await d.tugas.get(r.kontenTugasId);
  if (!kt || kt.programId !== program.id || kt.jenis !== "konten gambar") {
    throw new AksiDitolak("Tugas konten tidak ditemukan di program ini");
  }
  if (kt.status !== "disetujui") throw new AksiDitolak("Konten belum disetujui pemilik");
  const konten = await d.konten.list({ tugasId: kt.id });
  if (!konten.some((k) => k.versi === r.versi)) throw new AksiDitolak("Versi konten tidak ditemukan");
  // Hasil yang disetujui pemilik adalah versi terbaru: versi lama sudah dijawab dengan "Minta revisi".
  const terbaru = Math.max(...konten.map((k) => k.versi));
  if (r.versi !== terbaru) {
    throw new AksiDitolak(`Versi konten bukan versi yang disetujui pemilik (versi terbaru: ${terbaru})`);
  }
  if (!program.metaPageId) throw new AksiDitolak("Isi ID Page Facebook program di Pengaturan dulu");

  const urlTujuan = r.urlTujuan || urlTujuanProgram(program);
  periksaUrl(urlTujuan, program);

  if (r.adsetBaru) {
    await validasiAdsetBaru(d, kampanye, r.adsetBaru);
    return { ...r, urlTujuan };
  }
  const adset = await bacaTarget(
    async () =>
      (await getJson(
        graphUrl(r.adsetId, { fields: "campaign_id,is_dynamic_creative,name,effective_status" }),
        d.fetchImpl,
      )) as { campaign_id?: unknown; is_dynamic_creative?: unknown },
    BUKAN_MILIK_ADSET,
  );
  if (!milikProgram(kampanye, String(adset.campaign_id ?? ""))) throw new AksiDitolak(BUKAN_MILIK_ADSET);
  if (adset.is_dynamic_creative === true) {
    throw new AksiDitolak("Ad set memakai dynamic creative; pilih ad set lain");
  }
  return { ...r, urlTujuan };
}

/** Kampanye milik program, ad set acuan di kampanye itu, dan anggaran harian sesuai tempat anggaran kampanye. */
async function validasiAdsetBaru(d: DepsValidasi, kampanye: Set<string>, a: AdsetBaru): Promise<void> {
  if (!milikProgram(kampanye, a.kampanyeId)) throw new AksiDitolak(BUKAN_MILIK_KAMPANYE);
  const acuan = await bacaTarget(() => bacaAcuanAdset(a.acuanAdsetId, d.fetchImpl), ACUAN_BEDA);
  if (acuan.campaignId.trim() !== a.kampanyeId.trim()) throw new AksiDitolak(ACUAN_BEDA);
  if (acuan.kampanye.anggaranKampanye && a.anggaranHarian !== null) {
    throw new AksiDitolak("Kampanye ini memakai anggaran kampanye: kosongkan anggaranHarian ad set baru");
  }
  if (!acuan.kampanye.anggaranKampanye && a.anggaranHarian === null) {
    throw new AksiDitolak("Kampanye ini memakai anggaran per ad set: isi anggaranHarian ad set baru");
  }
}

async function pastikanTargetMilikProgram(
  d: DepsValidasi,
  kampanye: Set<string>,
  level: Level,
  targetId: string,
): Promise<void> {
  const k = await bacaTarget(() => kampanyeDari(level, targetId, d.fetchImpl), BUKAN_MILIK_TARGET);
  if (!milikProgram(kampanye, k.campaignId)) throw new AksiDitolak(BUKAN_MILIK_TARGET);
}

async function validasiAnggaran(
  d: DepsValidasi,
  program: Program,
  kampanye: Set<string>,
  r: RincianAnggaran,
): Promise<RincianAnggaran> {
  await pastikanTargetMilikProgram(d, kampanye, r.level, r.targetId);
  const mataUang = await bacaMataUang(program.metaAdAccountId, d.fetchImpl);
  try {
    await bacaTarget(() => tempatAnggaran(r.level, r.targetId, mataUang, d.fetchImpl), BUKAN_MILIK_TARGET);
  } catch (e) {
    if (e instanceof AnggaranTidakDidukung) throw new AksiDitolak(e.message);
    throw e;
  }
  return r;
}

async function validasiTarget(d: DepsValidasi, kampanye: Set<string>, r: RincianTarget): Promise<RincianTarget> {
  const a = await bacaTarget(() => bacaTargetAdset(r.adsetId, d.fetchImpl), BUKAN_MILIK_ADSET);
  if (!milikProgram(kampanye, a.campaignId)) throw new AksiDitolak(BUKAN_MILIK_ADSET);
  const baru = terapkanTarget(a.targeting, r.target);
  if (Number(baru.age_min ?? 18) > Number(baru.age_max ?? 65)) {
    throw new AksiDitolak("Umur minimal tidak boleh lebih dari umur maksimal ad set");
  }
  return r;
}

/**
 * Periksa aksi terhadap tugas dan program. Hanya membaca Meta (GET).
 * Mengembalikan rincian yang sudah dinormalkan (URL tujuan kosong diisi URL tujuan program).
 * Melempar AksiDitolak bila aksi tidak boleh; galat Meta lain diteruskan apa adanya.
 */
export async function validasiAksi(
  d: DepsValidasi,
  tugas: Tugas,
  program: Program,
  rincian: AksiMeta["rincian"],
): Promise<AksiMeta["rincian"]> {
  if (!jenisMeta(tugas.jenis)) throw new AksiDitolak("Tugas ini bukan tugas Meta");
  if (jenisRincian(rincian) !== tugas.jenis) {
    throw new AksiDitolak(`Jenis aksi harus sama dengan jenis tugas (${tugas.jenis})`);
  }
  if (tugas.programId !== program.id) throw new AksiDitolak("Program aksi tidak sama dengan program tugas");
  const kampanye = new Set(
    (await d.config.listKampanye(program.id)).map((k) => k.metaCampaignId.trim()).filter((id) => id !== ""),
  );

  // Sementara: Task 3 menggantinya dengan validasi kampanye baru.
  if (tugas.jenis === "kampanye baru") throw new AksiDitolak("Belum didukung");
  if (tugas.jenis === "iklan baru") return validasiIklanBaru(d, program, kampanye, rincian as RincianIklanBaru);
  if (tugas.jenis === "ubah anggaran") return validasiAnggaran(d, program, kampanye, rincian as RincianAnggaran);
  if (tugas.jenis === "ubah target") return validasiTarget(d, kampanye, rincian as RincianTarget);
  const j = rincian as RincianJeda;
  await pastikanTargetMilikProgram(d, kampanye, j.level, j.targetId);
  return j;
}
