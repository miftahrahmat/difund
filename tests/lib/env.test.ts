import { describe, expect, it } from "vitest";
import { parseEnv } from "../../src/lib/env";

const valid = {
  OWNER_EMAIL: "pemilik@example.org",
  AUTH_SECRET: "rahasia",
  AUTH_GOOGLE_ID: "id",
  AUTH_GOOGLE_SECRET: "secret",
  TOKEN_ENC_KEY: "a".repeat(64),
  CONFIG_SPREADSHEET_ID: "sheet",
  META_ACCESS_TOKEN: "token",
  METABASE_URL: "https://metabase.example.org",
  METABASE_API_KEY: "key",
  CRON_SECRET: "cron",
};

describe("parseEnv", () => {
  it("menyebut variabel yang hilang", () => {
    expect(() => parseEnv({})).toThrow(/OWNER_EMAIL/);
  });

  it("menolak TOKEN_ENC_KEY yang bukan 64 hex", () => {
    expect(() => parseEnv({ ...valid, TOKEN_ENC_KEY: "abc" })).toThrow(/TOKEN_ENC_KEY/);
  });

  it("memakai nilai bawaan", () => {
    const env = parseEnv(valid);
    expect(env.TOKEN_STORE_PATH).toBe("/data/google-token.enc");
    expect(env.META_API_VERSION).toBe("v23.0");
  });
});
