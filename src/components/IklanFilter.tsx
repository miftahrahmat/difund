"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

const select =
  "min-h-9 rounded-full border border-line bg-white px-3 text-[13px] font-medium text-ink shadow-xs outline-none focus:border-accent disabled:opacity-60";

export function IklanFilter({
  programs,
  programId,
  months,
  month,
}: {
  programs: { id: string; nama: string }[];
  programId: string;
  months: { value: string; label: string }[];
  month: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const go = (p: string, m: string) =>
    start(() => router.push(`/iklan?program=${encodeURIComponent(p)}${m ? `&bulan=${m}` : ""}`));
  return (
    <div className="flex flex-wrap items-center gap-2" aria-busy={pending}>
      <label className="sr-only" htmlFor="f-program">Program</label>
      <select id="f-program" className={select} value={programId} disabled={pending} onChange={(e) => go(e.target.value, "")}>
        {programs.map((p) => (
          <option key={p.id} value={p.id}>{p.nama}</option>
        ))}
      </select>
      <label className="sr-only" htmlFor="f-bulan">Bulan</label>
      <select
        id="f-bulan"
        className={select}
        value={month}
        disabled={pending || months.length === 0}
        onChange={(e) => go(programId, e.target.value)}
      >
        {months.length === 0 && <option value="">Belum ada tab bulan</option>}
        {months.map((m) => (
          <option key={m.value} value={m.value}>{m.label}</option>
        ))}
      </select>
      {pending && <span className="text-xs text-muted">Memuat…</span>}
    </div>
  );
}
