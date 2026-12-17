import type { BerkasDrive, DriveGateway } from "./gateway";

/** Foto dari Link konten; `folder` = nama subfolder asal, kosong bila langsung di folder utama. */
export type FotoKonten = BerkasDrive & { folder: string };

/** Subfolder yang dibaca, satu tingkat di bawah Link konten. */
export const MAKS_SUBFOLDER = 20;

/**
 * Jatah per kelompok dari `maks` foto, bergiliran satu per satu supaya rata.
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

/**
 * Foto JPEG, PNG, dan WebP di folder Link konten dan subfolder langsungnya (satu tingkat).
 * Urutan: folder utama dulu, lalu subfolder menurut nama; di tiap kelompok terbaru dulu.
 * Batas `maks` dibagi rata antarkelompok.
 */
export async function daftarFotoKonten(
  drive: Pick<DriveGateway, "daftarGambar" | "daftarSubfolder">,
  folderId: string,
  maks: number,
): Promise<FotoKonten[]> {
  const [utama, sub] = await Promise.all([
    drive.daftarGambar(folderId, maks),
    drive.daftarSubfolder(folderId, MAKS_SUBFOLDER),
  ]);
  const isiSub = await Promise.all(sub.map((s) => drive.daftarGambar(s.id, maks)));
  const kelompok: FotoKonten[][] = [
    utama.map((b) => ({ ...b, folder: "" })),
    ...isiSub.map((isi, i) => isi.map((b) => ({ ...b, folder: sub[i].nama }))),
  ];
  const jatah = bagiJatah(
    kelompok.map((k) => k.length),
    maks,
  );
  return kelompok.flatMap((k, i) => k.slice(0, jatah[i]));
}
