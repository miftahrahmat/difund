import type { LaporanStatus, Pelaku } from "./types";

export function bolehUbahStatus(dari: LaporanStatus, ke: LaporanStatus, oleh: Pelaku): boolean {
  if (oleh === "pemilik") return true;
  return dari !== "sudah dibahas" && ke !== "sudah dibahas";
}

export function bolehUbahIsi(status: LaporanStatus, oleh: Pelaku): boolean {
  return oleh === "pemilik" || status !== "sudah dibahas";
}

const LABEL: Record<LaporanStatus, string> = {
  draf: "Draf",
  "siap dibahas": "Siap dibahas",
  "sudah dibahas": "Sudah dibahas",
};

export function labelStatus(s: LaporanStatus): string {
  return LABEL[s];
}
