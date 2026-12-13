import { Suspense } from "react";
import Link from "next/link";
import {
  Banknote,
  ExternalLink,
  Eye,
  HandCoins,
  MousePointerClick,
  NotebookPen,
  Receipt,
  UserPlus,
  Users,
} from "lucide-react";
import { createSheetsContext } from "../../../lib/config/createRepo";
import { monthRange } from "../../../lib/analysis/bahan";
import { yesterdayJakarta } from "../../../lib/dates";
import { getEnv } from "../../../lib/env";
import { angka, bagi, persen, rupiahAtauStrip, rupiahRingkas } from "../../../lib/format";
import { PerubahanRepo } from "../../../lib/perubahan/repo";
import type { PerubahanAgen as Perubahan } from "../../../lib/perubahan/types";
import { loadProgramMonth, type ProgramMonth } from "../../../lib/report/dashboard";
import { LoadError } from "../../../components/loadError";
import { ErrorBox } from "../../../components/ErrorBox";
import { DailyChart } from "../../../components/DailyChart";
import { DailyTable } from "../../../components/DailyTable";
import { BahanAnalisis, BahanSkeleton } from "../../../components/bahan/BahanAnalisis";
import { IklanFilter } from "../../../components/IklanFilter";
import { PerubahanAgen } from "../../../components/PerubahanAgen";
import { CardHeader, Kpi, KpiGroup, PageHeader, btnPrimary, btnSecondary, card } from "../../../components/ui";

export const dynamic = "force-dynamic";

const INTRO = "Angka harian dari spreadsheet laporan program, sama seperti yang ditulis oleh tarikan data.";

export default async function DataIklan({
  searchParams,
}: {
  searchParams: Promise<{ program?: string; bulan?: string }>;
}) {
  const sp = await searchParams;
  let programs: { id: string; nama: string }[] = [];
  let data: ProgramMonth | null = null;
  let perubahan: Perubahan[] = [];
  try {
    const { gw, repo } = await createSheetsContext();
    const all = await repo.listPrograms();
    programs = [...all.filter((p) => p.aktif), ...all.filter((p) => !p.aktif)].map((p) => ({ id: p.id, nama: p.nama }));
    const program = all.find((p) => p.id === sp.program) ?? all.find((p) => p.aktif) ?? all[0];
    if (program) {
      const month = sp.bulan && /^\d{4}-\d{2}$/.test(sp.bulan) ? `${sp.bulan}-01` : null;
      const sejak = new Date(Date.now() - 14 * 86_400_000).toISOString();
      [data, perubahan] = await Promise.all([
        loadProgramMonth(gw, program, month),
        new PerubahanRepo(gw, getEnv().CONFIG_SPREADSHEET_ID).list({ programId: program.id, sejak }),
      ]);
    }
  } catch (e) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Data iklan" intro={INTRO} />
        <LoadError error={e} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Data iklan" intro={INTRO} />
        <div className={`${card} flex flex-col items-start gap-3 p-6`}>
          <p className="text-sm text-muted">Belum ada program. Tambahkan program dulu di Pengaturan.</p>
          <Link href="/pengaturan" className={btnPrimary}>Buka Pengaturan</Link>
        </div>
      </div>
    );
  }

  const { program, tabs, month, error } = data;
  const sheetUrl = `https://docs.google.com/spreadsheets/d/${program.spreadsheetId}/edit`;
  const filter = (
    <>
      <IklanFilter
        programs={programs}
        programId={program.id}
        months={tabs.map((t) => ({ value: t.month.slice(0, 7), label: t.title }))}
        month={month ? month.month.slice(0, 7) : ""}
      />
      <a href={sheetUrl} target="_blank" rel="noreferrer" className={`${btnSecondary} min-h-9 px-3.5 text-[13px]`}>
        <ExternalLink aria-hidden="true" className="size-3.5" />
        Spreadsheet
      </a>
    </>
  );

  if (error || !month) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={program.nama} intro={INTRO} aside={filter} />
        {error ? (
          <ErrorBox>Gagal membaca spreadsheet program: {error}</ErrorBox>
        ) : (
          <div className={`${card} flex flex-col items-start gap-3 p-6`}>
            <p className="text-sm text-muted">
              Spreadsheet program ini belum punya tab bulan. Jalankan tarik data sekali; tab bulan dibuat otomatis.
            </p>
            <Link href="/tarik" className={btnPrimary}>Tarik data</Link>
          </div>
        )}
        <PerubahanAgen perubahan={perubahan} />
      </div>
    );
  }

  // Bulan berjalan: tampilkan sampai kemarin saja (data hari ini belum ditarik).
  const yesterday = yesterdayJakarta();
  const days =
    month.month.slice(0, 7) === yesterday.slice(0, 7)
      ? month.days.filter((d) => d.date <= yesterday)
      : month.days;
  const s = month.sums;
  const range = monthRange(month.month, yesterday);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={program.nama} intro={`${month.tab} · ${INTRO}`} aside={filter} />

      <KpiGroup label="Ringkasan biaya dan hasil">
        <Kpi icon={Banknote} tone="ink" caption={month.tab} title="Biaya iklan" value={rupiahRingkas(s.biaya)} />
        <Kpi
          icon={HandCoins}
          tone="orange"
          caption="Dari website (Metabase)"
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

      <KpiGroup label="Ringkasan jangkauan dan klik">
        <Kpi icon={Users} tone="blue" caption="Orang unik sebulan" title="Jangkauan" value={angka(month.jangkauanBulanan)} />
        <Kpi icon={Eye} tone="blue" caption="Total tampil" title="Tayangan" value={angka(s.tayangan)} />
        <Kpi
          icon={MousePointerClick}
          tone="violet"
          caption="Klik tautan"
          title="Klik"
          value={angka(s.klik)}
          note={`CTR ${persen(bagi(s.klik, s.tayangan))} · ${rupiahAtauStrip(bagi(s.biaya, s.klik))}/klik`}
        />
        <Kpi
          icon={NotebookPen}
          tone="orange"
          caption="Lead di website"
          title="Isi form"
          value={angka(s.isiForm)}
          note={`${rupiahAtauStrip(bagi(s.biaya, s.isiForm))} per lead`}
        />
      </KpiGroup>

      <section className={card}>
        <CardHeader title="Biaya iklan vs raihan donasi" sub={`Harian, ${month.tab}. Arahkan kursor ke grafik untuk melihat angka.`} />
        <DailyChart data={days.map((d) => ({ day: d.day, biaya: d.biaya, raihan: d.raihanWeb }))} />
      </section>

      <section className={`${card} overflow-hidden`}>
        <CardHeader
          title="Data harian"
          sub="Rasio dihitung ulang dari angka sumber. Baris Total: jangkauan = jangkauan bulanan dari Meta."
        />
        <DailyTable days={days} sums={s} reach={month.jangkauanBulanan} />
      </section>

      <PerubahanAgen perubahan={perubahan} />

      {range && (
        <Suspense fallback={<BahanSkeleton />}>
          <BahanAnalisis program={program} since={range.since} until={range.until} />
        </Suspense>
      )}
    </div>
  );
}
