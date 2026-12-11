import { createConfigRepo } from "../../../lib/config/createRepo";
import { yesterdayJakarta } from "../../../lib/dates";
import { LoadError } from "../../../components/loadError";
import { TarikForm } from "../../../components/TarikForm";

export const dynamic = "force-dynamic";

export default async function Tarik() {
  let programs: { id: string; nama: string }[];
  try {
    const repo = await createConfigRepo();
    programs = (await repo.listPrograms()).map((p) => ({ id: p.id, nama: p.nama }));
  } catch (e) {
    return (
      <div className="max-w-3xl space-y-4">
        <h1 className="text-2xl font-semibold">Tarik data</h1>
        <LoadError error={e} />
      </div>
    );
  }
  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-2xl font-semibold">Tarik data</h1>
      <p className="text-sm text-gray-600">
        Pilih program dan rentang tanggal, lihat pratinjau, lalu tarik data ke spreadsheet.
      </p>
      <TarikForm programs={programs} defaultDate={yesterdayJakarta()} />
    </div>
  );
}
