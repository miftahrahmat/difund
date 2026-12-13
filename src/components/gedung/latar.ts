/**
 * Data statis pemandangan Gedung Difund.
 *
 * Semua koordinat ada di ruang akar 3D (1000×758, sama dengan mockup
 * `docs/superpowers/specs/aset/gedung-difund-3d.html`): x ke kanan, y ke bawah,
 * z negatif menjauh ke dinding belakang. Lantai 1 di y 758, lantai 2 di y 484,
 * balkon (lantai 3) di y 210. Kedalaman ruangan 270 (z 0 sampai −270).
 */
import type { CSSProperties } from "react";

/** Satu bidang datar gedung. `t` adalah transform persis dari mockup, dengan transform-origin 0 0. */
export type Bidang = { w: number; h: number; t: string; bg: string; gaya?: CSSProperties };

export type Titik3D = { x: number; y: number; z: number };

/** Tinggi lantai (y): balkon, lantai 2, lantai 1. */
export const LANTAI_Y = { balkon: 210, l2: 484, l1: 758 } as const;

/** Meja kerja lantai 2: empat meja berjarak sama (analis, copywriter, desainer, video editor). */
export const LEBAR_MEJA = 140;
export const MEJA_X = [14, 174, 334, 494] as const;

/**
 * Titik kaki karakter (tengah bawah) di ruang akar 3D, untuk ditempatkan dengan
 * `translate3d(x − w/2, y − h, z) rotateY(14deg)` dan `transform-origin: 50% 100%`.
 */
export const KURSI_MEJA: readonly Titik3D[] = MEJA_X.map((x) => ({ x: x + 66, y: 482, z: -190 }));
/** Kursi strategi di ujung kiri meja rapat (gelembungnya di kanan, di bawah papan tugas). */
export const KURSI_RAPAT: Titik3D = { x: 722, y: 482, z: -200 };
/** Kursi pemilik di pojok Kopi Difund (balkon kanan), di sebelah kiri meja kopi. */
export const KURSI_KOPI: Titik3D = { x: 715, y: 210, z: -70 };
/** Meja kopi kecil di sebelah kanan kursi pemilik: tengah daun meja (tumpukan kertas di atasnya). */
export const MEJA_KOPI: Titik3D = { x: 776, y: 176, z: -72 };
/** Meja studio iklan & web di lantai 1 (developer, pengelola iklan), sama seperti meja lantai 2. */
export const MEJA_STUDIO_X = [40, 270] as const;
/** Meja lantai 1 lebih rendah 274 (lantai 758 vs 484). */
const TURUN_L1 = LANTAI_Y.l1 - LANTAI_Y.l2;
export const KURSI_STUDIO: readonly Titik3D[] = MEJA_STUDIO_X.map((x) => ({ x: x + 66, y: 482 + TURUN_L1, z: -190 }));
/**
 * Tempat duduk di balkon, dari kiri ke kanan: dua kursi dan dua beanbag di kiri tiang atap depan,
 * tiga di bangku di kanannya. Berjarak ≥ 70. Tiang (x 326–340, z 6) tampak bergeser ke kanan
 * terhadap benda yang lebih dalam (sekitar 0,24 × kedalaman), jadi semua titik dijauhkan dari tiang
 * menurut kedalamannya.
 */
export const DUDUK_BALKON: readonly Titik3D[] = [
  { x: 35, y: 210, z: -100 },
  { x: 105, y: 210, z: -100 },
  { x: 175, y: 210, z: -120 },
  { x: 245, y: 210, z: -120 },
  { x: 405, y: 210, z: -168 },
  { x: 480, y: 210, z: -168 },
  { x: 555, y: 210, z: -168 },
];
/** Tempat duduk balkon yang perlu kursi (yang lain duduk di bangku atau beanbag). */
export const KURSI_BALKON: readonly Titik3D[] = DUDUK_BALKON.slice(0, 2);
/** Bingkai papan tugas kosong di dinding ruang rapat (isi digambar di atasnya, mis. z −266). */
export const PAPAN_TUGAS = { x: 706, y: 262, z: -267, w: 288, h: 110 } as const;

