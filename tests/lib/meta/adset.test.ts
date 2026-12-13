import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdsetBaru } from "../../../src/lib/aksi/types";
import { resetEnvCacheForTests } from "../../../src/lib/env";
import { bacaAcuanAdset, buatAdsetPaused, susunFormAdset, susunFormAdsetDi, susunTargeting } from "../../../src/lib/meta/adset";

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

const rencana: AdsetBaru = {
  kampanyeId: "10",
  acuanAdsetId: "11",
  nama: "Sudan · Perempuan 35–54",
  umurMin: 35,
  umurMaks: 54,
  gender: "wanita",
  penempatan: "otomatis",
  anggaranHarian: null,
  alasan: "a",
};

const ACUAN = {
  name: "Broad 25-65",
  campaign_id: "10",
  campaign: { id: "10", name: "Sedekah Subuh", objective: "OUTCOME_SALES", daily_budget: "100000" },
  is_dynamic_creative: false,
  optimization_goal: "OFFSITE_CONVERSIONS",
  billing_event: "IMPRESSIONS",
  bid_strategy: "LOWEST_COST_WITHOUT_CAP",
  promoted_object: { pixel_id: "77", custom_event_type: "PURCHASE" },
  destination_type: "WEBSITE",
  attribution_spec: [{ event_type: "CLICK_THROUGH", window_days: 7 }],
  targeting: {
    geo_locations: { countries: ["ID"], location_types: ["home", "recent"] },
    locales: [25],
    age_min: 25,
    age_max: 65,
    flexible_spec: [{ interests: [{ id: "6003", name: "Charity" }] }],
    custom_audiences: [{ id: "99" }],
    publisher_platforms: ["facebook", "instagram"],
    facebook_positions: ["feed"],
  },
};

const respon = (body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status: 200 }));

describe("bacaAcuanAdset", () => {
  it("membaca kampanye, objective, dan tempat anggaran", async () => {
    const f = respon(ACUAN);
    const a = await bacaAcuanAdset("11", f as unknown as typeof fetch);
    expect(a).toMatchObject({
      id: "11",
      nama: "Broad 25-65",
      campaignId: "10",
      kampanye: { nama: "Sedekah Subuh", objective: "OUTCOME_SALES", anggaranKampanye: true },
      dinamis: false,
    });
    const url = decodeURIComponent(String((f.mock.calls[0] as unknown[])[0]));
    expect(url).toContain("/11?");
    expect(url).toContain("promoted_object");
  });
  it("kampanye tanpa anggaran = anggaran per ad set", async () => {
    const a = await bacaAcuanAdset("11", respon({ ...ACUAN, campaign: { id: "10", daily_budget: "0" } }) as unknown as typeof fetch);
    expect(a.kampanye.anggaranKampanye).toBe(false);
  });
});

describe("susunTargeting", () => {
  it("lokasi dan bahasa disalin; minat, audiens, dan penempatan acuan tidak", () => {
    expect(susunTargeting(ACUAN, rencana)).toEqual({
      geo_locations: { countries: ["ID"], location_types: ["home", "recent"] },
      locales: [25],
      age_min: 35,
      age_max: 54,
      genders: [2],
      targeting_automation: { advantage_audience: 0 },
    });
  });
  it("gender semua tanpa genders; penempatan instagram/facebook jadi publisher_platforms", () => {
    const t = susunTargeting(ACUAN, { ...rencana, gender: "semua", penempatan: "instagram" });
    expect(t.genders).toBeUndefined();
    expect(t.publisher_platforms).toEqual(["instagram"]);
    expect(susunTargeting(ACUAN, { ...rencana, gender: "pria", penempatan: "facebook" })).toMatchObject({
      genders: [1],
      publisher_platforms: ["facebook"],
    });
  });
  it("acuan tanpa lokasi ditolak", () => {
    expect(() => susunTargeting({ targeting: {} }, rencana)).toThrow("ad set acuan tidak punya lokasi target");
  });
});

describe("susunFormAdset", () => {
  const acuan = {
    id: "11",
    nama: "Broad",
    campaignId: "10",
    kampanye: { nama: "K", objective: "OUTCOME_SALES", anggaranKampanye: true },
    dinamis: false,
    mentah: ACUAN,
  };
  it("anggaran kampanye: PAUSED, pengaturan pengiriman disalin, tanpa anggaran dan strategi tawaran", () => {
    const form = susunFormAdset(acuan, rencana, null);
    expect(form).toEqual({
      name: "Sudan · Perempuan 35–54",
      campaign_id: "10",
      status: "PAUSED",
      targeting: JSON.stringify(susunTargeting(ACUAN, rencana)),
      optimization_goal: "OFFSITE_CONVERSIONS",
      billing_event: "IMPRESSIONS",
      destination_type: "WEBSITE",
      promoted_object: JSON.stringify(ACUAN.promoted_object),
      attribution_spec: JSON.stringify(ACUAN.attribution_spec),
    });
  });
  it("anggaran per ad set: daily_budget dan strategi tawaran acuan", () => {
    const m = { ...ACUAN, bid_strategy: "COST_CAP", bid_amount: 15000 };
    const form = susunFormAdset({ ...acuan, mentah: m }, { ...rencana, anggaranHarian: 50000 }, 50000);
    expect(form).toMatchObject({ daily_budget: "50000", bid_strategy: "COST_CAP", bid_amount: "15000" });
  });
});

describe("buatAdsetPaused", () => {
  it("POST ke act_<akun>/adsets dan mengembalikan id", async () => {
    const f = respon({ id: "555" });
    expect(await buatAdsetPaused("77", { name: "x" }, f as unknown as typeof fetch)).toBe("555");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(String(url)).toContain("act_77/adsets");
    expect(init.method).toBe("POST");
  });
  it("tanpa id → galat", async () => {
    await expect(buatAdsetPaused("77", {}, respon({}) as unknown as typeof fetch)).rejects.toThrow("id ad set tidak ada");
  });
});

describe("susunFormAdsetDi", () => {
  it("memakai campaign_id baru, tanpa daily_budget dan bid_strategy", async () => {
    const acuan = await bacaAcuanAdset("11", respon(ACUAN) as unknown as typeof fetch);
    const f = susunFormAdsetDi(
      acuan,
      { nama: "A", umurMin: 25, umurMaks: 54, gender: "semua", penempatan: "otomatis" },
      "c9",
    );
    expect(f.campaign_id).toBe("c9");
    expect(f.name).toBe("A");
    expect(f.status).toBe("PAUSED");
    expect(f).not.toHaveProperty("daily_budget");
    expect(f).not.toHaveProperty("bid_strategy");
    expect(f).not.toHaveProperty("bid_amount");
    expect(JSON.parse(f.promoted_object)).toEqual(acuan.mentah.promoted_object);
    expect(f.optimization_goal).toBe("OFFSITE_CONVERSIONS");
    expect(JSON.parse(f.targeting).geo_locations).toEqual(ACUAN.targeting.geo_locations);
  });
});
