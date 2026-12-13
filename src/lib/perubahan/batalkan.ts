import { addDays, yesterdayJakarta } from "../dates";
import { rupiah } from "../format";
import type { LogEntry } from "../config/types";
import { MetaApiError, getJson, graphUrl } from "../meta/graph";
import { bacaMataUang } from "../meta/objek";
import { ubahAnggaranHarian, ubahStatus } from "../meta/tulis";
import { dariSatuanMeta, keSatuanMeta } from "../meta/uang";
import { safeMessage } from "../safeMessage";
import { AlurTidakBoleh } from "../tugas/alur";
import type { DepsPerubahan } from "./jalankan";
import { berurutan } from "./kunci";
import type { PerubahanAgen } from "./types";

/** `belum pasti` juga boleh: tulisan hanya terjadi bila keadaan Meta sama dengan `sesudah` (diperiksa di bawah). */
const bisaDibatalkan = (p: PerubahanAgen): boolean => p.status === "berhasil" || p.status === "belum pasti";

const TIDAK_BISA = "Perubahan ini tidak bisa dibatalkan";
const BERUBAH = "Keadaan iklan sudah berubah sejak perubahan ini; tidak ada yang diubah";

type Rencana = { ringkas: string; tulis: () => Promise<void> };

/** GET ke Meta; kode 100 (objek tidak ada lagi) berarti keadaan sudah berubah. */
async function baca(url: string, f: typeof fetch): Promise<Record<string, unknown>> {
  try {
    return (await getJson(url, f)) as Record<string, unknown>;
  } catch (e) {
    if (e instanceof MetaApiError && e.code === 100) throw new AlurTidakBoleh(BERUBAH);
    throw e;
  }
}

async function rencanaJeda(d: DepsPerubahan, p: PerubahanAgen): Promise<Rencana> {
  // `status` (bukan `effective_status`): yang dulu diubah agen adalah status iklan itu sendiri.
  const iklan = await baca(graphUrl(p.targetId, { fields: "status" }), d.fetchImpl);
  if (iklan.status !== p.sesudah) throw new AlurTidakBoleh(BERUBAH);
  return {
    ringkas: `iklan ${p.namaTarget || p.targetId}`,
    tulis: () => ubahStatus(p.targetId, "ACTIVE", d.fetchImpl),
  };
}

async function rencanaAnggaran(d: DepsPerubahan, p: PerubahanAgen, adAccountId: string): Promise<Rencana> {
  const sebelum = Number(p.sebelum);
  const sesudah = Number(p.sesudah);
  if (!Number.isFinite(sebelum) || sebelum <= 0 || !Number.isFinite(sesudah)) throw new AlurTidakBoleh(TIDAK_BISA);
  const mataUang = await bacaMataUang(adAccountId, d.fetchImpl);
  const o = await baca(graphUrl(p.targetId, { fields: "daily_budget,lifetime_budget" }), d.fetchImpl);
  const lifetime = Number(o.lifetime_budget ?? 0);
  const harian = o.daily_budget === undefined || o.daily_budget === null ? NaN : dariSatuanMeta(String(o.daily_budget), mataUang);
  if ((Number.isFinite(lifetime) && lifetime !== 0) || harian !== sesudah) throw new AlurTidakBoleh(BERUBAH);
  const nama = p.namaTarget || p.targetId;
  return {
    ringkas: `anggaran harian ${nama} ${rupiah(sesudah)} → ${rupiah(sebelum)}`,
    tulis: () => ubahAnggaranHarian(p.targetId, keSatuanMeta(sebelum, mataUang), d.fetchImpl),
  };
}

/**
 * Batalkan satu perubahan langsung agen (pemilik): jeda → iklan dinyalakan lagi; anggaran → kembali ke `sebelum`.
 * Tidak terkena batas 72 jam. Hanya baris `berhasil` atau `belum pasti`, dan hanya bila keadaan Meta sekarang sama dengan
 * `sesudah`; selain itu AlurTidakBoleh tanpa menulis apa pun. Berjalan di kunci per program yang sama dengan
 * perubahan langsung agen, supaya keduanya tidak bersilangan.
 */
export async function batalkanPerubahan(d: DepsPerubahan, id: string): Promise<PerubahanAgen> {
  const awal = await d.perubahan.get(id);
  if (!awal) throw new AlurTidakBoleh("Perubahan tidak ditemukan");
  if (!bisaDibatalkan(awal)) throw new AlurTidakBoleh(TIDAK_BISA);
  return berurutan(awal.programId, async () => {
    // Dibaca ulang di dalam kunci: klik kedua yang menunggu melihat baris yang sudah `dibatalkan`.
    const p = await d.perubahan.get(id);
    if (!p || !bisaDibatalkan(p)) throw new AlurTidakBoleh(TIDAK_BISA);
    const program = await d.config.getProgram(p.programId);
    if (!program) throw new AlurTidakBoleh("Program tidak ditemukan");
    const r = p.jenis === "jeda" ? await rencanaJeda(d, p) : await rencanaAnggaran(d, p, program.metaAdAccountId);

    try {
      await r.tulis();
    } catch (e) {
      await catatLog(d, p.programId, "gagal", `Pemilik gagal membatalkan perubahan agen (${r.ringkas}): ${safeMessage(e)}`);
      throw e;
    }
    const batal = { status: "dibatalkan" as const, pesan: "Dibatalkan pemilik", dibatalkanPada: d.now().toISOString() };
    const hasil = await d.perubahan.ubah(id, batal);
    const pesan = p.jenis === "jeda" ? `${r.ringkas} dinyalakan lagi` : r.ringkas;
    await catatLog(d, p.programId, "berhasil", `Pemilik membatalkan perubahan agen: ${pesan}`);
    return hasil ?? { ...p, ...batal };
  });
}

async function catatLog(d: DepsPerubahan, programId: string, status: LogEntry["status"], pesan: string): Promise<void> {
  const now = d.now();
  const hariIni = addDays(yesterdayJakarta(now), 1);
  try {
    await d.config.appendLog([
      { waktu: now.toISOString(), jenis: "meta", programId, tanggalMulai: hariIni, tanggalSelesai: hariIni, status, pesan },
    ]);
  } catch {
    // Log hanya pelengkap; pembatalan sudah tercatat di PerubahanAgen.
  }
}
