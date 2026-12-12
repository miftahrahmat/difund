import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/lib/tugas/createRepo", () => ({
  createKerjaRepo: vi.fn(),
}));

import { GET as GET_ID, PATCH } from "../../src/app/api/agen/tugas/[id]/route";
import { GET, POST } from "../../src/app/api/agen/tugas/route";
import { resetEnvCacheForTests } from "../../src/lib/env";
import { AksiRepo } from "../../src/lib/aksi/repo";
import { KontenRepo } from "../../src/lib/konten/repo";
import { LaporanRepo } from "../../src/lib/laporan/repo";
import { FakeSheetsGateway } from "../../src/lib/sheets/fakeGateway";
import { createKerjaRepo } from "../../src/lib/tugas/createRepo";
import { KeputusanRepo, RiwayatRepo, TugasRepo } from "../../src/lib/tugas/repo";
import type { TugasStatus } from "../../src/lib/tugas/types";

const TOKEN = "t".repeat(40);
const auth = (t: string | null): Record<string, string> =>
  t ? { authorization: `Bearer ${t}` } : {};
const get = (qs = "", t: string | null = TOKEN) =>
  new Request(`http://x/api/agen/tugas${qs}`, { headers: auth(t) });
const send = (
  method: string,
  body: unknown,
  t: string | null = TOKEN,
  path = "",
) =>
  new Request(`http://x/api/agen/tugas${path}`, {
    method,
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: auth(t),
  });
const params = (id: string) => ({ params: Promise.resolve({ id }) });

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

async function buatTugas(status: TugasStatus = "antre", indukId = "") {
  const [t] = await repos.tugas.createMany([
    {
      keputusanId: "kep_x",
      indukId,
      programId: "A",
      jenis: "umum",
      peran: "strategi",
      judul: "Induk",
      isi: "",
      status,
    },
  ]);
  return t;
}
const subBody = (indukId: string) => ({
  indukId,
  jenis: "copy",
  peran: "copywriter",
  judul: "Sub",
});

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
  const calls = (t: string | null) => [
    GET(get("", t)),
    POST(send("POST", subBody("x"), t)),
    GET_ID(get("/x", t), params("x")),
    PATCH(send("PATCH", { hasil: "h" }, t, "/x"), params("x")),
  ];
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

describe("POST /api/agen/tugas", () => {
  it("400 tanpa indukId", async () => {
    const { indukId: _i, ...tanpa } = subBody("x");
    void _i;
    const res = await POST(send("POST", tanpa));
    expect(res.status).toBe(400);
    expect(await repos.tugas.list()).toEqual([]);
  });
  it("404 bila induk tidak ada", async () => {
    const res = await POST(send("POST", subBody("tgs_nope")));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Tugas induk tidak ditemukan" });
  });
  it("201 sub-tugas untuk induk aktif", async () => {
    const i = await buatTugas();
    const res = await POST(send("POST", subBody(i.id)));
    expect(res.status).toBe(201);
    expect((await res.json()).tugas.indukId).toBe(i.id);
  });
  it("409 bila induk adalah sub-tugas", async () => {
    const i = await buatTugas();
    const s = await buatTugas("antre", i.id);
    const res = await POST(send("POST", subBody(s.id)));
    expect(res.status).toBe(409);
    expect(await repos.tugas.list()).toHaveLength(2);
  });
});

describe("batas kewenangan agen (POST sub-tugas)", () => {
  it("409 di bawah induk disetujui atau dibatalkan; jumlah baris tetap", async () => {
    const a = await buatTugas("disetujui");
    const b = await buatTugas("dibatalkan");
    for (const i of [a, b]) {
      const res = await POST(send("POST", subBody(i.id)));
      expect(res.status).toBe(409);
    }
    expect(await repos.tugas.list()).toHaveLength(2);
  });
  it("409 untuk sub-tugas ke-11; jumlah baris tetap", async () => {
    const i = await buatTugas();
    for (let n = 0; n < 10; n++) expect((await POST(send("POST", subBody(i.id)))).status).toBe(201);
    const res = await POST(send("POST", subBody(i.id)));
    expect(res.status).toBe(409);
    expect(await repos.tugas.list()).toHaveLength(11);
  });
  it("status, keputusanId, dan programId palsu di body diabaikan", async () => {
    const i = await buatTugas();
    const res = await POST(
      send("POST", { ...subBody(i.id), status: "disetujui", keputusanId: "kep_palsu", programId: "Z" }),
    );
    expect(res.status).toBe(201);
    const { tugas } = await res.json();
    const tersimpan = await repos.tugas.get(tugas.id);
    expect(tersimpan).toMatchObject({ status: "antre", keputusanId: "kep_x", programId: "A", indukId: i.id });
  });
});

