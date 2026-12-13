"use client";

/**
 * Adegan 3D Gedung Difund dengan data: agen duduk di ruang sesuai `ruang`, pemilik duduk di Kopi Difund,
 * papan kecil di ruang rapat, kartu judul, dan label lantai.
 * Karakter dan papan adalah tautan; pemandangan sendiri aria-hidden (di `Latar.tsx`).
 * Gelembung agen yang bekerja dan tumpukan kertas pemilik juga bisa diklik, tetapi sebagai tautan
 * kedua (tabIndex −1, aria-hidden): target keyboard dan pembaca layar tetap satu per tokoh.
 */
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { KOLOM_GEDUNG, LABEL_RUANG, type Gedung, type KeadaanAgen, type KolomGedung } from "../../lib/gedung/susun";
import type { Peran } from "../../lib/tugas/types";
import { Gelembung } from "./Gelembung";
import { Karakter, UKURAN_POSE, WARNA_PERAN } from "./Karakter";
import { Latar3D, LatarLangit } from "./Latar";
import { MEJA_KOPI, PAPAN_TUGAS } from "./latar";
import { Panggung } from "./Panggung";
import { POSISI, POSISI_PEMILIK, type Titik } from "./posisi";

const mutlak: CSSProperties = { position: "absolute", left: 0, top: 0 };

/** Pindah ruang: transform 1200 ms ease-in-out; tanpa transisi saat prefers-reduced-motion. */
const PINDAH = "transition-transform duration-[1200ms] ease-[ease-in-out] motion-reduce:transition-none";
/** Cincin fokus untuk tautan datar (tombol di gelembung). */
const CINCIN =
  "rounded-lg outline-none focus-visible:outline-solid focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-accent";

/**
 * Cincin fokus untuk tautan di adegan 3D. `outline` pada elemen ber-transform 3D hanya tergambar
 * sebagian di Chromium, jadi cincinnya berupa anak elemen berbingkai. Tautan induk: `group/c`.
 */
function Cincin() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 hidden rounded-lg border-[3px] border-accent group-focus-visible/c:block"
    />
  );
}
/** `pointer-events-auto`: akar 3D di `Panggung` memakai `pointer-events: none`. */
const TAUTAN_3D = "group/c pointer-events-auto outline-none";

/** Tinggi nyata bungkus gelembung (bungkus setinggi 0 diurutkan salah oleh Chromium). */
const TINGGI_BUNGKUS = 160;

/**
 * Letak gelembung: `x` = tepi kiri kotak, `bawah` = tepi bawah kotak (ekor menonjol 6px di bawahnya),
 * `z` = kedalaman bungkus. Ekor diarahkan ke titik kaki karakter.
 * `samping`: gelembung di kanan karakter, rata atas di bungkusnya (atas = bawah + 8 − tinggi), dengan ekor
 * di sisi kiri pada ketinggian `samping` dari atas kotak (setinggi kepala karakter).
 */
type LetakGelembung = { x: number; bawah: number; z: number; lebar: number; tinggi?: number; samping?: number };

/**
 * Gelembung tempat kerja. Meja berjarak 160, jadi gelembung meja selebar 144; gelembung meja 1 digeser
 * dari dinding kiri dan yang lain ikut bergeser supaya tidak bertumpuk.
 * Strategi duduk di ujung kiri meja rapat; gelembungnya di kanannya, di bawah papan tugas, dan seluruhnya
 * di kanan dinding kaca (x 680): gelembung yang memotong kaca tampak di balik kaca (berwarna dan tergaris).
 * Dua gelembung studio iklan & web (lantai 1) di atas mejanya, dijauhkan dari dinding kiri (terpotong tiang)
 * dan dari dinding kaca (x 470).
 */
