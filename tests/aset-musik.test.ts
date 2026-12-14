import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { TREK_MUSIK } from "../src/lib/konten/musik";

const akar = process.cwd();
const lisensi = readFileSync(path.join(akar, "aset-agen/musik/LISENSI.md"), "utf8");

describe("aset musik", () => {
  it.each(TREK_MUSIK.map((t) => [t.id, t] as const))("%s punya berkas dan bagian lisensi", (_id, t) => {
    const p = path.join(akar, "aset-agen/musik", t.berkas);
    expect(existsSync(p)).toBe(true);
    expect(statSync(p).size).toBeGreaterThan(0);
    const bagian = lisensi.split(/^## /m).find((b) => b.startsWith(t.id));
    expect(bagian).toBeDefined();
    expect(bagian).toContain(t.lisensi);
    expect(bagian).toContain(t.diperiksa);
  });

  it("public/ tidak berisi berkas mp3", () => {
    const cari = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? cari(path.join(dir, e.name)) : /\.mp3$/i.test(e.name) ? [e.name] : [],
      );
    expect(cari(path.join(akar, "public"))).toEqual([]);
  });
});
