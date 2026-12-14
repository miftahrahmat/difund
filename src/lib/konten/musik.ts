// Daftar backsound berlisensi. Berkasnya ada di aset-agen/musik/ dan disajikan lewat rute agen.

export type TrekMusik = {
  id: string;
  judul: string;
  suasana: string;
  sumber: string;
  lisensi: string;
  /** Tanggal lisensi terakhir diperiksa (YYYY-MM-DD). */
  diperiksa: string;
  /** Detik mulai bagian sedih dan bagian harapan di trek. */
  sedihMulai: number;
  harapanMulai: number;
  berkas: string;
};

export const TREK_MUSIK: readonly TrekMusik[] = [
  {
    id: "mixkit-614",
    judul: "Silent Descent",
    suasana: "haru, harapan",
    sumber: "https://mixkit.co/free-stock-music/",
    lisensi: "Mixkit Stock Music Free License",
    diperiksa: "2026-12-14",
    sedihMulai: 0,
    harapanMulai: 71.2,
    berkas: "mixkit-614.mp3",
  },
];

/** Nama tampil trek, mis. "Silent Descent (Mixkit)": judul plus sumber dari host tautan. Id tak dikenal apa adanya. */
export function judulMusik(id: string): string {
  const t = TREK_MUSIK.find((x) => x.id === id);
  if (!t) return id;
  const sumber = new URL(t.sumber).hostname.replace(/^www\./, "").split(".")[0];
  return `${t.judul} (${sumber.charAt(0).toUpperCase()}${sumber.slice(1)})`;
}
