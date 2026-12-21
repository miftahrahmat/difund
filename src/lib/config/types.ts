import type { ISODate } from "../dates";

export type Program = {
  id: string;
  nama: string;
  spreadsheetId: string;
  /** Tanpa awalan 'act_'. */
  metaAdAccountId: string;
  metaResultActionType: string;
  /** Minimal satu; lebih dari satu = satu question per kampanye, hasil dijumlahkan. */
  metabaseCardIds: number[];
  /** Boleh kosong. */
  metabaseProgramParam: string;
  aktif: boolean;
  namaMitra: string;
  /** ID file logo di Google Drive; hanya diubah lewat unggah logo. */
  logoFileId: string;
  /** Total budget iklan program (Rp); null = belum diisi. */
  budgetIklan: number | null;
  tanggalMulaiIklan: ISODate | "";
  /** ID folder Google Drive berisi foto dan video asli program (foto dan video di subfolder langsungnya ikut dibaca). */
  folderKontenId: string;
  /** ID Page Facebook yang dipakai iklan; "" = belum diisi. */
  metaPageId: string;
  /** ID akun Instagram untuk iklan; "" = tampil atas nama Page. */
  metaIgUserId: string;
  /** URL tujuan iklan; "" = halaman program amalsholeh.com. */
  urlTujuan: string;
  /** Agen boleh jeda iklan dan ubah anggaran kecil langsung; bawaan false. */
  agenUbahLangsung: boolean;
};

export type Kampanye = { programId: string; metaCampaignId: string; nama: string };

export type LogEntry = {
  /** ISO timestamp. */
  waktu: string;
  jenis: "terjadwal" | "manual" | "meta" | "pantau";
  programId: string;
  tanggalMulai: ISODate;
  tanggalSelesai: ISODate;
  status: "berhasil" | "gagal" | "dilewati";
  pesan: string;
};
