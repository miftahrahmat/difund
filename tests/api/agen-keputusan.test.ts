import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/lib/tugas/createRepo", () => ({
  createKerjaRepo: vi.fn(),
}));

import { GET, POST } from "../../src/app/api/agen/keputusan/route";
import { GET as GET_TUGAS } from "../../src/app/api/agen/tugas/route";
import { resetEnvCacheForTests } from "../../src/lib/env";
import { AksiRepo } from "../../src/lib/aksi/repo";
import { KontenRepo } from "../../src/lib/konten/repo";
import { LaporanRepo } from "../../src/lib/laporan/repo";
import { FakeSheetsGateway } from "../../src/lib/sheets/fakeGateway";
import { konfirmasiKeputusan } from "../../src/lib/tugas/alur";
import { createKerjaRepo } from "../../src/lib/tugas/createRepo";
import { KeputusanRepo, RiwayatRepo, TugasRepo } from "../../src/lib/tugas/repo";

const TOKEN = "t".repeat(40);
const auth = (t: string | null): Record<string, string> =>
  t ? { authorization: `Bearer ${t}` } : {};
const get = (qs = "", t: string | null = TOKEN) =>
  new Request(`http://x/api/agen/keputusan${qs}`, { headers: auth(t) });
const post = (body: unknown, t: string | null = TOKEN) =>
  new Request("http://x/api/agen/keputusan", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: auth(t),
  });

const baru = {
  programId: "A",
  rapatId: "m1",
  rapatJudul: "Rapat Senin",
  teks: "Tambah konten usia 35–54",
  kutipan: "kita perlu konten baru",
  rencana: [{ jenis: "copy", peran: "copywriter", judul: "Copy iklan" }],
};

const CFG = "cfg";
let gw: FakeSheetsGateway;
let repos: {
  keputusan: KeputusanRepo;
  tugas: TugasRepo;
  riwayat: RiwayatRepo;
  laporan: LaporanRepo;
  konten: KontenRepo;
  aksi: AksiRepo;
  config: { listPrograms: ReturnType<typeof vi.fn> };
};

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

beforeEach(() => {
  vi.clearAllMocks();
  setEnv(TOKEN);
  gw = new FakeSheetsGateway();
  repos = {
    keputusan: new KeputusanRepo(gw, CFG),
    tugas: new TugasRepo(gw, CFG),
    riwayat: new RiwayatRepo(gw, CFG),
    laporan: new LaporanRepo(gw, CFG),
    konten: new KontenRepo(gw, CFG),
    aksi: new AksiRepo(gw, CFG),
    config: { listPrograms: vi.fn().mockResolvedValue([{ id: "A" }]) },
  };
  vi.mocked(createKerjaRepo).mockResolvedValue(repos as never);
});
afterEach(() => {
  delete process.env.AGENT_TOKEN;
  resetEnvCacheForTests();
});

describe("auth", () => {
  const calls = (t: string | null) => [GET(get("", t)), POST(post(baru, t))];
  it("503 tanpa AGENT_TOKEN; repo tidak disentuh", async () => {
    setEnv(undefined);
    for (const res of await Promise.all(calls(TOKEN)))
      expect(res.status).toBe(503);
    expect(createKerjaRepo).not.toHaveBeenCalled();
  });
  it("401 token salah atau tanpa token; repo tidak disentuh", async () => {
    for (const t of [null, "salah", "x".repeat(TOKEN.length)]) {
      for (const res of await Promise.all(calls(t))) {
        expect(res.status).toBe(401);
        expect(await res.json()).toEqual({ error: "Tidak diizinkan" });
      }
    }
    expect(createKerjaRepo).not.toHaveBeenCalled();
  });
});

describe("POST /api/agen/keputusan", () => {
  it("201 dengan status usulan", async () => {
    const res = await POST(post(baru));
    expect(res.status).toBe(201);
    const { keputusan } = await res.json();
    expect(keputusan.status).toBe("usulan");
    expect(keputusan.oleh).toBe("agen");
  });
  it("status dan oleh palsu di body diabaikan: usulan, agen, tanpa tugas, riwayat strategi", async () => {
    const res = await POST(post({ ...baru, status: "dikonfirmasi", oleh: "pemilik" }));
    expect(res.status).toBe(201);
    const { keputusan } = await res.json();
    const tersimpan = await repos.keputusan.get(keputusan.id);
    expect(tersimpan).toMatchObject({ status: "usulan", oleh: "agen" });
    expect(await repos.tugas.list()).toEqual([]);
    const rw = await repos.riwayat.list();
    expect(rw).toHaveLength(1);
    expect(rw[0]).toMatchObject({ dari: "", ke: "usulan", pelaku: "strategi" });
  });
  it("400 tanpa rencana", async () => {
    const { rencana: _r, ...tanpa } = baru;
    void _r;
    const res = await POST(post(tanpa));
    expect(res.status).toBe(400);
    expect(await repos.keputusan.list()).toEqual([]);
  });
  it("400 bila kutipan memuat email", async () => {
    const res = await POST(post({ ...baru, kutipan: "kontak a@b.id" }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("email");
  });
  it("404 bila program tidak ada", async () => {
    const res = await POST(post({ ...baru, programId: "Z" }));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Program tidak ditemukan" });
  });
  it("404 bila laporan disebut tapi tidak ada", async () => {
    const res = await POST(post({ ...baru, laporanId: "lap_x" }));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Laporan tidak ditemukan" });
    expect(await repos.keputusan.list()).toEqual([]);
  });
  it("409 untuk keputusan duplikat", async () => {
    expect((await POST(post(baru))).status).toBe(201);
    const res = await POST(post(baru));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "Keputusan ini sudah ada" });
    expect(await repos.keputusan.list()).toHaveLength(1);
  });
  it("400 bila body bukan JSON", async () => {
    const res = await POST(post("bukan json"));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Body harus JSON" });
  });
});

describe("GET /api/agen/keputusan", () => {
  beforeEach(async () => {
    await POST(post(baru));
    await POST(post({ ...baru, rapatId: "m2", teks: "Hal lain" }));
  });
  it("?rapat=m1 hanya keputusan rapat m1", async () => {
    const res = await GET(get("?rapat=m1"));
    const { keputusan } = await res.json();
    expect(keputusan).toHaveLength(1);
    expect(keputusan[0].rapatId).toBe("m1");
  });
  it("?rapat= kosong dan ?status= kosong tidak menyaring", async () => {
    const res = await GET(get("?rapat=&status=&program="));
    expect((await res.json()).keputusan).toHaveLength(2);
  });
  it("?status=usulan menyaring; status tak dikenal → 400", async () => {
    expect(
      (await (await GET(get("?status=ditolak"))).json()).keputusan,
    ).toHaveLength(0);
    const res = await GET(get("?status=terbang"));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Status tidak dikenal" });
  });
});

describe("integrasi", () => {
  it("POST keputusan → konfirmasi lewat alur → GET tugas?status=antre melihat tugasnya", async () => {
    const dibuat = (await (await POST(post(baru))).json()).keputusan;
    await konfirmasiKeputusan(repos, dibuat.id);
    const res = await GET_TUGAS(
      new Request("http://x/api/agen/tugas?status=antre", {
        headers: auth(TOKEN),
      }),
    );
    const { tugas } = await res.json();
    expect(tugas).toHaveLength(1);
    expect(tugas[0].keputusanId).toBe(dibuat.id);
    expect(JSON.stringify(tugas).toLowerCase()).not.toContain("spreadsheet");
  });
});
