import { urlTujuanProgram } from "../config/slug";
import type { Program } from "../config/types";
import { buatTautanBerkas } from "../drive/tautan";
import { susunPaket, type VersiPaket } from "../konten/paket";
import { periksaAksesMeta } from "../meta/akses";
import type { CtaMeta } from "../meta/creative";
import { getJson, graphUrl } from "../meta/graph";
import { bacaMataUang, kampanyeDari, tempatAnggaran, type TempatAnggaran } from "../meta/objek";
import { pratinjau } from "../meta/tulis";
import { bacaBiayaSejak, hitungBudget } from "../program/budget";
import { safeMessage } from "../safeMessage";
import type { SheetsGateway } from "../sheets/gateway";
import type { Tugas } from "../tugas/types";
import { kunciAktif } from "./jalankan";
import type { AksiRepo } from "./repo";
import type { AksiMeta, RincianAnggaran, RincianIklanBaru, RincianJeda } from "./types";
import type { DepsValidasi } from "./validasi";

export type KartuMetaData = KartuMetaIsi & {
  /** Aksi `diproses` yang kuncinya sudah basi (lebih dari 120 detik): kartu memperlakukannya seperti `gagal`. */
  kunciBasi: boolean;
};

type KartuMetaIsi =
  | {
      jenis: "iklan baru";
      aksi: AksiMeta | null;
      paket: VersiPaket | null;
      adset: { nama: string; status: string; kampanye: string } | null;
      page: string;
      instagram: string;
      url: string;
      cta: CtaMeta;
      pratinjau: { feed?: string; story?: string };
      galat: string[];
    }
  | { jenis: "jeda iklan"; aksi: AksiMeta | null; target: { nama: string; status: string } | null; galat: string[] }
  | {
      jenis: "ubah anggaran";
      aksi: AksiMeta | null;
      tempat: TempatAnggaran | null;
      usulan: number;
      mataUang: string;
      sisaBudgetProgram: number | null;
      galat: string[];
    };

/** `sheets` dipakai untuk membaca biaya iklan (sisa budget program). */
export type DepsKartu = DepsValidasi & { aksi: AksiRepo; sheets: SheetsGateway; now?: () => Date };

export const BELUM_DIISI = "Belum diisi di Pengaturan";

/** Jalankan satu bacaan; galatnya dicatat ke `galat`, hasilnya null. */
async function coba<T>(galat: string[], baca: () => Promise<T>): Promise<T | null> {
  try {
    return await baca();
  } catch (e) {
    galat.push(safeMessage(e));
    return null;
  }
}

async function kartuIklanBaru(d: DepsKartu, aksi: AksiMeta | null, program: Program): Promise<KartuMetaIsi> {
  const galat: string[] = [];
  const kosong: KartuMetaIsi = {
    jenis: "iklan baru",
    aksi,
    paket: null,
    adset: null,
    page: program.metaPageId ? program.metaPageId : BELUM_DIISI,
    instagram: program.metaIgUserId,
    url: urlTujuanProgram(program),
    cta: "DONATE_NOW",
    pratinjau: {},
    galat,
  };
  if (!aksi) return { ...kosong, page: "", instagram: "", url: "" };
  const r = aksi.rincian as RincianIklanBaru;

  const [paket, adset, akses, feed, story] = await Promise.all([
    coba(galat, async () => {
      const baris = await d.konten.list({ tugasId: r.kontenTugasId });
      return susunPaket(baris, buatTautanBerkas).find((v) => v.versi === r.versi) ?? null;
    }),
    coba(galat, async () => {
      const a = (await getJson(
        graphUrl(r.adsetId, { fields: "name,effective_status,campaign{id,name}" }),
        d.fetchImpl,
      )) as { name?: string; effective_status?: string; campaign?: { name?: string } };
      return { nama: String(a.name ?? ""), status: String(a.effective_status ?? ""), kampanye: String(a.campaign?.name ?? "") };
    }),
    program.metaPageId || program.metaIgUserId ? coba(galat, () => periksaAksesMeta(program, d.fetchImpl)) : Promise.resolve(null),
    aksi.status === "disiapkan" && aksi.meta.creativeId
      ? coba(galat, () => pratinjau(aksi.meta.creativeId as string, "MOBILE_FEED_STANDARD", d.fetchImpl))
      : Promise.resolve(null),
    aksi.status === "disiapkan" && aksi.meta.creativeId && aksi.meta.hashStory
      ? coba(galat, () => pratinjau(aksi.meta.creativeId as string, "INSTAGRAM_STORY", d.fetchImpl))
      : Promise.resolve(null),
  ]);

  const page = !program.metaPageId
    ? BELUM_DIISI
    : akses && akses.page && "nama" in akses.page
      ? akses.page.nama
      : program.metaPageId;
  const instagram = !program.metaIgUserId
    ? "Tidak dipakai"
    : akses && akses.instagram && "username" in akses.instagram
      ? `@${akses.instagram.username}`
      : program.metaIgUserId;

  return {
    jenis: "iklan baru",
    aksi,
    paket,
    adset,
    page,
    instagram,
    url: r.urlTujuan || urlTujuanProgram(program),
    cta: r.cta,
    pratinjau: { ...(feed ? { feed } : {}), ...(story ? { story } : {}) },
    galat,
  };
}

