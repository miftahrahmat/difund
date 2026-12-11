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
const tagParam = (tag: string, type: string, extra: Record<string, unknown> = {}) => ({
  id: `id-${tag}`,
  type,
  target: ["variable", ["template-tag", tag]],
  ...extra,
});
const CARD = {
  parameters: [tagParam("tanggal_mulai", "date/single"), tagParam("tanggal_selesai", "date/single")],
};
const CARD_WITH_PROGRAM = {
  parameters: [...CARD.parameters, tagParam("program", "string/=")],
};

/** fetch palsu: GET /api/card/7 -> card, POST .../query/json -> body. */
const mb = (body: unknown, status = 200, card: unknown = CARD, cardStatus = 200) =>
  vi.fn(async (url: string) =>
    url.endsWith("/query/json")
      ? new Response(JSON.stringify(body), { status })
      : new Response(JSON.stringify(card), { status: cardStatus }),
  );
const ok = mb;
const queryCall = (f: ReturnType<typeof vi.fn>) =>
  f.mock.calls.find((c) => String(c[0]).endsWith("/query/json")) as unknown as [string, RequestInit];

afterEach(() => vi.useRealTimers());

describe("fetchDailyWeb", () => {
  it("memetakan baris dan memanggil endpoint yang benar", async () => {
    const f = ok([row]);
    const rows = await fetchDailyWeb(args, f as unknown as typeof fetch);
    expect(rows).toEqual([
      { date: "2026-12-01", isiForm: 10, transaksi: 4, donaturBaru: 2, raihanDonasi: 500000 },
    ]);
    const [cardUrl, cardInit] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(cardUrl).toBe("https://mb.example.org/api/card/7");
    expect((cardInit.headers as Record<string, string>)["x-api-key"]).toBe(KEY);
    const [url, init] = queryCall(f);
    expect(url).toBe("https://mb.example.org/api/card/7/query/json");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe(KEY);
    const params = JSON.parse(new URLSearchParams(init.body as string).get("parameters")!);
    expect(params).toEqual([
      { id: "id-tanggal_mulai", type: "date/single", target: ["variable", ["template-tag", "tanggal_mulai"]], value: "2026-12-01" },
      { id: "id-tanggal_selesai", type: "date/single", target: ["variable", ["template-tag", "tanggal_selesai"]], value: "2026-12-02" },
    ]);
  });

  it("menyertakan program dengan tipe yang dideklarasikan question", async () => {
    const f = mb([], 200, CARD_WITH_PROGRAM);
    await fetchDailyWeb({ ...args, programParam: "Zakat" }, f as unknown as typeof fetch);
    const init = queryCall(f)[1];
    const params = JSON.parse(new URLSearchParams(init.body as string).get("parameters")!);
    expect(params[2]).toEqual({
      id: "id-program",
      type: "string/=",
      target: ["variable", ["template-tag", "program"]],
      value: "Zakat",
    });
  });

  it("memakai tipe tanggal dari question bila berbeda", async () => {
    const card = {
      parameters: [tagParam("tanggal_mulai", "date/all-options"), tagParam("tanggal_selesai", "date/single")],
    };
    const f = mb([], 200, card);
    await fetchDailyWeb(args, f as unknown as typeof fetch);
    const params = JSON.parse(new URLSearchParams(queryCall(f)[1].body as string).get("parameters")!);
    expect(params[0].type).toBe("date/all-options");
    expect(params[1].type).toBe("date/single");
  });

  it("question tanpa variabel tanggal_mulai: pesan jelas, query tidak dijalankan", async () => {
    const card = { parameters: [tagParam("start_date", "date/single"), tagParam("tanggal_selesai", "date/single")] };
    const f = mb([], 200, card);
    const p = fetchDailyWeb(args, f as unknown as typeof fetch);
    await expect(p).rejects.toThrow("tidak punya variabel 'tanggal_mulai'");
    expect(queryCall(f)).toBeUndefined();
  });

  it("question tanpa variabel program: slug tidak dikirim", async () => {
    const f = mb([]);
    await fetchDailyWeb({ ...args, programParam: "zakat" }, f as unknown as typeof fetch);
    const params = JSON.parse(new URLSearchParams(queryCall(f)[1].body as string).get("parameters")!);
    expect(params).toHaveLength(2);
  });

  it("question mewajibkan program tetapi slug kosong", async () => {
    const card = { parameters: [...CARD.parameters, tagParam("program", "string/=", { required: true })] };
    const f = mb([], 200, card);
    await expect(fetchDailyWeb(args, f as unknown as typeof fetch)).rejects.toThrow(
      "mewajibkan variabel 'program', tetapi slug program kosong",
    );
  });

  it("question tidak ditemukan -> pesan jelas", async () => {
    const f = mb([], 200, {}, 404);
    await expect(fetchDailyWeb(args, f as unknown as typeof fetch)).rejects.toThrow(
      "question 7 tidak ditemukan",
    );
  });

  it("HTTP 400 menyertakan alasan dari Metabase tanpa membocorkan key", async () => {
    const f = mb({ message: `Invalid parameter type :category ${KEY}` }, 400);
    const p = fetchDailyWeb(args, f as unknown as typeof fetch);
    await expect(p).rejects.toThrow("(HTTP 400): Invalid parameter type :category");
    await p.catch((e: Error) => expect(e.message).not.toContain(KEY));
  });

  it("question gagal dijalankan (respons objek error) -> alasan ditampilkan", async () => {
    const f = mb({ status: "failed", error: "Unknown column 'x' in 'where clause'" }, 202);
    await expect(fetchDailyWeb(args, f as unknown as typeof fetch)).rejects.toThrow(
      "question gagal dijalankan: Unknown column 'x'",
    );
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
    expect(f.mock.calls.filter((c) => String(c[0]).endsWith("/query/json"))).toHaveLength(2);
  });

  it("429 lalu berhasil: diulang sekali", async () => {
    vi.useFakeTimers();
    const f = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(CARD), { status: 200 }))
      .mockResolvedValueOnce(new Response("{}", { status: 429 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([row]), { status: 200 }));
    const p = fetchDailyWeb(args, f as unknown as typeof fetch);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await p).toHaveLength(1);
    expect(f).toHaveBeenCalledTimes(3);
  });

  it("4xx tidak diulang", async () => {
    const f = ok({}, 404);
    await expect(fetchDailyWeb(args, f as unknown as typeof fetch)).rejects.toThrow("404");
    expect(f.mock.calls.filter((c) => String(c[0]).endsWith("/query/json"))).toHaveLength(1);
  });
});
