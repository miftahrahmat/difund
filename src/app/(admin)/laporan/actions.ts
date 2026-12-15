"use server";

import { revalidatePath } from "next/cache";
import { auth } from "../../../auth";
import { isOwner } from "../../../lib/auth/isOwner";
import { getEnv } from "../../../lib/env";
import { safeMessage } from "../../../lib/safeMessage";
import { yesterdayJakarta, type ISODate } from "../../../lib/dates";
import { fetchStrukturIklan } from "../../../lib/meta/pantau";
import { catatPicu, cekBatas } from "../../../lib/analisis/batas";
import { pemicuSiap, picuAnalisis } from "../../../lib/analisis/pemicu";
import {
  hitungRentang,
  iklanAktifTerbaru,
  PERIODE_ANALISIS,
  type PeriodeAnalisis,
} from "../../../lib/analisis/periode";
import { createLaporanRepo } from "../../../lib/laporan/createRepo";
import { LaporanTidakBoleh } from "../../../lib/laporan/repo";
import { LAPORAN_STATUS, type LaporanStatus } from "../../../lib/laporan/types";

export type ActionResult = { ok: true } | { ok: false; error: string };

export async function ubahStatusLaporan(id: string, status: LaporanStatus): Promise<ActionResult> {
  const session = await auth();
  if (!isOwner(session?.user?.email, getEnv().OWNER_EMAIL)) return { ok: false, error: "Belum login" };
  if (!LAPORAN_STATUS.includes(status)) return { ok: false, error: "Status tidak dikenal" };
  try {
    const { laporan } = await createLaporanRepo();
    const hasil = await laporan.update(id, { status }, "pemilik");
    if (!hasil) return { ok: false, error: "Laporan tidak ditemukan" };
    revalidatePath("/laporan");
    revalidatePath(`/laporan/${id}`);
    return { ok: true };
  } catch (e) {
    if (e instanceof LaporanTidakBoleh) return { ok: false, error: e.message };
    return { ok: false, error: safeMessage(e) };
  }
}

export type HasilAnalisis = { ok: true; sesiUrl: string | null } | { ok: false; error: string };

/** Menjalankan agen analis sekarang. Pilihan dari klien divalidasi penuh di sini. */
export async function jalankanAnalisis(input: { program: string; periode: PeriodeAnalisis }): Promise<HasilAnalisis> {
  const session = await auth();
  const env = getEnv();
  if (!isOwner(session?.user?.email, env.OWNER_EMAIL)) return { ok: false, error: "Belum login" };

  // Aksi server bisa dipanggil dengan input apa saja; baca field secara defensif.
  const periode = input?.periode;
  const program = typeof input?.program === "string" ? input.program : null;
  if (!periode || !PERIODE_ANALISIS.includes(periode)) return { ok: false, error: "Periode tidak dikenal" };

  const id = env.ANALISIS_TRIGGER_ID;
  const token = env.ANALISIS_TRIGGER_TOKEN;
  if (!pemicuSiap(env) || !id || !token) {
    return {
      ok: false,
      error: "Tombol belum disiapkan: isi ANALISIS_TRIGGER_ID dan ANALISIS_TRIGGER_TOKEN di Coolify",
    };
  }
  if (program === "semua" && periode === "sejak tayang") {
    return { ok: false, error: "Pilih satu program untuk periode sejak iklan tayang" };
  }

  if (program === null) return { ok: false, error: "Program tidak ditemukan atau tidak aktif" };

  const sekarang = new Date();
  const kemarin = yesterdayJakarta(sekarang);
  try {
    const { config } = await createLaporanRepo();
    const aktif = (await config.listPrograms()).filter((p) => p.aktif);
    let dibuat: ISODate | null = null;
    if (program === "semua") {
      if (aktif.length === 0) return { ok: false, error: "Belum ada program aktif" };
    } else {
      const dipilih = aktif.find((p) => p.id === program);
      if (!dipilih) return { ok: false, error: "Program tidak ditemukan atau tidak aktif" };
      if (periode === "7 hari") {
        const punyaKampanye = (await config.listKampanye(program)).some((k) => k.metaCampaignId.trim() !== "");
        if (!punyaKampanye) return { ok: false, error: "Program ini belum punya kampanye Meta" };
      }
    }

    const kunci = `${program}|${periode}`;
    const sisa = cekBatas(kunci, sekarang.getTime());
    if (sisa > 0) {
      const menit = Math.max(1, Math.ceil(sisa / 60_000));
      return { ok: false, error: `Analisis ini baru dijalankan. Tunggu ${menit} menit lagi` };
    }

    if (periode === "sejak tayang") {
      const campaignIds = (await config.listKampanye(program)).map((k) => k.metaCampaignId).filter(Boolean);
      try {
        dibuat = iklanAktifTerbaru(await fetchStrukturIklan(campaignIds))?.dibuat ?? null;
      } catch (e) {
        return { ok: false, error: `Gagal membaca iklan dari Meta: ${safeMessage(e)}` };
      }
    }
    const rentang = hitungRentang(periode, kemarin, dibuat);
    if (!rentang.ok) return rentang;

    const hasil = await picuAnalisis(
      { program, periode, dari: rentang.rentang.dari, sampai: rentang.rentang.sampai },
      { id, token },
    );
    if (!hasil.ok) return hasil;
    catatPicu(kunci, sekarang.getTime());
    return { ok: true, sesiUrl: hasil.sesiUrl };
  } catch (e) {
    return { ok: false, error: safeMessage(e) };
  }
}
