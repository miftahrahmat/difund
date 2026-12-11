import type { Program } from "./types";

/** Slug program = isian khusus di Pengaturan, atau ID program bila kosong. */
export function slugProgram(p: Pick<Program, "id" | "metabaseProgramParam">): string {
  return p.metabaseProgramParam || p.id;
}

export function urlHalamanProgram(p: Pick<Program, "id" | "metabaseProgramParam">): string {
  return `https://www.amalsholeh.com/${slugProgram(p)}`;
}
