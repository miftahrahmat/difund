import { describe, expect, it, vi } from "vitest";

describe("berurutan", () => {
  it("antrean dipakai bersama oleh salinan modul yang dimuat terpisah (bundle server action dan route)", async () => {
    const satu = await import("../../../src/lib/perubahan/kunci");
    vi.resetModules();
    const dua = await import("../../../src/lib/perubahan/kunci");
    expect(dua).not.toBe(satu);

    const urutan: string[] = [];
    let lepas!: () => void;
    const pertama = satu.berurutan("sudan", async () => {
      urutan.push("satu mulai");
      await new Promise<void>((r) => (lepas = r));
      urutan.push("satu selesai");
    });
    const kedua = dua.berurutan("sudan", async () => {
      urutan.push("dua");
    });
    await new Promise((r) => setTimeout(r, 10));
    expect(urutan).toEqual(["satu mulai"]);
    lepas();
    await Promise.all([pertama, kedua]);
    expect(urutan).toEqual(["satu mulai", "satu selesai", "dua"]);
  });
});
