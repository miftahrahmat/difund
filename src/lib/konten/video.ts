import { z } from "zod";
import type { DriveGateway } from "../drive/gateway";
import { jenisGambar, ukuranGambar } from "../drive/gambar";
import { folderDifund } from "../drive/folder";
import { GoogleNotConnectedError } from "../google/client";
import { safeMessage } from "../safeMessage";
import { AlurTidakBoleh, pastikanCopyDisetujui, pastikanStoryboardDisetujui, type Repos } from "../tugas/alur";
import { bolehAgenUbahHasil } from "../tugas/status";
import { adalahWav, bacaMp4 } from "./media";
import { TREK_MUSIK } from "./musik";
import { idKonten } from "./repo";
import { PESAN_PRIBADI, skemaFotoDipakai, skemaTeks, teksMemuatDataPribadi, wajib } from "./schema";
import type { Konten } from "./types";
import { KontenDitolak } from "./unduh";

const KB = 1024;
const MB = 1024 * KB;
export const MAKS_VIDEO = 50 * MB;
export const MAKS_SAMPUL = 2 * MB;
export const MAKS_NARASI = 10 * MB;
export const MAKS_KATA = 200 * KB;
/** Batas tiap berkas unggahan video; rute memakainya saat body mengalir, periksaBerkas memakainya lagi. */
export const BATAS_BERKAS_VIDEO = {
  video: { maks: MAKS_VIDEO, pesan: "Video lebih dari 50 MB" },
  sampul: { maks: MAKS_SAMPUL, pesan: "Sampul lebih dari 2 MB" },
  narasi: { maks: MAKS_NARASI, pesan: "Narasi lebih dari 10 MB" },
  kataAsli: { maks: MAKS_KATA, pesan: "Waktu kata lebih dari 200 KB" },
} as const;
const DURASI_MIN = 10;
const DURASI_MAKS = 75;
/** Selisih terbesar antara `durasi` di data dan durasi hasil baca server. */
const SELISIH_DURASI = 0.5;
const UKURAN_VIDEO = "1080x1920";

const PESAN_DURASI = `Durasi harus ${DURASI_MIN}–${DURASI_MAKS} detik`;

const schema = z.object({
  teks: skemaTeks,
  fotoDipakai: skemaFotoDipakai,
  musik: z
    .string({ error: "Musik wajib diisi" })
    .trim()
    .refine((id) => TREK_MUSIK.some((t) => t.id === id), { message: "Musik harus salah satu id di daftar trek musik" }),
  suara: wajib(100, "Suara"),
  durasi: z
    .number({ error: "Durasi harus berupa angka detik" })
    .min(DURASI_MIN, PESAN_DURASI)
    .max(DURASI_MAKS, PESAN_DURASI),
  storyboardId: wajib(100, "storyboardId"),
});

export type DataVideo = z.infer<typeof schema>;

export function parseDataVideo(raw: unknown): { ok: true; data: DataVideo } | { ok: false; error: string } {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }
  const d = parsed.data;
  if (teksMemuatDataPribadi(d.teks, d.fotoDipakai)) return { ok: false, error: PESAN_PRIBADI };
  return { ok: true, data: d };
}

export type InputVideo = { video: Buffer; sampul: Buffer; narasi: Buffer; kataAsli: Buffer; data: DataVideo };

const detik = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");

