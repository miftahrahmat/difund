/**
 * Gelembung ucapan karakter: kotak putih, radius 12, garis atas 4px warna peran, Inter 12px.
 * Baris pertama "<nama> · <sub>", ekor segi empat diputar 45° di bawah (menonjol 6px).
 * `ekor` = posisi x tengah ekor dari kiri kotak (bawaan: tengah), untuk gelembung yang digeser dari karakternya.
 * `ekorKiri` = posisi y tengah ekor dari atas kotak: ekor pindah ke sisi kiri, untuk gelembung di samping karakter.
 * Kotak ini tidak menempatkan dirinya sendiri; pemanggil menaruhnya sehingga ekor menunjuk karakter.
 * Di adegan 3D, taruh di dalam bungkus bertinggi nyata (mis. lebar×150, gelembung di `bottom: 8px`),
 * seperti mockup: bungkus bertinggi 0 diurutkan salah oleh Chromium dan tertutup dinding belakang.
 */
import type { ReactNode } from "react";

export function Gelembung({
  nama,
  sub,
  warna,
  children,
  lebar = 168,
  ekor = lebar / 2,
  ekorKiri,
}: {
  nama: string;
  sub: string;
  warna: string;
  children: ReactNode;
  lebar?: number;
  ekor?: number;
  ekorKiri?: number;
}) {
  return (
    <div
      className="relative box-border rounded-xl bg-white px-2.5 py-2 text-xs/[1.4] text-zinc-800 shadow-[0_8px_18px_rgba(24,24,27,0.2)]"
      style={{ width: lebar, borderTop: `4px solid ${warna}` }}
    >
      <div className="font-bold text-ink">
        {nama} <span className="font-medium text-muted">· {sub}</span>
      </div>
      {children}
      {ekorKiri === undefined ? (
        <div aria-hidden="true" className="absolute -bottom-1.5 size-3 rotate-45 bg-white" style={{ left: ekor - 6 }} />
      ) : (
        <div aria-hidden="true" className="absolute -left-1.5 size-3 rotate-45 bg-white" style={{ top: ekorKiri - 6 }} />
      )}
    </div>
  );
}
