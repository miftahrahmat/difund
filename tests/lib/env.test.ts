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

  it("AGENT_TOKEN opsional; kosong dianggap tidak diisi; < 32 karakter ditolak", () => {
    expect(parseEnv(valid).AGENT_TOKEN).toBeUndefined();
    expect(parseEnv({ ...valid, AGENT_TOKEN: "" }).AGENT_TOKEN).toBeUndefined();
    expect(parseEnv({ ...valid, AGENT_TOKEN: "a".repeat(32) }).AGENT_TOKEN).toBe("a".repeat(32));
    expect(() => parseEnv({ ...valid, AGENT_TOKEN: "pendek" })).toThrow(/AGENT_TOKEN/);
  });

  it("ANALISIS_TRIGGER_ID dan ANALISIS_TRIGGER_TOKEN opsional; kosong dianggap tidak diisi", () => {
    const kosong = parseEnv({ ...valid, ANALISIS_TRIGGER_ID: "", ANALISIS_TRIGGER_TOKEN: "" });
    expect(kosong.ANALISIS_TRIGGER_ID).toBeUndefined();
    expect(kosong.ANALISIS_TRIGGER_TOKEN).toBeUndefined();
    const tanpa = parseEnv(valid);
    expect(tanpa.ANALISIS_TRIGGER_ID).toBeUndefined();
    expect(tanpa.ANALISIS_TRIGGER_TOKEN).toBeUndefined();
    const isi = parseEnv({
      ...valid,
      ANALISIS_TRIGGER_ID: "trig_abc123",
      ANALISIS_TRIGGER_TOKEN: "kunci-rahasia",
    });
    expect(isi.ANALISIS_TRIGGER_ID).toBe("trig_abc123");
    expect(isi.ANALISIS_TRIGGER_TOKEN).toBe("kunci-rahasia");
  });

  it("isi ANALISIS_TRIGGER_* yang aneh tidak membuat parseEnv gagal", () => {
    expect(() =>
      parseEnv({ ...valid, ANALISIS_TRIGGER_ID: "bukan trig", ANALISIS_TRIGGER_TOKEN: "x y" }),
    ).not.toThrow();
  });

  it("KERJA_TRIGGER_ID dan KERJA_TRIGGER_TOKEN opsional; kosong dianggap tidak diisi; isi aneh diterima", () => {
    const kosong = parseEnv({ ...valid, KERJA_TRIGGER_ID: "", KERJA_TRIGGER_TOKEN: "" });
    expect(kosong.KERJA_TRIGGER_ID).toBeUndefined();
    expect(kosong.KERJA_TRIGGER_TOKEN).toBeUndefined();
    expect(parseEnv(valid).KERJA_TRIGGER_ID).toBeUndefined();
    const isi = parseEnv({ ...valid, KERJA_TRIGGER_ID: "trig_abc123", KERJA_TRIGGER_TOKEN: "kunci" });
    expect(isi.KERJA_TRIGGER_ID).toBe("trig_abc123");
    expect(isi.KERJA_TRIGGER_TOKEN).toBe("kunci");
    expect(() =>
      parseEnv({ ...valid, KERJA_TRIGGER_ID: "bukan trig", KERJA_TRIGGER_TOKEN: "x y" }),
    ).not.toThrow();
  });
});
