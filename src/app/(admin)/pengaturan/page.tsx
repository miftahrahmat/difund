import { createConfigRepo } from "../../../lib/config/createRepo";
import type { Kampanye, Program } from "../../../lib/config/types";
import { LoadError } from "../../../components/loadError";
import { ProgramForm } from "../../../components/ProgramForm";
import { LogoForm } from "../../../components/LogoForm";
import { buatTautanBerkas } from "../../../lib/drive/tautan";
import { KampanyeForm } from "../../../components/KampanyeForm";
import { periksaAksesMeta, type AksesMeta } from "../../../lib/meta/akses";
import { safeMessage } from "../../../lib/safeMessage";
import { Chip, PageHeader, card, td, th } from "../../../components/ui";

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
      <div className="flex max-w-[1000px] flex-col gap-5">
        <PageHeader title="Pengaturan" />
        <LoadError error={e} />
      </div>
    );
  }
  const { programs, kampanye } = data;
  const akses: Record<string, AksesMeta | { galat: string }> = {};
  await Promise.all(
    programs
      .filter((p) => p.metaPageId)
      .map(async (p) => {
        try {
          akses[p.id] = await periksaAksesMeta(p);
        } catch (e) {
          akses[p.id] = { galat: safeMessage(e) };
        }
      }),
  );
  const logoUrl: Record<string, string> = {};
  for (const p of programs) if (p.logoFileId) logoUrl[p.id] = buatTautanBerkas(p.logoFileId);

  return (
    <div className="flex max-w-[1000px] flex-col gap-5">
      <PageHeader
        title="Pengaturan"
        intro="Pemetaan program ke akun iklan Meta, kampanye, question Metabase, dan spreadsheet laporan. Disimpan di spreadsheet konfigurasi."
      />

      <section className={`${card} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-zinc-50">
              <tr>
                <th scope="col" className={`${th} w-[30%]`}>Program</th>
                <th scope="col" className={`${th} w-[20%]`}>Akun iklan</th>
                <th scope="col" className={`${th} w-[16%]`}>Kampanye</th>
                <th scope="col" className={`${th} w-[16%]`}>Status</th>
                <th scope="col" className={`${th} w-[18%]`}>Spreadsheet</th>
              </tr>
            </thead>
            <tbody className="[&_tr:last-child>*]:border-b-0">
              {programs.length === 0 && (
                <tr>
                  <td colSpan={5} className={`${td} text-muted`}>
                    Belum ada program. Tambahkan di bawah.
                  </td>
                </tr>
              )}
              {programs.map((p) => (
                <tr key={p.id}>
                  <th scope="row" className={`${td} font-medium`}>{p.nama}</th>
                  <td className={`${td} text-muted`}>act_{p.metaAdAccountId}</td>
                  <td className={td}>{kampanye.filter((k) => k.programId === p.id).length}</td>
                  <td className={td}>
                    <Chip status={p.aktif ? "aktif" : "nonaktif"}>{p.aktif ? "Aktif" : "Nonaktif"}</Chip>
                  </td>
                  <td className={td}>
                    <a target="_blank" rel="noreferrer" href={`https://docs.google.com/spreadsheets/d/${p.spreadsheetId}/edit`}>
                      Buka
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {programs.map((p) => (
        <details key={p.id} className={`${card} group`}>
          <summary className="flex min-h-14 cursor-pointer list-none flex-wrap items-center justify-between gap-3 px-5 py-3 [&::-webkit-details-marker]:hidden">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4 text-muted transition-transform group-open:rotate-90">
                <path d="M7 4l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Ubah {p.nama}
            </h2>
            <span className="text-[13px] text-muted">ID program: {p.id}</span>
          </summary>
          <div className="flex flex-col gap-6 border-t border-line p-5">
            <ProgramForm program={p} />
            {akses[p.id] && <AksesMetaBlok akses={akses[p.id]} />}
            <LogoForm programId={p.id} logoUrl={logoUrl[p.id] ?? null} />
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

      <section id="tambah" className={`${card} flex scroll-mt-6 flex-col gap-[18px] p-5`}>
        <h2 className="text-base font-semibold">Tambah program</h2>
        <ProgramForm />
      </section>
    </div>
  );
}

const galatTeks = "text-red-800";

function AksesMetaBlok({ akses }: { akses: AksesMeta | { galat: string } }) {
  if ("galat" in akses) {
    return (
      <section className="flex flex-col gap-1 text-sm">
        <h3 className="font-semibold">Akses Meta</h3>
        <p className={galatTeks}>Pemeriksaan gagal: {akses.galat}</p>
      </section>
    );
  }
  return (
    <section className="flex flex-col gap-1 text-sm">
      <h3 className="font-semibold">Akses Meta</h3>
      <p className={"galat" in akses.izin ? galatTeks : undefined}>
        Izin ads_management:{" "}
        {"galat" in akses.izin ? akses.izin.galat : akses.izin.adsManagement ? "ada" : "tidak ada"}
      </p>
      {akses.page && (
        <p className={"galat" in akses.page ? galatTeks : undefined}>
          Page: {"galat" in akses.page ? akses.page.galat : akses.page.nama}
        </p>
      )}
      {akses.instagram && (
        <p className={"galat" in akses.instagram ? galatTeks : undefined}>
          Instagram: {"galat" in akses.instagram ? akses.instagram.galat : `@${akses.instagram.username}`}
        </p>
      )}
    </section>
  );
}
