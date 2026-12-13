/**
 * Kunci per program: perubahan langsung agen (periksa → tulis → catat), Batalkan pemilik, dan Tayangkan kampanye
 * baru (plafon + tulisan ACTIVE) untuk satu program berjalan satu per satu, supaya dua permintaan bersamaan tidak
 * sama-sama lolos batas (iklan aktif terakhir, 72 jam, plafon budget). Peta antrean disimpan di `globalThis`:
 * Next.js bisa memuat modul ini lebih dari sekali (bundle server action dan bundle route handler), dan semuanya
 * harus memakai antrean yang sama. Kunci ini hanya berlaku di dalam satu proses; cukup karena Difund berjalan
 * sebagai satu container.
 */
const g = globalThis as typeof globalThis & { __difundAntreanProgram?: Map<string, Promise<void>> };
const antrean: Map<string, Promise<void>> = (g.__difundAntreanProgram ??= new Map());

export async function berurutan<T>(kunci: string, kerja: () => Promise<T>): Promise<T> {
  const sebelumnya = antrean.get(kunci) ?? Promise.resolve();
  const ini = sebelumnya.then(kerja);
  // Ekor antrean tidak pernah ditolak: galat satu permintaan tidak menahan permintaan berikutnya.
  const ekor = ini.then(
    () => undefined,
    () => undefined,
  );
  antrean.set(kunci, ekor);
  try {
    return await ini;
  } finally {
    if (antrean.get(kunci) === ekor) antrean.delete(kunci);
  }
}
