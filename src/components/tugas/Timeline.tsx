import { labelStatusKeputusan, labelStatusTugas } from "../../lib/tugas/status";
import { KEPUTUSAN_STATUS, TUGAS_STATUS, type KeputusanStatus, type Tugas, type TugasStatus } from "../../lib/tugas/types";
import type { LangkahTimeline } from "../../lib/tugas/timeline";
import { waktuLabel } from "../../lib/laporan/tampil";
import { card } from "../ui";

export function labelStatus(s: string): string {
  if ((KEPUTUSAN_STATUS as readonly string[]).includes(s)) return labelStatusKeputusan(s as KeputusanStatus);
  if ((TUGAS_STATUS as readonly string[]).includes(s)) return labelStatusTugas(s as TugasStatus);
  return s;
}

export const labelPelaku = (p: string) => (p === "pemilik" ? "Pemilik" : p);

export function Timeline({ lewat, belum }: { lewat: LangkahTimeline[]; belum: Tugas[] }) {
  return (
    <section aria-labelledby="h-timeline" className="flex flex-col gap-3">
      <h2 id="h-timeline" className="text-lg font-semibold">Timeline</h2>
      <div className={`${card} p-5`}>
        {lewat.length === 0 && belum.length === 0 ? (
          <p className="text-sm text-muted">Belum ada langkah tercatat.</p>
        ) : (
          <ol className="flex flex-col">
            {lewat.map((l, i) => (
              <li key={`l${i}`} className="flex gap-3 pb-4 text-sm">
                <span aria-hidden="true" className="mt-1.5 size-2.5 shrink-0 rounded-full bg-accent" />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-xs text-muted">{waktuLabel(l.waktu)} WIB</span>
                  <span className="break-words font-medium">{l.judul}</span>
                  <span className="break-words text-zinc-700">
                    {l.dari ? `${labelStatus(l.dari)} → ${labelStatus(l.ke)}` : `Dibuat sebagai ${labelStatus(l.ke)}`}
                    {" · "}
                    {labelPelaku(l.pelaku)}
                  </span>
                  {l.catatan && <span className="break-words text-muted">Catatan: {l.catatan}</span>}
                </div>
              </li>
            ))}
            {belum.map((t) => (
              <li key={t.id} className="flex gap-3 pb-4 text-sm text-muted">
                <span aria-hidden="true" className="mt-1.5 size-2.5 shrink-0 rounded-full border-2 border-zinc-300 bg-white" />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-xs">Belum selesai</span>
                  <span className="break-words font-medium text-ink">{t.judul}</span>
                  <span>{labelStatusTugas(t.status)}</span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
