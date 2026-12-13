import type { Konten } from "../konten/types";
import { bacaAcuanAdset, buatAdsetPaused, susunFormAdsetDi, type AcuanAdset } from "../meta/adset";
import { susunCreative, type CtaMeta } from "../meta/creative";
import { buatKampanyePaused, susunFormKampanye } from "../meta/kampanye";
import { bacaMataUang } from "../meta/objek";
import { buatCreative, buatIklanPaused, ubahStatus, unggahGambar } from "../meta/tulis";
import { keSatuanMeta } from "../meta/uang";
import { berurutan } from "../perubahan/kunci";
import { AlurTidakBoleh } from "../tugas/alur";
import {
  bolehMulai,
  catatGagal,
  ctaDitolak,
  depsValidasi,
  eksekusi,
  galatLangkah,
  kunci,
  LABEL_CTA,
  pilihGambar,
  setujuiTugas,
  type DepsJalankan,
  type DepsMeta,
  type Konteks,
} from "./eksekusi";
import type { AksiRepo } from "./repo";
import type { AksiMeta, IklanRencana, MetaIds, RincianKampanyeBaru } from "./types";
import { validasiAksi } from "./validasi";

/** Kunci iklan di `meta.iklanIds`: satu iklan per (ad set, konten). */
const kunciIklan = (indeksAdset: number, kontenTugasId: string) => `${indeksAdset}:${kontenTugasId}`;

/** Salinan `meta` yang bisa diubah tanpa menyentuh objek aksi asal. */
function salinMeta(m: MetaIds): MetaIds {
  return {
    ...m,
    adsetIds: m.adsetIds ? [...m.adsetIds] : undefined,
    materi: m.materi ? Object.fromEntries(Object.entries(m.materi).map(([id, x]) => [id, { ...x }])) : undefined,
    iklanIds: m.iklanIds ? { ...m.iklanIds } : undefined,
  };
}

/**
 * Kampanye PAUSED → ad set PAUSED → gambar dan creative per konten → iklan PAUSED per (ad set, konten), lalu
 * kampanye dicatat di tab Kampanye program. Setiap ID disimpan begitu terbentuk, jadi klik ulang setelah gagal
 * melanjutkan tanpa objek ganda. Hasil: aksi `disiapkan` (tugas tetap menunggu persetujuan) atau `gagal`.
 */
