import Link from "next/link";
import { LABEL_PEMANTAUAN, keputusanDariPemantauan } from "../../lib/aksi/usulan";
import type { Keputusan, KeputusanStatus, Tugas } from "../../lib/tugas/types";
import type { LangkahTimeline } from "../../lib/tugas/timeline";
import { labelStatusKeputusan, labelStatusTugas } from "../../lib/tugas/status";
import { paragraf, waktuLabel } from "../../lib/laporan/tampil";
import { Chip, PageHeader, btnSecondary, card } from "../ui";
import { KeputusanForm } from "./KeputusanForm";
import { KerjakanSekarang } from "./KerjakanSekarang";
import { Timeline } from "./Timeline";

export const NADA: Record<KeputusanStatus, string> = {
  usulan: "belum ada",
  dikonfirmasi: "aktif",
  ditolak: "dilewati",
};

export function KeputusanTidakAdaView() {
  return (
    <div className={`${card} flex flex-col items-start gap-3 p-6`}>
      <p className="text-sm text-muted">Tidak ditemukan atau datanya rusak</p>
      <Link href="/tugas" className={btnSecondary}>Kembali ke tugas</Link>
    </div>
  );
}

export function KeputusanDetailView({
  keputusan: k,
  namaProgram,
  tugas,
  lewat,
  belum,
  putaran,
  kerja,
}: {
  keputusan: Keputusan;
  namaProgram: string;
  tugas: Tugas[];
  lewat: LangkahTimeline[];
  belum: Tugas[];
  putaran: string;
  kerja?: { siap: boolean; jumlahSiap: number; alasan: string };
}) {
  return (
    <article className="flex flex-col gap-6">
      <PageHeader
        title={<span className="break-words">{k.teks}</span>}
        intro={`${namaProgram} · ${keputusanDariPemantauan(k) ? LABEL_PEMANTAUAN : k.rapatJudul || "Dicatat pemilik"} · dicatat ${waktuLabel(k.dibuat)}`}
        aside={<Chip status={NADA[k.status]}>{labelStatusKeputusan(k.status)}</Chip>}
      />
      {k.laporanId && (
        <p className="text-sm">
          Laporan terkait: <Link href={`/laporan/${k.laporanId}`} className="break-all">{k.laporanId}</Link>
        </p>
      )}

      {k.status === "usulan" ? (
        <section aria-labelledby="h-sunting" className={`${card} flex flex-col gap-4 p-5`}>
          <h2 id="h-sunting" className="text-lg font-semibold">Tinjau usulan</h2>
          <KeputusanForm mode="sunting" id={k.id} teks={k.teks} kutipan={k.kutipan} rencana={k.rencana} putaran={putaran} />
        </section>
      ) : (
        <>
          {kerja && k.status === "dikonfirmasi" && <KerjakanSekarang keputusanId={k.id} {...kerja} />}
          {k.kutipan && (
            <blockquote className="max-w-3xl border-l-4 border-line pl-4 text-[15px] text-zinc-700">
              {paragraf(k.kutipan).map((p, i) => (
                <p key={i} className="break-words leading-relaxed">{p}</p>
              ))}
            </blockquote>
          )}
          <section aria-labelledby="h-tugas" className="flex flex-col gap-3">
            <h2 id="h-tugas" className="text-lg font-semibold">Tugas</h2>
            {tugas.length === 0 ? (
              <p className="text-sm text-muted">Tidak ada tugas.</p>
            ) : (
              <ul className={`${card} divide-y divide-line`}>
                {tugas.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                    <div className="flex min-w-0 flex-col">
                      <Link href={`/tugas/${t.id}`} className="break-words font-medium">{t.judul}</Link>
                      <span className="text-xs text-muted">{t.jenis} · {t.peran}</span>
                    </div>
                    <span className="text-xs text-muted">{labelStatusTugas(t.status)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <Timeline lewat={lewat} belum={belum} />
        </>
      )}
    </article>
  );
}