const GELEMBUNG_KERJA: Record<Peran, LetakGelembung> = {
  analis: { x: 22, bawah: 374, z: -120, lebar: 144 },
  copywriter: { x: 182, bawah: 374, z: -120, lebar: 144 },
  desainer: { x: 338, bawah: 374, z: -120, lebar: 144 },
  "video editor": { x: 494, bawah: 374, z: -120, lebar: 144 },
  strategi: { x: 760, bawah: 476, z: -140, lebar: 228, tinggi: 104, samping: 24 },
  "pengelola iklan": { x: 252, bawah: 648, z: -120, lebar: 196 },
  developer: { x: 24, bawah: 648, z: -120, lebar: 190 },
};
/**
 * Gelembung pemilik di atas kepalanya di pojok Kopi Difund. Harus tetap di bawah balok atap (y 0–14):
 * bungkus setinggi 100 supaya tidak menembus bidang atap, dan tombolnya di samping teks supaya
 * gelembung dengan teks tiga baris pun setinggi ±88.
 */
const GELEMBUNG_PEMILIK: LetakGelembung = { x: 684, bawah: 104, z: -20, lebar: 284, tinggi: 100 };

/** Gelembung balkon (muncul saat hover/fokus), selalu di antara dua tiang atap depan. */
const LEBAR_GELEMBUNG_BALKON = 220;
/**
 * Celah antar tiang atap depan (tiang di x −4–10, 326–340, 656–670). Tiang berdiri di depan gelembung
 * (z 6), jadi tampak bergeser ke kiri sekitar 16; batas celah sudah disesuaikan.
 */
const CELAH_TIANG: [number, number][] = [
  [14, 300],
  [330, 640],
];
function letakBalkon(t: Titik): LetakGelembung {
  const [kiri, kanan] = CELAH_TIANG.find(([, k]) => t.x < k) ?? CELAH_TIANG[CELAH_TIANG.length - 1];
  const x = Math.max(kiri, Math.min(t.x - LEBAR_GELEMBUNG_BALKON / 2, kanan - LEBAR_GELEMBUNG_BALKON));
  // Di depan karakter, di antara tiang. Bungkus setinggi 80 supaya seluruhnya di bawah bidang atap (y 0):
  // bungkus yang menembus atap diurutkan di belakang atap dan gelembungnya terpotong.
  return { x, bawah: t.y - UKURAN_POSE.duduk.h - 8, z: t.z + 40, lebar: LEBAR_GELEMBUNG_BALKON, tinggi: 80 };
}

function transformKarakter(t: Titik, pose: "berdiri" | "duduk"): string {
  const { w, h } = UKURAN_POSE[pose];
  return `translate3d(${t.x - w / 2}px, ${t.y - h}px, ${t.z}px) rotateY(14deg)`;
}

function transformGelembung(g: LetakGelembung): string {
  return `translate3d(${g.x}px, ${g.bawah + 8 - (g.tinggi ?? TINGGI_BUNGKUS)}px, ${g.z}px) rotateY(14deg)`;
}

function BungkusGelembung({
  letak,
  className = "",
  bisaDiklik = false,
  children,
}: {
  letak: LetakGelembung;
  className?: string;
  bisaDiklik?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={`pointer-events-none ${PINDAH} ${className}`}
      style={{
        ...mutlak,
        width: letak.lebar,
        height: letak.tinggi ?? TINGGI_BUNGKUS,
        transformOrigin: "50% 100%",
        transform: transformGelembung(letak),
      }}
    >
      <div className={`absolute left-0 ${letak.samping === undefined ? "bottom-2" : "top-0"} ${bisaDiklik ? "pointer-events-auto" : ""}`}>
        {children}
      </div>
    </div>
  );
}

