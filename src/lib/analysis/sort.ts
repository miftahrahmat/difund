import type { KontenIklan } from "./bahan";

export type SortKey = "spend" | "result" | "costPerResult" | "ctr" | "cpc" | "frequency" | "hookRate" | "holdRate";

function nilai(k: KontenIklan, key: SortKey): number | null {
  switch (key) {
    case "spend":
    case "result":
    case "frequency":
      return k[key];
    default:
      return k.metrics[key];
  }
}

/** Urutkan salinan daftar iklan. Nilai null selalu di akhir, apa pun arahnya. */
export function sortKonten(items: KontenIklan[], key: SortKey, dir: "asc" | "desc"): KontenIklan[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...items].sort((x, y) => {
    const a = nilai(x, key);
    const b = nilai(y, key);
    if (a === null && b === null) return 0;
    if (a === null) return 1;
    if (b === null) return -1;
    return (a - b) * sign;
  });
}
