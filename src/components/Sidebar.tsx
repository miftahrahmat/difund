"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS: { label: string; href?: string }[] = [
  { label: "Beranda", href: "/" },
  { label: "Iklan" },
  { label: "Permintaan" },
  { label: "Analisis" },
  { label: "Inovasi" },
  { label: "Tarik data", href: "/tarik" },
  { label: "Pengaturan", href: "/pengaturan" },
];

const itemBase =
  "flex min-h-11 items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 text-sm font-medium no-underline";
const chipBase = "rounded-full px-[7px] py-0.5 text-[11px] font-semibold";

export function Sidebar({ signOutButton }: { signOutButton: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <aside className="flex flex-col gap-4 bg-ink px-3 py-4 text-zinc-50 md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:gap-6 md:py-5">
      <div className="flex items-center justify-between gap-2 px-2">
        <div className="flex items-center gap-2.5">
          <div
            aria-hidden="true"
            className="flex size-[34px] items-center justify-center rounded-[9px] bg-brand text-[17px] font-bold text-teal-950"
          >
            D
          </div>
          <div className="flex flex-col">
            <span className="text-[17px] font-bold tracking-tight">Difund</span>
            <span className="text-xs text-zinc-400">Amal Sholeh · dashboard</span>
          </div>
        </div>
        <div className="md:hidden">{signOutButton}</div>
      </div>
      <nav aria-label="Menu utama" className="flex gap-0.5 overflow-x-auto md:flex-col">
        {ITEMS.map((item) => {
          if (!item.href) {
            return (
              <span key={item.label} aria-disabled="true" className={`${itemBase} hidden cursor-not-allowed text-zinc-500 md:flex`}>
                <span>{item.label}</span>
                <span className={`${chipBase} bg-zinc-800 text-zinc-400`}>segera</span>
              </span>
            );
          }
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.label}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`${itemBase} ${
                active ? "bg-zinc-50 text-ink hover:text-ink" : "text-zinc-200 hover:bg-zinc-800 hover:text-zinc-50"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto hidden flex-col gap-2.5 border-t border-zinc-700 px-2 pt-3.5 md:flex">
        <span className="text-xs text-zinc-400">Masuk sebagai pemilik (Google)</span>
        {signOutButton}
      </div>
    </aside>
  );
}
