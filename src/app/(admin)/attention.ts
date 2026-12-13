import type { LogEntry } from "../../lib/config/types";

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** Batas toleransi: tarikan otomatis 06:00 WIB seharusnya sudah tercatat pukul 06:30. */
const GRACE_MINUTES_WIB = 6 * 60 + 30;

function wibDate(ms: number): string {
  return new Date(ms + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * True kalau sekarang sudah lewat 06:30 WIB dan belum ada entri Log `terjadwal`
 * bertanggal (WIB) hari ini, artinya tarikan otomatis hari ini tidak berjalan.
 */
export function scheduledRunMissing(logs: LogEntry[], now: Date): boolean {
  const nowMs = now.getTime();
  const wib = new Date(nowMs + WIB_OFFSET_MS);
  const minutes = wib.getUTCHours() * 60 + wib.getUTCMinutes();
  if (minutes < GRACE_MINUTES_WIB) return false;

  const today = wibDate(nowMs);
  let newest = -Infinity;
  for (const l of logs) {
    if (l.jenis !== "terjadwal") continue;
    const t = new Date(l.waktu).getTime();
    if (Number.isFinite(t) && t > newest) newest = t;
  }
  return newest === -Infinity || wibDate(newest) < today;
}

/** Entri 7 hari terakhir yang perlu dilihat: gagal, atau berhasil dengan peringatan "Perhatian:". */
export function attentionLogs(logs: LogEntry[], now: Date): LogEntry[] {
  const weekAgo = now.getTime() - WEEK_MS;
  return logs.filter(
    (l) =>
      (l.status === "gagal" || l.pesan.includes("Perhatian:")) &&
      new Date(l.waktu).getTime() >= weekAgo,
  );
}

/** Entri Log terbaru per program dari tarikan data saja (log aksi Meta dan pemantauan bukan tarikan). Log terurut terbaru dulu. */
export function tarikanTerakhir(logs: LogEntry[]): Map<string, LogEntry> {
  const per = new Map<string, LogEntry>();
  for (const l of logs) if (l.jenis !== "meta" && l.jenis !== "pantau" && !per.has(l.programId)) per.set(l.programId, l);
  return per;
}

/** Keterangan entri Log di beranda: jenisnya untuk aksi Meta dan pemantauan, rentang tanggal untuk tarikan data. */
export function keteranganLog(l: LogEntry): string {
  if (l.jenis === "meta") return "Aksi Meta";
  if (l.jenis === "pantau") return "Pemantauan";
  return `${l.tanggalMulai} s/d ${l.tanggalSelesai}`;
}
