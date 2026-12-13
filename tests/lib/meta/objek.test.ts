import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetEnvCacheForTests } from "../../../src/lib/env";

const TOKEN = "TOKEN-RAHASIA-123";
const saved = { ...process.env };

beforeEach(() => {
  Object.assign(process.env, {
    OWNER_EMAIL: "o@example.org",
    AUTH_SECRET: "s",
    AUTH_GOOGLE_ID: "i",
    AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64),
    CONFIG_SPREADSHEET_ID: "sheet",
    META_ACCESS_TOKEN: TOKEN,
    METABASE_URL: "https://mb.example.org",
    METABASE_API_KEY: "k",
    CRON_SECRET: "c",
  });
  delete process.env.META_API_VERSION;
  resetEnvCacheForTests();
});

afterEach(() => {
  process.env = { ...saved };
  resetEnvCacheForTests();
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

import type { KampanyeMeta } from "../../../src/lib/meta/objek";
import {
  AnggaranTidakDidukung,
  bacaKampanyeProgram,
  bacaMataUang,
  jumlahAnggaranAktif,
  kampanyeDari,
  tempatAnggaran,
} from "../../../src/lib/meta/objek";

function routed(routes: [string, unknown][]) {
  return vi.fn(async (u: unknown) => {
    const url = decodeURIComponent(String(u));
    const r = routes.find(([k]) => url.includes(k));
    if (!r) throw new Error(`tak terduga: ${url}`);
    return json(r[1]);
  });
}
const F = (s: ReturnType<typeof routed>) => s as unknown as typeof fetch;

describe("bacaMataUang", () => {
  it("membaca currency", async () => {
    const s = routed([["act_9?fields=currency", { currency: "IDR", id: "act_9" }]]);
    expect(await bacaMataUang("9", F(s))).toBe("IDR");
  });
});

describe("bacaMataUang tanpa currency", () => {
  it("melempar", async () => {
    const s = routed([["act_9?fields=currency", { id: "act_9" }]]);
    await expect(bacaMataUang("9", F(s))).rejects.toThrow(
      "Meta API: mata uang akun iklan tidak terbaca",
    );
  });
});

describe("bacaKampanyeProgram", () => {
  it("mengikuti paging adset", async () => {
    const s = routed([
      ["act_9?fields=currency", { currency: "IDR" }],
      ["/?ids=1&", { "1": { id: "1", name: "K1", effective_status: "ACTIVE", objective: "X" } }],
      ["adsets?after=p2", { data: [{ id: "S2", name: "B", effective_status: "ACTIVE" }] }],
      [
        "1/adsets?fields=",
        {
          data: [{ id: "S1", name: "A", effective_status: "ACTIVE" }],
          paging: { next: "https://graph.facebook.com/v1/1/adsets?after=p2" },
        },
      ],
    ]);
    const out = await bacaKampanyeProgram("9", ["1"], F(s));
    expect(out[0].adset.map((a) => a.id)).toEqual(["S1", "S2"]);
  });

  it("memetakan kampanye dan adset, anggaran ke satuan utama", async () => {
    const s = routed([
      ["act_9?fields=currency", { currency: "IDR" }],
      [
        "/?ids=1,2&fields=id,name,effective_status,objective,daily_budget,lifetime_budget",
        {
          "1": { id: "1", name: "K1", effective_status: "ACTIVE", objective: "OUTCOME_SALES", daily_budget: "50000" },
          "2": { id: "2", name: "K2", effective_status: "PAUSED", objective: "OUTCOME_SALES", daily_budget: "0", lifetime_budget: "900000" },
        },
      ],
      [
        "1/adsets?fields=id,name,effective_status,daily_budget,lifetime_budget,is_dynamic_creative",
        { data: [{ id: "S1", name: "A", effective_status: "ACTIVE", daily_budget: "20000", is_dynamic_creative: true }] },
      ],
      [
        "2/adsets?fields=",
        { data: [{ id: "S2", name: "B", effective_status: "PAUSED" }] },
      ],
    ]);
    const out = await bacaKampanyeProgram("9", ["1", "2"], F(s));
    expect(out).toEqual([
      {
        id: "1", nama: "K1", status: "ACTIVE", objective: "OUTCOME_SALES",
        anggaranHarian: 50000, anggaranTotal: null,
        adset: [{ id: "S1", nama: "A", status: "ACTIVE", anggaranHarian: 20000, anggaranTotal: null, dinamis: true }],
      },
      {
        id: "2", nama: "K2", status: "PAUSED", objective: "OUTCOME_SALES",
        anggaranHarian: null, anggaranTotal: 900000,
        adset: [{ id: "S2", nama: "B", status: "PAUSED", anggaranHarian: null, anggaranTotal: null, dinamis: false }],
      },
    ]);
  });
});

describe("kampanyeDari", () => {
  it("adset", async () => {
    const s = routed([["A1?fields=campaign_id,name,effective_status", { campaign_id: "C", name: "As", effective_status: "ACTIVE" }]]);
    expect(await kampanyeDari("adset", "A1", F(s))).toEqual({ campaignId: "C", nama: "As", status: "ACTIVE" });
  });
  it("campaign", async () => {
    const s = routed([["C?fields=id,name,effective_status", { id: "C", name: "K", effective_status: "PAUSED" }]]);
    expect(await kampanyeDari("campaign", "C", F(s))).toEqual({ campaignId: "C", nama: "K", status: "PAUSED" });
  });
});

describe("tempatAnggaran", () => {
  it("adset dengan anggaran sendiri", async () => {
    const s = routed([["S1?fields=name,daily_budget,lifetime_budget,campaign{id,name,daily_budget,lifetime_budget}", { name: "As", daily_budget: "30000", campaign: { id: "C", name: "K" } }]]);
    expect(await tempatAnggaran("adset", "S1", "IDR", F(s))).toEqual({ level: "adset", id: "S1", nama: "As", harianSekarang: 30000 });
  });
  it("adset yang kampanyenya beranggaran", async () => {
    const s = routed([["S1?fields=", { name: "As", campaign: { id: "C", name: "K", daily_budget: "80000" } }]]);
    expect(await tempatAnggaran("adset", "S1", "IDR", F(s))).toEqual({ level: "campaign", id: "C", nama: "K", harianSekarang: 80000 });
  });
  it("campaign dengan anggaran harian", async () => {
    const s = routed([["C?fields=name,daily_budget,lifetime_budget", { name: "K", daily_budget: "8000" }]]);
    expect(await tempatAnggaran("campaign", "C", "IDR", F(s))).toEqual({ level: "campaign", id: "C", nama: "K", harianSekarang: 8000 });
  });
  it("campaign tanpa anggaran", async () => {
    const s = routed([["C?fields=", { name: "K" }]]);
    await expect(tempatAnggaran("campaign", "C", "IDR", F(s))).rejects.toThrow(
      "Kampanye ini memakai anggaran per ad set. Sebutkan ad set-nya.",
    );
    await expect(tempatAnggaran("campaign", "C", "IDR", F(s))).rejects.toBeInstanceOf(AnggaranTidakDidukung);
  });
  it("lifetime di level mana pun", async () => {
    const msg = "Anggaran total (lifetime) tidak bisa diubah dari Difund. Ubah di Ads Manager.";
    const a = routed([["S1?fields=", { name: "As", lifetime_budget: "100", campaign: { id: "C", name: "K" } }]]);
    await expect(tempatAnggaran("adset", "S1", "IDR", F(a))).rejects.toThrow(msg);
    const b = routed([["S1?fields=", { name: "As", campaign: { id: "C", name: "K", lifetime_budget: "100" } }]]);
    await expect(tempatAnggaran("adset", "S1", "IDR", F(b))).rejects.toThrow(msg);
    const c = routed([["C?fields=", { name: "K", lifetime_budget: "100" }]]);
    await expect(tempatAnggaran("campaign", "C", "IDR", F(c))).rejects.toThrow(msg);
  });
});

describe("jumlahAnggaranAktif", () => {
  it("kampanye ACTIVE ber-CBO dihitung sekali, ad set ACTIVE dihitung bila kampanye tanpa anggaran, PAUSED diabaikan", () => {
    expect(
      jumlahAnggaranAktif([
        { id: "k1", status: "ACTIVE", anggaranHarian: 300000, adset: [{ status: "ACTIVE", anggaranHarian: null }] },
        {
          id: "k2",
          status: "ACTIVE",
          anggaranHarian: null,
          adset: [
            { status: "ACTIVE", anggaranHarian: 50000 },
            { status: "PAUSED", anggaranHarian: 70000 },
          ],
        },
        { id: "k3", status: "PAUSED", anggaranHarian: 999000, adset: [] },
      ] as unknown as KampanyeMeta[]),
    ).toBe(350000);
  });
  it("kampanye `kecuali` tidak dihitung (kampanye baru yang sedang ditayangkan aksinya sendiri)", () => {
    const kampanye = [
      { id: "k1", status: "ACTIVE", anggaranHarian: 300000, adset: [] },
      { id: "kp1", status: "ACTIVE", anggaranHarian: 200000, adset: [] },
    ] as unknown as KampanyeMeta[];
    expect(jumlahAnggaranAktif(kampanye, "kp1")).toBe(300000);
    expect(jumlahAnggaranAktif(kampanye, undefined)).toBe(500000);
  });
  it("mengabaikan anggaran total (lifetime)", () => {
    expect(
      jumlahAnggaranAktif([
        { id: "k", status: "ACTIVE", anggaranHarian: null, anggaranTotal: 5000000, adset: [{ status: "ACTIVE", anggaranHarian: null, anggaranTotal: 1000000 }] },
      ] as unknown as KampanyeMeta[]),
    ).toBe(0);
  });
});
