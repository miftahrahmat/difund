import type { AksiRepo } from "../aksi/repo";
import type { AksiMeta, RincianAnggaran, RincianIklanBaru, RincianJeda, RincianTarget } from "../aksi/types";
import type { ConfigRepo } from "../config/repo";
import type { Program } from "../config/types";
import { addDays, yesterdayJakarta, type ISODate } from "../dates";
import { rupiah } from "../format";
import { bacaMataUang } from "../meta/objek";
import { fetchAngkaIklan, fetchStrukturIklan, type AngkaIklan, type StrukturKampanye } from "../meta/pantau";
import { dariSatuanMeta } from "../meta/uang";
import type { PerubahanRepo } from "../perubahan/repo";
import { waktuTerakhir, type PerubahanAgen } from "../perubahan/types";
import type { DayData } from "../report/readMonth";

export type Metrik = { belanja: number; hasil: number; cpr: number | null; ctr: number | null; frekuensi: number | null; kualitas: string };
export type Angka = { h3: Metrik; h7: Metrik; h7Sebelum: Metrik; sejakDibuat: Metrik };
export type Perubahan = { waktu: string; ringkas: string } | null;
export type DataPantau = {
  program: { id: string; nama: string; agenUbahLangsung: boolean; sisaBudget: number | null; targetCpr: number | null; terakhirDipantau: string | null };
  /**
   * Hasil dan belanja Meta dari semua kampanye program (termasuk yang dijeda), sebanding dengan `transaksi`
   * Metabase dari semua jalur. `belanjaMeta3` dalam rupiah, dari baris yang sama dengan `hasilMeta3`.
   */
  pelacakan: { hasilMeta3: number; hasilMeta7: number; belanjaMeta3: number; transaksi3: number; transaksi7: number };
  kampanye: { id: string; nama: string; status: string; dibuat: string; anggaranHarian: number | null; angka: Angka; perubahanTerakhir: Perubahan;
    adset: { id: string; nama: string; status: string; dibuat: string; anggaranHarian: number | null; angka: Angka; perubahanTerakhir: Perubahan;
      iklan: { id: string; nama: string; status: string; dibuat: string; kontenTugasId: string; angka: Angka; perubahanTerakhir: Perubahan }[] }[] }[];
};

export type DepsPantau = {
  config: Pick<ConfigRepo, "listKampanye" | "recentLogs">;
  perubahan: Pick<PerubahanRepo, "list">;
  aksi: Pick<AksiRepo, "list">;
  /** Sisa budget iklan program; null bila budget atau tanggal mulai belum diisi. */
  sisaBudget: (p: Program) => Promise<number | null>;
  /** Angka harian tab bulan program sejak `mulai` (kolom transaksi dari Metabase). */
  hariSejak: (p: Program, mulai: ISODate) => Promise<DayData[]>;
  fetchImpl: typeof fetch;
  now: () => Date;
};

type Jumlah = { belanja: number; hasil: number; impressions: number; linkClicks: number };
type Jendela = "h3" | "h7" | "h7Sebelum" | "sejakDibuat";
const JENDELA: Jendela[] = ["h3", "h7", "h7Sebelum", "sejakDibuat"];

/**
 * "Sejak dibuat" = 1096 hari sampai kemarin (±36 bulan; Meta menolak insights lebih dari 37 bulan ke belakang).
 * Bukan date_preset=maximum, karena preset itu ikut menghitung hari ini.
 */
const HARI_SEJAK_DIBUAT = 1096;

const bulat = (n: number, digit: number): number => Math.round(n * 10 ** digit) / 10 ** digit;

function metrik(j: Jumlah | undefined, frekuensi: number | null = null, kualitas = ""): Metrik {
  const x = j ?? { belanja: 0, hasil: 0, impressions: 0, linkClicks: 0 };
  return {
    belanja: bulat(x.belanja, 2),
    hasil: x.hasil,
    cpr: x.hasil > 0 ? bulat(x.belanja / x.hasil, 2) : null,
    ctr: x.impressions > 0 ? bulat(x.linkClicks / x.impressions, 7) : null,
    frekuensi,
    kualitas,
  };
}

/** Angka satu jendela per iklan, per ad set, dan per kampanye (dijumlahkan dari baris iklan). */
type Kelompok = { iklan: Map<string, AngkaIklan>; adset: Map<string, Jumlah>; kampanye: Map<string, Jumlah> };

function tambah(m: Map<string, Jumlah>, id: string, r: AngkaIklan): void {
  const j = m.get(id) ?? { belanja: 0, hasil: 0, impressions: 0, linkClicks: 0 };
  j.belanja += r.belanja;
  j.hasil += r.hasil;
  j.impressions += r.impressions;
  j.linkClicks += r.linkClicks;
  m.set(id, j);
}

