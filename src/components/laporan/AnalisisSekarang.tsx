"use client";

import { useEffect, useState, useTransition } from "react";
import { Sparkles } from "lucide-react";
import { jalankanAnalisis } from "../../app/(admin)/laporan/actions";
import type { PeriodeAnalisis } from "../../lib/analisis/periode";
import { ErrorBox } from "../ErrorBox";
import { btnPrimary, btnSecondary, card, field } from "../ui";

/** Sama dengan batas klik ganda di server: setelah berhasil, tombol kirim nonaktif 10 menit. */
const JEDA_MS = 10 * 60 * 1000;

type Hasil = { ok: true; sesiUrl: string | null } | { ok: false; error: string };

/** Kirim ke `jalankanAnalisis` dengan status tunggu, hasil, dan jeda 10 menit setelah berhasil. */
function useJalankanAnalisis() {
  const [pending, start] = useTransition();
  const [hasil, setHasil] = useState<Hasil | null>(null);
  const [terkunci, setTerkunci] = useState(false);

  useEffect(() => {
    if (!terkunci) return;
    const t = setTimeout(() => setTerkunci(false), JEDA_MS);
    return () => clearTimeout(t);
  }, [terkunci]);

  function jalankan(input: { program: string; periode: PeriodeAnalisis }) {
    setHasil(null);
    start(async () => {
      try {
        const r = await jalankanAnalisis(input);
        setHasil(r);
        if (r.ok) setTerkunci(true);
      } catch {
        setHasil({ ok: false, error: "Gagal menghubungi server. Coba lagi" });
      }
    });
  }

  return { pending, hasil, terkunci, jalankan, reset: () => setHasil(null) };
}

function HasilAnalisis({ hasil }: { hasil: Hasil | null }) {
  if (!hasil) return null;
  if (!hasil.ok) return <ErrorBox>{hasil.error}</ErrorBox>;
  return (
    <p role="status" className="text-sm text-green-700">
      Analisis berjalan, sekitar 2–3 menit. Muat ulang halaman ini untuk melihat laporannya.
      {hasil.sesiUrl && (
        <>
          {" "}
          <a href={hasil.sesiUrl} target="_blank" rel="noopener noreferrer">Lihat prosesnya</a>
        </>
      )}
    </p>
  );
}

/** Tombol "Analisis sekarang" di kepala halaman Laporan, membuka panel pilihan program dan periode. */
export function AnalisisSekarang({ programs, siap }: { programs: { id: string; nama: string }[]; siap: boolean }) {
  const [buka, setBuka] = useState(false);
  const [periode, setPeriode] = useState<PeriodeAnalisis>("7 hari");
  const [program, setProgram] = useState<string>("semua");
  const { pending, hasil, terkunci, jalankan, reset } = useJalankanAnalisis();

  function pilihPeriode(p: PeriodeAnalisis) {
    setPeriode(p);
    reset();
    // "Semua program" hanya untuk 7 hari terakhir.
    if (p === "sejak tayang" && program === "semua" && programs[0]) setProgram(programs[0].id);
  }

  if (!siap) {
    return (
      <div className="flex flex-col items-end gap-1 print:hidden">
        <button type="button" disabled className={btnPrimary}>
          <Sparkles aria-hidden="true" className="size-4" />
          Analisis sekarang
        </button>
        <p className="text-xs text-muted">Belum disiapkan. Lihat docs/agen-setup.md</p>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col items-end gap-2 sm:w-auto print:hidden">
      <button
        type="button"
        aria-expanded={buka}
        aria-controls="panel-analisis"
        onClick={() => setBuka((b) => !b)}
        className={btnPrimary}
      >
        <Sparkles aria-hidden="true" className="size-4" />
        Analisis sekarang
      </button>
      {buka && (
        <form
          id="panel-analisis"
          onSubmit={(e) => {
            e.preventDefault();
            jalankan({ program, periode });
          }}
          className={`${card} flex w-full max-w-sm flex-col gap-3 p-4 text-sm`}
        >
          <label className="flex flex-col gap-1.5 text-[13px] font-medium" htmlFor="analisis-program">
            Program
            <select
              id="analisis-program"
              value={program}
              disabled={pending}
              onChange={(e) => {
                setProgram(e.target.value);
                reset();
              }}
              className={field}
            >
              {periode === "7 hari" && <option value="semua">Semua program aktif</option>}
              {programs.map((p) => (
                <option key={p.id} value={p.id}>{p.nama}</option>
              ))}
            </select>
          </label>
          <fieldset className="flex flex-col gap-1.5" disabled={pending}>
            <legend className="mb-1.5 text-[13px] font-medium">Periode</legend>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="analisis-periode"
                value="sejak tayang"
                checked={periode === "sejak tayang"}
                disabled={programs.length === 0}
                onChange={() => pilihPeriode("sejak tayang")}
              />
              Sejak iklan tayang (disarankan untuk iklan baru)
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="analisis-periode"
                value="7 hari"
                checked={periode === "7 hari"}
                onChange={() => pilihPeriode("7 hari")}
              />
              7 hari terakhir
            </label>
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={pending || terkunci} className={btnPrimary}>
              {pending ? "Menjalankan…" : "Jalankan analisis"}
            </button>
            <button type="button" onClick={() => setBuka(false)} className={btnSecondary}>
              Tutup
            </button>
          </div>
          <HasilAnalisis hasil={hasil} />
        </form>
      )}
    </div>
  );
}

/** Tombol di baris pengingat hari ke-4: langsung menganalisis program itu sejak iklan tayang. */
export function TombolPengingat({ program }: { program: string }) {
  const { pending, hasil, terkunci, jalankan } = useJalankanAnalisis();
  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        disabled={pending || terkunci}
        onClick={() => jalankan({ program, periode: "sejak tayang" })}
        className={btnSecondary}
      >
        {pending ? "Menjalankan…" : "Analisis sekarang"}
      </button>
      <HasilAnalisis hasil={hasil} />
    </div>
  );
}
