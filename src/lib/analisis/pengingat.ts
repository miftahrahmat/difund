import type { ConfigRepo } from "../config/repo";
import type { Program } from "../config/types";
import type { LaporanRepo } from "../laporan/repo";
import { fetchStrukturIklan } from "../meta/pantau";
import { cariPengingat, hariIniJakarta, type Pengingat } from "./periode";

type DepsPengingat = {
  config: Pick<ConfigRepo, "listPrograms" | "listKampanye">;
  laporan: Pick<LaporanRepo, "list">;
  fetchImpl?: typeof fetch;
  now?: () => Date;
};

/** ID kampanye Meta yang dibersihkan seperti `susunPantau`: trim, buang kosong, unik. */
function bersihkanId(ids: string[]): string[] {
  return [...new Set(ids.map((id) => id.trim()).filter((id) => id !== ""))];
}

/**
 * Program yang iklan aktif terbarunya sudah hari ke-4 sampai ke-7 dan belum dianalisis, umur terbesar dulu.
 * Satu panggilan struktur Meta per program aktif yang punya kampanye. Tidak pernah melempar: galat konfigurasi
 * atau daftar laporan memberi `[]`, galat Meta pada satu program hanya menghilangkan pengingat program itu.
 * Pemanggil memakai `hariIniJakarta(now)` untuk "hari ini"; di sini `now` dipakai dengan cara yang sama.
 */
export async function muatPengingat(d: DepsPengingat): Promise<Pengingat[]> {
  try {
    const hariIni = hariIniJakarta((d.now ?? (() => new Date()))());
    const [programs, kampanye, laporan] = await Promise.all([
      d.config.listPrograms(),
      d.config.listKampanye(),
      d.laporan.list(),
    ]);

    const idPerProgram = new Map<string, string[]>();
    for (const k of kampanye) {
      const daftar = idPerProgram.get(k.programId) ?? [];
      daftar.push(k.metaCampaignId);
      idPerProgram.set(k.programId, daftar);
    }

    const kandidat = programs
      .filter((p: Program) => p.aktif)
      .map((p) => ({ program: p, ids: bersihkanId(idPerProgram.get(p.id) ?? []) }))
      .filter((k) => k.ids.length > 0);

    const hasil = await Promise.allSettled(
      kandidat.map(async ({ program, ids }) => {
        const struktur = await fetchStrukturIklan(ids, d.fetchImpl);
        return cariPengingat({ id: program.id, nama: program.nama }, struktur, laporan, hariIni);
      }),
    );

    return hasil
      .flatMap((h) => (h.status === "fulfilled" && h.value ? [h.value] : []))
      .sort((a, b) => b.umur - a.umur);
  } catch {
    return [];
  }
}
