import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetEnvCacheForTests } from "../../../src/lib/env";
import { MetabaseError, fetchDailyWeb } from "../../../src/lib/metabase/card";

const KEY = "MB-KEY-RAHASIA";

beforeEach(() => {
  Object.assign(process.env, {
    OWNER_EMAIL: "o@example.org",
    AUTH_SECRET: "s",
    AUTH_GOOGLE_ID: "i",
    AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64),
    CONFIG_SPREADSHEET_ID: "sheet",
    META_ACCESS_TOKEN: "t",
    METABASE_URL: "https://mb.example.org/",
    METABASE_API_KEY: KEY,
    CRON_SECRET: "c",
  });
  resetEnvCacheForTests();
});

const args = {
  cardId: 7,
  programParam: "",
  since: "2026-12-01",
  until: "2026-12-02",
};
const row = {
  tanggal: "2026-12-01T00:00:00+07:00",
  isi_form: 10,
  transaksi: 4,
  donatur_baru: 2,
  raihan_donasi: "500000",
};
const ok = (body: unknown, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status }));

afterEach(() => vi.useRealTimers());

describe("fetchDailyWeb", () => {
  it("memetakan baris dan memanggil endpoint yang benar", async () => {
    const f = ok([row]);
    const rows = await fetchDailyWeb(args, f as unknown as typeof fetch);
    expect(rows).toEqual([
      { date: "2026-12-01", isiForm: 10, transaksi: 4, donaturBaru: 2, raihanDonasi: 500000 },
    ]);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://mb.example.org/api/card/7/query/json");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe(KEY);
    const params = JSON.parse(new URLSearchParams(init.body as string).get("parameters")!);
    expect(params).toEqual([
      { type: "date/single", target: ["variable", ["template-tag", "tanggal_mulai"]], value: "2026-12-01" },
      { type: "date/single", target: ["variable", ["template-tag", "tanggal_selesai"]], value: "2026-12-02" },
    ]);
  });

  it("menyertakan program bila programParam terisi", async () => {
    const f = ok([]);
    await fetchDailyWeb({ ...args, programParam: "Zakat" }, f as unknown as typeof fetch);
    const init = (f.mock.calls[0] as unknown as [string, RequestInit])[1];
    const params = JSON.parse(new URLSearchParams(init.body as string).get("parameters")!);
    expect(params[2]).toEqual({
      type: "category",
      target: ["variable", ["template-tag", "program"]],
      value: "Zakat",
    });
  });

  it("menjumlahkan tanggal ganda, membuang tanggal kosong, mengurutkan, null jadi 0", async () => {
    const rows = await fetchDailyWeb(
      args,
      ok([
        { ...row, tanggal: "2026-12-02", isi_form: 1 },
        { ...row, tanggal: "2026-12-01", donatur_baru: null },
        { ...row, tanggal: "2026-12-02", isi_form: 2 },
        { ...row, tanggal: null },
        { ...row, tanggal: "" },
      ]) as unknown as typeof fetch,
    );
    expect(rows.map((r) => r.date)).toEqual(["2026-12-01", "2026-12-02"]);
    expect(rows[0].donaturBaru).toBe(0);
    expect(rows[1].isiForm).toBe(3);
  });

  it("menolak tanggal yang bukan YYYY-MM-DD (bukan diam-diam jadi nol)", async () => {
    for (const tanggal of ["12/01/2026", "1 Desember 2026", 20261201]) {
      const p = fetchDailyWeb(args, ok([{ ...row, tanggal }]) as unknown as typeof fetch);
      await expect(p).rejects.toBeInstanceOf(MetabaseError);
      await expect(p).rejects.toThrow("kolom 'tanggal' harus berformat YYYY-MM-DD");
    }
  });

  it("menolak bila kolom wajib hilang", async () => {
    const { donatur_baru, ...rest } = row;
    void donatur_baru;
    const p = fetchDailyWeb(args, ok([rest]) as unknown as typeof fetch);
    await expect(p).rejects.toBeInstanceOf(MetabaseError);
    await expect(p).rejects.toThrow("donatur_baru");
  });

  it("menolak respons bukan array", async () => {
    await expect(
      fetchDailyWeb(args, ok({ error: "x" }) as unknown as typeof fetch),
    ).rejects.toBeInstanceOf(MetabaseError);
  });

  it("401/403 -> API key ditolak tanpa membocorkan key", async () => {
    for (const s of [401, 403]) {
      const p = fetchDailyWeb(args, ok({}, s) as unknown as typeof fetch);
      await expect(p).rejects.toThrow("API key Metabase ditolak");
      await p.catch((e: Error) => expect(e.message).not.toContain(KEY));
    }
  });

  it("status lain menyebut kode status (5xx diulang sekali dulu)", async () => {
    vi.useFakeTimers();
    const f = ok({}, 500);
    const p = fetchDailyWeb(args, f as unknown as typeof fetch);
    const assertion = expect(p).rejects.toThrow("500");
    await vi.advanceTimersByTimeAsync(2000);
    await assertion;
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("429 lalu berhasil: diulang sekali", async () => {
    vi.useFakeTimers();
    const f = vi
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 429 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([row]), { status: 200 }));
    const p = fetchDailyWeb(args, f as unknown as typeof fetch);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await p).toHaveLength(1);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("4xx tidak diulang", async () => {
    const f = ok({}, 404);
    await expect(fetchDailyWeb(args, f as unknown as typeof fetch)).rejects.toThrow("404");
    expect(f).toHaveBeenCalledTimes(1);
  });
});