export async function siapkanKampanye(d: DepsJalankan, k: Konteks): Promise<AksiMeta> {
  if (k.aksi.status === "disiapkan") throw new AlurTidakBoleh("Kampanye sudah disiapkan di Meta");
  if (!bolehMulai(k.aksi)) throw new AlurTidakBoleh("Aksi ini sudah tidak bisa disiapkan");

  let a = await kunci(d, k.aksi);
  const simpan = async (patch: Parameters<AksiRepo["ubah"]>[1]) => {
    a = (await d.repos.aksi.ubah(a.id, patch)) ?? { ...a, ...patch };
  };
  const meta = salinMeta(a.meta);
  const simpanMeta = () => simpan({ meta: salinMeta(meta) });
  let langkah = "";
  try {
    const r = (await validasiAksi(depsValidasi(d), k.tugas, k.program, a.rincian)) as RincianKampanyeBaru;
    const akun = k.program.metaAdAccountId;

    // Gambar tiap konten diperiksa sebelum objek pertama dibuat: konten tanpa gambar tidak meninggalkan kampanye setengah jadi.
    const gambarKonten = new Map<string, { feed?: Konten; story?: Konten }>();
    for (const i of r.iklan) {
      const baris = (await d.repos.konten.list({ tugasId: i.kontenTugasId })).filter((b) => b.versi === i.versi);
      const g = pilihGambar(baris);
      if (!g.feed && !g.story) {
        throw new Error(
          `Konten iklan ${i.namaIklan} tidak punya gambar feed (1080x1350 atau 1080x1080) atau story (1080x1920)`,
        );
      }
      gambarKonten.set(i.kontenTugasId, g);
    }

    if (!meta.kampanyeId) {
      langkah = "Buat kampanye";
      const anggaranHarianMeta = keSatuanMeta(r.kampanye.anggaranHarian, await bacaMataUang(akun, d.fetchImpl));
      meta.kampanyeId = await buatKampanyePaused(
        akun,
        susunFormKampanye({ nama: r.kampanye.nama, anggaranHarianMeta }),
        d.fetchImpl,
      );
      await simpanMeta();
    }
    const kampanyeId = meta.kampanyeId;

    let acuan: AcuanAdset | undefined;
    const adsetIds = meta.adsetIds ?? [];
    for (const [n, s] of r.adset.entries()) {
      if (adsetIds[n]) continue;
      langkah = `Buat ad set ${s.nama}`;
      acuan ??= await bacaAcuanAdset(r.kampanye.acuanAdsetId, d.fetchImpl);
      adsetIds[n] = await buatAdsetPaused(akun, susunFormAdsetDi(acuan, s, kampanyeId), d.fetchImpl);
      meta.adsetIds = adsetIds;
      await simpanMeta();
    }

    const materi = (meta.materi ??= {});
    const unggah = async (b: Konten) => unggahGambar(akun, (await d.drive.unduh(b.driveFileId)).data, d.fetchImpl);
    const buatCr = async (i: IklanRencana, cta: CtaMeta) => {
      const { feed, story } = gambarKonten.get(i.kontenTugasId) ?? {};
      const m = materi[i.kontenTugasId];
      const teks = (feed ?? story) as Konten;
      const spec = susunCreative({
        nama: `Difund ${k.tugas.id} ${i.kontenTugasId} v${i.versi}`,
        pageId: k.program.metaPageId,
        igUserId: k.program.metaIgUserId,
        hashFeed: feed ? (m.hashFeed ?? null) : null,
        hashStory: story ? (m.hashStory ?? null) : null,
        teks: { utama: teks.teksUtama, judul: teks.judul, deskripsi: teks.deskripsi },
        url: r.urlTujuan,
        cta,
      });
      m.creativeId = await buatCreative(akun, spec, d.fetchImpl);
      m.cta = cta;
      await simpanMeta();
    };
    for (const i of r.iklan) {
      const { feed, story } = gambarKonten.get(i.kontenTugasId) ?? {};
      const m = (materi[i.kontenTugasId] ??= {});
      if (feed && !m.hashFeed) {
        langkah = `Unggah gambar feed ${i.namaIklan}`;
        m.hashFeed = await unggah(feed);
        await simpanMeta();
      }
      if (story && !m.hashStory) {
        langkah = `Unggah gambar story ${i.namaIklan}`;
        m.hashStory = await unggah(story);
        await simpanMeta();
      }
      if (!m.creativeId) {
        langkah = `Buat creative ${i.namaIklan} (Page/Instagram)`;
        await buatCr(i, i.cta);
      }
    }

    const iklanIds = (meta.iklanIds ??= {});
    for (const [n, s] of r.adset.entries()) {
      for (const i of r.iklan) {
        const kunciId = kunciIklan(n, i.kontenTugasId);
        if (iklanIds[kunciId]) continue;
        const nama = (r.adset.length > 1 ? `${i.namaIklan} · ${s.nama}` : i.namaIklan).slice(0, 200);
        const buat = () =>
          buatIklanPaused(
            akun,
            { nama, adsetId: adsetIds[n], creativeId: materi[i.kontenTugasId].creativeId as string },
            d.fetchImpl,
          );
        langkah = `Buat iklan ${nama}`;
        try {
          iklanIds[kunciId] = await buat();
        } catch (e) {
          // Sama dengan iklan baru: Meta bisa menolak tombol rencana untuk creative feed + story terpisah di
          // kampanye Sales. Creative konten itu dibuat ulang dengan LEARN_MORE, lalu iklan dicoba sekali lagi.
          if (!(ctaDitolak(e) && (materi[i.kontenTugasId].cta ?? i.cta) !== "LEARN_MORE")) throw e;
          langkah = `Buat ulang creative ${i.namaIklan} dengan tombol Pelajari Selengkapnya`;
          await buatCr(i, "LEARN_MORE");
          langkah = `Buat iklan ${nama}`;
          iklanIds[kunciId] = await buat();
        }
        await simpanMeta();
      }
    }

    langkah = "Catat kampanye di tab Kampanye";
    await d.repos.config.tambahKampanye(k.program.id, { metaCampaignId: kampanyeId, nama: r.kampanye.nama });

    const diganti = r.iklan.filter((i) => materi[i.kontenTugasId].cta && materi[i.kontenTugasId].cta !== i.cta);
    const catatan = diganti.length
      ? `Tombol iklan ${diganti.map((i) => `${i.namaIklan} (${LABEL_CTA[i.cta]})`).join(", ")} memakai ${LABEL_CTA.LEARN_MORE}: Meta tidak menerima tombol itu untuk kampanye ini bila gambar feed dan story dipisah.`
      : "";
    await simpan({ status: "disiapkan", pesan: catatan });
    return a;
  } catch (e) {
    return catatGagal(d, k, a, galatLangkah(e, langkah), meta);
  }
}

