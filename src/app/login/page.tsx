import { signIn } from "../../auth";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-6">
      <div className="flex w-full max-w-sm flex-col gap-6 rounded-2xl border border-line bg-white p-8 shadow-xs">
        <div className="flex items-center gap-3">
          <div
            aria-hidden="true"
            className="relative flex size-10 items-center justify-center rounded-[10px] bg-ink text-lg font-bold text-white"
          >
            D
            <span className="absolute -right-0.5 -top-0.5 size-3 rounded-full border-2 border-white bg-accent" />
          </div>
          <div className="flex flex-col">
            <h1 className="text-xl font-bold tracking-tight">Difund</h1>
            <span className="text-[13px] text-muted">Amal Sholeh · dashboard</span>
          </div>
        </div>
        <p className="text-sm leading-relaxed text-muted">
          Dasbor iklan Meta dan penarikan data donasi. Hanya untuk pemilik.
        </p>
        {error && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800">
            {error === "AccessDenied"
              ? "Akun Google ini tidak memiliki akses. Masuk dengan akun pemilik."
              : "Gagal masuk. Silakan coba lagi."}
          </p>
        )}
        <form
          action={async () => {
            "use server";
            await signIn("google", { redirectTo: "/" });
          }}
        >
          <button
            type="submit"
            className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-ink px-4 text-sm font-medium text-white hover:bg-zinc-700"
          >
            Masuk dengan Google
          </button>
        </form>
      </div>
    </main>
  );
}
