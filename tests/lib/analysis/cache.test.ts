import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearMemoForTests, memo } from "../../../src/lib/analysis/cache";

beforeEach(() => {
  vi.useFakeTimers();
  clearMemoForTests();
});
afterEach(() => vi.useRealTimers());

describe("memo", () => {
  it("memakai hasil yang sama dalam TTL dan memanggil ulang setelah TTL", async () => {
    const fn = vi.fn(async () => ({ n: Math.random() }));
    const a = await memo("k", 1000, fn, () => true);
    vi.advanceTimersByTime(999);
    const b = await memo("k", 1000, fn, () => true);
    expect(b).toBe(a);
    expect(fn).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2);
    await memo("k", 1000, fn, () => true);
    expect(fn).toHaveBeenCalledTimes(2);
  });
  it("tidak menyimpan hasil bila keep() false", async () => {
    const fn = vi.fn(async () => 1);
    await memo("k", 1000, fn, () => false);
    await memo("k", 1000, fn, () => false);
    expect(fn).toHaveBeenCalledTimes(2);
  });
  it("tidak menyimpan galat", async () => {
    const fn = vi.fn().mockRejectedValueOnce(new Error("x")).mockResolvedValueOnce(5);
    await expect(memo("k", 1000, fn, () => true)).rejects.toThrow("x");
    expect(await memo("k", 1000, fn, () => true)).toBe(5);
    expect(fn).toHaveBeenCalledTimes(2);
  });
  it("kunci berbeda tidak saling memakai", async () => {
    const fn = vi.fn(async () => 1);
    await memo("a", 1000, fn, () => true);
    await memo("b", 1000, fn, () => true);
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
