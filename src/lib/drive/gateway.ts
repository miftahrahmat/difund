import { google } from "googleapis";
import { GoogleNotConnectedError, getGoogleAuth, withGoogleErrors } from "../google/client";

export type BerkasDrive = {
  id: string;
  nama: string;
  mimeType: string;
  ukuran: number;
  diubah: string;
};

export interface DriveGateway {
  /** indukId "root" untuk akar Drive. */
  cariAtauBuatFolder(nama: string, indukId: string): Promise<string>;
  unggah(b: { nama: string; mimeType: string; data: Buffer; indukId: string }): Promise<{ id: string }>;
  unduh(fileId: string): Promise<{ data: Buffer; mimeType: string; nama: string }>;
  /** Hanya mimeType image/*, bukan yang di tempat sampah, terbaru dulu. */
  daftarGambar(folderId: string, maks: number): Promise<BerkasDrive[]>;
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

export async function createGoogleDriveGateway(): Promise<DriveGateway> {
  const auth = await getGoogleAuth();
  const api = google.drive({ version: "v3", auth });

  const gw: DriveGateway = {
    async cariAtauBuatFolder(nama, indukId) {
      const res = await api.files.list({
        q: `name = '${esc(nama)}' and '${esc(indukId)}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
        fields: "files(id)",
        spaces: "drive",
        pageSize: 1,
      });
      const ada = res.data.files?.[0]?.id;
      if (ada) return ada;
      const baru = await api.files.create({
        requestBody: {
          name: nama,
          mimeType: "application/vnd.google-apps.folder",
          parents: [indukId],
        },
        fields: "id",
      });
      if (!baru.data.id) throw new Error("Google Drive tidak mengembalikan ID folder baru");
      return baru.data.id;
    },

    async unggah({ nama, mimeType, data, indukId }) {
      const { Readable } = await import("node:stream");
      const res = await api.files.create({
        requestBody: { name: nama, parents: [indukId] },
        media: { mimeType, body: Readable.from(data) },
        fields: "id",
      });
      if (!res.data.id) throw new Error("Google Drive tidak mengembalikan ID berkas baru");
      return { id: res.data.id };
    },

    async unduh(fileId) {
      const meta = await api.files.get({ fileId, fields: "name,mimeType" });
      const res = await api.files.get(
        { fileId, alt: "media" },
        { responseType: "arraybuffer" },
      );
      return {
        data: Buffer.from(res.data as unknown as ArrayBuffer),
        mimeType: meta.data.mimeType ?? "application/octet-stream",
        nama: meta.data.name ?? "",
      };
    },

    async daftarGambar(folderId, maks) {
      const res = await api.files.list({
        q: `'${esc(folderId)}' in parents and mimeType contains 'image/' and trashed = false`,
        fields: "files(id,name,mimeType,size,modifiedTime)",
        orderBy: "modifiedTime desc",
        pageSize: maks,
        spaces: "drive",
      });
      return (res.data.files ?? []).map((f) => ({
        id: f.id ?? "",
        nama: f.name ?? "",
        mimeType: f.mimeType ?? "",
        ukuran: Number(f.size ?? 0),
        diubah: f.modifiedTime ?? "",
      }));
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
