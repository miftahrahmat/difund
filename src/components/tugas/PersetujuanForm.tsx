"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { batalkanTugas, mintaRevisiTugas, setujuiTugas, type ActionResult } from "../../app/(admin)/tugas/actions";
import { statusAktif } from "../../lib/tugas/status";
import type { TugasStatus } from "../../lib/tugas/types";
import { ErrorBox } from "../ErrorBox";
import { btnPrimary, btnSecondary, field, fieldLabel } from "../ui";

const CATATAN_ARSIP = "Iklan PAUSED di Meta akan diarsipkan.";

export function PersetujuanForm({
  id,
  status,
  putaran,
  tanpaSetujui = false,
  iklanDisiapkan = false,
}: {
  id: string;
  status: TugasStatus;
  putaran: string;
  /** Tugas Meta: persetujuan lewat kartu Meta, bukan tombol Setujui biasa. */
  tanpaSetujui?: boolean;
  /** Iklan PAUSED sudah dibuat di Meta; revisi atau batal mengarsipkannya. */
  iklanDisiapkan?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const sibuk = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [catatan, setCatatan] = useState("");

  const final = status === "disetujui" || status === "dibatalkan";
  if (final) return null;

  /** Satu pengiriman pada satu waktu. */
  function kirim(fn: () => Promise<ActionResult>) {
    if (sibuk.current) return;
    sibuk.current = true;
    setError(null);
    start(async () => {
      try {
        const r = await fn();
        if (r.ok) router.refresh();
        else setError(r.error);
      } catch {
        setError("Gagal menyimpan. Coba lagi.");
      } finally {
        sibuk.current = false;
      }
    });
  }

  function minta() {
    if (catatan.trim() === "") {
      setError("Catatan revisi wajib diisi");
      return;
    }
    if (iklanDisiapkan && !window.confirm(`Minta revisi? ${CATATAN_ARSIP}`)) return;
    kirim(() => mintaRevisiTugas(id, catatan.trim()));
  }

  function batalkan() {
    const tambahan = iklanDisiapkan ? ` ${CATATAN_ARSIP}` : "";
    if (!window.confirm(`Batalkan tugas ini? Tugas yang dibatalkan tidak bisa dikembalikan.${tambahan}`)) return;
    kirim(() => batalkanTugas(id));
  }

  return (
    <div className="flex flex-col gap-4">
      {status === "menunggu persetujuan" && (
        <>
          <label className={fieldLabel}>
            Catatan revisi (wajib kalau minta revisi)
            <textarea
              className={`${field} min-h-24 py-2`}
              rows={3}
              maxLength={1000}
              value={catatan}
              disabled={pending}
              onChange={(e) => setCatatan(e.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            {!tanpaSetujui && (
              <button type="button" className={btnPrimary} disabled={pending} onClick={() => kirim(() => setujuiTugas(id))}>
                Setujui
              </button>
            )}
            <button type="button" className={btnSecondary} disabled={pending} onClick={minta}>
              Minta revisi
            </button>
          </div>
        </>
      )}
      {statusAktif(status) && <p className="text-sm text-muted">Dikerjakan pada putaran berikutnya, {putaran}</p>}
      <div>
        <button type="button" className={btnSecondary} disabled={pending} onClick={batalkan}>
          Batalkan
        </button>
      </div>
      {error && <ErrorBox>{error}</ErrorBox>}
    </div>
  );
}
