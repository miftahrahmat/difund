import type { KeputusanStatus, TugasStatus } from "./types";

const AGEN_DARI: readonly TugasStatus[] = ["antre", "dikerjakan", "revisi"];
const AGEN_KE: readonly TugasStatus[] = ["dikerjakan", "menunggu persetujuan"];

export function bolehAgenUbahStatus(dari: TugasStatus, ke: TugasStatus): boolean {
  return AGEN_DARI.includes(dari) && AGEN_KE.includes(ke);
}

export function bolehAgenUbahHasil(status: TugasStatus): boolean {
  return AGEN_DARI.includes(status);
}

export function bolehPemilikUbahStatus(dari: TugasStatus, ke: TugasStatus): boolean {
  if (dari === "disetujui" || dari === "dibatalkan") return false;
  if (ke === "dibatalkan") return true;
  return dari === "menunggu persetujuan" && (ke === "disetujui" || ke === "revisi");
}

export function statusAktif(s: TugasStatus): boolean {
  return s === "antre" || s === "dikerjakan" || s === "revisi";
}

const LABEL_TUGAS: Record<TugasStatus, string> = {
  antre: "Antre",
  dikerjakan: "Dikerjakan",
  "menunggu persetujuan": "Menunggu persetujuan",
  revisi: "Revisi",
  disetujui: "Disetujui",
  dibatalkan: "Dibatalkan",
};
const LABEL_KEPUTUSAN: Record<KeputusanStatus, string> = {
  usulan: "Usulan",
  dikonfirmasi: "Dikonfirmasi",
  ditolak: "Ditolak",
};

export function labelStatusTugas(s: TugasStatus): string {
  return LABEL_TUGAS[s];
}
export function labelStatusKeputusan(s: KeputusanStatus): string {
  return LABEL_KEPUTUSAN[s];
}
