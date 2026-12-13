import { urlTujuanProgram } from "../config/slug";
import type { Program } from "../config/types";
import { buatTautanBerkas } from "../drive/tautan";
import { susunPaket, type VersiPaket } from "../konten/paket";
import { periksaAksesMeta } from "../meta/akses";
import type { CtaMeta } from "../meta/creative";
import { bacaAcuanAdset } from "../meta/adset";
import { getJson, graphUrl } from "../meta/graph";
import { bacaKampanyeProgram, bacaMataUang, jumlahAnggaranAktif, kampanyeDari, tempatAnggaran, type TempatAnggaran } from "../meta/objek";
import { bacaTargetAdset, ringkasTarget, terapkanTarget, type RingkasTarget } from "../meta/target";
import { pratinjau } from "../meta/tulis";
import { safeMessage } from "../safeMessage";
import type { SheetsGateway } from "../sheets/gateway";
import type { Tugas } from "../tugas/types";
import { kunciAktif } from "./jalankan";
import type { AksiRepo } from "./repo";
import type {
  AdsetBaru,
  AdsetRencana,
  AksiMeta,
  IklanRencana,
  RincianAnggaran,
  RincianIklanBaru,
  RincianJeda,
  RincianKampanyeBaru,
  RincianTarget,
} from "./types";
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
      /** Rencana ad set baru (null bila iklan masuk ad set yang sudah ada). */
      adsetBaru: {
        rincian: AdsetBaru;
        kampanye: string;
        objective: string;
        acuan: string;
        mataUang: string;
        sisaBudgetProgram: number | null;
      } | null;
      page: string;
      instagram: string;
      url: string;
      cta: CtaMeta;
      pratinjau: { feed?: string; story?: string };
      galat: string[];
    }
  | {
      jenis: "kampanye baru";
      aksi: AksiMeta | null;
      acuan: { nama: string; kampanye: string } | null;
      mataUang: string;
      sisaBudgetProgram: number | null;
      /** Anggaran harian semua objek ACTIVE kampanye terdaftar program; null bila tidak terbaca. */
      anggaranAktif: number | null;
      adset: AdsetRencana[];
      iklan: { rencana: IklanRencana; judulTugas: string; pratinjau: { feed?: string; story?: string } }[];
      page: string;
      instagram: string;
      url: string;
      galat: string[];
    }
  | {
      jenis: "jeda iklan";
      aksi: AksiMeta | null;
      /** "Nyalakan kembali" bila rincian memakai `nyalakan`. */
      tindakan: "Jeda" | "Nyalakan kembali";
      target: { nama: string; status: string } | null;
      galat: string[];
    }
  | {
      jenis: "ubah anggaran";
      aksi: AksiMeta | null;
      tempat: TempatAnggaran | null;
      usulan: number;
      mataUang: string;
      sisaBudgetProgram: number | null;
      galat: string[];
    }
  | {
      jenis: "ubah target";
      aksi: AksiMeta | null;
      adset: { nama: string; status: string } | null;
      /** Target sekarang dan sesudah diubah, dibaca dari Meta; null bila tidak terbaca. */
      sekarang: RingkasTarget | null;
      usulan: RingkasTarget | null;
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

/** Sisa budget iklan program (null bila budget atau tanggal mulai belum diisi). */
async function sisaBudget(d: DepsKartu, program: Program, galat: string[]): Promise<number | null> {
  return coba(galat, () => d.sisaBudget(program));
}

/** Nama Page dan akun Instagram program; jatuh ke ID mentah bila Meta tidak terbaca. */
async function bacaIdentitas(d: DepsKartu, program: Program, galat: string[]): Promise<{ page: string; instagram: string }> {
  const akses =
    program.metaPageId || program.metaIgUserId ? await coba(galat, () => periksaAksesMeta(program, d.fetchImpl)) : null;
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
  return { page, instagram };
}

async function kartuIklanBaru(d: DepsKartu, aksi: AksiMeta | null, program: Program): Promise<KartuMetaIsi> {
  const galat: string[] = [];
  const kosong: KartuMetaIsi = {
    jenis: "iklan baru",
    aksi,
    paket: null,
    adset: null,
    adsetBaru: null,
    page: program.metaPageId ? program.metaPageId : BELUM_DIISI,
    instagram: program.metaIgUserId,
    url: urlTujuanProgram(program),
    cta: "DONATE_NOW",
    pratinjau: {},
    galat,
  };
  if (!aksi) return { ...kosong, page: "", instagram: "", url: "" };
  const r = aksi.rincian as RincianIklanBaru;
  // Ad set baru hanya bisa dibaca dari Meta setelah Siapkan di Meta membuatnya.
  const adsetId = r.adsetBaru ? (aksi.meta.adsetBaruId ?? "") : r.adsetId;

  const [paket, adset, identitas, feed, story, adsetBaru] = await Promise.all([
    coba(galat, async () => {
      const baris = await d.konten.list({ tugasId: r.kontenTugasId });
      return susunPaket(baris, buatTautanBerkas).find((v) => v.versi === r.versi) ?? null;
    }),
    adsetId ? coba(galat, () => bacaAdset(d, adsetId)) : Promise.resolve(null),
    bacaIdentitas(d, program, galat),
    aksi.status === "disiapkan" && aksi.meta.creativeId
      ? coba(galat, () => pratinjau(aksi.meta.creativeId as string, "MOBILE_FEED_STANDARD", d.fetchImpl))
      : Promise.resolve(null),
    aksi.status === "disiapkan" && aksi.meta.creativeId && aksi.meta.hashStory
      ? coba(galat, () => pratinjau(aksi.meta.creativeId as string, "INSTAGRAM_STORY", d.fetchImpl))
      : Promise.resolve(null),
    r.adsetBaru ? rencanaAdsetBaru(d, program, r.adsetBaru, galat) : Promise.resolve(null),
  ]);

  return {
    jenis: "iklan baru",
    aksi,
    paket,
    adset,
    adsetBaru,
    ...identitas,
    url: r.urlTujuan || urlTujuanProgram(program),
    cta: r.cta,
    pratinjau: { ...(feed ? { feed } : {}), ...(story ? { story } : {}) },
    galat,
  };
}

async function kartuKampanyeBaru(d: DepsKartu, aksi: AksiMeta | null, program: Program): Promise<KartuMetaIsi> {
  const galat: string[] = [];
  if (!aksi) {
    return {
      jenis: "kampanye baru", aksi, acuan: null, mataUang: "", sisaBudgetProgram: null, anggaranAktif: null,
      adset: [], iklan: [], page: "", instagram: "", url: "", galat,
    };
  }
  const r = aksi.rincian as RincianKampanyeBaru;
  const disiapkan = aksi.status === "disiapkan";
  const [acuan, mataUang, sisa, anggaranAktif, identitas, iklan] = await Promise.all([
    coba(galat, () => bacaAcuanAdset(r.kampanye.acuanAdsetId, d.fetchImpl)),
    coba(galat, () => bacaMataUang(program.metaAdAccountId, d.fetchImpl)),
    sisaBudget(d, program, galat),
    coba(galat, async () => {
      const ids = (await d.config.listKampanye(program.id)).map((k) => k.metaCampaignId).filter(Boolean);
      // Kampanye aksi ini sendiri tidak dihitung: setelah Tayangkan ia ACTIVE, dan `harian` sudah ditambahkan di kartu.
      return jumlahAnggaranAktif(await bacaKampanyeProgram(program.metaAdAccountId, ids, d.fetchImpl), aksi.meta.kampanyeId);
    }),
    bacaIdentitas(d, program, galat),
    Promise.all(
      r.iklan.map(async (rencana) => {
        const tugas = await coba(galat, () => d.tugas.get(rencana.kontenTugasId));
        const materi = disiapkan ? aksi.meta.materi?.[rencana.kontenTugasId] : undefined;
        const [feed, story] = await Promise.all([
          materi?.creativeId
            ? coba(galat, () => pratinjau(materi.creativeId as string, "MOBILE_FEED_STANDARD", d.fetchImpl))
            : Promise.resolve(null),
          materi?.creativeId && materi.hashStory
            ? coba(galat, () => pratinjau(materi.creativeId as string, "INSTAGRAM_STORY", d.fetchImpl))
            : Promise.resolve(null),
        ]);
        return {
          rencana,
          judulTugas: tugas?.judul ?? "",
          pratinjau: { ...(feed ? { feed } : {}), ...(story ? { story } : {}) },
        };
      }),
    ),
  ]);
  return {
    jenis: "kampanye baru",
    aksi,
    acuan: acuan ? { nama: acuan.nama, kampanye: acuan.kampanye.nama } : null,
    mataUang: mataUang ?? "",
    sisaBudgetProgram: sisa,
    anggaranAktif,
    adset: r.adset,
    iklan,
    ...identitas,
    url: r.urlTujuan || urlTujuanProgram(program),
    galat,
  };
}

async function bacaAdset(d: DepsKartu, id: string): Promise<{ nama: string; status: string; kampanye: string }> {
  const a = (await getJson(graphUrl(id, { fields: "name,effective_status,campaign{id,name}" }), d.fetchImpl)) as {
    name?: string;
    effective_status?: string;
    campaign?: { name?: string };
  };
  return { nama: String(a.name ?? ""), status: String(a.effective_status ?? ""), kampanye: String(a.campaign?.name ?? "") };
}

async function rencanaAdsetBaru(
  d: DepsKartu,
  program: Program,
  a: AdsetBaru,
  galat: string[],
): Promise<NonNullable<Extract<KartuMetaIsi, { jenis: "iklan baru" }>["adsetBaru"]>> {
  const [acuan, mataUang, sisa] = await Promise.all([
    coba(galat, () => bacaAcuanAdset(a.acuanAdsetId, d.fetchImpl)),
    a.anggaranHarian === null ? Promise.resolve(null) : coba(galat, () => bacaMataUang(program.metaAdAccountId, d.fetchImpl)),
    sisaBudget(d, program, galat),
  ]);
  return {
    rincian: a,
    kampanye: acuan?.kampanye.nama ?? "",
    objective: acuan?.kampanye.objective ?? "",
    acuan: acuan?.nama ?? "",
    mataUang: mataUang ?? "",
    sisaBudgetProgram: sisa,
  };
}

async function kartuJeda(d: DepsKartu, aksi: AksiMeta | null): Promise<KartuMetaIsi> {
  const galat: string[] = [];
  if (!aksi) return { jenis: "jeda iklan", aksi, tindakan: "Jeda", target: null, galat };
  const r = aksi.rincian as RincianJeda;
  const tindakan = r.nyalakan ? "Nyalakan kembali" : "Jeda";
  const k = await coba(galat, () => kampanyeDari(r.level, r.targetId, d.fetchImpl));
  return { jenis: "jeda iklan", aksi, tindakan, target: k ? { nama: k.nama, status: k.status } : null, galat };
}

async function kartuAnggaran(d: DepsKartu, aksi: AksiMeta | null, program: Program): Promise<KartuMetaIsi> {
  const galat: string[] = [];
  if (!aksi) return { jenis: "ubah anggaran", aksi, tempat: null, usulan: 0, mataUang: "", sisaBudgetProgram: null, galat };
  const r = aksi.rincian as RincianAnggaran;
  const mataUang = await coba(galat, () => bacaMataUang(program.metaAdAccountId, d.fetchImpl));
  const [tempat, sisa] = await Promise.all([
    mataUang === null ? Promise.resolve(null) : coba(galat, () => tempatAnggaran(r.level, r.targetId, mataUang, d.fetchImpl)),
    sisaBudget(d, program, galat),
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

async function kartuTarget(d: DepsKartu, aksi: AksiMeta | null): Promise<KartuMetaIsi> {
  const galat: string[] = [];
  const kosong = { jenis: "ubah target" as const, aksi, adset: null, sekarang: null, usulan: null, galat };
  if (!aksi) return kosong;
  const r = aksi.rincian as RincianTarget;
  const a = await coba(galat, () => bacaTargetAdset(r.adsetId, d.fetchImpl));
  if (!a) return kosong;
  return {
    ...kosong,
    adset: { nama: a.nama, status: a.status },
    sekarang: ringkasTarget(a.targeting),
    usulan: ringkasTarget(terapkanTarget(a.targeting, r.target)),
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
  if (tugas.jenis === "kampanye baru") kartu = await kartuKampanyeBaru(d, aksi, program);
  else if (tugas.jenis === "iklan baru") kartu = await kartuIklanBaru(d, aksi, program);
  else if (tugas.jenis === "jeda iklan") kartu = await kartuJeda(d, aksi);
  else if (tugas.jenis === "ubah target") kartu = await kartuTarget(d, aksi);
  else kartu = await kartuAnggaran(d, aksi, program);
  const kunciBasi = !!aksi && aksi.status === "diproses" && !kunciAktif(aksi, (d.now ?? (() => new Date()))());
  return { ...kartu, galat: galat.length ? [...galat, ...kartu.galat] : kartu.galat, kunciBasi };
}
