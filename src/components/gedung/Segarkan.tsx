"use client";

/**
 * Menyegarkan data halaman tiap 30 detik selama tab terlihat, dan sekali saat tab kembali terlihat
 * bila sudah lewat 30 detik. Tidak merender apa pun.
 */
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { harusSegarkan } from "./posisi";

const INTERVAL_MS = 30_000;

export function Segarkan(): null {
  const router = useRouter();
  const terakhir = useRef(0);

  useEffect(() => {
    terakhir.current = Date.now();
    const coba = () => {
      const sekarang = Date.now();
      if (harusSegarkan(document.visibilityState === "visible", sekarang - terakhir.current, INTERVAL_MS)) {
        terakhir.current = sekarang;
        router.refresh();
      }
    };
    const id = window.setInterval(coba, 1000);
    const saatTerlihat = () => {
      if (document.visibilityState === "visible") coba();
    };
    document.addEventListener("visibilitychange", saatTerlihat);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", saatTerlihat);
    };
  }, [router]);

  return null;
}
