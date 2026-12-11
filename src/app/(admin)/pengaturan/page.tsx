import { createConfigRepo } from "../../../lib/config/createRepo";
import type { Kampanye, Program } from "../../../lib/config/types";
import { LoadError } from "../../../components/loadError";
import { ProgramForm } from "../../../components/ProgramForm";
import { KampanyeForm } from "../../../components/KampanyeForm";

export const dynamic = "force-dynamic";

async function load(): Promise<{ programs: Program[]; kampanye: Kampanye[] }> {
  const repo = await createConfigRepo();
  await repo.ensureTabs();
  const [programs, kampanye] = await Promise.all([repo.listPrograms(), repo.listKampanye()]);
  return { programs, kampanye };
}

export default async function Pengaturan() {
  let data: Awaited<ReturnType<typeof load>>;
  try {
    data = await load();
  } catch (e) {
    return (
      <div className="max-w-4xl space-y-4">
        <h1 className="text-2xl font-semibold">Pengaturan</h1>
        <LoadError error={e} />
      </div>
    );
  }
  const { programs, kampanye } = data;

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-semibold">Pengaturan</h1>

      <section className="overflow-x-auto rounded border border-gray-200">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 text-gray-600">
            <tr>
              <th className="px-3 py-2">Program</th>
              <th className="px-3 py-2">Akun iklan</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Spreadsheet</th>
            </tr>
          </thead>
          <tbody>
            {programs.length === 0 && (
              <tr>
                <td colSpan={4} className="px-3 py-3 text-gray-600">
                  Belum ada program. Tambahkan di bawah.
                </td>
              </tr>
            )}
            {programs.map((p) => (
              <tr key={p.id} className="border-t border-gray-100">
                <td className="px-3 py-2 font-medium">{p.nama}</td>
                <td className="px-3 py-2">act_{p.metaAdAccountId}</td>
                <td className="px-3 py-2">{p.aktif ? "Aktif" : "Nonaktif"}</td>
                <td className="px-3 py-2">
                  <a className="text-blue-700 underline" target="_blank" rel="noreferrer" href={`https://docs.google.com/spreadsheets/d/${p.spreadsheetId}/edit`}>
                    Buka
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {programs.map((p) => (
        <details key={p.id} className="rounded border border-gray-200 p-4">
          <summary className="cursor-pointer font-medium">Ubah {p.nama}</summary>
          <div className="mt-4 space-y-6">
            <ProgramForm program={p} />
            <KampanyeForm
              programId={p.id}
              initial={kampanye
                .filter((k) => k.programId === p.id)
                .map((k) => (k.nama ? `${k.metaCampaignId},${k.nama}` : k.metaCampaignId))
                .join("\n")}
            />
          </div>
        </details>
      ))}

      <section className="rounded border border-gray-200 p-4">
        <h2 className="mb-3 font-semibold">Tambah program</h2>
        <ProgramForm />
      </section>
    </div>
  );
}
