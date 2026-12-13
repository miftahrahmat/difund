/**
 * Karakter agen dan pemilik (SVG dekoratif, aria-hidden). Rupa mengikuti mockup Gedung Difund.
 * Penempatan di adegan 3D: bungkus dengan `transform: translate3d(x − w/2, y − h, z) rotateY(14deg)`
 * dan `transform-origin: 50% 100%`, dengan (x, y, z) = titik kaki dan w×h dari `UKURAN_POSE`.
 */
import type { ReactNode } from "react";
import type { Peran } from "@/lib/tugas/types";

type Siapa = Peran | "pemilik";
type Pose = "berdiri" | "duduk";

/** Warna garis atas gelembung tiap peran (sama dengan warna baju; copywriter memakai warna kerudung). */
export const WARNA_PERAN: Record<Siapa, string> = {
  analis: "#3a6fd8",
  strategi: "#2f9e6b",
  copywriter: "#c2477a",
  desainer: "#e8833a",
  "video editor": "#6e56cf",
  "pengelola iklan": "#14a3a3",
  developer: "#475569",
  pemilik: "#18181b",
};

export const UKURAN_POSE: Record<Pose, { w: number; h: number }> = {
  berdiri: { w: 59, h: 128 },
  duduk: { w: 54, h: 100 },
};

const VIEWBOX: Record<Pose, string> = { berdiri: "0 0 60 130", duduk: "0 0 60 112" };
const GELAP = "#1f1b2e";
const RAMBUT_PENDEK = "M19 27 C19 15 27 11 32 11 C39 11 45 15 45 27 C42 21 37 19 32 19 C27 19 22 21 19 27 Z";

type Rupa = {
  kulit: string;
  baju: string;
  celana: string;
  /** Lengan menekuk ke depan karena memegang sesuatu (tablet, cangkir). */
  memegang?: boolean;
  /** Digambar sebelum wajah (mis. kerudung). */
  belakang?: ReactNode;
  /** Wajah lonjong, untuk karakter berkerudung. */
  wajahLonjong?: boolean;
  /** Rambut dan penutup kepala, digambar setelah wajah. */
  kepala: ReactNode;
  /** Benda yang dipegang, digambar paling depan. */
  pegang?: ReactNode;
};

const RUPA: Record<Siapa, Rupa> = {
  analis: {
    kulit: "#e9b98f",
    baju: "#3a6fd8",
    celana: "#33374d",
    kepala: (
      <>
        <path d={RAMBUT_PENDEK} fill="#2b2140" />
        <g fill="none" stroke={GELAP} strokeWidth={1.6}>
          <circle cx={27} cy={29} r={4} />
          <circle cx={37} cy={29} r={4} />
          <path d="M31 29 L33 29" />
        </g>
      </>
    ),
  },
  copywriter: {
    kulit: "#e8b48a",
    baju: "#f2f2f5",
    celana: "#3b3b58",
    belakang: <path d="M13 66 C13 46 17 22 32 12 C47 22 51 46 51 66 Z" fill="#c2477a" />,
    wajahLonjong: true,
    kepala: null,
  },
  desainer: {
    kulit: "#c98b5e",
    baju: "#e8833a",
    celana: "#33374d",
    kepala: (
      <>
        <path d={RAMBUT_PENDEK} fill={GELAP} />
        <path d="M18 21 C20 12 30 9 38 10 C45 11 48 15 46 19 C40 16 28 16 18 21 Z" fill="#d64545" />
        <circle cx={40} cy={10} r={2} fill="#d64545" />
      </>
    ),
  },
  strategi: {
    kulit: "#d9a072",
    baju: "#2f9e6b",
    celana: "#33374d",
    kepala: (
      <path
        d="M18 28 C15 18 22 9 32 10 C42 9 49 18 46 28 C44 22 41 20 39 21 C36 18 28 18 25 21 C23 20 20 22 18 28 Z"
        fill="#5b3a29"
      />
    ),
  },
  "video editor": {
    kulit: "#f0c49b",
    baju: "#6e56cf",
    celana: "#33374d",
    memegang: true,
    kepala: (
      <>
        <path
          d="M18 46 C16 22 23 11 32 11 C41 11 48 22 46 46 L41 46 C43 28 40 20 32 20 C24 20 21 28 23 46 Z"
          fill="#7a4a2a"
        />
        <path d="M18 30 C18 16 25 9 32 9 C39 9 46 16 46 30" fill="none" stroke={GELAP} strokeWidth={3} />
        <rect x={15} y={26} width={6} height={10} rx={3} fill={GELAP} />
        <rect x={43} y={26} width={6} height={10} rx={3} fill={GELAP} />
      </>
    ),
    pegang: (
      <>
        <rect x={34} y={64} width={9} height={10} rx={2} fill="#f5f5f4" />
        <path d="M43 66 C47 66 47 72 43 72" fill="none" stroke="#f5f5f4" strokeWidth={2} />
        <path d="M37 60 C36 57 39 56 38 53" fill="none" stroke="#ffffff" strokeOpacity={0.7} strokeWidth={1.2} />
      </>
    ),
  },
  "pengelola iklan": {
    kulit: "#d69a6a",
    baju: "#14a3a3",
    celana: "#33374d",
    kepala: (
      <>
        <path d={RAMBUT_PENDEK} fill="#3a2a1f" />
        <path d="M19 22 C19 14 26 10 32 10 C39 10 45 14 45 22 Z" fill="#14a3a3" />
        <path d="M40 21 L52 22 L45 24 Z" fill="#0e7c7c" />
      </>
    ),
  },
  developer: {
    kulit: "#c68e62",
    baju: "#475569",
    celana: "#27303f",
    memegang: true,
    kepala: (
      <>
        <path d={RAMBUT_PENDEK} fill="#1f1b2e" />
        {/* Tudung jaket di belakang leher. */}
        <path d="M20 40 C22 46 42 46 44 40 L44 44 C40 50 24 50 20 44 Z" fill="#334155" />
      </>
    ),
    pegang: (
      <>
        <rect x={17} y={60} width={26} height={16} rx={2} fill="#27272a" />
        <rect x={19} y={62} width={22} height={12} rx={1} fill="#0f172a" />
        <path d="M21 65 L29 65 M21 68 L35 68 M23 71 L31 71" stroke="#4ade80" strokeWidth={1.2} />
        <rect x={15} y={76} width={30} height={3} rx={1} fill="#52525b" />
      </>
    ),
  },
  pemilik: {
    kulit: "#d9a072",
    baju: "#18181b",
    celana: "#33374d",
    memegang: true,
    kepala: <path d={RAMBUT_PENDEK} fill={GELAP} />,
    pegang: (
      <>
        <rect x={20} y={62} width={20} height={14} rx={2} fill="#18181b" />
        <rect x={22} y={64} width={16} height={10} rx={1} fill="#a5b4fc" />
      </>
    ),
  },
};