function Agen({ a }: { a: KeadaanAgen }) {
  const diBalkon = a.ruang === "balkon";
  const titik = diBalkon ? POSISI[a.peran].balkon : POSISI[a.peran].kerja;
  const pose = "duduk";
  const { w, h } = UKURAN_POSE[pose];
  const letak = diBalkon ? letakBalkon(titik) : GELEMBUNG_KERJA[a.peran];
  const bisaDiklik = !diBalkon && a.tautan !== null;
  const isi = (
    <Gelembung
      nama={a.label}
      sub="Agen"
      warna={WARNA_PERAN[a.peran]}
      lebar={letak.lebar}
      ekor={titik.x - letak.x}
      ekorKiri={letak.samping}
    >
      {/* Maks 6 baris supaya gelembung tidak tumbuh melewati bungkusnya sampai ke langit-langit. */}
      <span className="line-clamp-6 [overflow-wrap:anywhere]">{a.gelembung}</span>
    </Gelembung>
  );
  // Bungkus sendiri per agen supaya `peer` hanya mengenai gelembung agen ini.
  return (
    <div style={{ ...mutlak, transformStyle: "preserve-3d" }}>
      <Link
        href={a.tautan ?? "/tugas"}
        aria-label={`${a.label}, ${LABEL_RUANG[a.ruang]}: ${a.gelembung}`}
        className={`peer ${PINDAH} ${TAUTAN_3D}`}
        style={{ ...mutlak, width: w, height: h, transformOrigin: "50% 100%", transform: transformKarakter(titik, pose) }}
      >
        <Karakter siapa={a.peran} pose={pose} />
        <Cincin />
        {diBalkon && (
          <span
            aria-hidden="true"
            className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap rounded-full bg-white/90 px-1.5 py-px text-[10px] font-semibold text-ink shadow-xs"
          >
            {a.label}
          </span>
        )}
      </Link>
      {/* Gelembung balkon tetap pointer-events-none: kalau bisa di-hover, gelembungnya berkedip. */}
      <BungkusGelembung
        letak={letak}
        className={diBalkon ? "invisible peer-hover:visible peer-focus-visible:visible" : ""}
        bisaDiklik={bisaDiklik}
      >
        {bisaDiklik && a.tautan ? (
          <Link href={a.tautan} tabIndex={-1} aria-hidden="true" className="block no-underline">
            {isi}
          </Link>
        ) : (
          <div aria-hidden="true">{isi}</div>
        )}
      </BungkusGelembung>
    </div>
  );
}

function Pemilik({ meja }: { meja: Gedung["mejaKamu"] }) {
  const t = POSISI_PEMILIK;
  const { w, h } = UKURAN_POSE.duduk;
  const lembar = Math.min(meja.jumlah, 8);
  const menunggu = meja.jumlah > 0;
  // Saat ada yang menunggu, target keyboard dan teks yang dibacakan ada di gelembung (tombol
  // "Lihat dan setujui"), jadi karakter tidak ikut difokus atau dibacakan. Saat kosong, karakter
  // yang membawa teksnya dan gelembungnya disembunyikan dari pembaca layar.
  return (
    <>
      <Link
        href={meja.tautan}
        {...(menunggu
          ? { tabIndex: -1, "aria-hidden": true }
          : { "aria-label": `Kamu, Kopi Difund: ${meja.teks}` })}
        className={TAUTAN_3D}
        style={{ ...mutlak, width: w, height: h, transformOrigin: "50% 100%", transform: transformKarakter(t, "duduk") }}
      >
        <Karakter siapa="pemilik" pose="duduk" />
        <Cincin />
      </Link>
      {lembar > 0 && (
        <Link
          href={meja.tautan}
          tabIndex={-1}
          aria-hidden="true"
          className="pointer-events-auto"
          style={{
            ...mutlak,
            width: 34,
            height: lembar * 3,
            transformOrigin: "50% 100%",
            transform: `translate3d(${MEJA_KOPI.x - 17}px, ${MEJA_KOPI.y - lembar * 3}px, ${MEJA_KOPI.z + 1}px) rotateY(14deg)`,
            background: "repeating-linear-gradient(180deg, #ffffff 0 2px, #d4d4d8 2px 3px)",
            boxShadow: "0 1px 2px rgba(24,24,27,0.25)",
          }}
        />
      )}
      <BungkusGelembung letak={GELEMBUNG_PEMILIK} bisaDiklik>
        <div aria-hidden={menunggu ? undefined : true}>
          <Gelembung nama="Kamu" sub="Pemilik" warna={WARNA_PERAN.pemilik} lebar={GELEMBUNG_PEMILIK.lebar} ekor={t.x - GELEMBUNG_PEMILIK.x}>
            {/* Tombol di samping teks (bukan di bawahnya) supaya gelembung tetap di bawah atap balkon. */}
            <div className="flex items-end gap-2">
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{meja.teks}</span>
              {menunggu && (
                <Link
                  href={meja.tautan}
                  className={`shrink-0 rounded-full bg-ink px-2.5 py-1 font-semibold text-white no-underline hover:bg-zinc-700 hover:text-white ${CINCIN}`}
                >
                  Lihat dan setujui
                </Link>
              )}
            </div>
          </Gelembung>
        </div>
      </BungkusGelembung>
    </>
  );
}

