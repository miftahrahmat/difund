"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { KontenIklan } from "../../lib/analysis/bahan";
import { ctaLabel, rankingLabel } from "../../lib/analysis/labels";
import { sortKonten, type SortKey } from "../../lib/analysis/sort";
import { angka, persen, rupiah, rupiahAtauStrip } from "../../lib/format";
import { LelahBadge, Thumb, frekuensi } from "./parts";

type Col = {
  head: string;
  title?: string;
  sort?: SortKey;
  /** Kolom teks (peringkat) rata kiri dan boleh membungkus. */
  text?: boolean;
  cell: (k: KontenIklan) => string;
};

const COLS: Col[] = [
  { head: "Spend", sort: "spend", cell: (k) => rupiah(k.spend) },
  { head: "Tayangan", cell: (k) => angka(k.impressions) },
  { head: "Jangkauan", cell: (k) => angka(k.reach) },
  { head: "Frekuensi", sort: "frequency", cell: (k) => frekuensi(k.frequency) },
  { head: "Klik", title: "Klik tautan", cell: (k) => angka(k.linkClicks) },
  { head: "CTR", title: "Klik tautan ÷ tayangan", sort: "ctr", cell: (k) => persen(k.metrics.ctr) },
  { head: "CPC", title: "Spend ÷ klik tautan", sort: "cpc", cell: (k) => rupiahAtauStrip(k.metrics.cpc) },
  { head: "Result", sort: "result", cell: (k) => angka(k.result) },
  { head: "Biaya/result", title: "Spend ÷ result", sort: "costPerResult", cell: (k) => rupiahAtauStrip(k.metrics.costPerResult) },
  { head: "Hook", title: "Putar 3 detik ÷ tayangan (khusus video)", sort: "hookRate", cell: (k) => persen(k.metrics.hookRate) },
  { head: "Hold", title: "ThruPlay ÷ putar 3 detik (khusus video)", sort: "holdRate", cell: (k) => persen(k.metrics.holdRate) },
  { head: "Kualitas", title: "Peringkat kualitas dari Meta", text: true, cell: (k) => rankingLabel(k.qualityRanking) },
  { head: "Interaksi", title: "Peringkat tingkat interaksi dari Meta", text: true, cell: (k) => rankingLabel(k.engagementRanking) },
  { head: "Konversi", title: "Peringkat tingkat konversi dari Meta", text: true, cell: (k) => rankingLabel(k.conversionRanking) },
];

/** Metrik biaya: makin kecil makin baik, jadi klik pertama mengurutkan naik. */
const NAIK_DULU: SortKey[] = ["cpc", "costPerResult"];

const headCls = "whitespace-nowrap border-b border-line px-3 py-2.5 text-xs font-medium text-muted";
const cellCls = "border-b border-line px-3 py-3 align-top";

function IklanCell({ k }: { k: KontenIklan }) {
  const c = k.creative;
  const thumb = c?.thumbnailUrl || c?.imageUrl || "";
  const sumber = [k.adsetName, k.campaignName].filter(Boolean).join(" · ");
  return (
    <div className="flex w-[19rem] gap-3">
      <Thumb src={thumb} alt={k.adName} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-start gap-x-2 gap-y-1">
          <span className="min-w-0 break-words font-medium text-ink">{k.adName || k.adId}</span>
          {k.kelelahan.lelah && <LelahBadge />}
        </div>
        {sumber && (
          <span className="truncate text-xs text-muted" title={sumber}>
            {sumber}
          </span>
        )}
        {c?.body && (
          <p className="line-clamp-2 break-words text-xs leading-relaxed text-zinc-600" title={c.body}>
            {c.body}
          </p>
        )}
        {(c?.title || c?.cta) && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            {c?.title && (
              <span className="min-w-0 break-words font-medium text-ink" title="Judul">
                {c.title}
              </span>
            )}
            {c?.cta && (
              <span className="whitespace-nowrap rounded-md border border-line px-1.5 py-0.5 text-[11px] text-muted" title="Tombol ajakan (CTA)">
                {ctaLabel(c.cta)}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function SortIcon({ active, dir }: { active: boolean; dir: "asc" | "desc" }) {
  const cls = "size-3 shrink-0";
  if (!active) return <ArrowUpDown aria-hidden="true" className={`${cls} text-zinc-300`} />;
  return dir === "asc" ? <ArrowUp aria-hidden="true" className={cls} /> : <ArrowDown aria-hidden="true" className={cls} />;
}

export function KontenIklanTabel({ items }: { items: KontenIklan[] }) {
  const [key, setKey] = useState<SortKey>("spend");
  const [dir, setDir] = useState<"asc" | "desc">("desc");

  if (items.length === 0) {
    return <p className="px-5 pb-6 text-sm text-muted">Belum ada iklan yang tayang di rentang ini.</p>;
  }

  const rows = sortKonten(items, key, dir);
  const urutkan = (k: SortKey) => {
    if (k === key) setDir(dir === "asc" ? "desc" : "asc");
    else {
      setKey(k);
      setDir(NAIK_DULU.includes(k) ? "asc" : "desc");
    }
  };

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="bg-zinc-50/80">
            <th scope="col" className={`${headCls} text-left`}>
              Iklan
            </th>
            {COLS.map((c) => {
              const active = c.sort === key;
              return (
                <th
                  key={c.head}
                  scope="col"
                  title={c.title}
                  aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : undefined}
                  className={`${headCls} ${c.text ? "text-left" : "text-right"}`}
                >
                  {c.sort ? (
                    <button
                      type="button"
                      onClick={() => urutkan(c.sort!)}
                      className={`inline-flex items-center gap-1 rounded hover:text-ink ${active ? "text-ink" : ""}`}
                    >
                      {c.head}
                      <SortIcon active={active} dir={dir} />
                    </button>
                  ) : (
                    c.head
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((k) => (
            <tr key={k.adId} className="hover:bg-zinc-50">
              <td className={`${cellCls} text-left`}>
                <IklanCell k={k} />
              </td>
              {COLS.map((c) => (
                <td
                  key={c.head}
                  className={`${cellCls} ${c.text ? "min-w-40 text-left text-xs text-zinc-600" : "whitespace-nowrap text-right tabular-nums"}`}
                >
                  {c.cell(k)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
