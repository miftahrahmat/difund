import { createKerjaRepo } from "../../../../../lib/tugas/createRepo";
import { putaranBerikutnya } from "../../../../../lib/tugas/putaran";
import { susunTimeline } from "../../../../../lib/tugas/timeline";
import { LoadError } from "../../../../../components/loadError";
import { KeputusanDetailView, KeputusanTidakAdaView } from "../../../../../components/tugas/KeputusanView";

export const dynamic = "force-dynamic";

export default async function DetailKeputusan({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const { keputusan, tugas, riwayat, config } = await createKerjaRepo();
    const [k, programs, daftarTugas] = await Promise.all([
      keputusan.get(id),
      config.listPrograms(),
      tugas.list({ keputusanId: id }),
    ]);
    if (!k) return <KeputusanTidakAdaView />;
    const log = await riwayat.list({ objekId: [k.id, ...daftarTugas.map((t) => t.id)] });
    const { lewat, belum } = susunTimeline(k, daftarTugas, log);
    const nama = programs.find((p) => p.id === k.programId)?.nama ?? k.programId;
    return (
      <KeputusanDetailView
        keputusan={k}
        namaProgram={nama}
        tugas={daftarTugas}
        lewat={lewat}
        belum={belum}
        putaran={putaranBerikutnya(new Date())}
      />
    );
  } catch (e) {
    return <LoadError error={e} />;
  }
}
