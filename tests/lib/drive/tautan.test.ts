import { beforeEach, describe, expect, it } from "vitest";
import { resetEnvCacheForTests } from "../../../src/lib/env";
import {
  buatTautanBerkas, buatTautanFotoWeb, buatTautanVideo, periksaTanda, periksaTandaFotoWeb, periksaTandaVideo,
} from "../../../src/lib/drive/tautan";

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
      /^https:\/\/indit\.amalsholeh\.com\/api\/berkas\/abc\?exp=1000004400&sig=[0-9a-f]{64}$/,
    );
  });
  it("exp stabil dalam satu jam dan berlaku 1 sampai 2 jam", () => {
    const awalJam = 1_000_000_000_000 - ((1_000_000_000_000 / 1000) % 3600) * 1000;
    const a = urai(buatTautanBerkas("abc", awalJam));
    const b = urai(buatTautanBerkas("abc", awalJam + 3_599_000));
    expect(a).toEqual(b);
    expect(Number(a.exp) - awalJam / 1000).toBe(7200);
    expect(Number(b.exp) - (awalJam + 3_599_000) / 1000).toBe(3601);
    expect(periksaTanda("abc", b.exp, b.sig, awalJam + 3_599_000 + 3_600_000)).toBe(true);
    expect(urai(buatTautanBerkas("abc", awalJam + 3_600_000)).exp).not.toBe(a.exp);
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
    expect(periksaTanda("abc", exp, sig, NOW + 7_201_000)).toBe(false);
    expect(periksaTanda("abc", "abc", sig, NOW)).toBe(false);
    expect(periksaTanda("abc", exp, sig.slice(0, 10), NOW)).toBe(false);
    expect(periksaTanda("abc", exp, "", NOW)).toBe(false);
  });
});

describe("tautan foto web bertanda", () => {
  const src = "https://amalsholeh-s3.imgix.net/content/Abc.jpg";
  it("berlaku untuk alamat yang sama, tidak untuk alamat lain atau sebagai tanda berkas Drive", () => {
    const u = new URL(buatTautanFotoWeb(src, NOW));
    expect(u.pathname).toBe("/api/berkas/web");
    expect(u.searchParams.get("u")).toBe(src);
    const exp = u.searchParams.get("exp")!;
    const sig = u.searchParams.get("sig")!;
    expect(periksaTandaFotoWeb(src, exp, sig, NOW)).toBe(true);
    expect(periksaTandaFotoWeb(src.replace("Abc", "Abd"), exp, sig, NOW)).toBe(false);
    expect(periksaTanda(src, exp, sig, NOW)).toBe(false);
  });
});

describe("tautan video bertanda", () => {
  it("bentuk tautan dan tanda sah", () => {
    const t = buatTautanVideo("abc", NOW);
    expect(t).toMatch(/^https:\/\/indit\.amalsholeh\.com\/api\/berkas\/video\/abc\?exp=1000004400&sig=[0-9a-f]{64}$/);
    const { exp, sig } = urai(t);
    expect(periksaTandaVideo("abc", exp, sig, NOW)).toBe(true);
    expect(periksaTandaVideo("lain", exp, sig, NOW)).toBe(false);
  });
  it("tanda video tidak sah untuk rute gambar dan sebaliknya", () => {
    const v = urai(buatTautanVideo("abc", NOW));
    const g = urai(buatTautanBerkas("abc", NOW));
    expect(periksaTanda("abc", v.exp, v.sig, NOW)).toBe(false);
    expect(periksaTandaVideo("abc", g.exp, g.sig, NOW)).toBe(false);
  });
});
