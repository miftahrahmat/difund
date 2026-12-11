import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/lib/laporan/createRepo", () => ({
  createLaporanRepo: vi.fn(),
}));

import { PATCH } from "../../src/app/api/agen/laporan/[id]/route";
import { GET, POST } from "../../src/app/api/agen/laporan/route";
import { resetEnvCacheForTests } from "../../src/lib/env";
import { createLaporanRepo } from "../../src/lib/laporan/createRepo";
import { LaporanRepo, LaporanTidakBoleh } from "../../src/lib/laporan/repo";
import { FakeSheetsGateway } from "../../src/lib/sheets/fakeGateway";

const TOKEN = "t".repeat(40);
const auth = (t: string | null): Record<string, string> =>
  t ? { authorization: `Bearer ${t}` } : {};
const get = (qs = "", t: string | null = TOKEN) =>
  new Request(`http://x/api/agen/laporan${qs}`, { headers: auth(t) });
const send = (
  method: string,
  body: string,
  t: string | null = TOKEN,
  path = "",
) =>
  new Request(`http://x/api/agen/laporan${path}`, {
    method,
    body,
    headers: auth(t),
  });
const params = (id: string) => ({ params: Promise.resolve({ id }) });

const isi = {
  ringkasan: "Ringkasan singkat.",
  temuan: [
    {
      judul: "Temuan",
      isi: "Biaya naik.",
      angka: [{ label: "CPR", nilai: "12.000" }],
    },
  ],
  usulan: [{ judul: "Pindah anggaran", alasan: "Hasil lebih baik." }],
};
const baru = {
  programId: "A",
  dari: "2026-12-01",
  sampai: "2026-12-07",
  judul: "Mingguan",
  isi,
};

const list = vi.fn();
const create = vi.fn();
const update = vi.fn();
const listPrograms = vi.fn();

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
  listPrograms.mockResolvedValue([{ id: "A" }]);
  create.mockImplementation(async (i) => ({ id: "lap_1", ...i }));
  list.mockResolvedValue([]);
  vi.mocked(createLaporanRepo).mockResolvedValue({
    laporan: { list, create, update },
    config: { listPrograms },
  } as never);
});
afterEach(() => {
  delete process.env.AGENT_TOKEN;
  resetEnvCacheForTests();
});

describe("auth", () => {
  const calls = (t: string | null) => [
    GET(get("", t)),
    POST(send("POST", JSON.stringify(baru), t)),
    PATCH(send("PATCH", "{}", t, "/x"), params("x")),
  ];
  it("503 tanpa AGENT_TOKEN; repo tidak disentuh", async () => {
    setEnv(undefined);
    for (const res of await Promise.all(calls(TOKEN)))
      expect(res.status).toBe(503);
    expect(createLaporanRepo).not.toHaveBeenCalled();
  });
  it("401 token salah (panjang sama) atau tanpa token; repo tidak disentuh", async () => {
    for (const t of [null, "salah", "x".repeat(TOKEN.length)]) {
      for (const res of await Promise.all(calls(t))) {
        expect(res.status).toBe(401);
        expect(await res.json()).toEqual({ error: "Tidak diizinkan" });
      }
    }
    expect(createLaporanRepo).not.toHaveBeenCalled();
  });
});

