import { Suspense } from "react";
import { createLaporanRepo } from "../../../lib/laporan/createRepo";
import { LAPORAN_STATUS, type LaporanStatus } from "../../../lib/laporan/types";
import { pemicuSiap } from "../../../lib/analisis/pemicu";
import { getEnv } from "../../../lib/env";
import { LoadError } from "../../../components/loadError";
import { PageHeader } from "../../../components/ui";
import { DaftarLaporanView } from "../../../components/laporan/LaporanView";
import { AnalisisSekarang } from "../../../components/laporan/AnalisisSekarang";
import { PengingatLaporan } from "../../../components/laporan/PengingatLaporan";

export const dynamic = "force-dynamic";

// Layout (admin) sudah membatasi halaman ini ke pemilik, jadi tombol tidak perlu pemeriksaan tambahan.
export default async function DaftarLaporan({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const sp = await searchParams;
  const status = LAPORAN_STATUS.find((s) => s === sp.status) as LaporanStatus | undefined;
  try {
    const { laporan, config } = await createLaporanRepo();
    const [daftar, programs] = await Promise.all([laporan.list({ status }), config.listPrograms()]);
    const namaProgram = Object.fromEntries(programs.map((p) => [p.id, p.nama]));
    const aktif = programs.filter((p) => p.aktif).map((p) => ({ id: p.id, nama: p.nama }));
    // Hanya boolean yang dikirim ke browser; ID dan token pemicu tetap di server.
    const siap = pemicuSiap(getEnv());
    return (
      <DaftarLaporanView
        laporan={daftar}
        namaProgram={namaProgram}
        status={status}
        aside={<AnalisisSekarang programs={aktif} siap={siap} />}
        pengingat={
          <Suspense fallback={null}>
            <PengingatLaporan />
          </Suspense>
        }
      />
    );
  } catch (e) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Laporan analisis" intro="Laporan dari Claude untuk dibahas di rapat." />
        <LoadError error={e} />
      </div>
    );
  }
}
