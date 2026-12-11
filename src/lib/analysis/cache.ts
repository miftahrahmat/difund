import type { Bahan } from "./bahan";
import { loadBahan } from "./bahan";

export const BAHAN_TTL_MS = 10 * 60 * 1000;

type Entry = { at: number; value: unknown };
const store = new Map<string, Entry>();

export function clearMemoForTests(): void {
  store.clear();
}

/** Simpan hasil `fn` selama ttlMs bila keep(hasil) benar. Galat tidak pernah disimpan. */
export async function memo<T>(
  key: string,
  ttlMs: number,
  fn: () => Promise<T>,
  keep: (v: T) => boolean,
): Promise<T> {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;
  if (hit) store.delete(key);
  const value = await fn();
  if (keep(value)) store.set(key, { at: Date.now(), value });
  return value;
}

function semuaOk(b: Bahan): boolean {
  return [b.konten, b.kelelahan, b.audiens, b.waktu, b.riwayat, b.donasi].every((s) => s.ok);
}

export function loadBahanCached(...args: Parameters<typeof loadBahan>): Promise<Bahan> {
  const { program, since, until } = args[0];
  return memo(`${program.id}|${since}|${until}`, BAHAN_TTL_MS, () => loadBahan(...args), semuaOk);
}
