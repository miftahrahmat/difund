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

  it("SOP.md jalur agen: cek alat lengkap, paket Python, folder kerja, dan efek sebelum render", () => {
    const sop = readFileSync(join(kit, "SOP.md"), "utf8");
    const jalur2 = sop.split("## Jalur 2: Agen Difund")[1];
    for (const s of ["python3 --version", "ffprobe -version", "ffmpeg -version", "/opt/pw-browsers/chromium", "Speko",
      "pip install soundfile numpy", "mkdir -p vo public/v2", "python3 ../skrip/buat_efek.py public/v2"]) {
      expect(jalur2, s).toContain(s);
    }
    expect(jalur2.indexOf("buat_efek.py")).toBeLessThan(jalur2.indexOf("npx remotion render"));
  });

  it("suara.md: path blob bisa di dalam berkas hasil, transkripsi ditulis persis ke vo/kata-asli.json", () => {
    const suara = readFileSync(join(kit, "sop/suara.md"), "utf8");
    expect(suara).not.toContain("path-nya ada di baris pertama hasil");
    expect(suara).toContain("grep -o '[^\"]*mcp-Speko-blob-[^\"]*\\.wav' <berkas.txt>");
    expect(suara).not.toContain("Simpan hasilnya apa adanya");
    expect(suara).toContain("cat > vo/kata-asli.json <<'JSON'");
    expect(suara).toContain("tulis JSON itu persis");
  });

  it("naskah.md tidak mengarahkan jalur agen ke Whisper atau durasi 45–50 dtk", () => {
    const naskah = readFileSync(join(kit, "sop/naskah.md"), "utf8");
    expect(naskah).toContain("Jalur agen Difund: durasi bawaan 30 dtk (sekitar 50 dtk hanya bila brief memintanya).");
    const resep = naskah.split("**Resep versi 30 dtk")[1].split("\n\n")[0];
    expect(resep).toContain("Jalur 1");
    expect(naskah).toContain("satu panggilan Speko baru, `vo_potong.py --jeda 0.3`, waktu kata dengan `vo_kata_speko.py`");
    expect(naskah.indexOf("Jalur agen Difund: durasi bawaan 30 dtk")).toBeLessThan(naskah.indexOf("durasi total 45–50 dtk"));
  });

  it("skrip klip ada di kit", () => {
    expect(daftar).toContain("skrip/lembar_klip.py");
    expect(daftar).toContain("skrip/potong_klip.sh");
    const sh = readFileSync(join(kit, "skrip/potong_klip.sh"), "utf8");
    for (const s of ["set -euo pipefail", "1080:1920", "-an"]) expect(sh, s).toContain(s);
  });

  it("template punya adegan klip yang selalu tanpa suara", () => {
    const iklan = readFileSync(join(kit, "proyek/src/Iklan.tsx"), "utf8");
    for (const s of ["export const Klip", "export const KlipVO", "OffthreadVideo"]) expect(iklan, s).toContain(s);
    const tag = iklan.match(/<OffthreadVideo[\s\S]*?\/>/g) ?? [];
    expect(tag.length).toBeGreaterThan(0);
    for (const t of tag) expect(t).toContain("muted");
    const visual = readFileSync(join(kit, "sop/visual.md"), "utf8");
    for (const s of ["potong_klip.sh", "lembar_klip.py", "KlipVO"]) expect(visual, s).toContain(s);
  });
});
