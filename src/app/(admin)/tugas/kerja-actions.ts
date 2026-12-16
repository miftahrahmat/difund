"use server";

import { auth } from "../../../auth";
import { catatPicu, cekBatas } from "../../../lib/analisis/batas";
import { pemicuKerjaSiap, picuRutin } from "../../../lib/analisis/pemicu";
import { isOwner } from "../../../lib/auth/isOwner";
import { getEnv } from "../../../lib/env";
import { safeMessage } from "../../../lib/safeMessage";
import { createKerjaRepo } from "../../../lib/tugas/createRepo";
import { alasanBelumSiap, tugasSiapDikerjakan } from "../../../lib/tugas/siap";

export type HasilKerja = { ok: true; sesiUrl: string | null } | { ok: false; error: string };

/** Kunci yang sedang memicu: menutup celah klik serentak sebelum `catatPicu` tercatat. */
const sedangMemicu = new Set<string>();

/** Menyuruh agen mengerjakan tugas konten sebuah keputusan sekarang. Id dari klien divalidasi penuh di sini. */
export async function kerjakanSekarang(keputusanId: unknown): Promise<HasilKerja> {
  const session = await auth();
  const env = getEnv();
  if (!isOwner(session?.user?.email, env.OWNER_EMAIL)) return { ok: false, error: "Belum login" };

  try {
    if (typeof keputusanId !== "string" || keputusanId === "" || keputusanId.length > 100) {
      return { ok: false, error: "Keputusan tidak ditemukan" };
    }
    const id = env.KERJA_TRIGGER_ID;
    const token = env.KERJA_TRIGGER_TOKEN;
    if (!pemicuKerjaSiap(env) || !id || !token) {
      return {
        ok: false,
        error: "Tombol belum disiapkan: isi KERJA_TRIGGER_ID dan KERJA_TRIGGER_TOKEN di Coolify",
      };
    }

    const r = await createKerjaRepo();
    const k = await r.keputusan.get(keputusanId);
    if (!k) return { ok: false, error: "Keputusan tidak ditemukan" };
    if (k.status === "usulan" || k.status === "ditolak") return { ok: false, error: "Keputusan belum dikonfirmasi" };

    const sekarang = new Date();
    const semua = await r.tugas.list({ keputusanId: k.id });
    if (tugasSiapDikerjakan(semua, sekarang).length === 0) {
      return { ok: false, error: alasanBelumSiap(semua, sekarang) };
    }

    const kunci = `kerja|${k.id}`;
    const sisa = cekBatas(kunci, sekarang.getTime());
    if (sisa > 0) {
      const menit = Math.max(1, Math.ceil(sisa / 60_000));
      return { ok: false, error: `Keputusan ini baru dijalankan. Tunggu ${menit} menit lagi` };
    }

    if (sedangMemicu.has(kunci)) return { ok: false, error: "Keputusan ini sedang dijalankan. Tunggu sebentar" };
    sedangMemicu.add(kunci);
    try {
      const hasil = await picuRutin(JSON.stringify({ keputusanId: k.id }), {
        id,
        token,
        nama: { id: "KERJA_TRIGGER_ID", token: "KERJA_TRIGGER_TOKEN" },
      });
      if (!hasil.ok) return hasil;
      catatPicu(kunci, sekarang.getTime());
      return { ok: true, sesiUrl: hasil.sesiUrl };
    } finally {
      sedangMemicu.delete(kunci);
    }
  } catch (e) {
    return { ok: false, error: safeMessage(e) };
  }
}
