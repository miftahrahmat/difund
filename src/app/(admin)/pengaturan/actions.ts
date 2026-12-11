"use server";

import { revalidatePath } from "next/cache";
import { auth } from "../../../auth";
import { isOwner } from "../../../lib/auth/isOwner";
import { safeMessage } from "../../../lib/safeMessage";
import { getEnv } from "../../../lib/env";
import { createConfigRepo } from "../../../lib/config/createRepo";
import { createGoogleDriveGateway } from "../../../lib/drive/gateway";
import { folderDifund } from "../../../lib/drive/folder";
import { jenisGambar } from "../../../lib/drive/gambar";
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
      program = { ...program, logoFileId: await repo.getLogoFileId(program.id) };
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

const MAKS_LOGO = 2 * 1024 * 1024;
const EKSTENSI = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" } as const;

export async function unggahLogo(fd: FormData): Promise<ActionResult> {
  if (!(await owned())) return { ok: false, error: "Belum login" };
  const programId = String(fd.get("programId") ?? "");
  const berkas = fd.get("logo");
  try {
    const repo = await createConfigRepo();
    const program = await repo.getProgram(programId);
    if (!program) return { ok: false, error: "Program tidak ditemukan" };
    if (!(berkas instanceof File) || berkas.size === 0) return { ok: false, error: "Logo harus PNG, JPEG, atau WebP" };
    if (berkas.size > MAKS_LOGO) return { ok: false, error: "Logo maksimal 2 MB" };
    const data = Buffer.from(await berkas.arrayBuffer());
    const jenis = jenisGambar(data);
    if (!jenis) return { ok: false, error: "Logo harus PNG, JPEG, atau WebP" };
    const gw = await createGoogleDriveGateway();
    const indukId = await folderDifund(gw, ["Logo"]);
    const { id } = await gw.unggah({ nama: `${program.id}-logo.${EKSTENSI[jenis]}`, mimeType: jenis, data, indukId });
    await repo.upsertProgram({ ...program, logoFileId: id });
    revalidatePath("/pengaturan");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

/** Melepas logo dari program. Berkas di Drive tidak dihapus. */
export async function hapusLogo(fd: FormData): Promise<ActionResult> {
  if (!(await owned())) return { ok: false, error: "Belum login" };
  const programId = String(fd.get("programId") ?? "");
  try {
    const repo = await createConfigRepo();
    const program = await repo.getProgram(programId);
    if (!program) return { ok: false, error: "Program tidak ditemukan" };
    await repo.upsertProgram({ ...program, logoFileId: "" });
    revalidatePath("/pengaturan");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}
