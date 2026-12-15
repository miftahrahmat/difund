"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Sparkles } from "lucide-react";
import { jalankanAnalisis, type HasilAnalisis } from "../../app/(admin)/laporan/actions";
import type { PeriodeAnalisis } from "../../lib/analisis/periode";
import { ErrorBox } from "../ErrorBox";
import { btnPrimary, btnSecondary, card, field } from "../ui";

/** Sama dengan batas klik ganda di server: setelah berhasil, pilihan yang sama nonaktif 10 menit. */
const JEDA_MS = 10 * 60 * 1000;

type Pilihan = { program: string; periode: PeriodeAnalisis };

/** Kunci per pilihan, sama bentuknya dengan kunci batas di server. */
export function kunciPilihan(p: Pilihan): string {
  return `${p.program}|${p.periode}`;
}

/**
 * Kirim ke `jalankanAnalisis` dengan status tunggu dan hasil. Setelah berhasil, hanya pilihan
 * (program dan periode) yang sama yang terkunci 10 menit; pilihan lain tetap bisa dikirim.
 */
function useJalankanAnalisis() {
  const [pending, start] = useTransition();
  const [hasil, setHasil] = useState<HasilAnalisis | null>(null);
  const [terkunci, setTerkunci] = useState<string[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    const daftar = timer.current;
    return () => daftar.forEach(clearTimeout);
  }, []);

  function kunci(k: string) {
    setTerkunci((d) => (d.includes(k) ? d : [...d, k]));
    timer.current.push(setTimeout(() => setTerkunci((d) => d.filter((x) => x !== k)), JEDA_MS));
  }

  function jalankan(input: Pilihan) {
    setHasil(null);
    start(async () => {
      try {
        const r = await jalankanAnalisis(input);
        setHasil(r);
        if (r.ok) kunci(kunciPilihan(input));
      } catch {
        setHasil({ ok: false, error: "Gagal menghubungi server. Coba lagi" });
      }
    });
  }

  return {
    pending,
    hasil,
    terkunci: (p: Pilihan) => terkunci.includes(kunciPilihan(p)),
    jalankan,
    reset: () => setHasil(null),
  };
}

function PesanHasil({ hasil }: { hasil: HasilAnalisis | null }) {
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
  // Bawaan spek: "sejak tayang" untuk satu program; tanpa program aktif hanya "7 hari" untuk semua.
  const [periode, setPeriode] = useState<PeriodeAnalisis>(programs.length ? "sejak tayang" : "7 hari");
  const [program, setProgram] = useState<string>(programs[0]?.id ?? "semua");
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
      {/* Selalu dirender (disembunyikan saat tertutup) agar pilihan tetap tersimpan. */}
      <form
        id="panel-analisis"
        hidden={!buka}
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
          <button type="submit" disabled={pending || terkunci({ program, periode })} className={btnPrimary}>
            {pending ? "Menjalankan…" : "Jalankan analisis"}
          </button>
          <button type="button" onClick={() => setBuka(false)} className={btnSecondary}>
            Tutup
          </button>
        </div>
        <PesanHasil hasil={hasil} />
      </form>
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
        disabled={pending || terkunci({ program, periode: "sejak tayang" })}
        onClick={() => jalankan({ program, periode: "sejak tayang" })}
        className={btnSecondary}
      >
        {pending ? "Menjalankan…" : "Analisis sekarang"}
      </button>
      <PesanHasil hasil={hasil} />
    </div>
  );
}
