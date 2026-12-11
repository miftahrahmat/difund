/** Potongan kecil yang dipakai beberapa kartu bahan analisis. */

const nfFrek = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Frekuensi dengan satu desimal (3,4). */
export function frekuensi(n: number): string {
  return Number.isFinite(n) ? nfFrek.format(n) : "–";
}

/** Gambar mini iklan; kotak netral bila URL kosong. */
export function Thumb({ src, alt, size = 56 }: { src: string; alt: string; size?: number }) {
  const box = "shrink-0 rounded-lg border border-line bg-zinc-100";
  if (!src) {
    return <span aria-hidden="true" className={box} style={{ width: size, height: size }} />;
  }
  return (
    // Gambar mini dari CDN Meta; <img> biasa agar tidak perlu daftar domain di next.config.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      width={size}
      height={size}
      loading="lazy"
      referrerPolicy="no-referrer"
      className={`${box} object-cover`}
      style={{ width: size, height: size }}
    />
  );
}

export function LelahBadge() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
      <span aria-hidden="true" className="size-1.5 rounded-full bg-amber-500" />
      Mulai lelah
    </span>
  );
}
