import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RETRY_DELAY_MS, fetchWithRetry } from "../../src/lib/fetchRetry";

const res = (status: number) => new Response("{}", { status });

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("fetchWithRetry", () => {
  it("tanpa ulang bila berhasil", async () => {
    const f = vi.fn<typeof fetch>().mockResolvedValueOnce(res(200));
    expect((await fetchWithRetry(f, "https://x", {})).status).toBe(200);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it.each([429, 500, 503])("HTTP %i: ulang sekali setelah jeda ~2 detik", async (status) => {
    const f = vi.fn<typeof fetch>().mockResolvedValueOnce(res(status)).mockResolvedValueOnce(res(200));
    const p = fetchWithRetry(f, "https://x", { method: "POST", body: "a=1" });
    await vi.advanceTimersByTimeAsync(RETRY_DELAY_MS - 1);
    expect(f).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect((await p).status).toBe(200);
    expect(f).toHaveBeenCalledTimes(2);
    expect(f.mock.calls[1]).toEqual(["https://x", { method: "POST", body: "a=1" }]);
    expect(RETRY_DELAY_MS).toBe(2000);
  });

  it("hanya satu kali ulang: respons kedua dikembalikan apa adanya", async () => {
    const f = vi.fn<typeof fetch>().mockResolvedValueOnce(res(502)).mockResolvedValueOnce(res(503));
    const p = fetchWithRetry(f, "https://x", {});
    await vi.advanceTimersByTimeAsync(RETRY_DELAY_MS);
    expect((await p).status).toBe(503);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it.each([400, 401, 403, 404])("HTTP %i (4xx selain 429): tidak diulang", async (status) => {
    const f = vi.fn<typeof fetch>().mockResolvedValueOnce(res(status));
    expect((await fetchWithRetry(f, "https://x", {})).status).toBe(status);
    expect(f).toHaveBeenCalledTimes(1);
  });
});