/** Semua ID objek kampanye sudah terbentuk: kampanye, tiap ad set, dan tiap iklan (ad set × konten). */
function semuaSiap(r: RincianKampanyeBaru, m: MetaIds): boolean {
  if (!m.kampanyeId) return false;
  return r.adset.every(
    (_, n) => !!m.adsetIds?.[n] && r.iklan.every((i) => !!m.iklanIds?.[kunciIklan(n, i.kontenTugasId)]),
  );
}

/**
 * Semua iklan → ACTIVE, lalu ad set, dan kampanye terakhir: belanja baru mulai setelah semuanya siap.
 * Boleh dari `disiapkan`, atau dari `gagal`/kunci basi bila semua objek sudah ada. Hasil: aksi `selesai` + tugas
 * `disetujui`, atau aksi `gagal`.
 */
export async function tayangkanKampanye(d: DepsMeta, k: Konteks): Promise<AksiMeta> {
  if (k.aksi.status === "selesai") return setujuiTugas(d, k.tugas, k.aksi);
  const r = k.aksi.rincian as RincianKampanyeBaru;
  const m = k.aksi.meta;
  const siap = (k.aksi.status === "disiapkan" || bolehMulai(k.aksi)) && semuaSiap(r, m);
  if (!siap || !m.kampanyeId) throw new AlurTidakBoleh("Siapkan kampanye di Meta dulu");
  const kampanyeId = m.kampanyeId;
  const adsetIds = r.adset.map((_, n) => m.adsetIds?.[n] as string);
  const iklanIds = r.adset.flatMap((_, n) => r.iklan.map((i) => m.iklanIds?.[kunciIklan(n, i.kontenTugasId)] as string));
  // Urutan kunci: kunci aksi (`eksekusi` menandai `diproses`, tanpa menunggu) lalu kunci per program (menunggu).
  // Perubahan langsung dan Batalkan hanya memegang kunci per program dan tidak pernah menyentuh kunci aksi, jadi
  // tidak ada saling tunggu. Di dalam kunci program, plafon dan tulisan ACTIVE tidak bersilangan dengan kenaikan
  // anggaran langsung oleh agen.
  return eksekusi(d, k, () =>
    berurutan(k.program.id, async () => {
      // Kampanye ini sendiri tidak dihitung: pada Tayangkan ulang ia bisa sudah ACTIVE dan tercatat di tab Kampanye.
      await validasiAksi(depsValidasi(d), k.tugas, k.program, k.aksi.rincian, { kecualiKampanye: kampanyeId });
      // Siapkan yang gagal tepat saat mencatat kampanye meninggalkan semua ID lengkap; pastikan tercatat (idempoten).
      await d.repos.config.tambahKampanye(k.program.id, { metaCampaignId: kampanyeId, nama: r.kampanye.nama });
      for (const id of iklanIds) await ubahStatus(id, "ACTIVE", d.fetchImpl);
      for (const id of adsetIds) await ubahStatus(id, "ACTIVE", d.fetchImpl);
      await ubahStatus(kampanyeId, "ACTIVE", d.fetchImpl);
      return `Kampanye ditayangkan: ${adsetIds.length} ad set, ${iklanIds.length} iklan (kampanye ID ${kampanyeId})`;
    }),
  );
}
