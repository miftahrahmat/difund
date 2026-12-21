import { BerkasTidakDitemukan, MAKS_UNDUH, MIME_GAMBAR, MIME_VIDEO, type BerkasDrive, type DriveGateway } from "./gateway";

type Isi = { meta: BerkasDrive; data: Buffer; induk: string };

/**
 * `jenisDrive` meniru Drive yang mencatat jenis lain dari yang dikirim
 * (mis. WAV tercatat audio/x-wav), untuk menguji rute yang membaca jenis dari Drive.
 * `durasiVideo` (kunci nama berkas, detik) mengisi durasi klip; bawaannya null.
 */
export function createFakeDriveGateway(opsi: { jenisDrive?: Record<string, string>; durasiVideo?: Record<string, number> } = {}) {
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
        meta: { id, nama, mimeType: opsi.jenisDrive?.[mimeType] ?? mimeType, ukuran: data.length, diubah: new Date(n * 1000).toISOString() },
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
    async metaBerkas(fileId) {
      const b = berkas.get(fileId);
      if (!b) throw new BerkasTidakDitemukan();
      return { nama: b.meta.nama, mimeType: b.meta.mimeType, ukuran: b.meta.ukuran };
    },
    async aliranBerkas(fileId, rentang) {
      const b = berkas.get(fileId);
      if (!b) throw new BerkasTidakDitemukan();
      const isi = rentang ? b.data.subarray(rentang.awal, rentang.akhir + 1) : b.data;
      return new ReadableStream<Uint8Array>({
        start(c) {
          c.enqueue(new Uint8Array(isi));
          c.close();
        },
      });
    },
    async daftarSubfolder(folderId, maks) {
      const awalan = `${folderId}/`;
      return [...folders.entries()]
        .filter(([k]) => k.startsWith(awalan))
        .map(([k, id]) => ({ id, nama: k.slice(awalan.length) }))
        .sort((a, b) => a.nama.localeCompare(b.nama))
        .slice(0, maks);
    },
    async daftarGambar(folderId, maks) {
      return [...berkas.values()]
        .filter((b) => b.induk === folderId && (MIME_GAMBAR as readonly string[]).includes(b.meta.mimeType))
        .map((b) => b.meta)
        .sort((a, b) => b.diubah.localeCompare(a.diubah))
        .slice(0, maks);
    },
    async daftarVideo(folderId, maks) {
      return [...berkas.values()]
        .filter((b) => b.induk === folderId && (MIME_VIDEO as readonly string[]).includes(b.meta.mimeType))
        .map((b) => ({ ...b.meta, durasi: opsi.durasiVideo?.[b.meta.nama] ?? null }))
        .sort((a, b) => b.diubah.localeCompare(a.diubah))
        .slice(0, maks);
    },
  };
  return gw;
}
