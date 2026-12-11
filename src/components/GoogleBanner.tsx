import { signOut } from "../auth";

/** Banner saat token Google belum tersambung. Keluar lalu masuk ulang. */
export function GoogleBanner() {
  return (
    <div role="alert" className="flex flex-col gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
      <p className="font-medium">Akun Google belum tersambung</p>
      <p>Masuk ulang dengan Google agar dasbor bisa membaca dan menulis spreadsheet.</p>
      <p className="text-xs">
        Kalau ini muncul lagi setiap sekitar 7 hari, aplikasi OAuth di Google Cloud masih berstatus
        &quot;Testing&quot;. Ubah ke Internal atau In production (lihat docs/setup.md langkah 1.3).
      </p>
      <form
        action={async () => {
          "use server";
          await signOut({ redirectTo: "/login" });
        }}
      >
        <button type="submit" className="mt-1 inline-flex min-h-11 items-center rounded-lg bg-amber-900 px-4 font-semibold text-white hover:bg-amber-950">
          Masuk ulang dengan Google
        </button>
      </form>
    </div>
  );
}
