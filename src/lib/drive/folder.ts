import type { DriveGateway } from "./gateway";

// Folder di tempat sampah yang masih ada di cache baru hilang setelah proses dimulai ulang.
const cache = new Map<string, string>();

export function resetFolderCacheForTests(): void {
  cache.clear();
}

/** Pastikan folder "Difund/<jalur...>" ada di Drive; mengembalikan ID folder terdalam. */
export async function folderDifund(gw: DriveGateway, jalur: string[]): Promise<string> {
  let induk = "root";
  let kunci = "";
  for (const nama of ["Difund", ...jalur]) {
    kunci += `\u0000${nama}`;
    let id = cache.get(kunci);
    if (!id) {
      id = await gw.cariAtauBuatFolder(nama, induk);
      cache.set(kunci, id);
    }
    induk = id;
  }
  return induk;
}
