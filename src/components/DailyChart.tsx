"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import { rupiah, rupiahRingkas } from "../lib/format";

export type ChartPoint = { day: number; biaya: number; raihan: number };

// Divalidasi dengan validator palet (CVD ΔE 30,5). Oranye < 3:1 di atas putih,
// jadi grafik selalu disertai label langsung dan tabel harian.
const SERIES = [
  { key: "biaya", label: "Biaya iklan", color: "#6E56CF" },
  { key: "raihan", label: "Raihan donasi (website)", color: "#E8833A" },
] as const;

function ChartTooltip({ active, payload, label }: TooltipContentProps<number, string>) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload as ChartPoint;
  return (
    <div className="rounded-lg border border-line bg-white px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-medium text-ink">Tanggal {label}</p>
      {SERIES.map((s) => (
        <p key={s.key} className="flex items-center gap-2 text-muted">
          <span aria-hidden="true" className="inline-block h-0.5 w-3 rounded" style={{ background: s.color }} />
          {s.label}: <span className="font-medium tabular-nums text-ink">{rupiah(p[s.key])}</span>
        </p>
      ))}
    </div>
  );
}

export function DailyChart({ data }: { data: ChartPoint[] }) {
  if (data.length === 0) {
    return <p className="px-5 pb-6 text-sm text-muted">Belum ada data untuk digambar.</p>;
  }
  const last = data[data.length - 1];
  return (
    <div className="px-2 pb-4">
      <div className="flex flex-wrap items-center gap-4 px-3 pb-2 text-xs text-muted">
        {SERIES.map((s) => (
          <span key={s.key} className="flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-0.5 w-4 rounded" style={{ background: s.color }} />
            {s.label}
            <span className="font-medium tabular-nums text-ink">{rupiahRingkas(last[s.key])}</span>
            <span className="text-zinc-400">(tgl {last.day})</span>
          </span>
        ))}
      </div>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 4 }}>
            <CartesianGrid vertical={false} stroke="#F4F4F5" />
            <XAxis
              dataKey="day"
              tickLine={false}
              axisLine={{ stroke: "#E4E4E7" }}
              tick={{ fontSize: 11, fill: "#71717A" }}
              interval="preserveStartEnd"
              minTickGap={12}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: "#71717A" }}
              tickFormatter={(v: number) => rupiahRingkas(v)}
              width={64}
            />
            <Tooltip
              content={(props) => <ChartTooltip {...(props as TooltipContentProps<number, string>)} />}
              cursor={{ stroke: "#18181B", strokeWidth: 1 }}
            />
            {SERIES.map((s) => (
              <Line
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.label}
                stroke={s.color}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2 }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
