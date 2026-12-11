"use server";

import { revalidatePath } from "next/cache";
import { auth } from "../../../auth";
import { isOwner } from "../../../lib/auth/isOwner";
import { getEnv } from "../../../lib/env";
import { safeMessage } from "../../../lib/safeMessage";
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
