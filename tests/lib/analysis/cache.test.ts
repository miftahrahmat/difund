import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BAHAN_PARTIAL_TTL_MS,
  BAHAN_TTL_MS,
  clearMemoForTests,
  loadBahanCached,
  memo,
} from "../../../src/lib/analysis/cache";
import { loadBahan } from "../../../src/lib/analysis/bahan";
import type { Program } from "../../../src/lib/config/types";

vi.mock("../../../src/lib/analysis/bahan", () => ({ loadBahan: vi.fn() }));

beforeEach(() => {
  vi.useFakeTimers();
  clearMemoForTests();
  vi.mocked(loadBahan).mockReset();
});
afterEach(() => vi.useRealTimers());

describe("memo", () => {
  it("memakai hasil yang sama dalam TTL dan memanggil ulang setelah TTL", async () => {
    const fn = vi.fn(async () => ({ n: Math.random() }));
    const a = await memo("k", fn, () => 1000);
    vi.advanceTimersByTime(999);
    const b = await memo("k", fn, () => 1000);
    expect(b).toBe(a);
    expect(fn).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2);
    await memo("k", fn, () => 1000);
    expect(fn).toHaveBeenCalledTimes(2);
  });
  it("tidak menyimpan hasil bila ttlFor 0", async () => {
    const fn = vi.fn(async () => 1);
    await memo("k", fn, () => 0);
    await memo("k", fn, () => 0);
    expect(fn).toHaveBeenCalledTimes(2);
  });
  it("tidak menyimpan galat", async () => {
    const fn = vi.fn().mockRejectedValueOnce(new Error("x")).mockResolvedValueOnce(5);
    await expect(memo("k", fn, () => 1000)).rejects.toThrow("x");
    expect(await memo("k", fn, () => 1000)).toBe(5);
    expect(fn).toHaveBeenCalledTimes(2);
  });
  it("kunci berbeda tidak saling memakai", async () => {
    const fn = vi.fn(async () => 1);
    await memo("a", fn, () => 1000);
    await memo("b", fn, () => 1000);
    expect(fn).toHaveBeenCalledTimes(2);
  });
  it("panggilan bersamaan berbagi satu promise", async () => {
    let release!: (n: number) => void;
    const fn = vi.fn(() => new Promise<number>((r) => (release = r)));
    const p1 = memo("k", fn, () => 1000);
    const p2 = memo("k", fn, () => 1000);
    release(7);
    expect(await p1).toBe(7);
    expect(await p2).toBe(7);
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it("promise yang ditolak dikeluarkan dari penyimpanan untuk kedua penunggu", async () => {
    let fail!: (e: Error) => void;
    const fn = vi
      .fn()
      .mockImplementationOnce(() => new Promise((_, rej) => (fail = rej)))
      .mockResolvedValueOnce(9);
    const p1 = memo("k", fn, () => 1000);
    const p2 = memo("k", fn, () => 1000);
    fail(new Error("boom"));
    await expect(p1).rejects.toThrow("boom");
    await expect(p2).rejects.toThrow("boom");
    expect(await memo("k", fn, () => 1000)).toBe(9);
  });
});

const program = { id: "p1", metaResultActionType: "lead" } as unknown as Program;
const call = (campaignIds = ["c1"]) =>
  loadBahanCached({ program, campaignIds, since: "2026-12-01", until: "2026-12-10" }, { gw: {} as never });
const bahan = (lengkap: boolean) => ({ lengkap }) as never;

describe("loadBahanCached", () => {
  it("hasil lengkap dipakai ulang dalam 10 menit lalu dimuat ulang", async () => {
    vi.mocked(loadBahan).mockResolvedValue(bahan(true));
    await call();
    vi.advanceTimersByTime(BAHAN_TTL_MS - 1);
    await call();
    expect(loadBahan).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2);
    await call();
    expect(loadBahan).toHaveBeenCalledTimes(2);
  });
  it("hasil sebagian dipakai ulang dalam 2 menit lalu dimuat ulang", async () => {
    vi.mocked(loadBahan).mockResolvedValue(bahan(false));
    await call();
    vi.advanceTimersByTime(BAHAN_PARTIAL_TTL_MS - 1);
    await call();
    expect(loadBahan).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2);
    await call();
    expect(loadBahan).toHaveBeenCalledTimes(2);
  });
  it("galat tidak disimpan", async () => {
    vi.mocked(loadBahan).mockRejectedValueOnce(new Error("x")).mockResolvedValueOnce(bahan(true));
    await expect(call()).rejects.toThrow("x");
    await call();
    expect(loadBahan).toHaveBeenCalledTimes(2);
  });
  it("dua panggilan bersamaan hanya memanggil loadBahan sekali", async () => {
    vi.mocked(loadBahan).mockResolvedValue(bahan(true));
    await Promise.all([call(), call()]);
    expect(loadBahan).toHaveBeenCalledTimes(1);
  });
  it("kunci berubah saat campaignIds berubah, urutan id tidak berpengaruh", async () => {
    vi.mocked(loadBahan).mockResolvedValue(bahan(true));
    await call(["c1"]);
    await call(["c1", "c2"]);
    expect(loadBahan).toHaveBeenCalledTimes(2);
    await call(["c2", "c1"]);
    expect(loadBahan).toHaveBeenCalledTimes(2);
  });
});
