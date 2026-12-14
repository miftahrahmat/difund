import type { DriveGateway } from "../drive/gateway";
import { GoogleNotConnectedError } from "../google/client";
import { safeMessage } from "../safeMessage";
import { folderDifund } from "../drive/folder";
import { AlurTidakBoleh, pastikanCopyDisetujui, type Repos } from "../tugas/alur";
import { bolehAgenUbahHasil } from "../tugas/status";
import { idKonten } from "./repo";
import type { KontenAgenInput } from "./schema";
import type { Konten } from "./types";
import { bacaBerkas, unduhEkspor } from "./unduh";

export async function simpanKonten(
  d: { repos: Repos; drive: DriveGateway; fetchImpl?: typeof fetch },
  tugasId: string,
  input: KontenAgenInput,
): Promise<{ versi: number; konten: Konten[] } | null> {
  const tugas = await d.repos.tugas.get(tugasId);
  if (!tugas) return null;
  if (tugas.jenis !== "konten gambar") {
    throw new AlurTidakBoleh("Hanya tugas konten gambar yang bisa menerima gambar");
  }
  if (!bolehAgenUbahHasil(tugas.status)) {
    throw new AlurTidakBoleh("Tugas sedang menunggu atau sudah selesai, tidak bisa diubah agen");
  }
  await pastikanCopyDisetujui(d.repos, tugas);

  // Semua gambar diunduh dan diperiksa dulu; tulis ke Drive/Sheets hanya bila semuanya sah.
  const unduhan = [];
  for (const g of input.gambar) {
    unduhan.push(g.berkas !== undefined ? bacaBerkas(g.berkas, g.ukuran) : await unduhEkspor(g.urlEkspor ?? "", g.ukuran, d.fetchImpl));
  }

  const ada = await d.repos.konten.list({ tugasId });
  const versi = ada.reduce((m, k) => Math.max(m, k.versi), 0) + 1;

  const konten: Konten[] = [];
  try {
    const folderId = await folderDifund(d.drive, ["Konten", tugas.programId, tugas.id]);
    const dibuat = new Date().toISOString();
    for (let i = 0; i < input.gambar.length; i++) {
      const g = input.gambar[i];
      const u = unduhan[i];
      const nama = `v${versi}-${g.ukuran}-${i + 1}.${u.ext}`;
      const { id } = await d.drive.unggah({ nama, mimeType: u.mimeType, data: u.data, indukId: folderId });
      konten.push({
        id: idKonten(),
        tugasId,
        versi,
        ukuran: g.ukuran,
        driveFileId: id,
        namaFile: nama,
        tautanDesain: g.tautanDesain,
        fotoDipakai: input.fotoDipakai,
        teksUtama: input.teks.utama,
        judul: input.teks.judul,
        deskripsi: input.teks.deskripsi,
        cta: input.teks.cta,
        dibuat,
        media: "gambar",
        sampulFileId: "",
        narasiFileId: "",
        kataFileId: "",
        storyboardId: "",
        durasi: 0,
        musik: "",
        suara: "",
      });
    }
    await d.repos.konten.appendMany(konten);
  } catch (err) {
    if (err instanceof GoogleNotConnectedError) throw err;
    throw new Error(
      `Gagal menyimpan konten versi ${versi}: ${safeMessage(err)}. Berkas yang sudah terunggah mungkin tertinggal di Drive; kirim ulang untuk membuat versi baru.`,
    );
  }
  return { versi, konten };
}
