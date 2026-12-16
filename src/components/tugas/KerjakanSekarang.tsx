"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Play } from "lucide-react";
import { kerjakanSekarang, type HasilKerja } from "../../app/(admin)/tugas/kerja-actions";
import { ErrorBox } from "../ErrorBox";
import { btnPrimary } from "../ui";

/** Sama dengan batas klik ganda di server: setelah berhasil, tombol nonaktif 10 menit. */
const JEDA_MS = 10 * 60 * 1000;

/** Tombol "Kerjakan sekarang" di halaman keputusan: menyuruh agen mengerjakan tugas konten yang sudah siap. */
export function KerjakanSekarang({
  keputusanId,
  siap,
  jumlahSiap,
  alasan,
}: {
  keputusanId: string;
  siap: boolean;
  jumlahSiap: number;
  alasan: string;
}) {
  const [pending, start] = useTransition();
  const [hasil, setHasil] = useState<HasilKerja | null>(null);
  const [terkunci, setTerkunci] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function jalankan() {
    setHasil(null);
    start(async () => {
      try {
        const r = await kerjakanSekarang(keputusanId);
        setHasil(r);
        if (r.ok) {
          setTerkunci(true);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => setTerkunci(false), JEDA_MS);
        }
      } catch {
        setHasil({ ok: false, error: "Gagal menghubungi server. Coba lagi" });
      }
    });
  }

  if (!siap) {
    return (
      <div className="flex flex-col items-start gap-1 print:hidden">
        <button type="button" disabled className={btnPrimary}>
          <Play aria-hidden="true" className="size-4" />
          Kerjakan sekarang
        </button>
        <p className="text-xs text-muted">Belum disiapkan. Lihat docs/agen-setup.md</p>
      </div>
    );
  }

  if (jumlahSiap === 0) {
    return <p className="text-sm text-muted print:hidden">{alasan}</p>;
  }

  return (
    <div className="flex flex-col items-start gap-2 print:hidden">
      <button type="button" disabled={pending || terkunci} onClick={jalankan} className={btnPrimary}>
        <Play aria-hidden="true" className="size-4" />
        {pending ? "Menjalankan…" : `Kerjakan sekarang (${jumlahSiap} tugas siap)`}
      </button>
      <p className="text-xs text-muted">
        Agen mengerjakan copy, gambar, dan video keputusan ini sekarang. Tugas iklan dan web tetap menunggu putaran Pekerja.
      </p>
      {hasil && !hasil.ok && <ErrorBox>{hasil.error}</ErrorBox>}
      {hasil?.ok && (
        <p role="status" className="text-sm text-green-700">
          Agen mulai bekerja. Muat ulang halaman ini beberapa menit lagi.
          {hasil.sesiUrl && (
            <>
              {" "}
              <a href={hasil.sesiUrl} target="_blank" rel="noopener noreferrer">Lihat sesi</a>
            </>
          )}
        </p>
      )}
    </div>
  );
}
