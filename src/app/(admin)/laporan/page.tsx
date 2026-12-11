import { createLaporanRepo } from "../../../lib/laporan/createRepo";
import { LAPORAN_STATUS, type LaporanStatus } from "../../../lib/laporan/types";
import { LoadError } from "../../../components/loadError";
import { PageHeader } from "../../../components/ui";
import { DaftarLaporanView } from "../../../components/laporan/LaporanView";

export const dynamic = "force-dynamic";

export default async function DaftarLaporan({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const sp = await searchParams;
  const status = LAPORAN_STATUS.find((s) => s === sp.status) as LaporanStatus | undefined;
  try {
    const { laporan, config } = await createLaporanRepo();
    const [daftar, programs] = await Promise.all([laporan.list({ status }), config.listPrograms()]);
    const namaProgram = Object.fromEntries(programs.map((p) => [p.id, p.nama]));
    return <DaftarLaporanView laporan={daftar} namaProgram={namaProgram} status={status} />;
  } catch (e) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Laporan analisis" intro="Laporan dari Claude untuk dibahas di rapat." />
        <LoadError error={e} />
      </div>
    );
  }
}
