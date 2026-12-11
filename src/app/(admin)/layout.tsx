import { redirect } from "next/navigation";
import { auth, signOut } from "../../auth";
import { isOwner } from "../../lib/auth/isOwner";
import { getEnv } from "../../lib/env";
import { Sidebar } from "../../components/Sidebar";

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
        className="inline-flex min-h-10 w-full items-center justify-center rounded-lg border border-zinc-600 px-3 text-[13px] text-zinc-200 hover:bg-zinc-800"
      >
        Keluar
      </button>
    </form>
  );

  return (
    <div className="flex min-h-screen flex-col bg-canvas md:flex-row">
      <Sidebar signOutButton={signOutButton} />
      <main className="min-w-0 flex-1 px-4 pb-12 pt-6 md:px-10 md:pt-8">{children}</main>
    </div>
  );
}
