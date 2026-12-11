import { signOut } from "../auth";

/** Banner saat token Google belum tersambung. Keluar lalu masuk ulang. */
export function GoogleBanner() {
  return (
    <div role="alert" className="space-y-2 rounded border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
      <p className="font-medium">Akun Google belum tersambung</p>
      <p>Masuk ulang dengan Google agar dasbor bisa membaca dan menulis spreadsheet.</p>
      <form
        action={async () => {
          "use server";
          await signOut({ redirectTo: "/login" });
        }}
      >
        <button type="submit" className="rounded bg-amber-900 px-3 py-1.5 text-white">
          Masuk ulang dengan Google
        </button>
      </form>
    </div>
  );
}
