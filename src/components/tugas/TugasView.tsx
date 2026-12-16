import Link from "next/link";
import type { Keputusan, Riwayat, Tugas, TugasStatus } from "../../lib/tugas/types";
import type { KolomPapan } from "../../lib/tugas/papan";
import { labelStatusKeputusan, labelStatusTugas } from "../../lib/tugas/status";
import { paragraf, waktuLabel } from "../../lib/laporan/tampil";
import { Chip, PageHeader, btnPrimary, btnSecondary, card } from "../ui";
import { NADA } from "./KeputusanView";
import { jenisMeta } from "../../lib/aksi/types";
import { LABEL_PEMANTAUAN, keputusanDariPemantauan, tugasDariPemantauan } from "../../lib/aksi/usulan";
import type { KartuMetaData } from "../../lib/aksi/kartu";
import type { VersiPaket, VersiVideo } from "../../lib/konten/paket";
import { ErrorBox } from "../ErrorBox";
import { KartuMeta } from "./KartuMeta";
import { PaketKonten } from "./PaketKonten";
import { PaketVideo } from "./PaketVideo";
import { PersetujuanForm } from "./PersetujuanForm";
import { labelPelaku, labelStatus } from "./Timeline";

const KOLOM: KolomPapan[] = ["Antre", "Dikerjakan", "Revisi", "Menunggu kamu", "Selesai"];

const NADA_TUGAS: Record<TugasStatus, string> = {
  antre: "dilewati",
  dikerjakan: "dilewati",
  revisi: "belum ada",
  "menunggu persetujuan": "belum ada",
  disetujui: "aktif",
  dibatalkan: "dilewati",
};

const nama = (n: Record<string, string>, id: string) => n[id] ?? id;

function BarisTugas({ t, namaProgram }: { t: Tugas; namaProgram: Record<string, string> }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
      <div className="flex min-w-0 flex-col">
        <Link href={`/tugas/${t.id}`} className="break-words font-medium">{t.judul}</Link>
        <span className="break-words text-xs text-muted">{t.jenis} · {t.peran} · {nama(namaProgram, t.programId)}</span>
      </div>
      <Chip status={NADA_TUGAS[t.status]}>{labelStatusTugas(t.status)}</Chip>
    </li>
  );
}

export type KeputusanRingkas = { keputusan: Keputusan; disetujui: number; total: number };

