import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const kit = join(process.cwd(), "public/aset/desain");

describe("kit desain agen", () => {
  const daftar = readFileSync(join(kit, "berkas.txt"), "utf8").split("\n").filter(Boolean);

  it("berkas.txt memuat kanvas, skrip render, dan huruf merek", () => {
    expect(daftar).toEqual(
      expect.arrayContaining(["kanvas.html", "kanvas.css", "kanvas.js", "render.cjs", "potong.py", "model/u2netp.onnx"]),
    );
    expect(daftar.filter((f) => f.endsWith(".woff2")).length).toBeGreaterThanOrEqual(10);
  });

  it("setiap berkas di berkas.txt ada", () => {
    for (const f of daftar) expect(existsSync(join(kit, f)), f).toBe(true);
  });

  it("setiap huruf di kanvas.css ada di berkas.txt", () => {
    const css = readFileSync(join(kit, "kanvas.css"), "utf8");
    const dipakai = [...css.matchAll(/url\("?([^")]+\.woff2)"?\)/g)].map((m) => m[1]);
    expect(dipakai.length).toBeGreaterThan(0);
    for (const f of dipakai) expect(daftar).toContain(f);
  });
});
