"use server";

import { revalidatePath } from "next/cache";
import { auth } from "../../../auth";
import { jalankanAksi, siapkanIklan, tayangkanIklan, type DepsMeta } from "../../../lib/aksi/jalankan";
import type { AksiMeta } from "../../../lib/aksi/types";
import { isOwner } from "../../../lib/auth/isOwner";
import { createGoogleDriveGateway } from "../../../lib/drive/gateway";
import { getEnv } from "../../../lib/env";
import { safeMessage } from "../../../lib/safeMessage";
import { AlurTidakBoleh } from "../../../lib/tugas/alur";
import { sisaBudgetDari } from "../../../lib/program/budget";
import { createKerjaRepo } from "../../../lib/tugas/createRepo";
import type { ActionResult } from "./actions";

async function pemilik(): Promise<boolean> {
  const session = await auth();
  return isOwner(session?.user?.email, getEnv().OWNER_EMAIL);
}

function segarkan(tugasId: string) {
  revalidatePath("/tugas");
  revalidatePath(`/tugas/${tugasId}`);
  revalidatePath("/");
}

/**
 * Semua tulisan ke Meta lewat sini: pemilik diperiksa dulu, sebelum repo atau Meta disentuh.
 * Aksi yang berakhir `gagal` dikembalikan sebagai ok:false dengan pesannya agar tampil di kartu.
 */
async function eksekusiPemilik(tugasId: string, kerja: (d: DepsMeta) => Promise<AksiMeta>): Promise<ActionResult> {
  if (!(await pemilik())) return { ok: false, error: "Belum login" };
  try {
    const repos = await createKerjaRepo();
    const d: DepsMeta = { repos, fetchImpl: fetch, now: () => new Date(), sisaBudget: sisaBudgetDari(repos.sheets) };
    const aksi = await kerja(d);
    segarkan(tugasId);
    return aksi.status === "gagal" ? { ok: false, error: aksi.pesan } : { ok: true };
  } catch (e) {
    if (e instanceof AlurTidakBoleh) return { ok: false, error: e.message };
    segarkan(tugasId);
    return { ok: false, error: safeMessage(e) };
  }
}

/** Unggah gambar, buat creative, dan iklan PAUSED di Meta (bisa dilanjutkan bila gagal di tengah). */
export async function siapkanDiMeta(tugasId: string): Promise<ActionResult> {
  return eksekusiPemilik(tugasId, async (d) => siapkanIklan({ ...d, drive: await createGoogleDriveGateway() }, tugasId));
}

/** Iklan PAUSED → ACTIVE; tugas disetujui. */
export async function tayangkan(tugasId: string): Promise<ActionResult> {
  return eksekusiPemilik(tugasId, (d) => tayangkanIklan(d, tugasId));
}

/** Jeda iklan, ubah anggaran harian, atau ubah target ad set; tugas disetujui. */
export async function setujuiDanJalankan(tugasId: string): Promise<ActionResult> {
  return eksekusiPemilik(tugasId, (d) => jalankanAksi(d, tugasId));
}
