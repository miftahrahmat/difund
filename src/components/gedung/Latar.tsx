/**
 * Pemandangan statis Gedung Difund (dekoratif, aria-hidden).
 * - `LatarLangit`: lapisan 2D di belakang akar 3D (langit, bukit, awan, pohon), koordinat panggung 1440×960.
 * - `Latar3D`: isi akar 3D (bidang gedung dari `BIDANG` dan benda tegak), koordinat akar 1000×758.
 */
import type { CSSProperties, ReactNode } from "react";
import {
  BIDANG,
  KURSI_BALKON,
  KURSI_DEVELOPER,
  KURSI_GARASI,
  KURSI_KOPI,
  KURSI_MEJA,
  KURSI_RAPAT,
  MEJA_KOPI,
  PAPAN_TUGAS,
} from "./latar";

const mutlak: CSSProperties = { position: "absolute", left: 0, top: 0 };

/** Benda tegak yang selalu menghadap penonton, ditempatkan dari sudut kiri atas seperti di mockup. */
function Tegak(p: { x: number; y: number; z: number; w: number; h: number; children: ReactNode }) {
  return (
    <div
      style={{
        ...mutlak,
        width: p.w,
        height: p.h,
        transformOrigin: "50% 100%",
        transform: `translate3d(${p.x}px, ${p.y}px, ${p.z}px) rotateY(14deg)`,
      }}
    >
      {p.children}
    </div>
  );
}

function Tanaman({ w, h }: { w: number; h: number }) {
  return (
    <svg width={w} height={h} viewBox="0 0 44 70" style={{ display: "block" }}>
      <path d="M22 40 C10 34 4 22 8 10 C16 16 20 26 22 40 Z" fill="#3f8f4f" />
      <path d="M22 40 C34 34 40 22 36 8 C28 16 24 26 22 40 Z" fill="#2f7a40" />
      <path d="M22 42 C16 30 18 16 22 4 C26 16 28 30 22 42 Z" fill="#4caf63" />
      <path d="M10 44 L34 44 L31 68 L13 68 Z" fill="#e7e5e4" />
    </svg>
  );
}

function LabelRuang(p: { x: number; y: number; z: number; w: number; children: ReactNode }) {
  return (
    <div
      style={{
        ...mutlak,
        width: p.w,
        height: 20,
        transformOrigin: "0 0",
        transform: `translate3d(${p.x}px, ${p.y}px, ${p.z}px)`,
        fontSize: 12,
        fontWeight: 600,
        color: "#3f3f46",
      }}
    >
      {p.children}
    </div>
  );
}

/** Sandaran kursi gelap di belakang karakter duduk (titik = kaki karakter). */
function Kursi({ x, y, z }: { x: number; y: number; z: number }) {
  return (
    <Tegak x={x - 24} y={y - 70} z={z - 2} w={48} h={62}>
      <div style={{ width: 48, height: 62, background: "#3f3f46", borderRadius: "12px 12px 4px 4px" }} />
    </Tegak>
  );
}

// Lampu gantung balkon: 20 bola di bawah atap, mengikuti lengkung kabel mockup.
const LAMPU_BALKON_Y = [24, 27, 29, 29, 27, 24, 21, 19, 19, 21];

export function LatarLangit() {
  return (
    <div aria-hidden="true" style={{ position: "absolute", inset: 0, background: "#cfe0f1" }}>
      <svg
        style={{ position: "absolute", left: 0, top: 470 }}
        width={1440}
        height={200}
        viewBox="0 0 1440 200"
      >
        <path
          d="M0 150 C200 60 360 80 520 130 C700 50 900 60 1080 120 C1220 70 1340 80 1440 110 L1440 200 L0 200 Z"
          fill="#a9c7b2"
        />
      </svg>
      <div style={{ position: "absolute", left: 70, top: 120, width: 130, height: 32, background: "#ffffff", borderRadius: 999, opacity: 0.85 }} />
      <div style={{ position: "absolute", left: 1220, top: 70, width: 150, height: 32, background: "#ffffff", borderRadius: 999, opacity: 0.8 }} />
      <div style={{ position: "absolute", left: 30, top: 430, width: 170, height: 170, background: "#5d9b68", borderRadius: 999 }} />
      <div style={{ position: "absolute", left: 106, top: 590, width: 18, height: 160, background: "#6b4f3a" }} />
      <div style={{ position: "absolute", left: 1250, top: 400, width: 180, height: 180, background: "#4f8a5a", borderRadius: 999 }} />
      <div style={{ position: "absolute", left: 1330, top: 570, width: 18, height: 180, background: "#6b4f3a" }} />
    </div>
  );
}

