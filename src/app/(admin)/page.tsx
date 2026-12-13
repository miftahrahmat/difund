import Link from "next/link";
import {
  Banknote,
  ChartLine,
  HandCoins,
  ListPlus,
  Receipt,
  RefreshCw,
  Settings2,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import { auth } from "../../auth";
import { createSheetsContext } from "../../lib/config/createRepo";
import type { LogEntry, Program } from "../../lib/config/types";
import { monthTabName, yesterdayJakarta } from "../../lib/dates";
import { getEnv } from "../../lib/env";
import { angka, bagi, rupiahAtauStrip, rupiahRingkas } from "../../lib/format";
import { PerubahanRepo } from "../../lib/perubahan/repo";
import type { PerubahanAgen as Perubahan } from "../../lib/perubahan/types";
import { combineDays, loadProgramMonth, type ProgramMonth } from "../../lib/report/dashboard";
import { LoadError } from "../../components/loadError";
import { DailyChart } from "../../components/DailyChart";
import { PerubahanAgen } from "../../components/PerubahanAgen";
import { CardHeader, Chip, IconTile, Kpi, KpiGroup, card, td, th, type Tone } from "../../components/ui";
import { attentionLogs, scheduledRunMissing, tarikanTerakhir } from "./attention";

export const dynamic = "force-dynamic";

function fmtWaktu(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" }) + " WIB";
}

function salam(now: Date): string {
  const h = Number(now.toLocaleString("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", hour12: false }));
  if (h < 11) return "Selamat pagi";
  if (h < 15) return "Selamat siang";
  if (h < 18) return "Selamat sore";
  return "Selamat malam";
}

async function load(
  monthStart: string,
  now: Date,
): Promise<{ programs: Program[]; logs: LogEntry[]; perProgram: ProgramMonth[]; perubahan: Perubahan[] }> {
  const { gw, repo } = await createSheetsContext();
  const sejak = new Date(now.getTime() - 14 * 86_400_000).toISOString();
  const [programs, logs, perubahan] = await Promise.all([
    repo.listPrograms(),
    repo.recentLogs(200),
    new PerubahanRepo(gw, getEnv().CONFIG_SPREADSHEET_ID).list({ sejak }),
  ]);
  const perProgram = await Promise.all(
    programs.filter((p) => p.aktif).map((p) => loadProgramMonth(gw, p, monthStart)),
  );
  return { programs, logs, perProgram, perubahan };
}

const ACTIONS: { href: string; icon: LucideIcon; tone: Tone; title: string; sub: string }[] = [
  { href: "/iklan", icon: ChartLine, tone: "violet", title: "Lihat data iklan", sub: "Angka harian per program" },
  { href: "/tarik", icon: RefreshCw, tone: "blue", title: "Tarik data manual", sub: "Isi hari yang terlewat" },
  { href: "/pengaturan", icon: Settings2, tone: "orange", title: "Atur kampanye", sub: "Peta program ↔ kampanye" },
  { href: "/pengaturan#tambah", icon: ListPlus, tone: "green", title: "Tambah program", sub: "Spreadsheet & question baru" },
];

