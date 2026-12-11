"use server";

import { revalidatePath } from "next/cache";
import { auth } from "../../../auth";
import { isOwner } from "../../../lib/auth/isOwner";
import { safeMessage } from "../../../lib/safeMessage";
import { getEnv } from "../../../lib/env";
import { createConfigRepo } from "../../../lib/config/createRepo";
import { parseKampanyeText, parseProgramForm } from "../../../lib/config/forms";

export type ActionResult = { ok: true } | { ok: false; error: string };

async function owned(): Promise<boolean> {
  const session = await auth();
  return isOwner(session?.user?.email, getEnv().OWNER_EMAIL);
}

const message = safeMessage;

export async function saveProgram(form: FormData): Promise<ActionResult> {
  if (!(await owned())) return { ok: false, error: "Belum login" };
  const parsed = parseProgramForm(form);
  if (!parsed.ok) return parsed;
  // "ubah" hanya dari formulir program yang sudah ada; selain itu dianggap "tambah"
  // supaya ID yang sudah dipakai tidak tertimpa diam-diam.
  const mode = form.get("mode") === "ubah" ? "ubah" : "tambah";
  try {
    const repo = await createConfigRepo();
    if (mode === "tambah" && (await repo.programIds()).includes(parsed.program.id)) {
      return { ok: false, error: "ID program sudah dipakai" };
    }
    let program = parsed.program;
    if (mode === "ubah") {
      // Logo hanya diubah lewat unggah logo, jadi nilai lama dipertahankan.
      const lama = await repo.getProgram(program.id);
      if (lama) program = { ...program, logoFileId: lama.logoFileId };
    }
    await repo.upsertProgram(program);
    revalidatePath("/pengaturan");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

export async function saveKampanye(programId: string, raw: string): Promise<ActionResult> {
  if (!(await owned())) return { ok: false, error: "Belum login" };
  const lines = raw.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const id = lines[i].split(",")[0].trim();
    if (lines[i].trim() && !/^\d+$/.test(id)) {
      return { ok: false, error: `ID kampanye di baris ${i + 1} harus berupa angka: "${lines[i].trim()}"` };
    }
  }
  try {
    const repo = await createConfigRepo();
    await repo.setKampanye(programId, parseKampanyeText(programId, raw));
    revalidatePath("/pengaturan");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}