function kelompokkan(rows: AngkaIklan[]): Kelompok {
  const k: Kelompok = { iklan: new Map(), adset: new Map(), kampanye: new Map() };
  for (const r of rows) {
    k.iklan.set(r.adId, r);
    tambah(k.adset, r.adsetId, r);
    tambah(k.kampanye, r.campaignId, r);
  }
  return k;
}

const total = (rows: AngkaIklan[], f: (r: AngkaIklan) => number): number => rows.reduce((a, r) => a + f(r), 0);

/** ID iklan → ID tugas konten, dari aksi iklan baru (`meta.adId`) dan kampanye baru (`meta.iklanIds`). */
function petaKonten(aksi: AksiMeta[]): Map<string, string> {
  const peta = new Map<string, string>();
  for (const a of aksi) {
    if (a.jenis === "iklan baru" && a.meta.adId) peta.set(a.meta.adId, (a.rincian as RincianIklanBaru).kontenTugasId ?? "");
    if (a.jenis === "kampanye baru") {
      // Kunci iklanIds: `${indeksAdset}:${kontenTugasId}`.
      for (const [kunci, adId] of Object.entries(a.meta.iklanIds ?? {})) {
        if (adId) peta.set(adId, kunci.slice(kunci.indexOf(":") + 1));
      }
    }
  }
  return peta;
}

function ringkasPerubahan(p: PerubahanAgen): string {
  const isi =
    p.jenis === "jeda" ? "jeda iklan" : `anggaran harian ${rupiah(Number(p.sebelum))} → ${rupiah(Number(p.sesudah))}`;
  const tanda = p.status === "dibatalkan" ? " (dibatalkan)" : p.status === "belum pasti" ? " (belum pasti)" : "";
  return `Agen: ${isi}${tanda}`;
}

/** Objek Meta yang disentuh aksi selesai. Ubah anggaran pada ad set di kampanye beranggaran kampanye juga dicatat di kampanyenya. */
function objekAksi(a: AksiMeta, kampanyeAdset: Map<string, StrukturKampanye>): string[] {
  switch (a.jenis) {
    case "iklan baru":
      return [a.meta.adId, a.meta.adsetBaruId].filter((id): id is string => !!id);
    case "kampanye baru":
      return [a.meta.kampanyeId, ...(a.meta.adsetIds ?? []), ...Object.values(a.meta.iklanIds ?? {})].filter(
        (id): id is string => !!id,
      );
    case "jeda iklan":
      return [(a.rincian as RincianJeda).targetId];
    case "ubah target":
      return [(a.rincian as RincianTarget).adsetId];
    case "ubah anggaran": {
      const r = a.rincian as RincianAnggaran;
      const k = r.level === "adset" ? kampanyeAdset.get(r.targetId) : undefined;
      const adset = k?.adset.find((s) => s.id === r.targetId);
      const cbo = k && k.anggaranHarianMeta !== null && adset?.anggaranHarianMeta === null;
      return cbo ? [r.targetId, k.id] : [r.targetId];
    }
  }
}

/**
 * Perubahan terakhir oleh Difund per ID objek: PerubahanAgen selain `gagal` (yang dibatalkan tetap perubahan, pada
 * waktu pembatalannya, sama dengan aturan 72 jam) dan AksiMeta `selesai`.
 */
function petaPerubahan(
  perubahan: PerubahanAgen[],
  aksi: AksiMeta[],
  kampanyeAdset: Map<string, StrukturKampanye>,
): Map<string, NonNullable<Perubahan>> {
  const peta = new Map<string, NonNullable<Perubahan>>();
  const catat = (id: string, p: NonNullable<Perubahan>) => {
    const lama = peta.get(id);
    if (id && (!lama || Date.parse(p.waktu) > Date.parse(lama.waktu))) peta.set(id, p);
  };
  for (const p of perubahan) {
    if (p.status !== "gagal") catat(p.targetId, { waktu: waktuTerakhir(p), ringkas: ringkasPerubahan(p) });
  }
  for (const a of aksi) {
    if (a.status !== "selesai") continue;
    const ringkas = `Tugas ${a.jenis}${a.pesan ? `: ${a.pesan}` : ""}`;
    for (const id of objekAksi(a, kampanyeAdset)) catat(id, { waktu: a.diubah, ringkas });
  }
  return peta;
}

/**
 * Data pemantauan satu program. Panggilan Graph: mata uang, struktur (`?ids=`), dan insights level ad untuk seluruh
 * kampanye program sekali per jendela (3 hari, 7 hari, 7 hari sebelumnya, sejak dibuat, 30 hari). Semua jendela
 * berakhir kemarin (WIB). Galat Meta dilempar sebagai MetaApiError.
 */
