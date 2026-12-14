import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const kit = join(process.cwd(), "public/aset/video");
const PAKET_REMOTION = ["remotion", "@remotion/cli", "@remotion/media", "@remotion/fonts"];

const semuaBerkas = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name === "node_modules") return [];
    const p = join(dir, e.name);
    return e.isDirectory() ? semuaBerkas(p) : [relative(kit, p)];
  });

describe("kit video agen", () => {
  const daftar = existsSync(join(kit, "berkas.txt"))
    ? readFileSync(join(kit, "berkas.txt"), "utf8").split("\n").filter(Boolean)
    : [];

  it("berkas.txt memuat SOP, proyek Remotion, skrip dan sop", () => {
    expect(daftar).toEqual(
      expect.arrayContaining([
        "SOP.md",
        "proyek/package.json",
        "proyek/package-lock.json",
        "proyek/tsconfig.json",
        "proyek/remotion.config.ts",
        "proyek/src/index.ts",
        "proyek/src/Root.tsx",
        "proyek/src/Iklan.tsx",
        "proyek/src/kata.json",
        "proyek/public/font/OFL.txt",
        "skrip/selesaikan.sh",
        "sop/naskah.md",
      ]),
    );
    for (const f of daftar) expect(f, f).toMatch(/^(proyek|skrip|sop)\/|^SOP\.md$/);
    expect(daftar.some((f) => f.includes("node_modules"))).toBe(false);
  });

  it("setiap berkas di berkas.txt ada", () => {
    expect(daftar.length).toBeGreaterThan(0);
    for (const f of daftar) expect(existsSync(join(kit, f)), f).toBe(true);
  });

  it("setiap berkas kit terdaftar di berkas.txt", () => {
    const ada = semuaBerkas(kit).filter((f) => f !== "berkas.txt");
    for (const f of ada) expect(daftar, f).toContain(f);
  });

  it("setiap huruf yang dimuat Iklan.tsx ada di berkas.txt", () => {
    const tsx = readFileSync(join(kit, "proyek/src/Iklan.tsx"), "utf8");
    const dipakai = [...tsx.matchAll(/staticFile\(\s*["'`](font\/[^"'`]+)["'`]\s*\)/g)].map((m) => m[1]);
    expect(dipakai.length).toBeGreaterThanOrEqual(5);
    for (const f of dipakai) expect(daftar).toContain(`proyek/public/${f}`);
    expect(tsx).not.toContain("@remotion/google-fonts");
  });

  it("package.json mematok paket Remotion 4.0.549 tanpa google-fonts", () => {
    const pkg = JSON.parse(readFileSync(join(kit, "proyek/package.json"), "utf8"));
    const dep = { ...pkg.dependencies, ...pkg.devDependencies };
    for (const p of PAKET_REMOTION) expect(dep[p], p).toBe("4.0.549");
    expect(dep).not.toHaveProperty("@remotion/google-fonts");
    expect(readFileSync(join(kit, "proyek/package-lock.json"), "utf8")).not.toContain("@remotion/google-fonts");
  });

  it("tidak ada berkas musik di kit", () => {
    expect(semuaBerkas(kit).filter((f) => /\.(mp3|m4a|aac|ogg|flac)$/i.test(f))).toEqual([]);
  });

  it("selesaikan.sh memberi limiter -2 dBTP dan semua SOP memakai target puncak yang sama", () => {
    const sh = readFileSync(join(kit, "skrip/selesaikan.sh"), "utf8");
    expect(sh).toContain("loudnorm=I=-14:TP=-2:LRA=7");
    expect(sh).not.toContain("TP=-1.5");
    const target = "puncak ≤ -1,5 dBFS (loudnorm memakai -2 untuk ruang encode AAC)";
    for (const f of ["skrip/selesaikan.sh", "SOP.md", "sop/suara.md", "sop/cek-kualitas.md"]) {
      expect(readFileSync(join(kit, f), "utf8"), f).toContain(target);
    }
    for (const f of ["SOP.md", "sop/suara.md", "sop/cek-kualitas.md", "sop/naskah.md", "sop/visual.md"]) {
      const isi = readFileSync(join(kit, f), "utf8");
      expect(isi, f).not.toMatch(/puncak ≤ -1 dBFS|-1,4 dBFS|true peak -1,5 dBFS|puncak -1,5 dBFS/);
    }
  });
});
