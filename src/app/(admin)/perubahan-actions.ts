"use server";

import { revalidatePath } from "next/cache";
import { auth } from "../../auth";
import { isOwner } from "../../lib/auth/isOwner";
import { getEnv } from "../../lib/env";
import { batalkanPerubahan } from "../../lib/perubahan/batalkan";
import { sisaBudgetDari } from "../../lib/program/budget";
import { safeMessage } from "../../lib/safeMessage";
import { AlurTidakBoleh } from "../../lib/tugas/alur";
import { createKerjaRepo } from "../../lib/tugas/createRepo";
import type { ActionResult } from "./tugas/actions";

function segarkan() {
  revalidatePath("/");
  revalidatePath("/iklan");
}

/**
 * Batalkan perubahan langsung agen (jeda → nyalakan lagi, anggaran → nilai sebelum). Hanya pemilik;
 * pemilik diperiksa dulu, sebelum repo atau Meta disentuh. Polanya sama dengan `eksekusiPemilik`.
 */
export async function batalkanPerubahanAgen(id: string): Promise<ActionResult> {
  const session = await auth();
  if (!isOwner(session?.user?.email, getEnv().OWNER_EMAIL)) return { ok: false, error: "Belum login" };
  if (typeof id !== "string" || id.trim() === "") return { ok: false, error: "Perubahan tidak ditemukan" };
  try {
    const repos = await createKerjaRepo();
    await batalkanPerubahan(
      {
        config: repos.config,
        perubahan: repos.perubahan,
        aksi: repos.aksi,
        sisaBudget: sisaBudgetDari(repos.sheets),
        fetchImpl: fetch,
        now: () => new Date(),
      },
      id.trim(),
    );
    segarkan();
    return { ok: true };
  } catch (e) {
    if (e instanceof AlurTidakBoleh) return { ok: false, error: e.message };
    segarkan();
    return { ok: false, error: safeMessage(e) };
  }
}
