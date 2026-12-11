import { signIn } from "../../auth";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-4 text-center">
        <h1 className="text-2xl font-semibold">Difund</h1>
        <p className="text-sm text-gray-600">
          Dasbor iklan. Hanya untuk pemilik.
        </p>
        {error && (
          <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">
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
            className="w-full rounded bg-black px-4 py-2 text-white"
          >
            Masuk dengan Google
          </button>
        </form>
      </div>
    </main>
  );
}