const WARNA_CATATAN: Record<KolomGedung, string> = {
  Analisis: "#c4b5fd",
  Rapat: "#fde68a",
  Brief: "#bae6fd",
  Produksi: "#fdba74",
  Setuju: "#fecaca",
  Tayang: "#86efac",
};

function PapanKecil({ papan }: { papan: Gedung["papan"] }) {
  const ringkas = KOLOM_GEDUNG.map((k) => `${k} ${papan[k].length}`).join(", ");
  const tepi = 4;
  return (
    <a
      href="#papan"
      aria-label={`Papan tugas: ${ringkas}. Lihat papan lengkap.`}
      className={`no-underline ${TAUTAN_3D}`}
      style={{
        ...mutlak,
        width: PAPAN_TUGAS.w - 2 * tepi,
        height: PAPAN_TUGAS.h - 2 * tepi,
        transformOrigin: "0 0",
        transform: `translate3d(${PAPAN_TUGAS.x + tepi}px, ${PAPAN_TUGAS.y + tepi}px, ${PAPAN_TUGAS.z + 1}px)`,
        color: "#18181b",
      }}
    >
      <div aria-hidden="true" className="flex h-full flex-col overflow-hidden">
        <div className="px-2 pb-0.5 pt-1.5 text-[11px] font-bold">Papan tugas</div>
        <div className="grid flex-1 grid-cols-6 px-1.5">
          {KOLOM_GEDUNG.map((k, i) => (
            <div key={k} className="flex min-w-0 flex-col gap-1 px-0.5" style={{ borderLeft: i === 0 ? 0 : "1px solid #e7e5e4" }}>
              <div className="text-center text-[9px] font-semibold leading-tight text-stone-600">{k}</div>
              <div className="text-center text-[13px] font-bold leading-none">{papan[k].length}</div>
              {papan[k].slice(0, 2).map((c, j) => (
                <div
                  key={c.id}
                  className="rounded-[3px] p-[3px] text-[8.5px] leading-[1.15] text-zinc-800"
                  style={{ background: WARNA_CATATAN[k], transform: `rotate(${j % 2 === 0 ? -2 : 2}deg)` }}
                >
                  <span className="line-clamp-2 [overflow-wrap:anywhere]">{c.judul}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <Cincin />
    </a>
  );
}

function LabelLantai({ top, nomor, judul, isi }: { top: number; nomor: number; judul: string; isi: string }) {
  return (
    <div
      className="absolute w-44 overflow-hidden rounded-[14px] bg-white shadow-[0_6px_16px_rgba(24,24,27,0.16)]"
      style={{ right: 24, top }}
    >
      <div className="bg-warm px-3 py-1.5 text-[15px] font-bold text-white">Lantai {nomor}</div>
      <div className="px-3 py-2">
        <div className="text-[13px] font-bold text-ink">{judul}</div>
        <div className="mt-0.5 text-xs text-stone-600">{isi}</div>
      </div>
    </div>
  );
}

export function AdeganGedung({ gedung }: { gedung: Gedung }) {
  return (
    <Panggung
      latar={<LatarLangit />}
      isi3d={
        <>
          <Latar3D />
          <PapanKecil papan={gedung.papan} />
          {gedung.agen.map((a) => (
            <Agen key={a.peran} a={a} />
          ))}
          <Pemilik meja={gedung.mejaKamu} />
        </>
      }
      isi2d={
        <>
          <div className="absolute left-6 top-5 rounded-[14px] bg-white px-4 py-2.5 shadow-[0_6px_16px_rgba(24,24,27,0.14)]">
            <div className="text-xl font-bold text-ink">Gedung Difund</div>
            <div className="text-xs text-stone-600">{gedung.ringkas}</div>
          </div>
          <LabelLantai top={150} nomor={3} {...gedung.lantai.l3} />
          <LabelLantai top={400} nomor={2} {...gedung.lantai.l2} />
          <LabelLantai top={680} nomor={1} {...gedung.lantai.l1} />
        </>
      }
    />
  );
}
