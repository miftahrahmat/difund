import { createConfigRepo } from "../../../lib/config/createRepo";
import { yesterdayJakarta } from "../../../lib/dates";
import { LoadError } from "../../../components/loadError";
import { TarikForm } from "../../../components/TarikForm";
import { PageHeader } from "../../../components/ui";

export const dynamic = "force-dynamic";

const INTRO =
  "Tarik ulang data Meta Ads dan Metabase ke spreadsheet program, misalnya untuk mengisi hari yang terlewat atau angka yang direvisi Meta. Tarikan otomatis tetap berjalan setiap pagi untuk program aktif.";

export default async function Tarik() {
  let programs: { id: string; nama: string; aktif: boolean }[];
  try {
    const repo = await createConfigRepo();
    programs = (await repo.listPrograms()).map((p) => ({ id: p.id, nama: p.nama, aktif: p.aktif }));
  } catch (e) {
    return (
      <div className="flex max-w-[880px] flex-col gap-5">
        <PageHeader title="Tarik data" />
        <LoadError error={e} />
      </div>
    );
  }
  return (
    <div className="flex max-w-[880px] flex-col gap-5">
      <PageHeader title="Tarik data" intro={INTRO} />
      <TarikForm programs={programs} defaultDate={yesterdayJakarta()} />
    </div>
  );
}