export function TugasOverviewView({
  usulan,
  menunggu,
  papan,
  keputusan,
  namaProgram,
}: {
  usulan: Keputusan[];
  menunggu: Tugas[];
  papan: Record<KolomPapan, Tugas[]>;
  keputusan: KeputusanRingkas[];
  namaProgram: Record<string, string>;
}) {
  const jumlah = usulan.length + menunggu.length;
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Tugas & rapat"
        intro="Keputusan rapat dan pekerjaan agen."
        aside={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/tugas/pesan" className={btnPrimary}>Pesan konten</Link>
            <Link href="/tugas/keputusan/baru" className={btnSecondary}>Catat keputusan</Link>
          </div>
        }
      />

      <section aria-labelledby="h-menunggu" className="flex flex-col gap-3">
        <h2 id="h-menunggu" className="text-lg font-semibold">Menunggu kamu ({jumlah})</h2>
        {jumlah === 0 ? (
          <p className="text-sm text-muted">Tidak ada yang menunggu kamu.</p>
        ) : (
          <ul className={`${card} divide-y divide-line`}>
            {usulan.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                <div className="flex min-w-0 flex-col">
                  <Link href={`/tugas/keputusan/${k.id}`} className="break-words font-medium">{k.teks}</Link>
                  <span className="break-words text-xs text-muted">Usulan keputusan · {keputusanDariPemantauan(k) ? LABEL_PEMANTAUAN : k.rapatJudul || "Dicatat pemilik"} · {nama(namaProgram, k.programId)}</span>
                </div>
              </li>
            ))}
            {menunggu.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                <div className="flex min-w-0 flex-col">
                  <Link href={`/tugas/${t.id}`} className="break-words font-medium">{t.judul}</Link>
                  <span className="break-words text-xs text-muted">
                    Tugas menunggu persetujuan{tugasDariPemantauan(t) ? ` · ${LABEL_PEMANTAUAN}` : ""} · {t.peran} · {nama(namaProgram, t.programId)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="h-papan" className="flex flex-col gap-3">
        <h2 id="h-papan" className="text-lg font-semibold">Papan</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {KOLOM.map((kol) => (
            <div key={kol} className="flex min-w-0 flex-col gap-2 rounded-2xl bg-zinc-50 p-3">
              <h3 className="px-1 text-sm font-semibold">{kol} <span className="font-normal text-muted">({papan[kol].length})</span></h3>
              {papan[kol].length === 0 ? (
                <p className="px-1 text-xs text-muted">Kosong</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {papan[kol].map((t) => (
                    <li key={t.id} className={`${card} flex min-w-0 flex-col gap-0.5 p-3 text-sm`}>
                      <Link href={`/tugas/${t.id}`} className="break-words font-medium">{t.judul}</Link>
                      <span className="break-words text-xs text-muted">{t.peran} · {nama(namaProgram, t.programId)}</span>
                      <span className="break-words text-xs text-muted">{t.jenis}</span>
                      {tugasDariPemantauan(t) && <span className="break-words text-xs text-muted">{LABEL_PEMANTAUAN}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="h-keputusan" className="flex flex-col gap-3">
        <h2 id="h-keputusan" className="text-lg font-semibold">Keputusan</h2>
        {keputusan.length === 0 ? (
          <p className="text-sm text-muted">Belum ada keputusan.</p>
        ) : (
          <ul className={`${card} divide-y divide-line`}>
            {keputusan.map(({ keputusan: k, disetujui, total }) => (
              <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                <div className="flex min-w-0 flex-col">
                  <Link href={`/tugas/keputusan/${k.id}`} className="break-words font-medium">{k.teks}</Link>
                  <span className="break-words text-xs text-muted">
                    {nama(namaProgram, k.programId)} · {waktuLabel(k.dibuat)}
                    {total > 0 && ` · ${disetujui} dari ${total} tugas disetujui`}
                  </span>
                </div>
                <Chip status={NADA[k.status]}>{labelStatusKeputusan(k.status)}</Chip>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export function TugasTidakAdaView() {
  return (
    <div className={`${card} flex flex-col items-start gap-3 p-6`}>
      <p className="text-sm text-muted">Tidak ditemukan atau datanya rusak</p>
      <Link href="/tugas" className="text-sm">Kembali ke tugas</Link>
    </div>
  );
}

export function TugasDetailView({
  tugas: t,
  namaProgram,
  keputusan,
  induk,
  sub,
  riwayat,
  putaran,
  paket,
  paketVideo,
  galatPaket,
  briefAsal,
  kartu,
  galatKartu,
}: {
  tugas: Tugas;
  namaProgram: string;
  keputusan: Keputusan | null;
  induk: Tugas | null;
  sub: Tugas[];
  riwayat: Riwayat[];
  putaran: string;
  /** Hanya untuk tugas `konten gambar`; undefined = tidak ditampilkan. */
  paket?: VersiPaket[];
  /** Hanya untuk tugas `konten video`. */
  paketVideo?: VersiVideo[];
  galatPaket?: string;
  /** Brief untuk tugas `konten gambar`: sub-tugas brief saudara, atau induk. */
  briefAsal?: { judul: string; isi: string } | null;
  /** Hanya untuk tugas Meta (iklan baru, jeda iklan, ubah anggaran, ubah target). */
  kartu?: KartuMetaData | null;
  galatKartu?: string;
}) {
  const hasil = paragraf(t.hasil);
  return (
    <article className="flex flex-col gap-6">
      <PageHeader
        title={<span className="break-words">{t.judul}</span>}
        intro={`${t.jenis} · ${t.peran} · ${namaProgram}`}
        aside={<Chip status={NADA_TUGAS[t.status]}>{labelStatusTugas(t.status)}</Chip>}
      />
      {keputusan && (
        <p className="text-sm">
          Keputusan asal: <Link href={`/tugas/keputusan/${keputusan.id}`} className="break-words">{keputusan.teks}</Link>
        </p>
      )}
      {tugasDariPemantauan(t) && <p className="text-sm text-muted">{LABEL_PEMANTAUAN}</p>}
      {induk && (
        <p className="text-sm">
          Tugas induk: <Link href={`/tugas/${induk.id}`} className="break-words">{induk.judul}</Link>
        </p>
      )}

      {/* Hanya sub-tugas buatan agen yang punya isi; tugas dari keputusan cukup judul dan keputusan asalnya. */}
      {t.isi.trim() !== "" && (
        <section aria-labelledby="h-isi" className="flex flex-col gap-2">
          <h2 id="h-isi" className="text-lg font-semibold">Isi tugas</h2>
          <div className="flex max-w-3xl flex-col gap-2 text-[15px]">
            {paragraf(t.isi).map((p, i) => (
              <p key={i} className="break-words leading-relaxed">{p}</p>
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="h-hasil" className="flex flex-col gap-2">
        <h2 id="h-hasil" className="text-lg font-semibold">Hasil</h2>
        {hasil.length === 0 ? (
          <p className="text-sm text-muted">Belum ada hasil</p>
        ) : (
          <div className={`${card} flex max-w-3xl flex-col gap-3 p-5 text-[15px]`}>
            {hasil.map((p, i) => (
              <p key={i} className="break-words leading-relaxed">{p}</p>
            ))}
          </div>
        )}
        {t.catatanPemilik && (
          <p className="max-w-3xl break-words text-sm text-muted">Catatan revisi terakhir: {t.catatanPemilik}</p>
        )}
      </section>

      {jenisMeta(t.jenis) && (galatKartu ? (
        <section aria-labelledby="h-meta" className="flex flex-col gap-3">
          <h2 id="h-meta" className="text-lg font-semibold">Pemasangan di Meta</h2>
          <ErrorBox>{galatKartu}</ErrorBox>
        </section>
      ) : kartu ? (
        <KartuMeta tugasId={t.id} statusTugas={t.status} data={kartu} />
      ) : null)}

      {sub.length > 0 && (
        <section aria-labelledby="h-sub" className="flex flex-col gap-3">
          <h2 id="h-sub" className="text-lg font-semibold">Sub-tugas</h2>
          <ul className={`${card} divide-y divide-line`}>
            {sub.map((s) => (
              <BarisTugas key={s.id} t={s} namaProgram={{ [s.programId]: namaProgram }} />
            ))}
          </ul>
        </section>
      )}

      {(t.jenis === "konten gambar" || t.jenis === "konten video") && (galatPaket ? (
        <section aria-labelledby="h-paket" className="flex flex-col gap-3">
          <h2 id="h-paket" className="text-lg font-semibold">Paket konten</h2>
          <ErrorBox>{galatPaket}</ErrorBox>
        </section>
      ) : paketVideo ? (
        <PaketVideo versi={paketVideo} />
      ) : paket ? (
        <PaketKonten versi={paket} brief={briefAsal ?? null} />
      ) : null)}

      <section aria-labelledby="h-setuju" className="flex flex-col gap-3">
        <h2 id="h-setuju" className="text-lg font-semibold">Persetujuan</h2>
        <div className={`${card} p-5`}>
          {t.status === "disetujui" || t.status === "dibatalkan" ? (
            <p className="text-sm text-muted">Tugas ini sudah {labelStatusTugas(t.status).toLowerCase()}.</p>
          ) : (
            <>
            {t.jenis === "konten video" && t.status === "menunggu persetujuan" && (
              <p className="mb-3 text-sm font-medium">
                Video memakai suara AI. Dengarkan sampai habis, dan pastikan izin foto orang yang wajahnya jelas.
              </p>
            )}
            <PersetujuanForm
              id={t.id}
              status={t.status}
              putaran={putaran}
              tanpaSetujui={jenisMeta(t.jenis)}
              iklanDisiapkan={!!kartu?.aksi?.meta.adId && kartu.aksi.status !== "selesai" && kartu.aksi.status !== "diarsipkan"}
            />
            </>
          )}
        </div>
      </section>

      <section aria-labelledby="h-riwayat" className="flex flex-col gap-3">
        <h2 id="h-riwayat" className="text-lg font-semibold">Riwayat</h2>
        <div className={`${card} p-5`}>
          {riwayat.length === 0 ? (
            <p className="text-sm text-muted">Belum ada riwayat.</p>
          ) : (
            <ul className="flex flex-col gap-3 text-sm">
              {riwayat.map((r, i) => (
                <li key={i} className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-xs text-muted">{waktuLabel(r.waktu)} WIB</span>
                  <span className="break-words">
                    {r.dari ? `${labelStatus(r.dari)} → ${labelStatus(r.ke)}` : `Dibuat sebagai ${labelStatus(r.ke)}`} · {labelPelaku(r.pelaku)}
                  </span>
                  {r.catatan && <span className="break-words text-muted">Catatan: {r.catatan}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </article>
  );
}
