import { google } from "googleapis";
import { GoogleNotConnectedError, getGoogleAuth, withGoogleErrors } from "../google/client";

export type BerkasDrive = {
  id: string;
  nama: string;
  mimeType: string;
  ukuran: number;
  diubah: string;
};

export type VideoDrive = BerkasDrive & { durasi: number | null };

export interface DriveGateway {
  /** indukId "root" untuk akar Drive. */
  cariAtauBuatFolder(nama: string, indukId: string): Promise<string>;
  unggah(b: { nama: string; mimeType: string; data: Buffer; indukId: string }): Promise<{ id: string }>;
  unduh(fileId: string): Promise<{ data: Buffer; mimeType: string; nama: string }>;
  /** Hanya JPEG, PNG, dan WebP, bukan yang di tempat sampah, terbaru dulu. */
  daftarGambar(folderId: string, maks: number): Promise<BerkasDrive[]>;
  /** Hanya MP4 dan MOV, bukan yang di tempat sampah, terbaru dulu. */
  daftarVideo(folderId: string, maks: number): Promise<VideoDrive[]>;
  /** Folder langsung di bawah `folderId` (satu tingkat), bukan yang di tempat sampah, urut nama. */
  daftarSubfolder(folderId: string, maks: number): Promise<{ id: string; nama: string }[]>;
  metaBerkas(fileId: string): Promise<{ nama: string; mimeType: string; ukuran: number }>;
  /** Isi berkas sebagai aliran; `rentang` inklusif di kedua ujung (seperti header Range). */
  aliranBerkas(fileId: string, rentang?: { awal: number; akhir: number }): Promise<ReadableStream<Uint8Array>>;
}

export class IzinDriveKurang extends GoogleNotConnectedError {
  constructor() {
    super(
      "Difund belum punya izin Google Drive. Keluar, lalu masuk lagi dengan Google untuk memberi izin.",
    );
    this.name = "IzinDriveKurang";
  }
}

export class BerkasTidakDitemukan extends Error {
  constructor() {
    super("Berkas Google Drive tidak ditemukan atau tidak bisa diakses");
    this.name = "BerkasTidakDitemukan";
  }
}

const IZIN_KURANG = new Set(["insufficientPermissions", "ACCESS_TOKEN_SCOPE_INSUFFICIENT"]);

/** Ubah galat googleapis menjadi galat Difund; galat lain dikembalikan apa adanya. */
export function petakanGalatDrive(err: unknown): unknown {
  if (!err || typeof err !== "object") return err;
  const e = err as {
    code?: unknown;
    status?: unknown;
    errors?: { reason?: unknown }[];
    response?: {
      status?: unknown;
      data?: { error?: { errors?: { reason?: unknown }[]; details?: { reason?: unknown }[] } | string };
    };
  };
  const status = Number(e.response?.status ?? e.status ?? e.code);
  const dataErr = typeof e.response?.data?.error === "object" ? e.response.data.error : undefined;
  const reasons = [...(e.errors ?? []), ...(dataErr?.errors ?? []), ...(dataErr?.details ?? [])]
    .map((x) => x.reason)
    .filter((r): r is string => typeof r === "string");
  if (typeof e.code === "string") reasons.push(e.code);
  if ((status === 403 || Number.isNaN(status)) && reasons.some((r) => IZIN_KURANG.has(r))) return new IzinDriveKurang();
  if (status === 404) return new BerkasTidakDitemukan();
  return err;
}

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

export const MIME_GAMBAR = ["image/jpeg", "image/png", "image/webp"] as const;
export const MIME_VIDEO = ["video/mp4", "video/quicktime"] as const;
export const MAKS_KLIP = 200 * 1024 * 1024;
export const MAKS_UNDUH = 10 * 1024 * 1024;
/** Batas waktu satu panggilan Drive (unduh, meta, awal sesi unggah); di bawah umur kunci aksi Meta (120 detik). */
export const BATAS_UNDUH_MS = 60_000;
const SEMUA_DRIVE = { supportsAllDrives: true } as const;
/** Berkas di atas batas ini diunggah lewat unggah resumable Drive. */
export const BATAS_UNGGAH_SEDERHANA = 5 * 1024 * 1024;
/** Batas waktu PUT unggah resumable: minimal 120 detik, atau sekitar 256 KB per detik untuk berkas besar. */
export function batasWaktuUnggah(bita: number): number {
  return Math.max(120_000, Math.ceil(bita / 256));
}
const URL_UNGGAH_RESUMABLE =
  "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true";

