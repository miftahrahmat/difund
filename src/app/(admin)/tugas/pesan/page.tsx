import { createKerjaRepo } from "../../../../lib/tugas/createRepo";
import { putaranBerikutnya } from "../../../../lib/tugas/putaran";
import { LoadError } from "../../../../components/loadError";
import { PageHeader, card } from "../../../../components/ui";
import { PesanKontenForm } from "../../../../components/tugas/PesanKontenForm";

export const dynamic = "force-dynamic";

const satu = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function PesanKonten({
  searchParams,
}: {
  searchParams: Promise<{ program?: string | string[] }>;
}) {
  const sp = await searchParams;
  const programQuery = satu(sp.program);
  const header = <PageHeader title="Pesan konten" intro="Konten dibuat langsung dari brief-mu, tanpa laporan analis." />;
  try {
    const { config } = await createKerjaRepo();
    const programs = (await config.listPrograms()).filter((p) => p.aktif);
    const programId = programs.some((p) => p.id === programQuery) ? programQuery : "";
    return (
      <div className="flex flex-col gap-6">
        {header}
        <section className={`${card} p-5`}>
          <PesanKontenForm
            programs={programs.map((p) => ({ id: p.id, nama: p.nama }))}
            programId={programId}
            putaran={putaranBerikutnya(new Date())}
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
