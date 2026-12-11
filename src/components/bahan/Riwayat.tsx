import type { Activity } from "../../lib/meta/breakdowns";

const fmtWib = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Waktu Meta (mis. "2026-12-03T02:15:00+0000") -> epoch ms; NaN bila tak terbaca. */
function epoch(time: string): number {
  return Date.parse(time.replace(/([+-]\d{2})(\d{2})$/, "$1:$2"));
}

/** "3 Des 2026 09.15" dalam WIB. */
export function waktuWib(time: string): string {
  const t = epoch(time);
  if (Number.isNaN(t)) return time || "–";
  const p = Object.fromEntries(fmtWib.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return `${p.day} ${p.month} ${p.year} ${p.hour}.${p.minute}`;
}

const JENIS: Record<string, string> = {
  AD: "Iklan",
  ADGROUP: "Iklan",
  AD_SET: "Ad set",
  ADSET: "Ad set",
  CAMPAIGN: "Kampanye",
  ACCOUNT: "Akun",
  AD_ACCOUNT: "Akun",
};

export function Riwayat({ items }: { items: Activity[] }) {
  if (items.length === 0) {
    return <p className="px-5 pb-6 text-sm text-muted">Tidak ada perubahan di rentang ini.</p>;
  }
  const sorted = [...items].sort((a, b) => (epoch(b.time) || 0) - (epoch(a.time) || 0));
  return (
    <ol
      tabIndex={0}
      aria-label="Riwayat perubahan, terbaru di atas"
      className="max-h-[32rem] overflow-y-auto border-t border-line outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
    >
      {sorted.map((a, i) => {
        const jenis = JENIS[a.objectType.toUpperCase()] ?? a.objectType;
        return (
          <li
            key={`${a.time}-${i}`}
            className="flex flex-col gap-0.5 border-b border-line px-5 py-2.5 text-[13px] last:border-b-0 sm:flex-row sm:items-baseline sm:gap-4"
          >
            <time dateTime={a.time} className="w-36 shrink-0 whitespace-nowrap text-xs tabular-nums text-muted">
              {waktuWib(a.time)}
            </time>
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="break-words font-medium">{a.label || a.type || "–"}</span>
              {(a.objectName || jenis) && (
                <span className="break-words text-xs text-muted">
                  {[jenis, a.objectName].filter(Boolean).join(" · ")}
                </span>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
