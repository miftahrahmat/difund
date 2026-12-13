"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { batalkanPerubahanAgen } from "../app/(admin)/perubahan-actions";
import { rupiah } from "../lib/format";
import type { PerubahanAgen as Baris } from "../lib/perubahan/types";
import { ErrorBox } from "./ErrorBox";
import { CardHeader, Chip, btnSecondary, card } from "./ui";

const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** "13 Des 2026 08.00 WIB". Dihitung manual (bukan toLocaleString) agar sama di server dan browser. */
function waktuWib(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  const w = new Date(ms + 7 * 3600_000);
  const dua = (n: number) => String(n).padStart(2, "0");
  return `${w.getUTCDate()} ${BULAN[w.getUTCMonth()]} ${w.getUTCFullYear()} ${dua(w.getUTCHours())}.${dua(w.getUTCMinutes())} WIB`;
}

const STATUS_IKLAN: Record<string, string> = { ACTIVE: "Aktif", PAUSED: "Dijeda" };

function nilai(p: Baris, v: string): string {
  if (p.jenis === "jeda") return STATUS_IKLAN[v] ?? v;
  const n = Number(v);
  return v !== "" && Number.isFinite(n) ? rupiah(n) : v;
}

function judul(p: Baris): string {
  const nama = p.namaTarget || p.targetId;
  if (p.jenis === "jeda") return `Jeda iklan ${nama}`;
  return `Anggaran harian ${p.level === "adset" ? "ad set" : "kampanye"} ${nama}`;
}

function konfirmasi(p: Baris): string {
  const nama = p.namaTarget || p.targetId;
  return p.jenis === "jeda"
    ? `Batalkan perubahan ini? Iklan ${nama} akan dinyalakan lagi dan mulai memakai anggaran.`
    : `Batalkan perubahan ini? Anggaran harian ${nama} kembali ke ${nilai(p, p.sebelum)}.`;
}

/**
 * "Perubahan oleh agen": perubahan langsung agen 14 hari terakhir. Baris `berhasil` dan `belum pasti` punya tombol
 * Batalkan (Batalkan sendiri menolak bila keadaan Meta bukan `sesudah`).
 * `namaProgram` diisi di beranda (semua program) untuk menampilkan nama program per baris.
 */
export function PerubahanAgen({ perubahan, namaProgram }: { perubahan: Baris[]; namaProgram?: Record<string, string> }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const sibuk = useRef(false);
  const [galat, setGalat] = useState<{ id: string; pesan: string } | null>(null);

  function batalkan(p: Baris) {
    if (sibuk.current || !window.confirm(konfirmasi(p))) return;
    sibuk.current = true;
    setGalat(null);
    start(async () => {
      try {
        const r = await batalkanPerubahanAgen(p.id);
        if (r.ok) router.refresh();
        else setGalat({ id: p.id, pesan: r.error });
      } catch {
        setGalat({ id: p.id, pesan: "Gagal membatalkan. Coba lagi." });
      } finally {
        sibuk.current = false;
      }
    });
  }

  return (
    <section className={`${card} overflow-hidden`}>
      <CardHeader title="Perubahan oleh agen" sub="Perubahan langsung di Meta, 14 hari terakhir" />
      {perubahan.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-muted">Belum ada perubahan langsung oleh agen dalam 14 hari terakhir.</p>
      ) : (
        <ul className="border-t border-line [&>li:last-child]:border-b-0">
          {perubahan.map((p) => (
            <li key={p.id} className="flex flex-col gap-3 border-b border-line px-5 py-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 flex-col gap-0.5 text-sm">
                <p className="font-medium break-words">{judul(p)}</p>
                <p className="tabular-nums">
                  {nilai(p, p.sebelum)} → {nilai(p, p.sesudah)}
                </p>
                <p className="text-xs text-muted">
                  {waktuWib(p.waktu)}
                  {p.status === "dibatalkan" && p.dibatalkanPada && ` · dibatalkan ${waktuWib(p.dibatalkanPada)}`}
                  {namaProgram && ` · ${namaProgram[p.programId] ?? p.programId}`}
                </p>
                <p className="break-words text-muted">Alasan: {p.alasan}</p>
                {p.status === "gagal" && p.pesan && <p className="break-words text-xs text-red-700">{p.pesan}</p>}
                {p.status === "belum pasti" && (
                  <p className="break-words text-xs text-amber-700">
                    Belum pasti: hasil di Meta belum bisa dipastikan. Batalkan hanya berjalan bila keadaan Meta sudah berubah.
                    {p.pesan && ` ${p.pesan}`}
                  </p>
                )}
                {galat?.id === p.id && (
                  <div className="mt-1">
                    <ErrorBox>{galat.pesan}</ErrorBox>
                  </div>
                )}
              </div>
              <div className="shrink-0">
                {p.status === "berhasil" || p.status === "belum pasti" ? (
                  <button
                    type="button"
                    className={`${btnSecondary} min-h-9 px-3.5 text-[13px]`}
                    disabled={pending}
                    onClick={() => batalkan(p)}
                  >
                    Batalkan
                  </button>
                ) : (
                  <Chip status={p.status} />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
