/**
 * Isi halaman Ruang kerja di bawah PageHeader: gedung (mulai xl), ringkasan (di bawah xl),
 * papan lengkap, dan aktivitas terbaru. Semua teks data dirender sebagai teks React.
 * Batasnya xl (1280px) karena sidebar memakan ~330px; di bawah itu teks gelembung terlalu kecil.
 * Penyegaran berkala (`Segarkan`) dipasang di halaman, bukan di sini.
 */
import Link from "next/link";
import { KOLOM_GEDUNG, LABEL_RUANG, type Gedung } from "../../lib/gedung/susun";
import { waktuLabel } from "../../lib/laporan/tampil";
import { labelPelaku, labelStatus } from "../tugas/Timeline";
import { card } from "../ui";
import { AdeganGedung } from "./AdeganGedung";

function Ringkasan({ gedung }: { gedung: Gedung }) {
  const { mejaKamu } = gedung;
  return (
    <section aria-labelledby="h-ringkasan" className="flex flex-col gap-3 xl:hidden">
      <div className="flex flex-col gap-0.5">
        <h2 id="h-ringkasan" className="text-lg font-semibold">Ringkasan</h2>
        <p className="text-sm text-muted">{gedung.ringkas}</p>
      </div>
      <ul className={`${card} divide-y divide-line`}>
        {gedung.agen.map((a) => (
          <li key={a.peran} className="flex flex-col gap-0.5 px-4 py-3 text-sm">
            <span>
              <span className="font-semibold">{a.label}</span>
              <span className="text-muted"> · {LABEL_RUANG[a.ruang]}</span>
            </span>
            {a.tautan ? (
              <Link href={a.tautan} className="break-words">{a.gelembung}</Link>
            ) : (
              <span className="break-words text-zinc-700">{a.gelembung}</span>
            )}
          </li>
        ))}
        <li className="flex flex-col gap-1 px-4 py-3 text-sm">
          <span>
            <span className="font-semibold">Kamu</span>
            <span className="text-muted"> · Kopi Difund</span>
          </span>
          <span className="break-words text-zinc-700">{mejaKamu.teks}</span>
          {mejaKamu.jumlah > 0 && (
            <Link href={mejaKamu.tautan} className="font-medium">Lihat dan setujui</Link>
          )}
        </li>
      </ul>
    </section>
  );
}

function Papan({ papan }: { papan: Gedung["papan"] }) {
  return (
    <section id="papan" aria-labelledby="h-papan" className="flex scroll-mt-6 flex-col gap-3">
      <h2 id="h-papan" className="text-lg font-semibold">Papan</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {KOLOM_GEDUNG.map((kol) => (
          <div key={kol} className="flex min-w-0 flex-col gap-2 rounded-2xl bg-zinc-50 p-3">
            <h3 className="px-1 text-sm font-semibold">
              {kol} <span className="font-normal text-muted">({papan[kol].length})</span>
            </h3>
            {papan[kol].length === 0 ? (
              <p className="px-1 text-xs text-muted">
                {kol === "Tayang" ? "Mulai di langkah pemasangan Meta." : "Kosong"}
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {papan[kol].map((c) => (
                  <li key={c.id} className={`${card} flex min-w-0 flex-col gap-0.5 p-3 text-sm`}>
                    <Link href={c.tautan} className="break-words font-medium">{c.judul}</Link>
                    <span className="break-words text-xs text-muted">{c.label}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function Aktivitas({ aktivitas }: { aktivitas: Gedung["aktivitas"] }) {
  return (
    <section aria-labelledby="h-aktivitas" className="flex flex-col gap-3">
      <h2 id="h-aktivitas" className="text-lg font-semibold">Aktivitas terbaru</h2>
      {aktivitas.length === 0 ? (
        <p className="text-sm text-muted">Belum ada aktivitas.</p>
      ) : (
        <ol className={`${card} divide-y divide-line`}>
          {aktivitas.map((x, i) => (
            <li key={i} className="flex flex-col gap-0.5 px-4 py-3 text-sm">
              <span className="break-words">
                <span className="text-muted">{waktuLabel(x.waktu)} WIB</span>
                {" · "}
                <span className="font-medium">{labelPelaku(x.pelaku)}</span>
                {" · "}
                <Link href={x.tautan}>{x.judul}</Link>
                {" · "}
                {x.dari ? `${labelStatus(x.dari)} → ${labelStatus(x.ke)}` : `dibuat: ${labelStatus(x.ke)}`}
              </span>
              {x.catatan && <span className="break-words text-muted">Catatan: {x.catatan}</span>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function RuangKerjaView({ gedung }: { gedung: Gedung }) {
  return (
    <div className="flex flex-col gap-8">
      <section aria-label="Gedung Difund" className="hidden overflow-hidden rounded-2xl border border-line xl:block">
        <AdeganGedung gedung={gedung} />
      </section>
      <Ringkasan gedung={gedung} />
      <Papan papan={gedung.papan} />
      <Aktivitas aktivitas={gedung.aktivitas} />
    </div>
  );
}
