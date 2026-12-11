import type { Segmen } from "../../lib/analysis/segments";
import { angka, persen, rupiah, rupiahAtauStrip } from "../../lib/format";

const headCls = "whitespace-nowrap border-b border-line px-3 py-2.5 text-xs font-medium text-muted";
const cellCls = "whitespace-nowrap border-b border-line px-3 py-2 text-right tabular-nums";

/** Tabel segmen dengan batang tipis proporsional di kolom spend. */
export function SegmenTabel({ rows, head }: { rows: Segmen[]; head: string }) {
  if (rows.length === 0) return <p className="px-5 pb-5 text-sm text-muted">Tidak ada data.</p>;
  const max = Math.max(...rows.map((r) => r.spend), 0);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="bg-zinc-50/80">
            <th scope="col" className={`${headCls} text-left`}>{head}</th>
            <th scope="col" className={`${headCls} text-right`}>Spend</th>
            <th scope="col" className={`${headCls} text-right`}>Result</th>
            <th scope="col" className={`${headCls} text-right`}>Biaya/result</th>
            <th scope="col" className={`${headCls} text-right`}>CTR</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={`${r.label}-${i}`} className="hover:bg-zinc-50">
              <th scope="row" className="min-w-36 border-b border-line px-3 py-2 text-left font-normal">
                {r.label || "–"}
              </th>
              <td className={cellCls}>
                <div className="flex items-center justify-end gap-3">
                  <span aria-hidden="true" className="block h-1.5 w-16 shrink-0 overflow-hidden rounded-r-sm bg-zinc-100 sm:w-24">
                    <span
                      className="block h-full rounded-r-sm bg-accent"
                      style={{ width: `${max > 0 ? (r.spend / max) * 100 : 0}%` }}
                    />
                  </span>
                  <span className="min-w-[6.5rem]">{rupiah(r.spend)}</span>
                </div>
              </td>
              <td className={cellCls}>{angka(r.result)}</td>
              <td className={cellCls}>{rupiahAtauStrip(r.costPerResult)}</td>
              <td className={cellCls}>{persen(r.ctr)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Audiens({ data }: { data: { usiaGender: Segmen[]; penempatan: Segmen[]; provinsi: Segmen[] } }) {
  const groups = [
    { title: "Usia & jenis kelamin", head: "Segmen", rows: data.usiaGender },
    { title: "Penempatan", head: "Penempatan", rows: data.penempatan },
    { title: "Provinsi", head: "Provinsi", rows: data.provinsi },
  ];
  return (
    <div className="flex flex-col gap-5 pb-2">
      {groups.map((g) => (
        <section key={g.title} aria-label={g.title}>
          <h3 className="px-5 pb-2 text-[13px] font-semibold">{g.title}</h3>
          <SegmenTabel rows={g.rows} head={g.head} />
        </section>
      ))}
    </div>
  );
}
