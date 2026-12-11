import type { Bahan } from "./bahan";
import { loadBahan } from "./bahan";

/** Hasil lengkap (semua bagian ok, tanpa data pendukung yang gagal). */
export const BAHAN_TTL_MS = 10 * 60 * 1000;
/** Hasil sebagian: dicoba lagi lebih cepat agar bagian yang gagal pulih. */
export const BAHAN_PARTIAL_TTL_MS = 2 * 60 * 1000;

type Entry = { at: number; ttl: number; promise: Promise<unknown> };
const store = new Map<string, Entry>();

export function clearMemoForTests(): void {
  store.clear();
}

function sweep(now: number): void {
  for (const [k, e] of store) if (now - e.at >= e.ttl) store.delete(k);
}

/**
 * Simpan hasil `fn` selama ttlFor(hasil) ms (0 = jangan simpan). Panggilan identik yang
 * bersamaan berbagi satu promise. Galat tidak pernah disimpan.
 */
export function memo<T>(
  key: string,
  fn: () => Promise<T>,
  ttlFor: (v: T) => number,
): Promise<T> {
  const now = Date.now();
  const hit = store.get(key);
  if (hit && now - hit.at < hit.ttl) return hit.promise as Promise<T>;
  if (hit) store.delete(key);
  // ttl Infinity selama berjalan agar panggilan bersamaan berbagi promise.
  const entry: Entry = { at: now, ttl: Infinity, promise: undefined as unknown as Promise<unknown> };
  const promise = fn().then(
    (value) => {
      const ttl = ttlFor(value);
      if (store.get(key) === entry) {
        if (ttl > 0) {
          entry.at = Date.now();
          entry.ttl = ttl;
          sweep(entry.at);
        } else store.delete(key);
      }
      return value;
    },
    (err) => {
      if (store.get(key) === entry) store.delete(key);
      throw err;
    },
  );
  entry.promise = promise;
  store.set(key, entry);
  return promise;
}

export function loadBahanCached(...args: Parameters<typeof loadBahan>): Promise<Bahan> {
  const { program, campaignIds, since, until } = args[0];
  const key = `${program.id}|${since}|${until}|${program.metaResultActionType}|${[...campaignIds].sort().join(",")}`;
  return memo(key, () => loadBahan(...args), (b) => (b.lengkap ? BAHAN_TTL_MS : BAHAN_PARTIAL_TTL_MS));
}
