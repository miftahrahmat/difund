import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { auth, signOut } from "../../auth";
import { isOwner } from "../../lib/auth/isOwner";
import { getEnv } from "../../lib/env";
import { Sidebar } from "../../components/Sidebar";
import { Topbar } from "../../components/Topbar";

function todayWib(): string {
  return new Date().toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!isOwner(session?.user?.email, getEnv().OWNER_EMAIL)) redirect("/login");

  const signOutButton = (
    <form
      action={async () => {
        "use server";
        await signOut({ redirectTo: "/login" });
      }}
    >
      <button
        type="submit"
        className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg px-3 text-[13px] text-muted hover:bg-zinc-200/60 hover:text-ink"
      >
        <LogOut aria-hidden="true" className="size-3.5" />
        Keluar
      </button>
    </form>
  );

  return (
    <div className="min-h-screen bg-canvas md:flex">
      <Sidebar
        user={{
          name: session?.user?.name ?? "",
          email: session?.user?.email ?? "",
          image: session?.user?.image,
        }}
        signOutButton={signOutButton}
      />
      <div className="min-w-0 flex-1 md:py-2 md:pr-2 print:p-0">
        <div className="min-h-screen border-line bg-white md:min-h-[calc(100vh-1rem)] md:rounded-2xl md:border md:shadow-xs print:min-h-0 print:rounded-none print:border-0 print:shadow-none">
          <div className="print:hidden">
            <Topbar today={todayWib()} />
          </div>
          <main className="px-4 pb-12 pt-6 md:px-8 md:pt-7">{children}</main>
        </div>
      </div>
    </div>
  );
}
