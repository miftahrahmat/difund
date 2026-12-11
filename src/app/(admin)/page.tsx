import { createConfigRepo } from "../../lib/config/createRepo";
import type { LogEntry, Program } from "../../lib/config/types";
import { LoadError } from "../../components/loadError";
import { attentionLogs, scheduledRunMissing } from "./attention";

export const dynamic = "force-dynamic";

const STATUS_STYLE: Record<string, string> = {
  berhasil: "bg-green-100 text-green-800",
  gagal: "bg-red-100 text-red-800",
  dilewati: "bg-gray-100 text-gray-700",
};

function fmtWaktu(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" }) + " WIB";
}

async function load(): Promise<{ programs: Program[]; logs: LogEntry[] }> {
  const repo = await createConfigRepo();
  const [programs, logs] = await Promise.all([repo.listPrograms(), repo.recentLogs(200)]);
  return { programs, logs };
}

export default async function Beranda() {
  let data: Awaited<ReturnType<typeof load>>;
  try {
    data = await load();
  } catch (e) {
    return (
      <Shell>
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
  const now = new Date();
  const perhatian = attentionLogs(logs, now);
  const missed = scheduledRunMissing(logs, now);

  return (
    <Shell>
      <section className="rounded border border-gray-200 p-4">
        <h2 className="mb-3 font-semibold">Tarikan terakhir</h2>
        {lastPer.size === 0 ? (
          <p className="text-sm text-gray-600">Belum ada tarikan data.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {[...lastPer.values()].map((l) => (
              <li key={l.programId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span className="font-medium">{nama(l.programId)}</span>
                <span className="flex items-center gap-2 text-gray-600">
                  {fmtWaktu(l.waktu)}
                  <span className={`rounded px-2 py-0.5 text-xs ${STATUS_STYLE[l.status] ?? ""}`}>{l.status}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded border border-red-200 bg-red-50 p-4">
        <h2 className="mb-3 font-semibold text-red-800">Perlu perhatian</h2>
        {perhatian.length === 0 && !missed ? (
          <p className="text-sm text-red-700">Tidak ada kegagalan dalam 7 hari terakhir.</p>
        ) : (
          <ul className="space-y-2 text-sm text-red-800">
            {missed && (
              <li className="font-medium">
                Tarikan otomatis hari ini belum tercatat
                <div className="font-normal text-red-700">
                  Periksa layanan cron: docker compose --env-file .env -f deploy/docker-compose.yml logs cron
                </div>
              </li>
            )}
            {perhatian.map((l, i) => (
              <li key={i}>
                <span className="font-medium">{nama(l.programId)}</span> · {fmtWaktu(l.waktu)} · {l.tanggalMulai} s/d{" "}
                {l.tanggalSelesai}
                <div className="break-words text-red-700">{l.pesan}</div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-2xl font-semibold">Beranda</h1>
      {children}
    </div>
  );
}
