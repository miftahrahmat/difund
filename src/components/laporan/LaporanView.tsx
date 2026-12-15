import Link from "next/link";
import { ExternalLink } from "lucide-react";
import type { Laporan, LaporanStatus } from "../../lib/laporan/types";
import { labelStatus } from "../../lib/laporan/status";
import { paragraf, periodeLabel, waktuLabel } from "../../lib/laporan/tampil";
import { Chip, PageHeader, btnSecondary, card, td, th } from "../ui";
import { CetakButton } from "./CetakButton";
import { StatusForm } from "./StatusForm";

// Chip bawaan hanya mengenal nama status lama; petakan ke nada warnanya.
const NADA: Record<LaporanStatus, string> = {
  draf: "belum ada",
  "siap dibahas": "aktif",
  "sudah dibahas": "dilewati",
};

export function StatusChip({ status }: { status: LaporanStatus }) {
  return <Chip status={NADA[status]}>{labelStatus(status)}</Chip>;
}

const FILTER: { label: string; status?: LaporanStatus }[] = [
  { label: "Semua" },
  { label: "Siap dibahas", status: "siap dibahas" },
  { label: "Draf", status: "draf" },
  { label: "Sudah dibahas", status: "sudah dibahas" },
];

export function DaftarLaporanView({
  laporan,
  namaProgram,
  status,
  aside,
  pengingat,
}: {
  laporan: Laporan[];
  namaProgram: Record<string, string>;
  status?: LaporanStatus;
  /** Isi kanan kepala halaman, mis. tombol Analisis sekarang. */
  aside?: React.ReactNode;
  /** Pengingat iklan hari ke-4, ditampilkan di atas filter. */
  pengingat?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Laporan analisis" intro="Laporan dari Claude untuk dibahas di rapat." aside={aside} />
      {pengingat}
      <nav aria-label="Filter status" className="flex flex-wrap gap-2">
        {FILTER.map((f) => {
          const aktif = f.status === status;
          return (
            <Link
              key={f.label}
              href={f.status ? `/laporan?status=${encodeURIComponent(f.status)}` : "/laporan"}
              aria-current={aktif ? "page" : undefined}
              className={`inline-flex min-h-9 items-center rounded-full border px-3.5 text-[13px] font-medium no-underline ${
                aktif ? "border-ink bg-ink text-white hover:text-white" : "border-line bg-white text-ink hover:bg-zinc-50"
              }`}
            >
              {f.label}
            </Link>
          );
        })}
      </nav>
      {laporan.length === 0 ? (
        <div className={`${card} p-6`}>
          <p className="text-sm text-muted">
            Belum ada laporan. Laporan dibuat Claude setiap Senin pagi, atau klik Analisis sekarang. Penyiapan ada di docs/agen-setup.md.
          </p>
        </div>
      ) : (
        <section className={`${card} overflow-x-auto`}>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <th className={th}>Judul</th>
                <th className={th}>Program</th>
                <th className={th}>Periode</th>
                <th className={th}>Status</th>
                <th className={th}>Dibuat</th>
              </tr>
            </thead>
            <tbody>
              {laporan.map((l) => (
                <tr key={l.id}>
                  <td className={`${td} min-w-48 max-w-xs font-medium`}>
                    <Link href={`/laporan/${l.id}`} className="break-words">{l.judul}</Link>
                  </td>
                  <td className={`${td} max-w-48 break-words`}>{namaProgram[l.programId] ?? l.programId}</td>
                  <td className={`${td} whitespace-nowrap`}>{periodeLabel(l.dari, l.sampai)}</td>
                  <td className={`${td} whitespace-nowrap`}><StatusChip status={l.status} /></td>
                  <td className={`${td} whitespace-nowrap text-muted`}>{waktuLabel(l.dibuat)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}

export function LaporanTidakAdaView() {
  return (
    <div className={`${card} flex flex-col items-start gap-3 p-6`}>
      <p className="text-sm text-muted">Laporan tidak ditemukan atau datanya rusak.</p>
      <Link href="/laporan" className={btnSecondary}>Kembali ke daftar laporan</Link>
    </div>
  );
}

function Paragraf({ teks, className = "" }: { teks: string; className?: string }) {
  return (
    <>
      {paragraf(teks).map((p, i) => (
        <p key={i} className={`break-words leading-relaxed ${className}`}>{p}</p>
      ))}
    </>
  );
}

export function DetailLaporanView({ laporan: l, namaProgram }: { laporan: Laporan; namaProgram: string }) {
  const bulan = l.sampai.slice(0, 7);
  return (
    <article className="flex flex-col gap-6 print:gap-4">
      <PageHeader
        title={<span className="break-words">{l.judul}</span>}
        intro={`${namaProgram} · ${periodeLabel(l.dari, l.sampai)} · dibuat ${waktuLabel(l.dibuat)}`}
        aside={
          <>
            <StatusChip status={l.status} />
            <CetakButton />
            <Link
              href={`/tugas/keputusan/baru?laporan=${encodeURIComponent(l.id)}&program=${encodeURIComponent(l.programId)}`}
              className={`${btnSecondary} print:hidden`}
            >
              Catat keputusan dari laporan ini
            </Link>
            <Link
              href={`/iklan?program=${encodeURIComponent(l.programId)}&bulan=${bulan}`}
              className={`${btnSecondary} print:hidden`}
            >
              <ExternalLink aria-hidden="true" className="size-4" />
              Lihat Data iklan
            </Link>
          </>
        }
      />
      <StatusForm id={l.id} status={l.status} />

      <section aria-labelledby="h-ringkasan" className="flex max-w-3xl flex-col gap-2 text-[15px]">
        <h2 id="h-ringkasan" className="text-lg font-semibold">Ringkasan</h2>
        <Paragraf teks={l.isi.ringkasan} />
      </section>

      <section aria-labelledby="h-temuan" className="flex flex-col gap-3">
        <h2 id="h-temuan" className="text-lg font-semibold">Temuan</h2>
        <ol className="flex flex-col gap-3">
          {l.isi.temuan.map((t, i) => (
            <li key={i} className={`${card} flex gap-4 p-5 print:break-inside-avoid`}>
              <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent">
                {i + 1}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-2 text-sm">
                <h3 className="break-words text-[15px] font-semibold">{t.judul}</h3>
                <Paragraf teks={t.isi} />
                {t.angka.length > 0 && (
                  <dl className="mt-1 flex flex-wrap gap-x-6 gap-y-2">
                    {t.angka.map((a, j) => (
                      <div key={j} className="flex min-w-0 flex-col">
                        <dt className="break-words text-xs text-muted">{a.label}</dt>
                        <dd className="break-words font-medium tabular-nums">{a.nilai}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            </li>
          ))}
        </ol>
      </section>

      {l.isi.usulan.length > 0 && (
        <section aria-labelledby="h-usulan" className="flex flex-col gap-3">
          <h2 id="h-usulan" className="text-lg font-semibold">Usulan tindakan</h2>
          <ol className="flex list-decimal flex-col gap-3 pl-6 marker:font-semibold">
            {l.isi.usulan.map((u, i) => (
              <li key={i} className="pl-1 text-sm print:break-inside-avoid">
                <p className="break-words font-semibold">{u.judul}</p>
                <Paragraf teks={u.alasan} className="text-zinc-700" />
              </li>
            ))}
          </ol>
        </section>
      )}
    </article>
  );
}