/** Hanya folder buatan Difund yang dipakai ulang (ditandai appProperties difund=1). */
export function kueriFolderDifund(nama: string, indukId: string): string {
  return `name = '${esc(nama)}' and '${esc(indukId)}' in parents and mimeType = 'application/vnd.google-apps.folder' and appProperties has { key='difund' and value='1' } and trashed = false`;
}

export function kueriGambar(folderId: string): string {
  const mime = MIME_GAMBAR.map((m) => `mimeType = '${m}'`).join(" or ");
  return `'${esc(folderId)}' in parents and (${mime}) and trashed = false`;
}

export function kueriVideo(folderId: string): string {
  const mime = MIME_VIDEO.map((m) => `mimeType = '${m}'`).join(" or ");
  return `'${esc(folderId)}' in parents and (${mime}) and trashed = false`;
}

export function kueriSubfolder(folderId: string): string {
  return `'${esc(folderId)}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
}

export async function createGoogleDriveGateway(): Promise<DriveGateway> {
  const auth = await getGoogleAuth();
  const api = google.drive({ version: "v3", auth });

  const gw: DriveGateway = {
    async cariAtauBuatFolder(nama, indukId) {
      const res = await api.files.list({
        q: kueriFolderDifund(nama, indukId),
        fields: "files(id)",
        spaces: "drive",
        pageSize: 1,
        ...SEMUA_DRIVE,
        includeItemsFromAllDrives: true,
      });
      const ada = res.data.files?.[0]?.id;
      if (ada) return ada;
      const baru = await api.files.create({
        requestBody: {
          name: nama,
          mimeType: "application/vnd.google-apps.folder",
          parents: [indukId],
          appProperties: { difund: "1" },
        },
        fields: "id",
        ...SEMUA_DRIVE,
      });
      if (!baru.data.id) throw new Error("Google Drive tidak mengembalikan ID folder baru");
      return baru.data.id;
    },

    async unggah({ nama, mimeType, data, indukId }) {
      if (data.length > BATAS_UNGGAH_SEDERHANA) {
        // Sesi resumable: metadata dulu, lalu seluruh isi dalam satu PUT ke alamat sesi.
        const mulai = await auth.request({
          url: URL_UNGGAH_RESUMABLE,
          method: "POST",
          headers: {
            "Content-Type": "application/json; charset=UTF-8",
            "X-Upload-Content-Type": mimeType,
            "X-Upload-Content-Length": String(data.length),
          },
          // mimeType di metadata: Drive menyimpan jenis persis yang dikirim, tidak menebak sendiri.
          data: { name: nama, parents: [indukId], mimeType },
          timeout: BATAS_UNDUH_MS,
        });
        const lokasi = mulai.headers.get("location");
        if (!lokasi) throw new Error("Google Drive tidak mengembalikan alamat unggah");
        const res = await auth.request<{ id?: string }>({
          url: lokasi,
          method: "PUT",
          headers: { "Content-Type": mimeType },
          data,
          timeout: batasWaktuUnggah(data.length),
        });
        if (!res.data.id) throw new Error("Google Drive tidak mengembalikan ID berkas baru");
        return { id: res.data.id };
      }
      const { Readable } = await import("node:stream");
      const res = await api.files.create({
        requestBody: { name: nama, parents: [indukId], mimeType },
        media: { mimeType, body: Readable.from(data) },
        fields: "id",
        ...SEMUA_DRIVE,
      });
      if (!res.data.id) throw new Error("Google Drive tidak mengembalikan ID berkas baru");
      return { id: res.data.id };
    },

    async unduh(fileId) {
      const meta = await api.files.get(
        { fileId, fields: "name,mimeType,size", ...SEMUA_DRIVE },
        { timeout: BATAS_UNDUH_MS },
      );
      const mimeType = meta.data.mimeType ?? "";
      // Jangan mengunduh berkas non-gambar atau terlalu besar.
      if (!(MIME_GAMBAR as readonly string[]).includes(mimeType) || Number(meta.data.size ?? 0) > MAKS_UNDUH) {
        throw new BerkasTidakDitemukan();
      }
      const res = await api.files.get(
        { fileId, alt: "media", ...SEMUA_DRIVE },
        { responseType: "arraybuffer", timeout: BATAS_UNDUH_MS },
      );
      return {
        data: Buffer.from(res.data as unknown as ArrayBuffer),
        mimeType,
        nama: meta.data.name ?? "",
      };
    },

    async metaBerkas(fileId) {
      const res = await api.files.get(
        { fileId, fields: "name,mimeType,size", ...SEMUA_DRIVE },
        { timeout: BATAS_UNDUH_MS },
      );
      return { nama: res.data.name ?? "", mimeType: res.data.mimeType ?? "", ukuran: Number(res.data.size ?? 0) };
    },

    // Tanpa timeout: timeout gaxios juga memutus aliran yang sedang berjalan, sedangkan video bisa diputar lama.
    async aliranBerkas(fileId, rentang) {
      const { Readable } = await import("node:stream");
      const res = await api.files.get(
        { fileId, alt: "media", ...SEMUA_DRIVE },
        {
          responseType: "stream",
          ...(rentang ? { headers: { Range: `bytes=${rentang.awal}-${rentang.akhir}` } } : {}),
        },
      );
      return Readable.toWeb(res.data as unknown as InstanceType<typeof Readable>) as ReadableStream<Uint8Array>;
    },

    async daftarSubfolder(folderId, maks) {
      const res = await api.files.list({
        q: kueriSubfolder(folderId),
        fields: "files(id,name)",
        orderBy: "name",
        pageSize: maks,
        spaces: "drive",
        ...SEMUA_DRIVE,
        includeItemsFromAllDrives: true,
      });
      return (res.data.files ?? []).map((f) => ({ id: f.id ?? "", nama: f.name ?? "" }));
    },

    async daftarGambar(folderId, maks) {
      const res = await api.files.list({
        q: kueriGambar(folderId),
        fields: "files(id,name,mimeType,size,modifiedTime)",
        orderBy: "modifiedTime desc",
        pageSize: maks,
        spaces: "drive",
        ...SEMUA_DRIVE,
        includeItemsFromAllDrives: true,
      });
      return (res.data.files ?? []).map((f) => ({
        id: f.id ?? "",
        nama: f.name ?? "",
        mimeType: f.mimeType ?? "",
        ukuran: Number(f.size ?? 0),
        diubah: f.modifiedTime ?? "",
      }));
    },

    async daftarVideo(folderId, maks) {
      const res = await api.files.list({
        q: kueriVideo(folderId),
        fields: "files(id,name,mimeType,size,modifiedTime,videoMediaMetadata(durationMillis))",
        orderBy: "modifiedTime desc",
        pageSize: maks,
        spaces: "drive",
        ...SEMUA_DRIVE,
        includeItemsFromAllDrives: true,
      });
      return (res.data.files ?? []).map((f) => {
        const ms = Number(f.videoMediaMetadata?.durationMillis);
        return {
          id: f.id ?? "",
          nama: f.name ?? "",
          mimeType: f.mimeType ?? "",
          ukuran: Number(f.size ?? 0),
          diubah: f.modifiedTime ?? "",
          durasi: Number.isFinite(ms) && ms > 0 ? Math.round(ms / 100) / 10 : null,
        };
      });
    },
  };

  // Petakan galat Drive dulu, lalu biarkan invalid_grant ditangani pembungkus umum.
  const dipetakan = Object.fromEntries(
    Object.entries(gw).map(([k, fn]) => [
      k,
      async (...args: unknown[]) => {
        try {
          return await (fn as (...a: unknown[]) => unknown)(...args);
        } catch (err) {
          throw petakanGalatDrive(err);
        }
      },
    ]),
  ) as unknown as DriveGateway;
  return withGoogleErrors<DriveGateway>(dipetakan);
}
