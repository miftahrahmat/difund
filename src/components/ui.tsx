/** Kelas dan komponen bersama agar semua halaman memakai gaya yang sama. */
import type { LucideIcon } from "lucide-react";

export const card = "rounded-2xl border border-line bg-white";

export const field =
  "min-h-10 w-full rounded-lg border border-line bg-white px-3 text-sm font-normal text-ink shadow-xs outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 disabled:bg-zinc-100 read-only:bg-zinc-50";

export const fieldLabel = "flex flex-col gap-1.5 text-[13px] font-medium text-ink";

export const btnPrimary =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-ink px-4 text-sm font-medium text-white no-underline hover:bg-zinc-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-40";

export const btnSecondary =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-line bg-white px-4 text-sm font-medium text-ink no-underline shadow-xs hover:bg-zinc-50 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40";

export const checkbox = "size-4 accent-accent";

export const th = "border-b border-line px-4 py-2.5 text-left text-xs font-medium text-muted";
export const td = "border-b border-line px-4 py-3 text-left";

const CHIP: Record<string, { box: string; dot: string }> = {
  berhasil: { box: "bg-green-50 text-green-700", dot: "bg-green-600" },
  aktif: { box: "bg-green-50 text-green-700", dot: "bg-green-600" },
  gagal: { box: "bg-red-50 text-red-700", dot: "bg-red-600" },
  dilewati: { box: "bg-zinc-100 text-zinc-600", dot: "bg-zinc-400" },
  nonaktif: { box: "bg-zinc-100 text-zinc-600", dot: "bg-zinc-400" },
  "belum ada": { box: "bg-amber-50 text-amber-700", dot: "bg-amber-500" },
};

export function Chip({ status, children }: { status: string; children?: React.ReactNode }) {
  const tone = CHIP[status.toLowerCase()] ?? CHIP.dilewati;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${tone.box}`}>
      <span aria-hidden="true" className={`size-1.5 rounded-full ${tone.dot}`} />
      {children ?? status}
    </span>
  );
}

export function PageHeader({
  title,
  intro,
  aside,
}: {
  title: React.ReactNode;
  intro?: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {intro && <p className="max-w-2xl text-sm leading-relaxed text-muted">{intro}</p>}
      </div>
      {aside && <div className="flex flex-wrap items-center gap-2">{aside}</div>}
    </header>
  );
}

export function CardHeader({
  title,
  sub,
  aside,
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 px-5 pb-3 pt-5">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {sub && <p className="text-xs text-muted">{sub}</p>}
      </div>
      {aside}
    </div>
  );
}

export type Tone = "violet" | "blue" | "orange" | "green" | "ink";
const TILE: Record<Tone, string> = {
  violet: "bg-accent text-white",
  blue: "bg-blue-600 text-white",
  orange: "bg-warm text-white",
  green: "bg-green-600 text-white",
  ink: "bg-ink text-white",
};
const SOFT: Record<Tone, string> = {
  violet: "bg-accent-soft text-accent",
  blue: "bg-blue-50 text-blue-600",
  orange: "bg-orange-50 text-orange-600",
  green: "bg-green-50 text-green-700",
  ink: "bg-zinc-100 text-ink",
};

export function IconTile({ icon: Icon, tone, soft = false }: { icon: LucideIcon; tone: Tone; soft?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${soft ? SOFT[tone] : TILE[tone]}`}
    >
      <Icon className="size-[18px]" strokeWidth={2} />
    </span>
  );
}

/** Grup kartu KPI dalam wadah abu-abu, seperti dasbor admin. */
export function KpiGroup({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <section
      aria-label={label}
      className="grid grid-cols-2 gap-1 rounded-2xl border border-line bg-zinc-50 p-1 xl:grid-cols-4"
    >
      {children}
    </section>
  );
}

export function Kpi({
  icon,
  tone,
  caption,
  title,
  value,
  note,
}: {
  icon: LucideIcon;
  tone: Tone;
  caption: string;
  title: string;
  value: string;
  note?: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-4 rounded-xl border border-line bg-white p-3 sm:p-4">
      <div className="flex items-center gap-3">
        <IconTile icon={icon} tone={tone} />
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-xs text-muted">{caption}</span>
          <span className="truncate text-sm font-medium">{title}</span>
        </div>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-xl font-semibold tabular-nums tracking-tight">{value}</span>
        {note && <span className="text-xs text-muted">{note}</span>}
      </div>
    </div>
  );
}