function Kaki({ pose, celana }: { pose: Pose; celana: string }) {
  if (pose === "berdiri") {
    return (
      <>
        <rect x={20} y={80} width={9} height={42} rx={3} fill={celana} />
        <rect x={31} y={80} width={9} height={42} rx={3} fill={celana} />
        <ellipse cx={24} cy={124} rx={6} ry={3.5} fill={GELAP} />
        <ellipse cx={36} cy={124} rx={6} ry={3.5} fill={GELAP} />
      </>
    );
  }
  // Duduk: paha ke depan lalu tulang kering turun, seperti pemilik di mockup.
  return (
    <>
      <rect x={19} y={80} width={22} height={10} rx={4} fill={celana} />
      <rect x={19} y={86} width={9} height={18} rx={3} fill={celana} />
      <rect x={32} y={86} width={9} height={18} rx={3} fill={celana} />
      <ellipse cx={23} cy={106} rx={6} ry={3} fill={GELAP} />
      <ellipse cx={37} cy={106} rx={6} ry={3} fill={GELAP} />
    </>
  );
}

export function Karakter({ siapa, pose }: { siapa: Siapa; pose: Pose }) {
  const r = RUPA[siapa];
  const { w, h } = UKURAN_POSE[pose];
  return (
    <svg aria-hidden="true" width={w} height={h} viewBox={VIEWBOX[pose]} style={{ display: "block" }}>
      <Kaki pose={pose} celana={r.celana} />
      <rect x={26} y={36} width={8} height={10} fill={r.kulit} />
      <path d="M14 52 C14 46 20 43 30 43 C40 43 46 46 46 52 L45 84 L15 84 Z" fill={r.baju} />
      {r.memegang ? (
        <>
          <path d="M14 50 C8 58 10 68 20 72" fill="none" stroke={r.baju} strokeWidth={7} strokeLinecap="round" />
          <path d="M46 50 C52 58 50 68 40 72" fill="none" stroke={r.baju} strokeWidth={7} strokeLinecap="round" />
          <circle cx={21} cy={72} r={3.5} fill={r.kulit} />
          <circle cx={39} cy={72} r={3.5} fill={r.kulit} />
        </>
      ) : (
        <>
          <rect x={8} y={48} width={7} height={30} rx={3.5} fill={r.baju} />
          <rect x={45} y={48} width={7} height={30} rx={3.5} fill={r.baju} />
          <circle cx={11.5} cy={80} r={3.5} fill={r.kulit} />
          <circle cx={48.5} cy={80} r={3.5} fill={r.kulit} />
        </>
      )}
      <g transform="translate(-2 -2)">
        {r.belakang}
        {r.wajahLonjong ? (
          <ellipse cx={32} cy={29} rx={10} ry={12} fill={r.kulit} />
        ) : (
          <circle cx={32} cy={28} r={12} fill={r.kulit} />
        )}
        {/* Rambut, kacamata, dan penutup kepala. */}
        {r.kepala}
        <circle cx={27.5} cy={29} r={1.4} fill={GELAP} />
        <circle cx={36.5} cy={29} r={1.4} fill={GELAP} />
        <path d="M28.5 34 C30.5 36 33.5 36 35.5 34" fill="none" stroke={GELAP} strokeWidth={1.4} strokeLinecap="round" />
      </g>
      {r.pegang}
    </svg>
  );
}