describe("PATCH /api/agen/tugas/[id]", () => {
  it("409 untuk status dikerjakan dan hasil pada tugas disetujui; baris tidak berubah", async () => {
    const t = await buatTugas("disetujui");
    const sebelum = gw.snapshot(CFG, "Tugas");
    for (const body of [{ status: "dikerjakan" }, { hasil: "x" }]) {
      const res = await PATCH(send("PATCH", body, TOKEN, `/${t.id}`), params(t.id));
      expect(res.status).toBe(409);
    }
    expect(gw.snapshot(CFG, "Tugas")).toEqual(sebelum);
    expect(await repos.riwayat.list()).toEqual([]);
  });
  it("400 untuk status disetujui (ditolak skema); baris tidak berubah", async () => {
    const t = await buatTugas("menunggu persetujuan");
    for (const status of ["disetujui", "revisi", "dibatalkan"]) {
      const res = await PATCH(send("PATCH", { status }, TOKEN, `/${t.id}`), params(t.id));
      expect(res.status).toBe(400);
    }
    expect((await repos.tugas.get(t.id))?.status).toBe("menunggu persetujuan");
  });
  it("409 ke tugas menunggu persetujuan", async () => {
    const t = await buatTugas("menunggu persetujuan");
    const res = await PATCH(
      send("PATCH", { status: "dikerjakan" }, TOKEN, `/${t.id}`),
      params(t.id),
    );
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: "Perubahan status tidak diizinkan",
    });
    const tersimpan = await repos.tugas.get(t.id);
    expect(tersimpan?.status).toBe("menunggu persetujuan");
    expect(tersimpan?.hasil).toBe("");
  });
  it("oleh:'pemilik' di body tetap diperlakukan sebagai agen", async () => {
    const t = await buatTugas("menunggu persetujuan");
    const res = await PATCH(
      send("PATCH", { status: "dikerjakan", oleh: "pemilik" }, TOKEN, `/${t.id}`),
      params(t.id),
    );
    expect(res.status).toBe(409);
    const ok = await buatTugas("antre");
    const res2 = await PATCH(
      send("PATCH", { status: "dikerjakan", oleh: "pemilik" }, TOKEN, `/${ok.id}`),
      params(ok.id),
    );
    expect(res2.status).toBe(200);
    expect((await repos.riwayat.list()).at(-1)?.pelaku).toBe("strategi");
  });
  it("hasil saat dikerjakan → 200 tanpa riwayat baru", async () => {
    const t = await buatTugas("dikerjakan");
    const res = await PATCH(
      send("PATCH", { hasil: "Hasil kerja" }, TOKEN, `/${t.id}`),
      params(t.id),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).tugas.hasil).toBe("Hasil kerja");
    expect(await repos.riwayat.list()).toEqual([]);
  });
  it("409 hasil pada tugas dibatalkan", async () => {
    const t = await buatTugas("dibatalkan");
    const res = await PATCH(
      send("PATCH", { hasil: "x" }, TOKEN, `/${t.id}`),
      params(t.id),
    );
    expect(res.status).toBe(409);
    expect((await repos.tugas.get(t.id))?.hasil).toBe("");
  });
  it("404 bila id tidak ada", async () => {
    const res = await PATCH(
      send("PATCH", { hasil: "x" }, TOKEN, "/nope"),
      params("nope"),
    );
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Tugas tidak ditemukan" });
  });
});

describe("GET /api/agen/tugas", () => {
  it("?status=antre,revisi hanya dua status itu; ?status=terbang → 400", async () => {
    await buatTugas("antre");
    await buatTugas("revisi");
    await buatTugas("dikerjakan");
    const res = await GET(get("?status=antre,revisi"));
    const { tugas } = await res.json();
    expect(tugas.map((t: { status: string }) => t.status).sort()).toEqual([
      "antre",
      "revisi",
    ]);
    const bad = await GET(get("?status=antre,terbang"));
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: "Status tidak dikenal" });
  });
  it("?status= dan ?program= kosong tidak menyaring", async () => {
    await buatTugas("antre");
    await buatTugas("dibatalkan");
    const res = await GET(get("?status=&program="));
    expect((await res.json()).tugas).toHaveLength(2);
  });
});

describe("GET /api/agen/tugas/[id]", () => {
  it("404 bila tidak ada", async () => {
    const res = await GET_ID(get("/nope"), params("nope"));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Tugas tidak ditemukan" });
  });
  it("mengembalikan tugas, subTugas, keputusan (null bila tak ada), riwayat", async () => {
    const i = await buatTugas();
    const s = await buatTugas("antre", i.id);
    await repos.riwayat.append([
      {
        waktu: "2026-12-08T00:00:00.000Z",
        objek: "tugas",
        objekId: i.id,
        dari: "",
        ke: "antre",
        pelaku: "pemilik",
        catatan: "",
      },
    ]);
    const res = await GET_ID(get(`/${i.id}`), params(i.id));
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j.tugas.id).toBe(i.id);
    expect(j.subTugas.map((x: { id: string }) => x.id)).toEqual([s.id]);
    expect(j.keputusan).toBeNull();
    expect(j.riwayat).toHaveLength(1);
  });
});
