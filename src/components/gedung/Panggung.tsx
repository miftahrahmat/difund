"use client";

/**
 * Panggung 1440×960 yang diskalakan ke lebar kontainer (skala = lebar ÷ 1440, tinggi = 960 × skala).
 *
 * Lapisan, dari belakang ke depan:
 * 1. `latar`  — 2D, koordinat panggung. Isi dengan `<LatarLangit />`.
 * 2. `isi3d`  — di dalam akar 3D (1000×758, preserve-3d, rotateY(-14deg) rotateX(-3deg)), koordinat akar.
 *               Isi dengan `<Latar3D />` diikuti karakter dan gelembung, mis.
 *               `isi3d={<><Latar3D />{karakter}</>}`.
 * 3. `isi2d`  — 2D di atas semuanya, koordinat panggung (kartu judul, label lantai).
 *
 * Akar 3D memakai `pointer-events: none`: kotaknya sendiri ada di z 0, di depan semua isi ber-z negatif,
 * dan di Chromium menelan semua klik. Elemen di `isi3d` yang harus bisa diklik memasang
 * `pointer-events: auto` sendiri (mis. kelas `pointer-events-auto`).
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

const LEBAR = 1440;
const TINGGI = 960;

export function Panggung({ latar, isi3d, isi2d }: { latar: ReactNode; isi3d: ReactNode; isi2d?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [skala, setSkala] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ukur = () => setSkala(el.clientWidth / LEBAR);
    ukur();
    const ro = new ResizeObserver(ukur);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{
        position: "relative",
        width: "100%",
        overflow: "hidden",
        height: skala === null ? undefined : TINGGI * skala,
        aspectRatio: skala === null ? `${LEBAR} / ${TINGGI}` : undefined,
        visibility: skala === null ? "hidden" : "visible",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: LEBAR,
          height: TINGGI,
          overflow: "hidden",
          transformOrigin: "0 0",
          transform: `scale(${skala ?? 1})`,
        }}
      >
        {latar}
        <div style={{ position: "absolute", inset: 0, perspective: 2000, perspectiveOrigin: "52% 56%" }}>
          <div
            style={{
              position: "absolute",
              left: 200,
              top: 96,
              width: 1000,
              height: 758,
              transformStyle: "preserve-3d",
              transform: "rotateY(-14deg) rotateX(-3deg)",
              pointerEvents: "none",
            }}
          >
            {isi3d}
          </div>
        </div>
        {isi2d}
      </div>
    </div>
  );
}
