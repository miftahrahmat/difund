import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetEnvCacheForTests } from "../../../src/lib/env";
import { periksaAksesMeta } from "../../../src/lib/meta/akses";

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

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function fake(routes: Record<string, () => Response>) {
  const urls: string[] = [];
  const impl = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    urls.push(url);
    const key = Object.keys(routes).find((k) => url.includes(k));
    if (!key) throw new Error(`tak terduga: ${url}`);
    return routes[key]();
  }) as unknown as typeof fetch;
  return { impl, urls };
}

const perm = () => json({ data: [{ permission: "ads_management", status: "granted" }] });

describe("periksaAksesMeta", () => {
  it("membaca izin, nama Page, dan galat Instagram", async () => {
    const { impl, urls } = fake({
      "/me/permissions": perm,
      "/111?": () => json({ name: "Amal Sholeh" }),
      "/222?": () => json({ error: { message: "Unsupported get request", code: 100 } }),
    });
    const r = await periksaAksesMeta({ metaPageId: "111", metaIgUserId: "222" }, impl);
    expect(r.izin).toEqual({ adsManagement: true });
    expect(r.page).toEqual({ nama: "Amal Sholeh" });
    expect(r.instagram).toMatchObject({ galat: expect.stringContaining("Unsupported get request") });
    expect(urls.every((u) => !u.includes("access_token"))).toBe(true);
  });

  it("izin tidak diberikan menghasilkan adsManagement false", async () => {
    const { impl } = fake({ "/me/permissions": () => json({ data: [{ permission: "ads_management", status: "declined" }] }) });
    const r = await periksaAksesMeta({ metaPageId: "", metaIgUserId: "" }, impl);
    expect(r.izin).toEqual({ adsManagement: false });
  });

  it("ID Instagram kosong: instagram null tanpa memanggil fetch untuknya", async () => {
    const { impl, urls } = fake({ "/me/permissions": perm, "/111?": () => json({ name: "P" }) });
    const r = await periksaAksesMeta({ metaPageId: "111", metaIgUserId: "" }, impl);
    expect(r.instagram).toBeNull();
    expect(urls).toHaveLength(2);
    expect(urls.some((u) => u.includes("username"))).toBe(false);
  });

  it("galat jaringan di satu bagian tidak menggagalkan bagian lain", async () => {
    const { impl } = fake({
      "/me/permissions": () => { throw new Error("ECONNRESET"); },
      "/111?": () => json({ name: "P" }),
      "/222?": () => json({ username: "amalsholeh" }),
    });
    const r = await periksaAksesMeta({ metaPageId: "111", metaIgUserId: "222" }, impl);
    expect(r.izin).toHaveProperty("galat");
    expect(r.page).toEqual({ nama: "P" });
    expect(r.instagram).toEqual({ username: "amalsholeh" });
  });
});
