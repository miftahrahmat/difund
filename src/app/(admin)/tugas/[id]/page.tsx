import { createKerjaRepo } from "../../../../lib/tugas/createRepo";
import { putaranBerikutnya } from "../../../../lib/tugas/putaran";
import { LoadError } from "../../../../components/loadError";
import { TugasDetailView, TugasTidakAdaView } from "../../../../components/tugas/TugasView";

export const dynamic = "force-dynamic";

export default async function DetailTugas({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const { keputusan, tugas, riwayat, config } = await createKerjaRepo();
    const t = await tugas.get(id);
    if (!t) return <TugasTidakAdaView />;
    const [k, induk, sub, log, programs] = await Promise.all([
      t.keputusanId ? keputusan.get(t.keputusanId) : Promise.resolve(null),
      t.indukId ? tugas.get(t.indukId) : Promise.resolve(null),
      tugas.list({ indukId: t.id }),
      riwayat.list({ objekId: [t.id] }),
      config.listPrograms(),
    ]);
    const nama = programs.find((p) => p.id === t.programId)?.nama ?? t.programId;
    return (
      <TugasDetailView
        tugas={t}
        namaProgram={nama}
        keputusan={k}
        induk={induk}
        sub={sub}
        riwayat={log.filter((r) => r.objek === "tugas")}
        putaran={putaranBerikutnya(new Date())}
      />
    );
  } catch (e) {
    return <LoadError error={e} />;
  }
}
