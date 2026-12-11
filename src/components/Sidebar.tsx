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

export function Sidebar({ signOutButton }: { signOutButton: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <aside className="border-b border-gray-200 bg-gray-50 md:min-h-screen md:w-56 md:border-b-0 md:border-r">
      <div className="flex items-center justify-between px-4 py-3 md:block">
        <span className="text-lg font-semibold">Difund</span>
        <div className="md:hidden">{signOutButton}</div>
      </div>
      <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col md:px-3">
        {ITEMS.map((item) => {
          const base = "whitespace-nowrap rounded px-3 py-2 text-sm";
          if (!item.href) {
            return (
              <span
                key={item.label}
                aria-disabled="true"
                className={`${base} cursor-not-allowed text-gray-400`}
              >
                {item.label} <span className="text-xs">segera</span>
              </span>
            );
          }
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.label}
              href={item.href}
              className={`${base} ${active ? "bg-black text-white" : "text-gray-800 hover:bg-gray-200"}`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="hidden px-3 py-4 md:block">{signOutButton}</div>
    </aside>
  );
}
