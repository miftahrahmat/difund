import Link from "next/link";
import { createConfigRepo } from "../../lib/config/createRepo";
import type { LogEntry, Program } from "../../lib/config/types";
import { LoadError } from "../../components/loadError";
import { Chip, PageHeader, card, td, th } from "../../components/ui";
import { attentionLogs, scheduledRunMissing } from "./attention";

export const dynamic = "force-dynamic";

function fmtWaktu(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" }) + " WIB";
}

function fmtHariIni(now: Date): string {
  return now.toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

async function load(): Promise<{ programs: Program[]; logs: LogEntry[] }> {
  const repo = await createConfigRepo();
  const [programs, logs] = await Promise.all([repo.listPrograms(), repo.recentLogs(200)]);
  return { programs, logs };
}

export default async function Beranda() {
  const now = new Date();
  let data: Awaited<ReturnType<typeof load>>;
  try {
    data = await load();
  } catch (e) {
    return (
      <Shell now={now}>
        <LoadError error={e} />
      </Shell>
    );
  }
  const { programs, logs } = data;
  const nama = (id: string) =>
    id === "-" ? "Semua program" : (programs.find((p) => p.id === id)?.nama ?? id);
  // recentLogs terurut dari terbaru; ambil entri pertama per program.
  const lastPer = new Map<string, LogEntry>();
  for (const l of logs) if (!lastPer.has(l.programId)) lastPer.set(l.programId, l);
  const perhatian = attentionLogs(logs, now);
  const missed = scheduledRunMissing(logs, now);

  const terakhir = [...lastPer.values()].filter((l) => l.programId !== "-");
  const berhasil = terakhir.filter((l) => l.status === "berhasil").length;
  const aktif = programs.filter((p) => p.aktif).length;

  return (
    <Shell now={now}>
      <section aria-label="Ringkasan" className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
        <Stat label="Tarikan terakhir" value={`${berhasil} / ${terakhir.length}`} note="program berhasil ditarik" href="/tarik" />
        <Stat label="Program aktif" value={`${aktif}`} note={`dari ${programs.length} program terdaftar`} href="/pengaturan" />
        <Stat
          label="Perlu perhatian"
          value={`${perhatian.length + (missed ? 1 : 0)}`}
          note="dalam 7 hari terakhir"
          tone={perhatian.length + (missed ? 1 : 0) > 0 ? "text-red-800" : "text-accent"}
        />
      </section>

      <div className="flex flex-wrap items-start gap-5">
        <section className={`${card} min-w-0 flex-[3_1_420px] overflow-hidden`}>
          <div className="flex items-center justify-between px-4 pb-2 pt-4">
            <h2 className="text-base font-semibold">Tarikan terakhir</h2>
            <Link href="/tarik" className="text-[13px]">
              Tarik manual
            </Link>
          </div>
          {lastPer.size === 0 ? (
            <p className="px-4 pb-4 text-sm text-muted">Belum ada tarikan data.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    <th scope="col" className={`${th} w-[44%]`}>Program</th>
                    <th scope="col" className={`${th} w-[36%]`}>Waktu</th>
                    <th scope="col" className={`${th} w-[20%]`}>Status</th>
                  </tr>
                </thead>
                <tbody className="[&_tr:last-child>*]:border-b-0">
                  {[...lastPer.values()].map((l) => (
                    <tr key={l.programId}>
                      <th scope="row" className={`${td} font-medium`}>{nama(l.programId)}</th>
                      <td className={`${td} text-muted`}>{fmtWaktu(l.waktu)}</td>
                      <td className={td}>
                        <Chip status={l.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="flex min-w-0 flex-[2_1_320px] flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4">
          <h2 className="text-base font-semibold text-red-800">Perlu perhatian</h2>
          {perhatian.length === 0 && !missed ? (
            <p className="text-sm text-red-900">Tidak ada kegagalan dalam 7 hari terakhir.</p>
          ) : (
            <ul className="flex flex-col gap-3 text-sm text-red-900 [&>li+li]:border-t [&>li+li]:border-red-200 [&>li+li]:pt-3">
              {missed && (
                <li className="flex flex-col gap-1">
                  <span className="font-semibold">Tarikan otomatis hari ini belum tercatat</span>
                  <span className="text-red-800">
                    Periksa Scheduled Task di Coolify (atau layanan cron kalau memakai Docker Compose).
                  </span>
                </li>
              )}
              {perhatian.map((l, i) => (
                <li key={i} className="flex flex-col gap-1">
                  <span className="font-semibold">
                    {nama(l.programId)} · {fmtWaktu(l.waktu)}
                  </span>
                  <span className="text-xs text-red-800">
                    Rentang {l.tanggalMulai} s/d {l.tanggalSelesai}
                  </span>
                  <span className="break-words text-red-800">{l.pesan}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Shell>
  );
}

function Stat({
  label,
  value,
  note,
  href,
  tone = "text-muted",
}: {
  label: string;
  value: string;
  note: string;
  href?: string;
  tone?: string;
}) {
  const body = (
    <>
      <span className="text-[13px] text-muted">{label}</span>
      <span className="text-[28px] font-bold leading-tight">{value}</span>
      <span className={`text-[13px] ${tone}`}>{note}</span>
    </>
  );
  const cls = `${card} flex flex-col gap-2 p-[18px] text-ink no-underline`;
  return href ? (
    <Link href={href} className={`${cls} hover:border-field hover:text-ink`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

function Shell({ now, children }: { now: Date; children: React.ReactNode }) {
  return (
    <div className="flex max-w-[1100px] flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] text-muted">{fmtHariIni(now)}</span>
        <PageHeader title="Beranda" />
      </div>
      {children}
    </div>
  );
}
