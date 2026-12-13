import { describe, expect, it } from "vitest";
import { KURSI_BALKON, KURSI_KOPI, LANTAI_Y } from "../../../src/components/gedung/latar";
import { POSISI, POSISI_PEMILIK, harusSegarkan } from "../../../src/components/gedung/posisi";
import { PERAN } from "../../../src/lib/tugas/types";

describe("posisi gedung", () => {
  it("POSISI punya kerja dan balkon untuk ketujuh peran", () => {
    expect(Object.keys(POSISI).sort()).toEqual([...PERAN].sort());
    for (const p of PERAN) {
      for (const t of [POSISI[p].kerja, POSISI[p].balkon]) {
        expect(Number.isFinite(t.x)).toBe(true);
        expect(Number.isFinite(t.y)).toBe(true);
        expect(Number.isFinite(t.z)).toBe(true);
      }
    }
    expect(Number.isFinite(POSISI_PEMILIK.x + POSISI_PEMILIK.y + POSISI_PEMILIK.z)).toBe(true);
  });

  it("tujuh titik balkon berjarak x ≥ 70 satu sama lain dan semuanya di lantai balkon (y sama)", () => {
    const balkon = PERAN.map((p) => POSISI[p].balkon);
    for (let i = 0; i < balkon.length; i++) {
      expect(balkon[i].y).toBe(balkon[0].y);
      for (let j = i + 1; j < balkon.length; j++) {
        expect(Math.abs(balkon[i].x - balkon[j].x)).toBeGreaterThanOrEqual(70);
      }
    }
  });

  it("empat titik meja (analis, copywriter, desainer, video editor) berbeda dan berjarak x ≥ 150", () => {
    const meja = (["analis", "copywriter", "desainer", "video editor"] as const).map((p) => POSISI[p].kerja);
    for (let i = 0; i < meja.length; i++) {
      for (let j = i + 1; j < meja.length; j++) {
        expect(Math.abs(meja[i].x - meja[j].x)).toBeGreaterThanOrEqual(150);
      }
    }
  });

  it("semua titik duduk di lantainya (balkon, lantai 2, lantai 1) dan tidak di belakang tiang atap", () => {
    const lantai = [LANTAI_Y.balkon, LANTAI_Y.l2, LANTAI_Y.l1];
    for (const p of PERAN) {
      for (const t of [POSISI[p].kerja, POSISI[p].balkon]) {
        expect(lantai.some((y) => t.y <= y && t.y >= y - 4)).toBe(true);
      }
      const b = POSISI[p].balkon;
      expect(b.x < 296 || b.x > 370).toBe(true);
    }
  });

  it("pemilik duduk di kursi Kopi Difund; kursi balkon dipakai agen balkon", () => {
    expect(POSISI_PEMILIK).toEqual(KURSI_KOPI);
    expect(POSISI_PEMILIK.y).toBe(LANTAI_Y.balkon);
    const balkon = PERAN.map((p) => POSISI[p].balkon);
    for (const k of KURSI_BALKON) expect(balkon).toContainEqual(k);
  });

  it("harusSegarkan: false saat tersembunyi; false sebelum 30 detik; true saat terlihat dan ≥ 30 detik", () => {
    expect(harusSegarkan(false, 60_000, 30_000)).toBe(false);
    expect(harusSegarkan(true, 29_999, 30_000)).toBe(false);
    expect(harusSegarkan(true, 30_000, 30_000)).toBe(true);
    expect(harusSegarkan(true, 45_000, 30_000)).toBe(true);
  });
});
