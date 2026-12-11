import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { loadRefreshToken, saveRefreshToken } from "../../../src/lib/google/tokenStore";
import { resetEnvCacheForTests } from "../../../src/lib/env";

let file: string;

beforeEach(() => {
  const dir = mkdtempSync(join(tmpdir(), "difund-"));
  file = join(dir, "sub", "google-token.enc");
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.org",
    AUTH_SECRET: "s",
    AUTH_GOOGLE_ID: "i",
    AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "c".repeat(64),
    TOKEN_STORE_PATH: file,
    CONFIG_SPREADSHEET_ID: "x",
    META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://m",
    METABASE_API_KEY: "k",
    CRON_SECRET: "c",
  });
  resetEnvCacheForTests();
});

describe("tokenStore", () => {
  it("menyimpan dan membaca kembali", async () => {
    await saveRefreshToken("rt-1");
    expect(await loadRefreshToken()).toBe("rt-1");
  });
  it("tidak menyimpan teks biasa dan memakai mode 0600", async () => {
    await saveRefreshToken("rt-1");
    expect(readFileSync(file, "utf8")).not.toContain("rt-1");
    expect(statSync(file).mode & 0o777).toBe(0o600);
  });
  it("file belum ada -> null", async () => {
    expect(await loadRefreshToken()).toBeNull();
  });
});