export async function susunPantau(d: DepsPantau, program: Program): Promise<DataPantau> {
  const kemarin = yesterdayJakarta(d.now());
  const rentang = (mundur: number, sampai = kemarin) => ({ since: addDays(sampai, -(mundur - 1)), until: sampai });
  const periode = {
    h3: rentang(3),
    h7: rentang(7),
    h7Sebelum: rentang(7, addDays(kemarin, -7)),
    sejakDibuat: rentang(HARI_SEJAK_DIBUAT),
  };
  const h30 = rentang(30);

  const campaignIds = [
    ...new Set((await d.config.listKampanye(program.id)).map((k) => k.metaCampaignId.trim()).filter((id) => id !== "")),
  ];
  const angka = (p: { since: ISODate; until: ISODate }) =>
    fetchAngkaIklan(
      { adAccountId: program.metaAdAccountId, campaignIds, resultActionType: program.metaResultActionType, periode: p },
      d.fetchImpl,
    );
  const adaKampanye = campaignIds.length > 0;

  const [mataUang, struktur, r3, r7, r7Sebelum, rMaks, r30, perubahan, aksi, logs, sisaBudget, hari] = await Promise.all([
    adaKampanye ? bacaMataUang(program.metaAdAccountId, d.fetchImpl) : Promise.resolve(""),
    fetchStrukturIklan(campaignIds, d.fetchImpl),
    angka(periode.h3),
    angka(periode.h7),
    angka(periode.h7Sebelum),
    angka(periode.sejakDibuat),
    angka(h30),
    d.perubahan.list({ programId: program.id }),
    d.aksi.list({ programId: program.id }),
    d.config.recentLogs(Infinity),
    d.sisaBudget(program),
    d.hariSejak(program, periode.h7.since),
  ]);

  const per: Record<Jendela, Kelompok> = {
    h3: kelompokkan(r3),
    h7: kelompokkan(r7),
    h7Sebelum: kelompokkan(r7Sebelum),
    sejakDibuat: kelompokkan(rMaks),
  };
  const angkaDari = (pilih: (k: Kelompok) => Jumlah | undefined): Angka =>
    Object.fromEntries(JENDELA.map((j) => [j, metrik(pilih(per[j]))])) as Angka;
  const angkaIklan = (adId: string): Angka =>
    Object.fromEntries(
      JENDELA.map((j) => {
        const r = per[j].iklan.get(adId);
        return [j, metrik(r, r ? r.frekuensi : null, r?.kualitas ?? "")];
      }),
    ) as Angka;

  const kampanyeAdset = new Map<string, StrukturKampanye>();
  for (const k of struktur) for (const s of k.adset) kampanyeAdset.set(s.id, k);
  const konten = petaKonten(aksi);
  const terakhir = petaPerubahan(perubahan, aksi, kampanyeAdset);
  const ubah = (id: string): Perubahan => terakhir.get(id) ?? null;
  const anggaran = (v: number | null) => (v === null ? null : dariSatuanMeta(v, mataUang));

  const belanja30 = total(r30, (r) => r.belanja);
  const hasil30 = total(r30, (r) => r.hasil);
  const transaksi = (since: ISODate) =>
    hari.filter((h) => h.date >= since && h.date <= kemarin).reduce((a, h) => a + h.transaksi, 0);

  return {
    program: {
      id: program.id,
      nama: program.nama,
      agenUbahLangsung: program.agenUbahLangsung,
      sisaBudget,
      targetCpr: hasil30 > 0 ? bulat(belanja30 / hasil30, 2) : null,
      terakhirDipantau: logs.find((l) => l.jenis === "pantau" && l.programId === program.id)?.waktu ?? null,
    },
    pelacakan: {
      hasilMeta3: total(r3, (r) => r.hasil),
      hasilMeta7: total(r7, (r) => r.hasil),
      belanjaMeta3: bulat(total(r3, (r) => r.belanja), 2),
      transaksi3: transaksi(periode.h3.since),
      transaksi7: transaksi(periode.h7.since),
    },
    kampanye: struktur
      .filter((k) => k.status === "ACTIVE")
      .map((k) => ({
        id: k.id,
        nama: k.nama,
        status: k.status,
        dibuat: k.dibuat,
        anggaranHarian: anggaran(k.anggaranHarianMeta),
        angka: angkaDari((g) => g.kampanye.get(k.id)),
        perubahanTerakhir: ubah(k.id),
        adset: k.adset.map((s) => ({
          id: s.id,
          nama: s.nama,
          status: s.status,
          dibuat: s.dibuat,
          anggaranHarian: anggaran(s.anggaranHarianMeta),
          angka: angkaDari((g) => g.adset.get(s.id)),
          perubahanTerakhir: ubah(s.id),
          iklan: s.iklan.map((i) => ({
            id: i.id,
            nama: i.nama,
            status: i.status,
            dibuat: i.dibuat,
            kontenTugasId: konten.get(i.id) ?? "",
            angka: angkaIklan(i.id),
            perubahanTerakhir: ubah(i.id),
          })),
        })),
      })),
  };
}
