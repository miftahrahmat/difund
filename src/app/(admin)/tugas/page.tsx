import { createKerjaRepo } from "../../../lib/tugas/createRepo";
import { menungguKamu, susunPapan } from "../../../lib/tugas/papan";
import { LoadError } from "../../../components/loadError";
import { PageHeader } from "../../../components/ui";
import { TugasOverviewView, type KeputusanRingkas } from "../../../components/tugas/TugasView";

export const dynamic = "force-dynamic";

export default async function Tugas() {
  try {
    const { keputusan, tugas, config } = await createKerjaRepo();
    const [daftarKeputusan, daftarTugas, programs] = await Promise.all([
      keputusan.list(),
      tugas.list(),
      config.listPrograms(),
    ]);
    const namaProgram = Object.fromEntries(programs.map((p) => [p.id, p.nama]));
    const tunggu = menungguKamu(daftarKeputusan, daftarTugas);
    const ringkas: KeputusanRingkas[] = daftarKeputusan
      .slice()
      .reverse()
      .slice(0, 20)
      .map((k) => {
        const milik = daftarTugas.filter((t) => t.keputusanId === k.id && t.status !== "dibatalkan");
        return { keputusan: k, disetujui: milik.filter((t) => t.status === "disetujui").length, total: milik.length };
      });
    return (
      <TugasOverviewView
        usulan={tunggu.usulan}
        menunggu={tunggu.tugas}
        papan={susunPapan(daftarTugas, new Date())}
        keputusan={ringkas}
        namaProgram={namaProgram}
      />
    );
  } catch (e) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Tugas & rapat" intro="Keputusan rapat dan pekerjaan agen." />
        <LoadError error={e} />
      </div>
    );
  }
}