/** Bidang satu meja kerja (daun meja, panel depan, kaki, laptop) dengan sisi kiri di x, turun `dy` dari lantai 2. */
function meja(x: number, dy = 0): Bidang[] {
  const w = LEBAR_MEJA;
  const kaki = (kx: number): Bidang[] => [
    { w: 6, h: 6, t: `translate3d(${kx}px, ${437 + dy}px, -114px) rotateX(-90deg)`, bg: "#52525b" },
    { w: 6, h: 47, t: `translate3d(${kx}px, ${437 + dy}px, -114px)`, bg: "#3f3f46" },
    { w: 6, h: 47, t: `translate3d(${kx}px, ${437 + dy}px, -114px) rotateY(90deg)`, bg: "#27272a" },
    { w: 6, h: 47, t: `translate3d(${kx + 6}px, ${437 + dy}px, -114px) rotateY(90deg)`, bg: "#27272a" },
  ];
  const lx = x + w - 54;
  return [
    { w, h: 60, t: `translate3d(${x}px, ${430 + dy}px, -110px) rotateX(-90deg)`, bg: "#e9d5b5" },
    { w, h: 7, t: `translate3d(${x}px, ${430 + dy}px, -110px)`, bg: "#cfae84" },
    { w: 60, h: 7, t: `translate3d(${x}px, ${430 + dy}px, -110px) rotateY(90deg)`, bg: "#b8946a" },
    { w: 60, h: 7, t: `translate3d(${x + w}px, ${430 + dy}px, -110px) rotateY(90deg)`, bg: "#b8946a" },
    { w: w - 8, h: 20, t: `translate3d(${x + 4}px, ${437 + dy}px, -112px)`, bg: "#b8946a" },
    ...kaki(x + 6),
    ...kaki(x + w - 12),
    { w: 40, h: 4, t: `translate3d(${lx}px, ${408 + dy}px, -150px) rotateX(-90deg)`, bg: "#a1a1aa" },
    { w: 40, h: 22, t: `translate3d(${lx}px, ${408 + dy}px, -150px)`, bg: "#d4d4d8" },
    { w: 4, h: 22, t: `translate3d(${lx}px, ${408 + dy}px, -150px) rotateY(90deg)`, bg: "#a1a1aa" },
    { w: 4, h: 22, t: `translate3d(${lx + 40}px, ${408 + dy}px, -150px) rotateY(90deg)`, bg: "#a1a1aa" },
  ];
}

