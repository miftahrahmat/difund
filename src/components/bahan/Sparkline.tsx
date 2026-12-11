"use client";

import { Line, LineChart, Tooltip, YAxis, type TooltipContentProps } from "recharts";
import { persen, rupiah } from "../../lib/format";
import { frekuensi } from "./parts";

export type SparkPoint = { date: string; value: number | null };
type Kind = "persen" | "frekuensi" | "rupiah";

const ACCENT = "#6E56CF";
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

function tgl(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${d} ${BULAN[m - 1] ?? ""}`;
}

function fmt(kind: Kind, v: number | null): string {
  if (v === null) return "–";
  if (kind === "rupiah") return rupiah(v);
  return kind === "persen" ? persen(v) : frekuensi(v);
}

function SparkTooltip({ active, payload, kind }: TooltipContentProps<number, string> & { kind: Kind }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload as SparkPoint;
  return (
    <div className="whitespace-nowrap rounded-md border border-line bg-white px-2 py-1 text-[11px] shadow-md">
      <span className="font-semibold tabular-nums text-ink">{fmt(kind, p.value)}</span>{" "}
      <span className="text-muted">{tgl(p.date)}</span>
    </div>
  );
}

/** Garis kecil satu seri untuk tren harian, dengan titik akhir dan tooltip saat hover. */
export function Sparkline({ data, kind, label }: { data: SparkPoint[]; kind: Kind; label: string }) {
  const values = data.filter((d) => d.value !== null);
  if (values.length < 2) return <span className="text-muted">–</span>;
  let lastIdx = -1;
  data.forEach((d, i) => {
    if (d.value !== null) lastIdx = i;
  });
  const last = data[lastIdx];
  return (
    <div role="img" aria-label={`${label}: ${data.length} hari, terakhir ${fmt(kind, last.value)} (${tgl(last.date)})`}>
      <LineChart width={120} height={36} data={data} margin={{ top: 6, right: 6, bottom: 6, left: 6 }}>
        <YAxis hide domain={["dataMin", "dataMax"]} />
        <Tooltip
          content={(props) => <SparkTooltip {...(props as TooltipContentProps<number, string>)} kind={kind} />}
          cursor={{ stroke: "#A1A1AA", strokeWidth: 1 }}
          allowEscapeViewBox={{ x: true, y: true }}
          wrapperStyle={{ zIndex: 20 }}
          offset={8}
          isAnimationActive={false}
        />
        <Line
          type="monotone"
          dataKey="value"
          stroke={ACCENT}
          strokeWidth={1.5}
          dot={(p: { cx?: number; cy?: number; index?: number }) =>
            p.index === lastIdx && p.cx !== undefined && p.cy !== undefined ? (
              <circle key="akhir" cx={p.cx} cy={p.cy} r={3} fill={ACCENT} stroke="#fff" strokeWidth={1.5} />
            ) : (
              <g key={p.index} />
            )
          }
          activeDot={{ r: 3.5, fill: ACCENT, stroke: "#fff", strokeWidth: 1.5 }}
          isAnimationActive={false}
        />
      </LineChart>
    </div>
  );
}