async function kartuJeda(d: DepsKartu, aksi: AksiMeta | null): Promise<KartuMetaIsi> {
  const galat: string[] = [];
  if (!aksi) return { jenis: "jeda iklan", aksi, target: null, galat };
  const r = aksi.rincian as RincianJeda;
  const k = await coba(galat, () => kampanyeDari(r.level, r.targetId, d.fetchImpl));
  return { jenis: "jeda iklan", aksi, target: k ? { nama: k.nama, status: k.status } : null, galat };
}

async function kartuAnggaran(d: DepsKartu, aksi: AksiMeta | null, program: Program): Promise<KartuMetaIsi> {
  const galat: string[] = [];
  if (!aksi) return { jenis: "ubah anggaran", aksi, tempat: null, usulan: 0, mataUang: "", sisaBudgetProgram: null, galat };
  const r = aksi.rincian as RincianAnggaran;
  const mulai = program.tanggalMulaiIklan;
  const mataUang = await coba(galat, () => bacaMataUang(program.metaAdAccountId, d.fetchImpl));
  const [tempat, sisa] = await Promise.all([
    mataUang === null ? Promise.resolve(null) : coba(galat, () => tempatAnggaran(r.level, r.targetId, mataUang, d.fetchImpl)),
    program.budgetIklan !== null && mulai !== ""
      ? coba(galat, async () => {
          const hari = await bacaBiayaSejak(d.sheets, program.spreadsheetId, mulai);
          return hitungBudget(program.budgetIklan, mulai, hari)?.sisa ?? null;
        })
      : Promise.resolve(null),
  ]);
  return {
    jenis: "ubah anggaran",
    aksi,
    tempat,
    usulan: r.anggaranHarianBaru,
    mataUang: mataUang ?? "",
    sisaBudgetProgram: sisa,
    galat,
  };
}

/**
 * Data kartu persetujuan Meta untuk satu tugas. Fail-soft: galat membaca Meta atau Sheets
 * masuk ke `galat`, tidak pernah dilempar. Tanpa aksi, Meta tidak dipanggil.
 */
export async function susunKartuMeta(d: DepsKartu, tugas: Tugas, program: Program): Promise<KartuMetaData> {
  const galat: string[] = [];
  const aksi = await coba(galat, () => d.aksi.getByTugas(tugas.id));
  let kartu: KartuMetaIsi;
  if (tugas.jenis === "iklan baru") kartu = await kartuIklanBaru(d, aksi, program);
  else if (tugas.jenis === "jeda iklan") kartu = await kartuJeda(d, aksi);
  else kartu = await kartuAnggaran(d, aksi, program);
  const kunciBasi = !!aksi && aksi.status === "diproses" && !kunciAktif(aksi, (d.now ?? (() => new Date()))());
  return { ...kartu, galat: galat.length ? [...galat, ...kartu.galat] : kartu.galat, kunciBasi };
}