const BIDANG_MOCKUP: Bidang[] = [
  // Struktur: lis lantai, kolom, dinding kanan, tanah, jalan
  { w: 1028, h: 22, t: "translate3d(-14px, 210px, 14px) rotateX(-90deg)", bg: "#f5f5f4" },
  { w: 1028, h: 24, t: "translate3d(-14px, 210px, 14px)", bg: "#f5f5f4" },
  { w: 22, h: 24, t: "translate3d(-14px, 210px, 14px) rotateY(90deg)", bg: "#e7e5e4" },
  { w: 22, h: 24, t: "translate3d(1014px, 210px, 14px) rotateY(90deg)", bg: "#e7e5e4" },
  { w: 1028, h: 22, t: "translate3d(-14px, 484px, 14px) rotateX(-90deg)", bg: "#f5f5f4" },
  { w: 1028, h: 24, t: "translate3d(-14px, 484px, 14px)", bg: "#f5f5f4" },
  { w: 22, h: 24, t: "translate3d(-14px, 484px, 14px) rotateY(90deg)", bg: "#e7e5e4" },
  { w: 22, h: 24, t: "translate3d(1014px, 484px, 14px) rotateY(90deg)", bg: "#e7e5e4" },
  { w: 16, h: 16, t: "translate3d(-14px, 234px, 14px) rotateX(-90deg)", bg: "#f5f5f4" },
  { w: 16, h: 524, t: "translate3d(-14px, 234px, 14px)", bg: "#f5f5f4" },
  { w: 16, h: 524, t: "translate3d(-14px, 234px, 14px) rotateY(90deg)", bg: "#e7e5e4" },
  { w: 16, h: 524, t: "translate3d(2px, 234px, 14px) rotateY(90deg)", bg: "#e7e5e4" },
  { w: 16, h: 16, t: "translate3d(998px, 234px, 14px) rotateX(-90deg)", bg: "#f5f5f4" },
  { w: 16, h: 524, t: "translate3d(998px, 234px, 14px)", bg: "#f5f5f4" },
  { w: 16, h: 524, t: "translate3d(998px, 234px, 14px) rotateY(90deg)", bg: "#e7e5e4" },
  { w: 16, h: 524, t: "translate3d(1014px, 234px, 14px) rotateY(90deg)", bg: "#e7e5e4" },
  { w: 284, h: 548, t: "translate3d(1014px, 210px, 14px) rotateY(90deg)", bg: "#e7e5e4" },
  { w: 2000, h: 900, t: "translate3d(-500px, 758px, 360px) rotateX(-90deg)", bg: "#b9d3c0" },
  { w: 2000, h: 120, t: "translate3d(-500px, 757.5px, 360px) rotateX(-90deg)", bg: "#d6d3d1" },
  { w: 2000, h: 70, t: "translate3d(-500px, 757.4px, 360px) rotateX(-90deg)", bg: "#52525b" },
  { w: 2000, h: 6, t: "translate3d(-500px, 757.3px, 330px) rotateX(-90deg)", bg: "repeating-linear-gradient(90deg, #f5f5f4 0 40px, transparent 40px 80px)" },
  { w: 1028, h: 40, t: "translate3d(-14px, 757.6px, 40px) rotateX(-90deg)", bg: "#e7e5e4" },
  // Lantai 1: studio iklan & web dan ruang tamu
  { w: 1000, h: 250, t: "translate3d(0px, 508px, -270px)", bg: "#f3ead9" },
  { w: 1000, h: 270, t: "translate3d(0px, 758px, 0px) rotateX(-90deg)", bg: "#e2cfae" },
  { w: 270, h: 250, t: "translate3d(0px, 508px, 0px) rotateY(90deg)", bg: "#e7e0d2" },
  { w: 270, h: 250, t: "translate3d(1000px, 508px, 0px) rotateY(90deg)", bg: "#ddd3c1" },
  { w: 1000, h: 270, t: "translate3d(0px, 508px, 0px) rotateX(-90deg)", bg: "#efe9df" },
  { w: 270, h: 250, t: "translate3d(470px, 508px, 0px) rotateY(90deg)", bg: "rgba(186, 215, 233, 0.3)", gaya: { borderLeft: "6px solid #27272a", borderRight: "6px solid #27272a", boxSizing: "border-box" } },
  { w: 200, h: 250, t: "translate3d(640px, 508px, -268px)", bg: "#b07a52" },
  { w: 40, h: 10, t: "translate3d(80px, 509px, -120px) rotateX(-90deg)", bg: "#fde68a", gaya: { borderRadius: "6px", boxShadow: "0 0 22px 8px rgba(253,230,138,0.65)" } },
  { w: 40, h: 10, t: "translate3d(320px, 509px, -120px) rotateX(-90deg)", bg: "#fde68a", gaya: { borderRadius: "6px", boxShadow: "0 0 22px 8px rgba(253,230,138,0.65)" } },
  { w: 40, h: 10, t: "translate3d(560px, 509px, -120px) rotateX(-90deg)", bg: "#fde68a", gaya: { borderRadius: "6px", boxShadow: "0 0 22px 8px rgba(253,230,138,0.65)" } },
  { w: 40, h: 10, t: "translate3d(800px, 509px, -120px) rotateX(-90deg)", bg: "#fde68a", gaya: { borderRadius: "6px", boxShadow: "0 0 22px 8px rgba(253,230,138,0.65)" } },
  { w: 280, h: 34, t: "translate3d(600px, 724px, -190px)", bg: "#c9bfb0", gaya: { borderTop: "10px solid #dcd3c6", borderRadius: "8px", boxSizing: "border-box" } },
  { w: 280, h: 44, t: "translate3d(600px, 684px, -247px)", bg: "#c9bfb0", gaya: { borderTop: "10px solid #dcd3c6", borderRadius: "8px", boxSizing: "border-box" } },
  { w: 160, h: 50, t: "translate3d(660px, 728px, -90px) rotateX(-90deg)", bg: "#e9d5b5" },
  { w: 160, h: 6, t: "translate3d(660px, 728px, -90px)", bg: "#cfae84" },
  { w: 50, h: 6, t: "translate3d(660px, 728px, -90px) rotateY(90deg)", bg: "#b8946a" },
  { w: 50, h: 6, t: "translate3d(820px, 728px, -90px) rotateY(90deg)", bg: "#b8946a" },
  // Lantai 2: area kerja (tanpa meja kerja) dan ruang rapat
  { w: 1000, h: 250, t: "translate3d(0px, 234px, -270px)", bg: "#f3ead9" },
  { w: 1000, h: 270, t: "translate3d(0px, 484px, 0px) rotateX(-90deg)", bg: "#e2cfae" },
  { w: 270, h: 250, t: "translate3d(0px, 234px, 0px) rotateY(90deg)", bg: "#e7e0d2" },
  { w: 270, h: 250, t: "translate3d(1000px, 234px, 0px) rotateY(90deg)", bg: "#ddd3c1" },
  { w: 1000, h: 270, t: "translate3d(0px, 234px, 0px) rotateX(-90deg)", bg: "#efe9df" },
  { w: 310, h: 250, t: "translate3d(690px, 234px, -269px)", bg: "#e9dfcc" },
  { w: 270, h: 250, t: "translate3d(680px, 234px, 0px) rotateY(90deg)", bg: "rgba(186, 215, 233, 0.35)", gaya: { borderLeft: "6px solid #27272a", borderRight: "6px solid #27272a", boxSizing: "border-box" } },
  { w: 40, h: 10, t: "translate3d(70px, 235px, -120px) rotateX(-90deg)", bg: "#fde68a", gaya: { borderRadius: "6px", boxShadow: "0 0 22px 8px rgba(253,230,138,0.65)" } },
  { w: 40, h: 10, t: "translate3d(220px, 235px, -120px) rotateX(-90deg)", bg: "#fde68a", gaya: { borderRadius: "6px", boxShadow: "0 0 22px 8px rgba(253,230,138,0.65)" } },
  { w: 40, h: 10, t: "translate3d(370px, 235px, -120px) rotateX(-90deg)", bg: "#fde68a", gaya: { borderRadius: "6px", boxShadow: "0 0 22px 8px rgba(253,230,138,0.65)" } },
  { w: 40, h: 10, t: "translate3d(520px, 235px, -120px) rotateX(-90deg)", bg: "#fde68a", gaya: { borderRadius: "6px", boxShadow: "0 0 22px 8px rgba(253,230,138,0.65)" } },
  { w: 40, h: 10, t: "translate3d(670px, 235px, -120px) rotateX(-90deg)", bg: "#fde68a", gaya: { borderRadius: "6px", boxShadow: "0 0 22px 8px rgba(253,230,138,0.65)" } },
  { w: 40, h: 10, t: "translate3d(820px, 235px, -120px) rotateX(-90deg)", bg: "#fde68a", gaya: { borderRadius: "6px", boxShadow: "0 0 22px 8px rgba(253,230,138,0.65)" } },
  { w: 200, h: 80, t: "translate3d(760px, 430px, -150px) rotateX(-90deg)", bg: "#e9d5b5" },
  { w: 200, h: 7, t: "translate3d(760px, 430px, -150px)", bg: "#cfae84" },
  { w: 80, h: 7, t: "translate3d(760px, 430px, -150px) rotateY(90deg)", bg: "#b8946a" },
  { w: 80, h: 7, t: "translate3d(960px, 430px, -150px) rotateY(90deg)", bg: "#b8946a" },
  { w: 6, h: 6, t: "translate3d(770px, 437px, -150px) rotateX(-90deg)", bg: "#52525b" },
  { w: 6, h: 47, t: "translate3d(770px, 437px, -150px)", bg: "#3f3f46" },
  { w: 6, h: 47, t: "translate3d(770px, 437px, -150px) rotateY(90deg)", bg: "#27272a" },
  { w: 6, h: 47, t: "translate3d(776px, 437px, -150px) rotateY(90deg)", bg: "#27272a" },
  { w: 6, h: 6, t: "translate3d(944px, 437px, -150px) rotateX(-90deg)", bg: "#52525b" },
  { w: 6, h: 47, t: "translate3d(944px, 437px, -150px)", bg: "#3f3f46" },
  { w: 6, h: 47, t: "translate3d(944px, 437px, -150px) rotateY(90deg)", bg: "#27272a" },
  { w: 6, h: 47, t: "translate3d(950px, 437px, -150px) rotateY(90deg)", bg: "#27272a" },
  // Lantai 3: balkon, atap, pagar, pojok Kopi Difund
  { w: 300, h: 166, t: "translate3d(700px, 44px, -270px)", bg: "#b07a52" },
  { w: 3, h: 166, t: "translate3d(706px, 44px, -269px)", bg: "#9c6a45" },
  { w: 3, h: 166, t: "translate3d(727px, 44px, -269px)", bg: "#9c6a45" },
  { w: 3, h: 166, t: "translate3d(748px, 44px, -269px)", bg: "#9c6a45" },
  { w: 3, h: 166, t: "translate3d(769px, 44px, -269px)", bg: "#9c6a45" },
  { w: 3, h: 166, t: "translate3d(790px, 44px, -269px)", bg: "#9c6a45" },
  { w: 3, h: 166, t: "translate3d(811px, 44px, -269px)", bg: "#9c6a45" },
  { w: 3, h: 166, t: "translate3d(832px, 44px, -269px)", bg: "#9c6a45" },
  { w: 3, h: 166, t: "translate3d(853px, 44px, -269px)", bg: "#9c6a45" },
  { w: 3, h: 166, t: "translate3d(874px, 44px, -269px)", bg: "#9c6a45" },
  { w: 3, h: 166, t: "translate3d(895px, 44px, -269px)", bg: "#9c6a45" },
  { w: 3, h: 166, t: "translate3d(916px, 44px, -269px)", bg: "#9c6a45" },
  { w: 3, h: 166, t: "translate3d(937px, 44px, -269px)", bg: "#9c6a45" },
  { w: 3, h: 166, t: "translate3d(958px, 44px, -269px)", bg: "#9c6a45" },
  { w: 3, h: 166, t: "translate3d(979px, 44px, -269px)", bg: "#9c6a45" },
  { w: 1000, h: 270, t: "translate3d(0px, 210px, 0px) rotateX(-90deg)", bg: "#d9c6a5" },
  { w: 270, h: 166, t: "translate3d(1000px, 44px, 0px) rotateY(90deg)", bg: "#ddd3c1" },
  { w: 1020, h: 280, t: "translate3d(-10px, 0px, 10px) rotateX(-90deg)", bg: "#57504a" },
  { w: 1020, h: 14, t: "translate3d(-10px, 0px, 10px)", bg: "#3f3a36" },
  { w: 280, h: 14, t: "translate3d(-10px, 0px, 10px) rotateY(90deg)", bg: "#2f2b28" },
  { w: 280, h: 14, t: "translate3d(1010px, 0px, 10px) rotateY(90deg)", bg: "#2f2b28" },
  { w: 14, h: 14, t: "translate3d(-4px, 14px, 6px) rotateX(-90deg)", bg: "#3f3a36" },
  { w: 14, h: 196, t: "translate3d(-4px, 14px, 6px)", bg: "#3f3a36" },
  { w: 14, h: 196, t: "translate3d(-4px, 14px, 6px) rotateY(90deg)", bg: "#2f2b28" },
  { w: 14, h: 196, t: "translate3d(10px, 14px, 6px) rotateY(90deg)", bg: "#2f2b28" },
  { w: 14, h: 14, t: "translate3d(326px, 14px, 6px) rotateX(-90deg)", bg: "#3f3a36" },
  { w: 14, h: 196, t: "translate3d(326px, 14px, 6px)", bg: "#3f3a36" },
  { w: 14, h: 196, t: "translate3d(326px, 14px, 6px) rotateY(90deg)", bg: "#2f2b28" },
  { w: 14, h: 196, t: "translate3d(340px, 14px, 6px) rotateY(90deg)", bg: "#2f2b28" },
  { w: 14, h: 14, t: "translate3d(656px, 14px, 6px) rotateX(-90deg)", bg: "#3f3a36" },
  { w: 14, h: 196, t: "translate3d(656px, 14px, 6px)", bg: "#3f3a36" },
  { w: 14, h: 196, t: "translate3d(656px, 14px, 6px) rotateY(90deg)", bg: "#2f2b28" },
  { w: 14, h: 196, t: "translate3d(670px, 14px, 6px) rotateY(90deg)", bg: "#2f2b28" },
  { w: 14, h: 14, t: "translate3d(986px, 14px, 6px) rotateX(-90deg)", bg: "#3f3a36" },
  { w: 14, h: 196, t: "translate3d(986px, 14px, 6px)", bg: "#3f3a36" },
  { w: 14, h: 196, t: "translate3d(986px, 14px, 6px) rotateY(90deg)", bg: "#2f2b28" },
  { w: 14, h: 196, t: "translate3d(1000px, 14px, 6px) rotateY(90deg)", bg: "#2f2b28" },
  { w: 680, h: 4, t: "translate3d(0px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(0px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(24px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(48px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(72px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(96px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(120px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(144px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(168px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(192px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(216px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(240px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(264px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(288px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(312px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(336px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(360px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(384px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(408px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(432px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(456px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(480px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(504px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(528px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(552px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(576px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(600px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(624px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(648px, 140px, -6px)", bg: "#3f3a36" },
  { w: 3, h: 70, t: "translate3d(672px, 140px, -6px)", bg: "#3f3a36" },
  { w: 220, h: 30, t: "translate3d(370px, 180px, -180px)", bg: "#c9bfb0", gaya: { borderTop: "10px solid #dcd3c6", borderRadius: "8px", boxSizing: "border-box" } },
  { w: 220, h: 40, t: "translate3d(370px, 146px, -232px)", bg: "#c9bfb0", gaya: { borderTop: "10px solid #dcd3c6", borderRadius: "8px", boxSizing: "border-box" } },
  { w: 250, h: 60, t: "translate3d(730px, 130px, -190px) rotateX(-90deg)", bg: "#fafaf9" },
  { w: 250, h: 80, t: "translate3d(730px, 130px, -190px)", bg: "#e7e5e4" },
  { w: 60, h: 80, t: "translate3d(730px, 130px, -190px) rotateY(90deg)", bg: "#d6d3d1" },
  { w: 60, h: 80, t: "translate3d(980px, 130px, -190px) rotateY(90deg)", bg: "#d6d3d1" },
];

export const BIDANG: Bidang[] = [
  ...BIDANG_MOCKUP,
  ...MEJA_X.flatMap((x) => meja(x)),
  ...MEJA_STUDIO_X.flatMap((x) => meja(x, TURUN_L1)),
];
