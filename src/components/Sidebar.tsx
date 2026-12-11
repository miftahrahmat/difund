"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  ChartLine,
  Inbox,
  LayoutDashboard,
  Lightbulb,
  ListChecks,
  Megaphone,
  NotebookText,
  RefreshCw,
  Settings,
  type LucideIcon,
} from "lucide-react";

type Item = { label: string; href?: string; icon: LucideIcon };

const MAIN: Item[] = [
  { label: "Beranda", href: "/", icon: LayoutDashboard },
  { label: "Data iklan", href: "/iklan", icon: ChartLine },
  { label: "Tarik data", href: "/tarik", icon: RefreshCw },
  { label: "Laporan analisis", href: "/laporan", icon: NotebookText },
  { label: "Tugas & rapat", href: "/tugas", icon: ListChecks },
  { label: "Ruang kerja", href: "/ruang-kerja", icon: Building2 },
];
const SOON: Item[] = [
  { label: "Buat iklan", icon: Megaphone },
  { label: "Permintaan", icon: Inbox },
  { label: "Inovasi", icon: Lightbulb },
];
const SETTINGS: Item = { label: "Pengaturan", href: "/pengaturan", icon: Settings };

const base =
  "flex min-h-10 items-center gap-2.5 whitespace-nowrap rounded-lg border px-2.5 text-sm no-underline";

function NavLink({ item, pathname }: { item: Item; pathname: string }) {
  const Icon = item.icon;
  if (!item.href) {
    return (
      <span aria-disabled="true" className={`${base} cursor-not-allowed border-transparent text-zinc-400`}>
        <Icon aria-hidden="true" className="size-4" />
        <span className="flex-1">{item.label}</span>
        <span className="rounded-full bg-zinc-200/70 px-1.5 py-px text-[10px] font-medium text-zinc-500">segera</span>
      </span>
    );
  }
  const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={`${base} ${
        active
          ? "border-line bg-white font-medium text-ink shadow-xs hover:text-ink"
          : "border-transparent text-zinc-600 hover:bg-zinc-200/50 hover:text-ink"
      }`}
    >
      <Icon aria-hidden="true" className={`size-4 ${active ? "text-ink" : "text-zinc-500"}`} />
      {item.label}
    </Link>
  );
}

export type SidebarUser = { name: string; email: string; image?: string | null };

export function Sidebar({ user, signOutButton }: { user: SidebarUser; signOutButton: React.ReactNode }) {
  const pathname = usePathname();
  const initial = (user.name || user.email || "?").trim().charAt(0).toUpperCase();
  return (
    <aside className="flex flex-col print:hidden gap-4 px-3 py-3 md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0 md:gap-6 md:py-4">
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2.5">
          <div aria-hidden="true" className="relative flex size-8 items-center justify-center rounded-lg bg-ink text-sm font-bold text-white">
            D
            <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full border-2 border-canvas bg-accent" />
          </div>
          <div className="flex flex-col leading-tight">
            <span className="text-sm font-semibold">Difund</span>
            <span className="text-xs text-muted">Amal Sholeh</span>
          </div>
        </div>
        <div className="md:hidden">{signOutButton}</div>
      </div>

      <nav aria-label="Menu utama" className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible">
        {[...MAIN, SETTINGS].map((item) => (
          <div key={item.label} className={item === SETTINGS ? "md:hidden" : ""}>
            <NavLink item={item} pathname={pathname} />
          </div>
        ))}
        <p className="mt-5 hidden px-2.5 pb-1 text-xs text-muted md:block">Segera hadir</p>
        {SOON.map((item) => (
          <div key={item.label} className="hidden md:block">
            <NavLink item={item} pathname={pathname} />
          </div>
        ))}
      </nav>

      <div className="mt-auto hidden flex-col gap-3 md:flex">
        <NavLink item={SETTINGS} pathname={pathname} />
        <div className="flex items-center gap-2.5 rounded-xl border border-line bg-white p-2.5">
          {user.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.image} alt="" className="size-8 rounded-full" referrerPolicy="no-referrer" />
          ) : (
            <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent">
              {initial}
            </span>
          )}
          <div className="flex min-w-0 flex-1 flex-col leading-tight">
            <span className="truncate text-sm font-medium">{user.name || "Pemilik"}</span>
            <span className="truncate text-xs text-muted">{user.email}</span>
          </div>
        </div>
        {signOutButton}
      </div>
    </aside>
  );
}
