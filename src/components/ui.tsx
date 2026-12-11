/** Kelas bersama agar semua halaman mengikuti gaya yang sama dengan prototipe. */

export const card = "rounded-xl border border-line bg-white";

export const field =
  "min-h-11 w-full rounded-lg border border-field bg-white px-3 text-sm font-normal text-ink disabled:bg-zinc-100 read-only:bg-zinc-100";

export const fieldLabel = "flex flex-col gap-1.5 text-[13px] font-semibold text-ink";

export const btnPrimary =
  "inline-flex min-h-11 items-center justify-center rounded-lg bg-accent px-[18px] text-sm font-semibold text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50";

export const btnSecondary =
  "inline-flex min-h-11 items-center justify-center rounded-lg border border-field bg-white px-[18px] text-sm font-semibold text-ink hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50";

export const checkbox = "size-[18px] accent-accent";

export const th = "border-b border-line px-4 py-3 text-left text-xs font-semibold text-muted";
export const td = "border-b border-line px-4 py-3 text-left";

const CHIP: Record<string, string> = {
  berhasil: "bg-green-100 text-green-800",
  gagal: "bg-red-100 text-red-800",
  dilewati: "bg-zinc-100 text-zinc-700",
  aktif: "bg-teal-100 text-teal-800",
  nonaktif: "bg-zinc-100 text-zinc-700",
};

export function Chip({ status, children }: { status: string; children?: React.ReactNode }) {
  const tone = CHIP[status.toLowerCase()] ?? "bg-zinc-100 text-zinc-700";
  return <span className={`rounded-md px-2 py-[3px] text-xs font-semibold ${tone}`}>{children ?? status}</span>;
}

export function PageHeader({ title, intro, aside }: { title: string; intro?: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        {intro && <p className="max-w-prose text-[15px] leading-relaxed text-muted">{intro}</p>}
      </div>
      {aside}
    </header>
  );
}
