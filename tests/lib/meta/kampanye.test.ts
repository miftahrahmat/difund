import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetEnvCacheForTests } from "../../../src/lib/env";
import { MetaApiError } from "../../../src/lib/meta/graph";
import { buatKampanyePaused, susunFormKampanye } from "../../../src/lib/meta/kampanye";

const saved = { ...process.env };
beforeEach(() => {
  Object.assign(process.env, {
    OWNER_EMAIL: "o@example.org", AUTH_SECRET: "s", AUTH_GOOGLE_ID: "i", AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64), CONFIG_SPREADSHEET_ID: "sheet", META_ACCESS_TOKEN: "m",
    METABASE_URL: "https://mb.example.org", METABASE_API_KEY: "k", CRON_SECRET: "c",
  });
  resetEnvCacheForTests();
});
afterEach(() => {
  process.env = { ...saved };
  resetEnvCacheForTests();
});

const respon = (body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status: 200 }));

describe("susunFormKampanye", () => {
  it("form kampanye Sales PAUSED dengan anggaran kampanye dan biaya terendah", () => {
    expect(susunFormKampanye({ nama: "Sedekah Subuh · Uji", anggaranHarianMeta: 300000 })).toEqual({
      name: "Sedekah Subuh · Uji",
      objective: "OUTCOME_SALES",
      status: "PAUSED",
      buying_type: "AUCTION",
      special_ad_categories: "[]",
      daily_budget: "300000",
      bid_strategy: "LOWEST_COST_WITHOUT_CAP",
    });
  });
});

describe("buatKampanyePaused", () => {
  it("POST ke act_<akun>/campaigns dan mengembalikan id", async () => {
    const f = respon({ id: "c1" });
    const form = susunFormKampanye({ nama: "K", anggaranHarianMeta: 100000 });
    expect(await buatKampanyePaused("77", form, f as unknown as typeof fetch)).toBe("c1");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(String(url)).toContain("act_77/campaigns");
    expect(init.method).toBe("POST");
    expect(new URLSearchParams(String(init.body)).get("objective")).toBe("OUTCOME_SALES");
  });
  it("melempar MetaApiError bila id tidak ada", async () => {
    const p = buatKampanyePaused("77", {}, respon({}) as unknown as typeof fetch);
    await expect(p).rejects.toBeInstanceOf(MetaApiError);
    await expect(p).rejects.toThrow("id kampanye tidak ada");
  });
});