describe("POST /api/agen/laporan", () => {
  it("201 dan memanggil create dengan status default 'siap dibahas'", async () => {
    const res = await POST(send("POST", JSON.stringify(baru)));
    expect(res.status).toBe(201);
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ status: "siap dibahas" }),
    );
    expect((await res.json()).laporan.id).toBe("lap_1");
  });
  it("400 untuk status 'sudah dibahas'", async () => {
    const res = await POST(
      send("POST", JSON.stringify({ ...baru, status: "sudah dibahas" })),
    );
    expect(res.status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });
  it("404 bila program tidak ada", async () => {
    const res = await POST(
      send("POST", JSON.stringify({ ...baru, programId: "Z" })),
    );
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Program tidak ditemukan" });
    expect(create).not.toHaveBeenCalled();
  });
  it("400 bila memuat nomor HP; create tidak dipanggil", async () => {
    const res = await POST(
      send(
        "POST",
        JSON.stringify({
          ...baru,
          isi: { ...isi, ringkasan: "Hubungi 081234567890" },
        }),
      ),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("telepon");
    expect(create).not.toHaveBeenCalled();
  });
  it("400 bila body bukan JSON", async () => {
    const res = await POST(send("POST", "bukan json"));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Body harus JSON" });
  });
  it("413 bila teks body > 100 KB", async () => {
    const res = await POST(
      send("POST", JSON.stringify({ x: "a".repeat(100_001) })),
    );
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: "Body terlalu besar" });
    expect(create).not.toHaveBeenCalled();
  });
  it("413 dari content-length tanpa membaca body", async () => {
    const r = new Request("http://x/api/agen/laporan", {
      method: "POST",
      body: "{}",
      headers: { ...auth(TOKEN), "content-length": "100001" },
    });
    const text = vi.spyOn(r, "text");
    const res = await POST(r);
    expect(res.status).toBe(413);
    expect(text).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/agen/laporan/[id]", () => {
  it("200 dan selalu memanggil update dengan oleh='agen'", async () => {
    update.mockResolvedValue({ id: "lap_1" });
    const res = await PATCH(
      send("PATCH", JSON.stringify({ judul: "Baru" }), TOKEN, "/lap_1"),
      params("lap_1"),
    );
    expect(res.status).toBe(200);
    expect(update).toHaveBeenCalledWith("lap_1", { judul: "Baru" }, "agen");
  });
  it("409 dengan pesan LaporanTidakBoleh", async () => {
    update.mockRejectedValue(
      new LaporanTidakBoleh("Laporan sudah dibahas, tidak bisa diubah agen"),
    );
    const res = await PATCH(
      send("PATCH", JSON.stringify({ judul: "Baru" }), TOKEN, "/l"),
      params("l"),
    );
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: "Laporan sudah dibahas, tidak bisa diubah agen",
    });
  });
  it("404 bila id tidak ada", async () => {
    update.mockResolvedValue(null);
    const res = await PATCH(
      send("PATCH", JSON.stringify({ judul: "Baru" }), TOKEN, "/l"),
      params("l"),
    );
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Laporan tidak ditemukan" });
  });
  it("field oleh di body diabaikan: update menerima patch tanpa oleh", async () => {
    update.mockResolvedValue({ id: "lap_1" });
    const res = await PATCH(
      send(
        "PATCH",
        JSON.stringify({ judul: "Baru", oleh: "pemilik" }),
        TOKEN,
        "/lap_1",
      ),
      params("lap_1"),
    );
    expect(res.status).toBe(200);
    expect(update).toHaveBeenCalledWith("lap_1", { judul: "Baru" }, "agen");
  });
  it("400 body kosong objek, dan bukan JSON", async () => {
    expect(
      (await PATCH(send("PATCH", "{}", TOKEN, "/l"), params("l"))).status,
    ).toBe(400);
    const res = await PATCH(send("PATCH", "xx", TOKEN, "/l"), params("l"));
    expect(await res.json()).toEqual({ error: "Body harus JSON" });
    expect(update).not.toHaveBeenCalled();
  });
  it("500 tersaring untuk error lain", async () => {
    update.mockRejectedValue(new Error("meledak"));
    const res = await PATCH(
      send("PATCH", JSON.stringify({ judul: "B" }), TOKEN, "/l"),
      params("l"),
    );
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Terjadi kesalahan: meledak" });
  });
});

describe("GET /api/agen/laporan", () => {
  it("meneruskan filter", async () => {
    const res = await GET(
      get("?program=A&status=draf&dari=2026-12-01&sampai=2026-12-07"),
    );
    expect(res.status).toBe(200);
    expect(list).toHaveBeenCalledWith({
      programId: "A",
      status: "draf",
      dari: "2026-12-01",
      sampai: "2026-12-07",
    });
    expect(await res.json()).toEqual({ laporan: [] });
  });
  it("?program= kosong tidak menyaring program", async () => {
    await GET(get("?program="));
    expect(list).toHaveBeenCalledWith({
      programId: undefined,
      status: undefined,
      dari: undefined,
      sampai: undefined,
    });
  });
  it("400 untuk status tak dikenal dan tanggal tak sah", async () => {
    const s = await GET(get("?status=lain"));
    expect(s.status).toBe(400);
    expect(await s.json()).toEqual({ error: "Status tidak dikenal" });
    for (const qs of ["?dari=2026-02-30", "?sampai=1-12-2026"]) {
      const r = await GET(get(qs));
      expect(r.status).toBe(400);
      expect(await r.json()).toEqual({ error: "Tanggal tidak valid" });
    }
    expect(list).not.toHaveBeenCalled();
  });
});

describe("integrasi dengan LaporanRepo asli", () => {
  it("POST lalu GET mengembalikan laporan yang sama, tanpa 'spreadsheet'", async () => {
    const gw = new FakeSheetsGateway();
    vi.mocked(createLaporanRepo).mockResolvedValue({
      laporan: new LaporanRepo(gw, "cfg"),
      config: { listPrograms },
    } as never);
    const post = await POST(send("POST", JSON.stringify(baru)));
    expect(post.status).toBe(201);
    const dibuat = (await post.json()).laporan;
    const res = await GET(get("?program=A"));
    const teks = await res.text();
    expect(JSON.parse(teks).laporan).toEqual([dibuat]);
    expect(teks.toLowerCase()).not.toContain("spreadsheet");
    expect(JSON.stringify(dibuat).toLowerCase()).not.toContain("spreadsheet");
  });
});
