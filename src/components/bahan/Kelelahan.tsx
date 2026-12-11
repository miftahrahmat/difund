import type { KelelahanItem } from "../../lib/analysis/bahan";
import { persen } from "../../lib/format";
import { LelahBadge, Thumb, frekuensi } from "./parts";
import { Sparkline } from "./Sparkline";

const headCls = "whitespace-nowrap border-b border-line px-3 py-2.5 text-xs font-medium text-muted";
const cellCls = "border-b border-line px-3 py-3 align-middle";

function Perubahan({ turun }: { turun: number | null }) {
  if (turun === null) return <span className="text-muted">–</span>;
  if (turun === 0) return <span>tetap</span>;
  return turun > 0 ? (
    <span>turun {persen(turun)}</span>
  ) : (
    <span className="text-muted">naik {persen(-turun)}</span>
  );
}

export function Kelelahan({ items }: { items: KelelahanItem[] }) {
  if (items.length === 0) {
    return <p className="px-5 pb-6 text-sm text-muted">Belum ada iklan untuk diperiksa.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="bg-zinc-50/80">
            <th scope="col" className={`${headCls} text-left`}>Iklan</th>
            <th scope="col" className={`${headCls} text-right`} title="Frekuensi 7 hari terakhir">Frekuensi 7 hari</th>
            <th scope="col" className={`${headCls} text-right`} title="CTR 7 hari terakhir vs 7 hari sebelumnya">CTR baru vs sebelumnya</th>
            <th scope="col" className={`${headCls} text-right`}>Perubahan CTR</th>
            <th scope="col" className={`${headCls} text-left`}>CTR harian</th>
            <th scope="col" className={`${headCls} text-left`}>Frekuensi harian</th>
            <th scope="col" className={`${headCls} text-left`}>Biaya/result harian</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it) => (
            <tr key={it.adId} className="hover:bg-zinc-50">
              <td className={`${cellCls} text-left`}>
                <div className="flex w-[15rem] items-center gap-3">
                  <Thumb src={it.thumbnailUrl} alt={it.adName} size={40} />
                  <div className="flex min-w-0 flex-col items-start gap-1">
                    <span className="line-clamp-2 break-words font-medium" title={it.adName}>
                      {it.adName || it.adId}
                    </span>
                    {it.check.lelah && <LelahBadge />}
                  </div>
                </div>
              </td>
              <td className={`${cellCls} whitespace-nowrap text-right tabular-nums`}>{frekuensi(it.check.frekuensi)}</td>
              <td className={`${cellCls} whitespace-nowrap text-right tabular-nums`}>
                {it.check.ctrBaru === null && it.check.ctrSebelumnya === null ? (
                  <span className="text-muted">–</span>
                ) : (
                  <>
                    {persen(it.check.ctrBaru)} <span className="text-muted">vs {persen(it.check.ctrSebelumnya)}</span>
                  </>
                )}
              </td>
              <td className={`${cellCls} whitespace-nowrap text-right tabular-nums`}>
                <Perubahan turun={it.check.turun} />
              </td>
              <td className={cellCls}>
                <Sparkline
                  kind="persen"
                  label={`CTR harian ${it.adName}`}
                  data={it.harian.map((h) => ({ date: h.date, value: h.ctr }))}
                />
              </td>
              <td className={cellCls}>
                <Sparkline
                  kind="frekuensi"
                  label={`Frekuensi harian ${it.adName}`}
                  data={it.harian.map((h) => ({ date: h.date, value: h.frequency }))}
                />
              </td>
              <td className={cellCls}>
                <Sparkline
                  kind="rupiah"
                  label={`Biaya per result harian ${it.adName}`}
                  data={it.harian.map((h) => ({ date: h.date, value: h.costPerResult }))}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