export default async function Beranda() {
  const now = new Date();
  const session = await auth();
  const firstName = (session?.user?.name ?? "").split(" ")[0];
  const yesterday = yesterdayJakarta(now);
  const monthStart = `${yesterday.slice(0, 7)}-01`;
  const bulan = monthTabName(monthStart);

  let data: Awaited<ReturnType<typeof load>>;
  try {
    data = await load(monthStart, now);
  } catch (e) {
    return (
      <div className="flex flex-col gap-6">
        <Greeting text={`${salam(now)}${firstName ? `, ${firstName}` : ""}`} sub="Data belum bisa dimuat." />
        <LoadError error={e} />
      </div>
    );
  }
  const { programs, logs, perProgram, perubahan } = data;
  const nama = (id: string) =>
    id === "-" ? "Semua program" : (programs.find((p) => p.id === id)?.nama ?? id);

  const lastPer = tarikanTerakhir(logs);
  const perhatian = attentionLogs(logs, now);
  const missed = scheduledRunMissing(logs, now);
  const nPerhatian = perhatian.length + (missed ? 1 : 0);

  const months = perProgram.flatMap((p) => (p.month ? [p.month] : []));
  const all = combineDays(months);
  const s = all.sums;
  const chartDays = all.days.filter((d) => d.date <= yesterday);

  return (
    <div className="flex flex-col gap-6">
      <Greeting
        text={`${salam(now)}${firstName ? `, ${firstName}` : ""}`}
        sub={
          <>
            Ringkasan {bulan} dari {perProgram.length} program aktif.{" "}
            {nPerhatian > 0 ? (
              <a href="#perhatian">{nPerhatian} hal perlu perhatian</a>
            ) : (
              "Tidak ada yang perlu perhatian."
            )}
          </>
        }
      />

      <section aria-label="Pintasan" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {ACTIONS.map((a) => (
          <Link
            key={a.title}
            href={a.href}
            className={`${card} flex items-center gap-3 p-3 text-ink sm:p-4 no-underline transition-shadow hover:text-ink hover:shadow-sm`}
          >
            <IconTile icon={a.icon} tone={a.tone} soft />
            <span className="flex min-w-0 flex-col">
              <span className="text-sm font-medium">{a.title}</span>
              <span className="hidden truncate text-xs text-muted sm:block">{a.sub}</span>
            </span>
          </Link>
        ))}
      </section>

      <KpiGroup label={`Ringkasan ${bulan}`}>
        <Kpi icon={Banknote} tone="ink" caption={`${bulan} · semua program`} title="Biaya iklan" value={rupiahRingkas(s.biaya)} />
        <Kpi
          icon={HandCoins}
          tone="orange"
          caption="Dari website"
          title="Raihan donasi"
          value={rupiahRingkas(s.raihanWeb)}
          note={`ROAS ${bagi(s.raihanWeb, s.biaya)?.toFixed(2).replace(".", ",") ?? "–"}×`}
        />
        <Kpi icon={Receipt} tone="violet" caption="Donasi berhasil" title="Transaksi" value={angka(s.transaksi)} note={`dari ${angka(s.isiForm)} isi form`} />
        <Kpi
          icon={UserPlus}
          tone="green"
          caption="Donatur pertama kali"
          title="Donatur baru"
          value={angka(s.donaturBaru)}
          note={`${rupiahAtauStrip(bagi(s.biaya, s.donaturBaru))} per donor`}
        />
      </KpiGroup>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <section className={`${card} xl:col-span-2`}>
          <CardHeader
            title="Biaya iklan vs raihan donasi"
            sub={`Harian, ${bulan}, semua program aktif`}
            aside={<Link href="/iklan" className="text-[13px]">Per program</Link>}
          />
          <DailyChart data={chartDays.map((d) => ({ day: d.day, biaya: d.biaya, raihan: d.raihanWeb }))} />
        </section>

        <section id="perhatian" className={`${card} flex flex-col`}>
          <CardHeader title="Perlu perhatian" sub="7 hari terakhir" />
          <div className="flex flex-col gap-3 px-5 pb-5">
            {nPerhatian === 0 && <p className="text-sm text-muted">Tidak ada kegagalan dalam 7 hari terakhir.</p>}
            {missed && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm">
                <p className="font-medium text-red-800">Tarikan otomatis hari ini belum tercatat</p>
                <p className="text-red-700">Periksa Scheduled Task di Coolify.</p>
              </div>
            )}
            {perhatian.slice(0, 6).map((l, i) => (
              <div key={i} className="rounded-xl border border-line p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{nama(l.programId)}</span>
                  <Chip status={l.status} />
                </div>
                <p className="text-xs text-muted">
                  {fmtWaktu(l.waktu)} · {l.jenis === "meta" ? "Aksi Meta" : `${l.tanggalMulai} s/d ${l.tanggalSelesai}`}
                </p>
                <p className="mt-1 break-words text-red-700">{l.pesan}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      <PerubahanAgen perubahan={perubahan} namaProgram={Object.fromEntries(programs.map((p) => [p.id, p.nama]))} />

      <section className={`${card} overflow-hidden`}>
        <CardHeader title="Program" sub={`${bulan} · ${perProgram.length} program aktif`} />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-zinc-50/80">
              <tr>
                <th scope="col" className={th}>Program</th>
                <th scope="col" className={`${th} text-right`}>Biaya iklan</th>
                <th scope="col" className={`${th} text-right`}>Raihan web</th>
                <th scope="col" className={`${th} text-right`}>ROAS</th>
                <th scope="col" className={`${th} text-right`}>Cost/donor</th>
                <th scope="col" className={th}>Tarikan terakhir</th>
              </tr>
            </thead>
            <tbody className="[&_tr:last-child>*]:border-b-0">
              {perProgram.length === 0 && (
                <tr>
                  <td colSpan={6} className={`${td} text-muted`}>
                    Belum ada program aktif. <Link href="/pengaturan">Tambahkan di Pengaturan</Link>.
                  </td>
                </tr>
              )}
              {perProgram.map(({ program: p, month: m, error }) => {
                const ps = m?.sums;
                const log = lastPer.get(p.id);
                return (
                  <tr key={p.id} className="hover:bg-zinc-50">
                    <th scope="row" className={`${td} font-medium`}>
                      <Link href={`/iklan?program=${encodeURIComponent(p.id)}`} className="text-ink hover:text-accent">
                        {p.nama}
                      </Link>
                      {error && <span className="block text-xs font-normal text-red-700">Spreadsheet tidak terbaca</span>}
                      {!error && !m && <span className="block text-xs font-normal text-muted">Belum ada tab {bulan}</span>}
                    </th>
                    <td className={`${td} text-right tabular-nums`}>{ps ? rupiahRingkas(ps.biaya) : "–"}</td>
                    <td className={`${td} text-right tabular-nums`}>{ps ? rupiahRingkas(ps.raihanWeb) : "–"}</td>
                    <td className={`${td} text-right tabular-nums`}>
                      {ps ? `${bagi(ps.raihanWeb, ps.biaya)?.toFixed(2).replace(".", ",") ?? "–"}×` : "–"}
                    </td>
                    <td className={`${td} text-right tabular-nums`}>{ps ? rupiahAtauStrip(bagi(ps.biaya, ps.donaturBaru)) : "–"}</td>
                    <td className={td}>
                      {log ? (
                        <span className="flex flex-wrap items-center gap-2">
                          <Chip status={log.status} />
                          <span className="text-xs text-muted">{fmtWaktu(log.waktu)}</span>
                        </span>
                      ) : (
                        <Chip status="belum ada">belum pernah</Chip>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Greeting({ text, sub }: { text: string; sub: React.ReactNode }) {
  return (
    <header className="flex flex-col gap-1">
      <h1 className="text-2xl font-semibold tracking-tight">{text}</h1>
      <p className="text-sm text-muted">{sub}</p>
    </header>
  );
}