export function Latar3D() {
  return (
    <div aria-hidden="true" style={{ ...mutlak, width: "100%", height: "100%", transformStyle: "preserve-3d" }}>
      {BIDANG.map((b, i) => (
        <div
          key={i}
          style={{
            ...mutlak,
            width: b.w,
            height: b.h,
            transformOrigin: "0 0",
            transform: b.t,
            background: b.bg,
            ...b.gaya,
          }}
        />
      ))}

      {/* Lantai 1: garasi */}
      <Tegak x={35} y={650} z={-170} w={230} h={110}>
        <svg width={230} height={110} viewBox="0 0 230 110" style={{ display: "block" }}>
          <path d="M20 70 C24 46 48 30 80 28 L150 28 C176 30 196 46 206 64 L214 70 L214 90 L16 90 L16 74 Z" fill="#f5f5f4" />
          <path d="M62 34 L150 34 C168 36 180 46 188 60 L52 60 C54 48 58 40 62 34 Z" fill="#334155" />
          <rect x={16} y={74} width={20} height={8} rx={3} fill="#fde68a" />
          <rect x={194} y={74} width={20} height={8} rx={3} fill="#fde68a" />
          <circle cx={58} cy={92} r={16} fill="#27272a" />
          <circle cx={58} cy={92} r={7} fill="#a1a1aa" />
          <circle cx={172} cy={92} r={16} fill="#27272a" />
          <circle cx={172} cy={92} r={7} fill="#a1a1aa" />
        </svg>
      </Tegak>
      <Tegak x={285} y={680} z={-200} w={90} h={80}>
        <svg width={90} height={80} viewBox="0 0 90 80" style={{ display: "block" }}>
          <circle cx={18} cy={62} r={14} fill="#27272a" />
          <circle cx={72} cy={62} r={14} fill="#27272a" />
          <path d="M18 62 L40 40 L66 40 L72 62" fill="none" stroke="#3f3f46" strokeWidth={6} />
          <path d="M34 36 L60 36 C64 30 60 26 54 26 L40 26 Z" fill="#14a3a3" />
          <path d="M64 40 L70 18 L78 16" fill="none" stroke="#3f3f46" strokeWidth={4} />
        </svg>
      </Tegak>
      <LabelRuang x={14} y={554} z={-268} w={200}>
        Garasi
      </LabelRuang>
      {[KURSI_DEVELOPER, KURSI_GARASI].map((k, i) => (
        <Kursi key={i} {...k} />
      ))}

      {/* Lantai 1: ruang tamu */}
      <Tegak x={927} y={588} z={-220} w={46} h={170}>
        <div style={{ position: "relative", width: 46, height: 170 }}>
          <div style={{ position: "absolute", left: 20, top: 24, width: 6, height: 146, background: "#57534e" }} />
          <div
            style={{
              position: "absolute",
              left: 2,
              top: 0,
              width: 42,
              height: 28,
              background: "#fde68a",
              borderRadius: "6px 6px 2px 2px",
              boxShadow: "0 0 22px 8px rgba(253,230,138,0.6)",
            }}
          />
        </div>
      </Tegak>
      <Tegak x={503.6} y={674} z={-220} w={52.8} h={84}>
        <Tanaman w={52.8} h={84} />
      </Tegak>
      <LabelRuang x={486} y={554} z={-268} w={150}>
        Ruang tamu
      </LabelRuang>

      {/* Lantai 2: area kerja dan ruang rapat */}
      {[...KURSI_MEJA, KURSI_RAPAT].map((k, i) => (
        <Kursi key={i} {...k} />
      ))}
      <Tegak x={630} y={414} z={-236} w={44} h={70}>
        <Tanaman w={44} h={70} />
      </Tegak>
      <div
        style={{
          ...mutlak,
          width: PAPAN_TUGAS.w,
          height: PAPAN_TUGAS.h,
          transformOrigin: "0 0",
          transform: `translate3d(${PAPAN_TUGAS.x}px, ${PAPAN_TUGAS.y}px, ${PAPAN_TUGAS.z}px)`,
          background: "#ffffff",
          border: "4px solid #d6d3d1",
          borderRadius: 6,
          boxSizing: "border-box",
        }}
      />
      <LabelRuang x={706} y={240} z={-267} w={300}>
        Ruang rapat
      </LabelRuang>

      {/* Lantai 3: balkon */}
      {Array.from({ length: 20 }, (_, i) => (
        <Tegak key={i} x={25 + 48 * i} y={LAMPU_BALKON_Y[i % 10]} z={-40} w={10} h={10}>
          <div
            style={{
              width: 10,
              height: 10,
              borderRadius: 999,
              background: "#fcd34d",
              boxShadow: "0 0 12px 4px rgba(252,211,77,0.6)",
            }}
          />
        </Tegak>
      ))}
      <Tegak x={140} y={164} z={-130} w={70} h={46}>
        <div style={{ width: 70, height: 46, background: "#e8833a", borderRadius: "40px 40px 14px 14px" }} />
      </Tegak>
      <Tegak x={212} y={168} z={-132} w={66} h={42}>
        <div style={{ width: 66, height: 42, background: "#71717a", borderRadius: "40px 40px 14px 14px" }} />
      </Tegak>
      <Tegak x={35.8} y={133} z={-200} w={48.4} h={77}>
        <Tanaman w={48.4} h={77} />
      </Tegak>
      {KURSI_BALKON.map((k, i) => (
        <Kursi key={i} {...k} />
      ))}

      {/* Lantai 3: pojok Kopi Difund */}
      <Tegak x={757} y={100} z={-215} w={26} h={30}>
        <div style={{ width: 26, height: 30, background: "#3f3f46", borderRadius: 4 }} />
      </Tegak>
      {/* Papan nama di muka meja bar, supaya tidak tertutup gelembung pemilik di atasnya. */}
      <div
        style={{
          ...mutlak,
          width: 130,
          height: 36,
          transformOrigin: "0 0",
          transform: "translate3d(822px, 152px, -189px)",
          background: "#fef3c7",
          borderRadius: 8,
          padding: "8px 12px",
          boxSizing: "border-box",
          fontSize: 14,
          lineHeight: "20px",
          fontWeight: 700,
          color: "#92400e",
          whiteSpace: "nowrap",
        }}
      >
        Kopi Difund
      </div>
      <Tegak x={950} y={147} z={-60} w={39.6} h={63}>
        <Tanaman w={39.6} h={63} />
      </Tegak>
      {/* Meja kopi pemilik dan kursinya. */}
      <Tegak x={MEJA_KOPI.x - 30} y={MEJA_KOPI.y} z={MEJA_KOPI.z} w={60} h={210 - MEJA_KOPI.y}>
        <div style={{ position: "relative", width: 60, height: 210 - MEJA_KOPI.y }}>
          <div style={{ position: "absolute", left: 0, top: 0, width: 60, height: 6, background: "#9c6a45", borderRadius: 3 }} />
          <div style={{ position: "absolute", left: 27, top: 6, width: 6, bottom: 3, background: "#57534e" }} />
          <div style={{ position: "absolute", left: 16, bottom: 0, width: 28, height: 4, background: "#57534e", borderRadius: 2 }} />
        </div>
      </Tegak>
      <Kursi {...KURSI_KOPI} />
    </div>
  );
}
