import { safeMessage } from "../safeMessage";
import type { BerkasDrive, DriveGateway, VideoDrive } from "./gateway";

/** Foto dari Link konten; `folder` = nama subfolder asal, kosong bila langsung di folder utama. */
export type FotoKonten = BerkasDrive & { folder: string };

/** Klip video dari Link konten; `folder` sama artinya dengan foto. */
export type KlipKonten = VideoDrive & { folder: string };

/** Subfolder yang dibaca, satu tingkat di bawah Link konten. */
export const MAKS_SUBFOLDER = 20;

/**
 * Jatah per kelompok dari `maks` berkas, bergiliran satu per satu supaya rata.
 * Kelompok yang fotonya habis tidak mendapat jatah lagi; sisanya ke kelompok lain.
 */
export function bagiJatah(jumlah: number[], maks: number): number[] {
  const jatah = jumlah.map(() => 0);
  let sisa = maks;
  let maju = true;
  while (sisa > 0 && maju) {
    maju = false;
    for (let i = 0; i < jumlah.length && sisa > 0; i++) {
      if (jatah[i] < jumlah[i]) {
        jatah[i]++;
        sisa--;
        maju = true;
      }
    }
  }
  return jatah;
}

type Folder = { id: string; nama: string };

/** Gabungkan hasil per folder (utama dulu) lalu potong menurut jatah rata. */
function gabung<T>(isi: T[][], nama: string[], maks: number): (T & { folder: string })[] {
  const kelompok = isi.map((k, i) => k.map((b) => ({ ...b, folder: nama[i] })));
  const jatah = bagiJatah(
    kelompok.map((k) => k.length),
    maks,
  );
  return kelompok.flatMap((k, i) => k.slice(0, jatah[i]));
}

/**
 * Foto (JPEG, PNG, WebP) dan klip (MP4, MOV) di folder Link konten dan subfolder langsungnya.
 * Daftar subfolder dibaca sekali. Urutan: folder utama dulu, lalu subfolder menurut nama;
 * di tiap kelompok terbaru dulu. Batas `maks` per jenis dibagi rata antarkelompok.
 * Galat video tidak menghapus foto: `klip` kosong dan `klipGalat` berisi pesannya.
 */
export async function daftarAsetKonten(
  drive: Pick<DriveGateway, "daftarGambar" | "daftarVideo" | "daftarSubfolder">,
  folderId: string,
  maks: { foto: number; klip: number },
): Promise<{ foto: FotoKonten[]; klip: KlipKonten[]; klipGalat: string }> {
  const sub: Folder[] = await drive.daftarSubfolder(folderId, MAKS_SUBFOLDER);
  const folder: Folder[] = [{ id: folderId, nama: "" }, ...sub];
  const nama = folder.map((f) => f.nama);

  // Foto dan video dibaca bersamaan; galat video ditangkap sendiri supaya foto tidak ikut hilang.
  const fotoJanji = Promise.all(folder.map((f) => drive.daftarGambar(f.id, maks.foto)));
  const klipJanji = Promise.all(folder.map((f) => drive.daftarVideo(f.id, maks.klip))).then(
    (isi) => ({ isi, galat: "" }),
    (err: unknown) => ({ isi: null, galat: safeMessage(err) }),
  );
  const [isiFoto, hasilKlip] = await Promise.all([fotoJanji, klipJanji]);
  const foto = gabung<BerkasDrive>(isiFoto, nama, maks.foto);
  if (!hasilKlip.isi) return { foto, klip: [], klipGalat: hasilKlip.galat };
  return { foto, klip: gabung<VideoDrive>(hasilKlip.isi, nama, maks.klip), klipGalat: "" };
}
