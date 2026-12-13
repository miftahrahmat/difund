import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET } from "../../src/app/api/agen/panduan/route";
import { resetEnvCacheForTests } from "../../src/lib/env";

const TOKEN = "t".repeat(40);
const req = (token?: string) =>
  new Request("http://x/api/agen/panduan", {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });

function setEnv(agent: string | undefined) {
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.id",
    AUTH_SECRET: "s",
    AUTH_GOOGLE_ID: "i",
    AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64),
    CONFIG_SPREADSHEET_ID: "cfg",
    META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://mb",
    METABASE_API_KEY: "k",
    CRON_SECRET: "c",
  });
  if (agent === undefined) delete process.env.AGENT_TOKEN;
  else process.env.AGENT_TOKEN = agent;
  resetEnvCacheForTests();
}

beforeEach(() => setEnv(TOKEN));
afterEach(() => {
  delete process.env.AGENT_TOKEN;
  resetEnvCacheForTests();
});

describe("GET /api/agen/panduan", () => {
  it("200 text/markdown berisi panduan", async () => {
    const res = await GET(req(TOKEN));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(await res.text()).toContain("# Panduan agen Difund");
  });
  it("503 tanpa AGENT_TOKEN", async () => {
    setEnv(undefined);
    expect((await GET(req(TOKEN))).status).toBe(503);
  });
  it("401 tanpa header, token salah, dan token panjang sama", async () => {
    for (const t of [undefined, "salah", "x".repeat(TOKEN.length)]) {
      expect((await GET(req(t))).status).toBe(401);
    }
  });
});

describe("panduan aksi Meta", () => {
  it("memuat endpoint, contoh JSON, dan perubahan langsung lewat Difund", async () => {
    const teks = await (await GET(req(TOKEN))).text();
    expect(teks).toContain("GET /api/agen/program/<id>/meta");
    expect(teks).toContain("POST /api/agen/tugas/<id>/aksi");
    expect(teks).toContain("Menyiapkan aksi Meta");
    expect(teks).not.toContain("Agen tidak pernah mengubah Meta");
    expect(teks).toContain("POST /api/agen/program/<id>/perubahan");
    expect(teks).toContain('"kontenTugasId"');
    expect(teks).toContain('"anggaranHarianBaru"');
    expect(teks).toContain('"level": "ad"');
    expect(teks).not.toContain("belum didukung pada tahap ini");
    expect(teks).not.toContain("belum dipakai pada tahap ini");
  });
});
