import { createKerjaRepo } from "../../../../../lib/tugas/createRepo";
import { LoadError } from "../../../../../components/loadError";
import { PageHeader, card } from "../../../../../components/ui";
import { KeputusanForm } from "../../../../../components/tugas/KeputusanForm";

export const dynamic = "force-dynamic";

const satu = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function KeputusanBaru({
  searchParams,
}: {
  searchParams: Promise<{ laporan?: string | string[]; program?: string | string[] }>;
}) {
  const sp = await searchParams;
  const laporanId = satu(sp.laporan);
  const programQuery = satu(sp.program);
  const header = <PageHeader title="Catat keputusan" intro="Keputusan yang dicatat langsung dikonfirmasi dan tugasnya masuk antrean." />;
  try {
    const { config, laporan } = await createKerjaRepo();
    const [semua, lap] = await Promise.all([
      config.listPrograms(),
      laporanId ? laporan.get(laporanId).catch(() => null) : Promise.resolve(null),
    ]);
    const programs = semua.filter((p) => p.aktif);
    const programId = programs.some((p) => p.id === programQuery) ? programQuery : "";
    return (
      <div className="flex flex-col gap-6">
        {header}
        <section className={`${card} p-5`}>
          <KeputusanForm
            mode="baru"
            programs={programs.map((p) => ({ id: p.id, nama: p.nama }))}
            programId={programId}
            laporanId={laporanId}
            usulan={lap?.isi.usulan ?? []}
          />
        </section>
      </div>
    );
  } catch (e) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <LoadError error={e} />
      </div>
    );
  }
}
