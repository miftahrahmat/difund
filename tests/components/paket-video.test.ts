import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PaketVideo } from "../../src/components/tugas/PaketVideo";
import type { VersiVideo } from "../../src/lib/konten/paket";

const versi: VersiVideo = {
  versi: 1,
  dibuat: "2026-12-21T03:00:00.000Z",
  url: "/api/berkas/video/v1",
  urlSampul: "/api/berkas/gambar/s1",
  durasi: 30,
  musik: "Trek",
  suara: "Aoede",
  driveFileId: "v1",
  teks: { utama: "Utama", judul: "Judul", deskripsi: "", cta: "Donasi" },
  fotoDipakai: ["06. [Makkah]/a.mp4"],
};

describe("PaketVideo", () => {
  it("mencatat foto dan klip asli yang dipakai", () => {
    const html = renderToStaticMarkup(createElement(PaketVideo, { versi: [versi] }));
    expect(html).toContain("Foto dan klip asli dipakai");
    expect(html).toContain("06. [Makkah]/a.mp4");
  });
});
