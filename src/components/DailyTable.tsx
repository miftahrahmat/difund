import type { DayData, Sums } from "../lib/report/readMonth";
import { angka, bagi, persen, rupiah, rupiahAtauStrip } from "../lib/format";

type Col = {
  head: string;
  title?: string;
  day: (d: DayData) => string;
  total: (s: Sums, reach: number) => string;
};

const ratioCols = (pick: (x: Omit<Sums, never>) => number | null, fmt: (n: number | null) => string) => ({
  day: (d: DayData) => fmt(pick(d)),
  total: (s: Sums) => fmt(pick(s)),
});

const COLS: Col[] = [
  { head: "Jangkauan", title: "Jangkauan (TOTAL = jangkauan bulanan dari Meta)", day: (d) => angka(d.jangkauan), total: (_s, r) => angka(r) },
  { head: "Tayangan", day: (d) => angka(d.tayangan), total: (s) => angka(s.tayangan) },
  { head: "Klik", day: (d) => angka(d.klik), total: (s) => angka(s.klik) },
  { head: "Isi form", day: (d) => angka(d.isiForm), total: (s) => angka(s.isiForm) },
  { head: "Result", day: (d) => angka(d.result), total: (s) => angka(s.result) },
  { head: "Transaksi", day: (d) => angka(d.transaksi), total: (s) => angka(s.transaksi) },
  { head: "Donatur baru", day: (d) => angka(d.donaturBaru), total: (s) => angka(s.donaturBaru) },
  { head: "CTR", title: "Klik / Tayangan", ...ratioCols((x) => bagi(x.klik, x.tayangan), persen) },
  { head: "Klik→Form", title: "Isi form / Klik", ...ratioCols((x) => bagi(x.isiForm, x.klik), persen) },
  { head: "Form→Donasi", title: "Transaksi / Isi form", ...ratioCols((x) => bagi(x.transaksi, x.isiForm), persen) },
  { head: "Cost/klik", ...ratioCols((x) => bagi(x.biaya, x.klik), rupiahAtauStrip) },
  { head: "Cost/lead", title: "Biaya / Isi form", ...ratioCols((x) => bagi(x.biaya, x.isiForm), rupiahAtauStrip) },
  { head: "Cost/donor", title: "Biaya / Donatur baru", ...ratioCols((x) => bagi(x.biaya, x.donaturBaru), rupiahAtauStrip) },
  { head: "Raihan Meta", day: (d) => rupiah(d.raihanMeta), total: (s) => rupiah(s.raihanMeta) },
  { head: "Raihan web", day: (d) => rupiah(d.raihanWeb), total: (s) => rupiah(s.raihanWeb) },
  { head: "Biaya iklan", day: (d) => rupiah(d.biaya), total: (s) => rupiah(s.biaya) },
];

const cell = "whitespace-nowrap border-b border-line px-3 py-2 text-right tabular-nums";

export function DailyTable({ days, sums, reach }: { days: DayData[]; sums: Sums; reach: number }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="bg-zinc-50/80">
            <th scope="col" className="sticky left-0 z-10 border-b border-line bg-zinc-50 px-3 py-2.5 text-left text-xs font-medium text-muted">
              Tgl
            </th>
            {COLS.map((c) => (
              <th key={c.head} scope="col" title={c.title} className="whitespace-nowrap border-b border-line px-3 py-2.5 text-right text-xs font-medium text-muted">
                {c.head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {days.map((d) => (
            <tr key={d.date} className="hover:bg-zinc-50">
              <th scope="row" className="sticky left-0 border-b border-line bg-white px-3 py-2 text-left font-medium">
                {d.day}
              </th>
              {COLS.map((c) => (
                <td key={c.head} className={`${cell} ${d.biaya === 0 && d.raihanWeb === 0 ? "text-zinc-400" : ""}`}>
                  {c.day(d)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="bg-zinc-50 font-semibold">
            <th scope="row" className="sticky left-0 bg-zinc-50 px-3 py-2.5 text-left">
              Total
            </th>
            {COLS.map((c) => (
              <td key={c.head} className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                {c.total(sums, reach)}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
