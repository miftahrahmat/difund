const DASH = "–";

export function rankingLabel(v: string): string {
  if (v === "ABOVE_AVERAGE") return "Di atas rata-rata";
  if (v === "AVERAGE") return "Rata-rata";
  const m = /^BELOW_AVERAGE_(\d+)$/.exec(v);
  if (m) return `Di bawah rata-rata (${m[1]}% terbawah)`;
  return DASH;
}

export function genderLabel(v: string): string {
  if (v === "male") return "Laki-laki";
  if (v === "female") return "Perempuan";
  return "Tidak diketahui";
}

function titleCase(s: string): string {
  return s
    .split("_")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

export function placementLabel(platform: string, position: string): string {
  const prefix = `${platform}_`;
  const pos = position.startsWith(prefix) ? position.slice(prefix.length) : position;
  return `${titleCase(platform)} · ${titleCase(pos)}`;
}

const CTA: Record<string, string> = {
  DONATE_NOW: "Donasi Sekarang",
  LEARN_MORE: "Selengkapnya",
};

export function ctaLabel(v: string): string {
  if (!v) return DASH;
  return CTA[v] ?? titleCase(v);
}
