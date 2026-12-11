import { createLaporanRepo } from "../../../../lib/laporan/createRepo";
import { LoadError } from "../../../../components/loadError";
import { DetailLaporanView, LaporanTidakAdaView } from "../../../../components/laporan/LaporanView";

export const dynamic = "force-dynamic";

export default async function DetailLaporan({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const { laporan, config } = await createLaporanRepo();
    const [lap, programs] = await Promise.all([laporan.get(id), config.listPrograms()]);
    if (!lap) return <LaporanTidakAdaView />;
    const nama = programs.find((p) => p.id === lap.programId)?.nama ?? lap.programId;
    return <DetailLaporanView laporan={lap} namaProgram={nama} />;
  } catch (e) {
    return <LoadError error={e} />;
  }
}
