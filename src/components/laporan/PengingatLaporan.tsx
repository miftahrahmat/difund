import { BellRing } from "lucide-react";
import { muatPengingat } from "../../lib/analisis/pengingat";
import type { Pengingat } from "../../lib/analisis/periode";
import { createLaporanRepo } from "../../lib/laporan/createRepo";
import { card } from "../ui";
import { TombolPengingat } from "./AnalisisSekarang";

/**
 * Pengingat program yang iklannya sudah hari ke-4 sampai ke-7 dan belum dianalisis.
 * Dimuat dalam Suspense terpisah; galat apa pun (Meta, konfigurasi, database) membuatnya hilang diam-diam.
 */
export async function PengingatLaporan() {
  let daftar: Pengingat[];
  try {
    const { config, laporan } = await createLaporanRepo();
    daftar = await muatPengingat({ config, laporan });
  } catch {
    return null;
  }
  if (daftar.length === 0) return null;

  return (
    <section aria-label="Pengingat analisis" className={`${card} flex flex-col gap-3 border-amber-200 bg-amber-50 p-4 print:hidden`}>
      {daftar.map((p) => (
        <div key={p.programId} className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <p className="flex min-w-0 items-center gap-2 break-words">
            <BellRing aria-hidden="true" className="size-4 shrink-0 text-amber-700" />
            <span>
              <span className="font-medium">{p.nama}</span>: iklan hari ke-{p.umur}, belum dianalisis
            </span>
          </p>
          <TombolPengingat program={p.programId} />
        </div>
      ))}
    </section>
  );
}
