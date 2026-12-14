import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/lib/tugas/createRepo", () => ({ createKerjaRepo: vi.fn() }));
vi.mock("../../src/lib/drive/gateway", () => ({ createGoogleDriveGateway: vi.fn() }));
vi.mock("../../src/lib/konten/video", async (orig) => ({
  ...(await orig<typeof import("../../src/lib/konten/video")>()),
  simpanVideo: vi.fn(),
}));

import { POST } from "../../src/app/api/agen/tugas/[id]/video/route";
import { createGoogleDriveGateway } from "../../src/lib/drive/gateway";
import { resetEnvCacheForTests } from "../../src/lib/env";
import { KontenDitolak } from "../../src/lib/konten/unduh";
import { simpanVideo } from "../../src/lib/konten/video";
import { AlurTidakBoleh } from "../../src/lib/tugas/alur";
import { createKerjaRepo } from "../../src/lib/tugas/createRepo";

const TOKEN = "t".repeat(40);
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const data = {
  teks: { utama: "U", judul: "J", cta: "C" },
  fotoDipakai: [],
  musik: "mixkit-614",
  suara: "Aoede",
  durasi: 30,
  storyboardId: "sb1",
};

function formulir(hilang?: string, dataStr: string = JSON.stringify(data)): FormData {
  const f = new FormData();
  const bagian: Record<string, Blob> = {
    video: new Blob([Buffer.from("vid")], { type: "video/mp4" }),
    sampul: new Blob([Buffer.from("smp")], { type: "image/jpeg" }),
    narasi: new Blob([Buffer.from("nar")], { type: "audio/wav" }),
    kataAsli: new Blob([Buffer.from("[]")], { type: "application/json" }),
  };
  for (const [k, v] of Object.entries(bagian)) if (k !== hilang) f.append(k, v, `${k}.bin`);
  f.append("data", dataStr);
  return f;
}
async function reqMultipart(f: FormData, t: string | null = TOKEN): Promise<Request> {
  const tmp = new Request("http://x/api/agen/tugas/t1/video", { method: "POST", body: f });
  const buf = Buffer.from(await tmp.arrayBuffer());
  return new Request("http://x/api/agen/tugas/t1/video", {
    method: "POST",
    body: buf,
    headers: { "content-type": tmp.headers.get("content-type")!, ...(t ? { authorization: `Bearer ${t}` } : {}) },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(process.env, {
    OWNER_EMAIL: "o@x.id", AUTH_SECRET: "s", AUTH_GOOGLE_ID: "i", AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64), CONFIG_SPREADSHEET_ID: "cfg", META_ACCESS_TOKEN: "m",
    METABASE_URL: "http://mb", METABASE_API_KEY: "k", CRON_SECRET: "c", AGENT_TOKEN: TOKEN,
    DIFUND_URL: "http://difund.test",
  });
  resetEnvCacheForTests();
  vi.mocked(createKerjaRepo).mockResolvedValue({} as never);
  vi.mocked(createGoogleDriveGateway).mockResolvedValue({} as never);
});
afterEach(() => {
  delete process.env.AGENT_TOKEN;
  resetEnvCacheForTests();
});

describe("POST /api/agen/tugas/[id]/video", () => {
  it("tanpa token 401", async () => {
    expect((await POST(await reqMultipart(formulir(), null), params("t1"))).status).toBe(401);
  });
  it("multipart sah 201 dan simpanVideo menerima Buffer yang sama", async () => {
    vi.mocked(simpanVideo).mockResolvedValue({ versi: 1, konten: [] } as never);
    const res = await POST(await reqMultipart(formulir()), params("t1"));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ versi: 1, konten: [] });
    const [, id, input] = vi.mocked(simpanVideo).mock.calls[0];
    expect(id).toBe("t1");
    expect(input.video.toString()).toBe("vid");
    expect(input.sampul.toString()).toBe("smp");
    expect(input.narasi.toString()).toBe("nar");
    expect(input.kataAsli.toString()).toBe("[]");
    expect(input.data.durasi).toBe(30);
  });
  it("content-length melewati batas 413 tanpa simpanVideo", async () => {
    const req = new Request("http://x/api/agen/tugas/t1/video", {
      method: "POST",
      body: "x",
      headers: { authorization: `Bearer ${TOKEN}`, "content-length": "60000000", "content-type": "multipart/form-data; boundary=a" },
    });
    expect((await POST(req, params("t1"))).status).toBe(413);
    expect(simpanVideo).not.toHaveBeenCalled();
  });
  it("stream lebih dari 54 MB tanpa content-length 413 dan stream dibatalkan", async () => {
    let ditarik = 0;
    let dibatalkan = false;
    const potongan = new Uint8Array(1024 * 1024);
    const body = new ReadableStream<Uint8Array>({
      pull(c) {
        if (ditarik >= 200) return c.close();
        ditarik++;
        c.enqueue(potongan);
      },
      cancel() { dibatalkan = true; },
    });
    const req = new Request("http://x/api/agen/tugas/t1/video", {
      method: "POST",
      body,
      // @ts-expect-error duplex wajib untuk body stream
      duplex: "half",
      headers: { authorization: `Bearer ${TOKEN}`, "content-type": "multipart/form-data; boundary=a" },
    });
    expect((await POST(req, params("t1"))).status).toBe(413);
    expect(dibatalkan).toBe(true);
    expect(ditarik).toBeLessThan(200);
    expect(simpanVideo).not.toHaveBeenCalled();
  });
  it("tanpa bagian narasi 400", async () => {
    const res = await POST(await reqMultipart(formulir("narasi")), params("t1"));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Bagian narasi wajib ada" });
  });
  it("bagian berupa teks bukan berkas 400", async () => {
    const f = formulir("video");
    f.append("video", "bukan berkas");
    const res = await POST(await reqMultipart(f), params("t1"));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Bagian video wajib berupa berkas" });
  });
  it("data bukan JSON 400", async () => {
    expect((await POST(await reqMultipart(formulir(undefined, "{bukan")), params("t1"))).status).toBe(400);
    expect(simpanVideo).not.toHaveBeenCalled();
  });
  it("tugas tidak ada 404", async () => {
    vi.mocked(simpanVideo).mockResolvedValue(null);
    expect((await POST(await reqMultipart(formulir()), params("t1"))).status).toBe(404);
  });
  it("KontenDitolak 400", async () => {
    vi.mocked(simpanVideo).mockRejectedValue(new KontenDitolak("Video bukan MP4"));
    const res = await POST(await reqMultipart(formulir()), params("t1"));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Video bukan MP4" });
  });
  it("AlurTidakBoleh 409", async () => {
    vi.mocked(simpanVideo).mockRejectedValue(new AlurTidakBoleh("x"));
    expect((await POST(await reqMultipart(formulir()), params("t1"))).status).toBe(409);
  });
});
