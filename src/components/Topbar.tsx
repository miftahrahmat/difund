"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { btnPrimary } from "./ui";

const TITLES: [string, string][] = [
  ["/iklan", "Data iklan"],
  ["/tarik", "Tarik data"],
  ["/laporan", "Laporan analisis"],
  ["/tugas", "Tugas & rapat"],
  ["/ruang-kerja", "Ruang kerja"],
  ["/pengaturan", "Pengaturan"],
];

export function Topbar({ today }: { today: string }) {
  const pathname = usePathname();
  const title = TITLES.find(([p]) => pathname.startsWith(p))?.[1] ?? "Beranda";
  return (
    <div className="flex min-h-14 items-center justify-between gap-3 border-b border-line px-4 md:px-6">
      <nav aria-label="Lokasi" className="flex items-center gap-2 text-sm">
        <span className="text-muted">Difund</span>
        <span aria-hidden="true" className="text-zinc-300">/</span>
        <span className="font-medium">{title}</span>
      </nav>
      <div className="flex items-center gap-3">
        <span className="hidden text-xs text-muted sm:inline">{today}</span>
        {!pathname.startsWith("/tarik") && (
          <Link href="/tarik" className={`${btnPrimary} min-h-9 px-3.5 text-[13px]`}>
            <RefreshCw aria-hidden="true" className="size-3.5" />
            Tarik data
          </Link>
        )}
      </div>
    </div>
  );
}
