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
      <button type="submit" className="rounded border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-100">
        Keluar
      </button>
    </form>
  );

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <Sidebar signOutButton={signOutButton} />
      <main className="min-w-0 flex-1 p-4 md:p-8">{children}</main>
    </div>
  );
}