/** Periksa semua berkas di memori; mengembalikan durasi hasil baca MP4. Melempar KontenDitolak. */
function periksaBerkas(input: InputVideo): number {
  const { video, sampul, narasi, kataAsli, data } = input;

  const B = BATAS_BERKAS_VIDEO;
  if (video.length > B.video.maks) throw new KontenDitolak(B.video.pesan);
  const mp4 = bacaMp4(video);
  if (!mp4) throw new KontenDitolak("Video harus berupa MP4 yang sah (kotak ftyp dan moov terbaca)");
  if (`${mp4.lebar}x${mp4.tinggi}` !== UKURAN_VIDEO) {
    throw new KontenDitolak(`Ukuran video ${mp4.lebar}×${mp4.tinggi} tidak sesuai ${UKURAN_VIDEO}`);
  }
  if (mp4.durasi < DURASI_MIN || mp4.durasi > DURASI_MAKS) {
    throw new KontenDitolak(
      `Durasi video harus ${DURASI_MIN}–${DURASI_MAKS} detik (terbaca ${detik(mp4.durasi)} detik)`,
    );
  }
  if (Math.abs(data.durasi - mp4.durasi) > SELISIH_DURASI) {
    throw new KontenDitolak(
      `Durasi di data (${detik(data.durasi)} detik) tidak cocok dengan video (${detik(mp4.durasi)} detik); selisih maksimal 0,5 detik`,
    );
  }

  if (sampul.length > B.sampul.maks) throw new KontenDitolak(B.sampul.pesan);
  if (jenisGambar(sampul) !== "image/jpeg") throw new KontenDitolak("Sampul harus berupa JPEG");
  const dim = ukuranGambar(sampul);
  if (!dim || `${dim.lebar}x${dim.tinggi}` !== UKURAN_VIDEO) {
    throw new KontenDitolak(
      `Ukuran sampul ${dim ? `${dim.lebar}×${dim.tinggi}` : "tidak terbaca"} tidak sesuai ${UKURAN_VIDEO}`,
    );
  }

  if (narasi.length > B.narasi.maks) throw new KontenDitolak(B.narasi.pesan);
  if (!adalahWav(narasi)) throw new KontenDitolak("Narasi harus berupa WAV (RIFF/WAVE)");

  if (kataAsli.length > B.kataAsli.maks) throw new KontenDitolak(B.kataAsli.pesan);
  try {
    JSON.parse(kataAsli.toString("utf8"));
  } catch {
    throw new KontenDitolak("Waktu kata harus berupa JSON yang sah");
  }

  return mp4.durasi;
}

export async function simpanVideo(
  d: { repos: Repos; drive: DriveGateway },
  tugasId: string,
  input: InputVideo,
): Promise<{ versi: number; konten: Konten } | null> {
  const tugas = await d.repos.tugas.get(tugasId);
  if (!tugas) return null;
  if (tugas.jenis !== "konten video") {
    throw new AlurTidakBoleh("Hanya tugas konten video yang bisa menerima video");
  }
  if (!bolehAgenUbahHasil(tugas.status)) {
    throw new AlurTidakBoleh("Tugas sedang menunggu atau sudah selesai, tidak bisa diubah agen");
  }
  await pastikanCopyDisetujui(d.repos, tugas);
  await pastikanStoryboardDisetujui(d.repos, tugas, input.data.storyboardId);

  // Semua berkas diperiksa dulu; tulis ke Drive/Sheets hanya bila semuanya sah.
  const durasi = periksaBerkas(input);

  const ada = await d.repos.konten.list({ tugasId });
  const versi = ada.reduce((m, k) => Math.max(m, k.versi), 0) + 1;

  try {
    const folderId = await folderDifund(d.drive, ["Konten", tugas.programId, tugas.id]);
    const unggah = async (nama: string, mimeType: string, data: Buffer) =>
      (await d.drive.unggah({ nama, mimeType, data, indukId: folderId })).id;
    const namaVideo = `v${versi}-${UKURAN_VIDEO}.mp4`;
    const videoId = await unggah(namaVideo, "video/mp4", input.video);
    const sampulId = await unggah(`v${versi}-${UKURAN_VIDEO}-sampul.jpg`, "image/jpeg", input.sampul);
    const narasiId = await unggah(`v${versi}-narasi.wav`, "audio/wav", input.narasi);
    const kataId = await unggah(`v${versi}-kata.json`, "application/json", input.kataAsli);

    const { data } = input;
    const konten: Konten = {
      id: idKonten(),
      tugasId,
      versi,
      ukuran: UKURAN_VIDEO,
      driveFileId: videoId,
      namaFile: namaVideo,
      tautanDesain: "",
      fotoDipakai: data.fotoDipakai,
      teksUtama: data.teks.utama,
      judul: data.teks.judul,
      deskripsi: data.teks.deskripsi,
      cta: data.teks.cta,
      dibuat: new Date().toISOString(),
      media: "video",
      sampulFileId: sampulId,
      narasiFileId: narasiId,
      kataFileId: kataId,
      storyboardId: data.storyboardId,
      durasi: Math.round(durasi * 100) / 100,
      musik: data.musik,
      suara: data.suara,
    };
    await d.repos.konten.appendMany([konten]);
    return { versi, konten };
  } catch (err) {
    if (err instanceof GoogleNotConnectedError) throw err;
    throw new Error(
      `Gagal menyimpan video versi ${versi}: ${safeMessage(err)}. Berkas yang sudah terunggah mungkin tertinggal di Drive; kirim ulang untuk membuat versi baru.`,
    );
  }
}
