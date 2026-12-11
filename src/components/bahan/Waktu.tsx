"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import type { Segmen } from "../../lib/analysis/segments";
import { angka, rupiah, rupiahAtauStrip } from "../../lib/format";
import { SegmenTabel } from "./Audiens";

type JamPoint = { jam: number; result: number; spend: number; costPerResult: number | null };

const ACCENT = "#6E56CF";
const ACCENT_HOVER = "#5B45B8";
/** Label sumbu tiap 3 jam agar tidak berdesakan di layar sempit. */
const TICKS = [0, 3, 6, 9, 12, 15, 18, 21];
const jj = (h: number) => String(h).padStart(2, "0");

/** 24 titik jam 0–23; jam tanpa data diisi 0. Label segmen berbentuk "08.00". */
function perJam(jam: Segmen[]): JamPoint[] {
  const byHour = new Map(jam.map((s) => [Number(s.label.slice(0, 2)), s]));
  return Array.from({ length: 24 }, (_, h) => {
    const s = byHour.get(h);
    return { jam: h, result: s?.result ?? 0, spend: s?.spend ?? 0, costPerResult: s?.costPerResult ?? null };
  });
}

function JamTooltip({ active, payload }: TooltipContentProps<number, string>) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload as JamPoint;
  return (
    <div className="rounded-lg border border-line bg-white px-3 py-2 text-xs shadow-md">
      <p className="mb-1 text-muted">
        Pukul {jj(p.jam)}.00–{jj(p.jam)}.59
      </p>
      <p className="text-muted">
        <span className="font-semibold tabular-nums text-ink">{angka(p.result)}</span> result
      </p>
      <p className="text-muted">
        Spend <span className="font-medium tabular-nums text-ink">{rupiah(p.spend)}</span> · biaya/result{" "}
        <span className="font-medium tabular-nums text-ink">{rupiahAtauStrip(p.costPerResult)}</span>
      </p>
    </div>
  );
}

export function Waktu({ data }: { data: { jam: Segmen[]; hari: Segmen[] } }) {
  const points = perJam(data.jam);
  const adaJam = data.jam.length > 0;
  return (
    <div className="flex flex-col gap-5 pb-2">
      <section aria-label="Result per jam">
        <h3 className="px-5 pb-1 text-[13px] font-semibold">Result per jam</h3>
        <p className="px-5 pb-2 text-xs text-muted">Jam 0–23 menurut zona waktu akun iklan. Arahkan kursor ke batang untuk melihat angka.</p>
        {adaJam ? (
          <div className="h-56 w-full px-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} barCategoryGap="20%">
                <CartesianGrid vertical={false} stroke="#F4F4F5" />
                <XAxis
                  dataKey="jam"
                  tickLine={false}
                  axisLine={{ stroke: "#E4E4E7" }}
                  tick={{ fontSize: 11, fill: "#71717A" }}
                  ticks={TICKS}
                  interval={0}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: "#71717A" }}
                  tickFormatter={(v: number) => angka(v)}
                  width={40}
                />
                <Tooltip
                  content={(props) => <JamTooltip {...(props as TooltipContentProps<number, string>)} />}
                  cursor={{ fill: "#F4F4F5" }}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="result"
                  name="Result"
                  fill={ACCENT}
                  maxBarSize={24}
                  radius={[4, 4, 0, 0]}
                  activeBar={{ fill: ACCENT_HOVER }}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="px-5 pb-2 text-sm text-muted">Belum ada data per jam.</p>
        )}
      </section>
      <section aria-label="Per hari dalam seminggu">
        <h3 className="px-5 pb-2 text-[13px] font-semibold">Per hari dalam seminggu</h3>
        <SegmenTabel rows={data.hari} head="Hari" />
      </section>
    </div>
  );
}
