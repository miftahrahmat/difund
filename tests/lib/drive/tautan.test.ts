import { beforeEach, describe, expect, it } from "vitest";
import { resetEnvCacheForTests } from "../../../src/lib/env";
import { buatTautanBerkas, periksaTanda } from "../../../src/lib/drive/tautan";

const NOW = 1_000_000_000_000;
beforeEach(() => {
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.id", AUTH_SECRET: "s", AUTH_GOOGLE_ID: "i", AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64), CONFIG_SPREADSHEET_ID: "cfg", META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://mb", METABASE_API_KEY: "k", CRON_SECRET: "c",
  });
  delete process.env.DIFUND_URL;
  resetEnvCacheForTests();
});

function urai(t: string) {
  const u = new URL(t);
  return { exp: u.searchParams.get("exp")!, sig: u.searchParams.get("sig")! };
}

describe("tautan berkas bertanda", () => {
  it("bentuk tautan", () => {
    expect(buatTautanBerkas("abc", NOW)).toMatch(
      /^https:\/\/indit\.amalsholeh\.com\/api\/berkas\/abc\?exp=1000003600&sig=[0-9a-f]{64}$/,
    );
  });
  it("DIFUND_URL kustom tanpa garis miring akhir", () => {
    process.env.DIFUND_URL = "http://localhost:3000/";
    resetEnvCacheForTests();
    expect(buatTautanBerkas("abc", NOW)).toMatch(/^http:\/\/localhost:3000\/api\/berkas\/abc\?/);
  });
  it("tanda yang dibuat sah", () => {
    const { exp, sig } = urai(buatTautanBerkas("abc", NOW));
    expect(periksaTanda("abc", exp, sig, NOW)).toBe(true);
  });
  it("menolak tanda yang rusak", () => {
    const { exp, sig } = urai(buatTautanBerkas("abc", NOW));
    const rusak = sig.slice(0, -1) + (sig.endsWith("0") ? "1" : "0");
    expect(periksaTanda("abc", exp, rusak, NOW)).toBe(false);
    expect(periksaTanda("lain", exp, sig, NOW)).toBe(false);
    expect(periksaTanda("abc", exp, sig, NOW + 3_601_000)).toBe(false);
    expect(periksaTanda("abc", "abc", sig, NOW)).toBe(false);
    expect(periksaTanda("abc", exp, sig.slice(0, 10), NOW)).toBe(false);
    expect(periksaTanda("abc", exp, "", NOW)).toBe(false);
  });
});
