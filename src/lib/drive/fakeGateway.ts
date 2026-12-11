import { BerkasTidakDitemukan, MAKS_UNDUH, MIME_GAMBAR, type BerkasDrive, type DriveGateway } from "./gateway";

type Isi = { meta: BerkasDrive; data: Buffer; induk: string };

export function createFakeDriveGateway() {
  const folders = new Map<string, string>(); // "induk/nama" -> id
  const berkas = new Map<string, Isi>();
  let n = 0;
  const gw: DriveGateway = {
    async cariAtauBuatFolder(nama, indukId) {
      const k = `${indukId}/${nama}`;
      let id = folders.get(k);
      if (!id) {
        id = `folder${++n}`;
        folders.set(k, id);
      }
      return id;
    },
    async unggah({ nama, mimeType, data, indukId }) {
      const id = `berkas${++n}`;
      berkas.set(id, {
        meta: { id, nama, mimeType, ukuran: data.length, diubah: new Date(n * 1000).toISOString() },
        data,
        induk: indukId,
      });
      return { id };
    },
    async unduh(fileId) {
      const b = berkas.get(fileId);
      if (!b || !(MIME_GAMBAR as readonly string[]).includes(b.meta.mimeType) || b.meta.ukuran > MAKS_UNDUH) {
        throw new BerkasTidakDitemukan();
      }
      return { data: b.data, mimeType: b.meta.mimeType, nama: b.meta.nama };
    },
    async daftarGambar(folderId, maks) {
      return [...berkas.values()]
        .filter((b) => b.induk === folderId && (MIME_GAMBAR as readonly string[]).includes(b.meta.mimeType))
        .map((b) => b.meta)
        .sort((a, b) => b.diubah.localeCompare(a.diubah))
        .slice(0, maks);
    },
  };
  return gw;
}
