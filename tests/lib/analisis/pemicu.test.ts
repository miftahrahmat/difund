import { describe, expect, it, vi } from "vitest";
import {
  picuAnalisis,
  picuRutin,
  pemicuKerjaSiap,
  pemicuSiap,
  type PermintaanAnalisis,
} from "../../../src/lib/analisis/pemicu";

const permintaan: PermintaanAnalisis = {
  program: "Sumur Wakaf",
  periode: "7 hari",
  dari: "2026-12-08",
  sampai: "2026-12-14",
};

const TOKEN = "rahasia-123";

function jawab(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
    headers,
  });
}

function palsu(res: Response) {
  return vi.fn<typeof fetch>(async () => res);
}

describe("pemicuSiap", () => {
  it("siap hanya bila id dan token keduanya terisi", () => {
    expect(pemicuSiap({ ANALISIS_TRIGGER_ID: "trig_a", ANALISIS_TRIGGER_TOKEN: "t" })).toBe(true);
    expect(pemicuSiap({ ANALISIS_TRIGGER_ID: "trig_a" })).toBe(false);
    expect(pemicuSiap({ ANALISIS_TRIGGER_TOKEN: "t" })).toBe(false);
    expect(pemicuSiap({})).toBe(false);
  });
});

describe("picuAnalisis", () => {
  it("mengirim permintaan persis sesuai kontrak", async () => {
    const f = palsu(jawab(200, { type: "routine_fire", claude_code_session_url: "https://claude.ai/code/session_01x" }));
    const hasil = await picuAnalisis(permintaan, { id: "trig_abc123", token: TOKEN, fetchImpl: f });
    expect(hasil).toEqual({ ok: true, sesiUrl: "https://claude.ai/code/session_01x" });
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe("https://api.anthropic.com/v1/claude_code/routines/trig_abc123/fire");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({
      Authorization: `Bearer ${TOKEN}`,
      "anthropic-version": "2023-06-01",
      "anthropic-beta": "experimental-cc-routine-2026-04-01",
      "content-type": "application/json",
    });
    const body = JSON.parse(init?.body as string) as { text: string };
    expect(Object.keys(body)).toEqual(["text"]);
    expect(JSON.parse(body.text)).toEqual(permintaan);
    expect(init?.signal).toBeDefined();
  });

  it("alamat sesi yang bukan milik claude.ai diabaikan", async () => {
    for (const url of ["https://evil.example/code/session_1", "http://claude.ai/code/session_1", "https://claude.ai.evil.com/code/x", 123, null]) {
      const f = palsu(jawab(200, { type: "routine_fire", claude_code_session_url: url }));
      const hasil = await picuAnalisis(permintaan, { id: "trig_abc123", token: TOKEN, fetchImpl: f });
      expect(hasil).toEqual({ ok: true, sesiUrl: null });
    }
  });

  it("jawaban 200 yang bukan JSON tetap berhasil tanpa alamat sesi", async () => {
    const f = palsu(jawab(200, "bukan json"));
    const hasil = await picuAnalisis(permintaan, { id: "trig_abc123", token: TOKEN, fetchImpl: f });
    expect(hasil).toEqual({ ok: true, sesiUrl: null });
  });

  it("menolak id yang tidak valid tanpa memanggil fetch", async () => {
    for (const id of ["abc", "trig_", "trig_a/../b", "trig_a b", ""]) {
      const f = palsu(jawab(200, {}));
      const hasil = await picuAnalisis(permintaan, { id, token: TOKEN, fetchImpl: f });
      expect(hasil).toEqual({ ok: false, error: "ANALISIS_TRIGGER_ID tidak valid" });
      expect(f).not.toHaveBeenCalled();
    }
  });

  it.each([
    [400, {}, "Pemicu menolak permintaan. Tugas terjadwalnya mungkin sedang dijeda"],
    [401, {}, "Kunci pemicu ditolak. Buat kunci baru di claude.ai lalu perbarui ANALISIS_TRIGGER_TOKEN di Coolify"],
    [403, {}, "Akun tidak punya akses ke pemicu ini"],
    [404, {}, "Tugas terjadwal tidak ditemukan. Periksa ANALISIS_TRIGGER_ID"],
    [429, { "Retry-After": "120" }, "Batas pemicu per jam tercapai. Coba lagi sekitar 2 menit lagi"],
    [429, {}, "Batas pemicu per jam tercapai. Coba lagi nanti"],
    [500, {}, "Layanan Claude sedang bermasalah. Coba lagi nanti"],
    [503, {}, "Layanan Claude sedang bermasalah. Coba lagi nanti"],
  ])("status %i menghasilkan galat berbahasa Indonesia", async (status, headers, error) => {
    const f = palsu(jawab(status, { error: `isi ${TOKEN}` }, headers));
    const hasil = await picuAnalisis(permintaan, { id: "trig_abc123", token: TOKEN, fetchImpl: f });
    expect(hasil).toEqual({ ok: false, error });
  });

  it("fetch yang melempar (termasuk TimeoutError) menjadi galat umum", async () => {
    const timeout = new DOMException("The operation timed out", "TimeoutError");
    for (const err of [timeout, new Error("gagal")]) {
      const f = vi.fn<typeof fetch>(async () => {
        throw err;
      });
      const hasil = await picuAnalisis(permintaan, { id: "trig_abc123", token: TOKEN, fetchImpl: f });
      expect(hasil).toEqual({ ok: false, error: "Tidak bisa menghubungi Claude. Coba lagi nanti" });
    }
  });

  it("token tidak pernah muncul di hasil apa pun", async () => {
    const kasus: Array<() => Promise<Response>> = [
      async () => jawab(200, { type: "routine_fire", claude_code_session_url: "https://claude.ai/code/session_01x" }),
      async () => jawab(200, { claude_code_session_url: `https://evil.example/${TOKEN}` }),
      async () => jawab(401, { error: TOKEN }),
      async () => jawab(429, { error: TOKEN }, { "Retry-After": TOKEN }),
      async () => jawab(500, TOKEN),
      async () => {
        throw new Error(`Authorization: Bearer ${TOKEN}`);
      },
    ];
    for (const k of kasus) {
      const hasil = await picuAnalisis(permintaan, { id: "trig_abc123", token: TOKEN, fetchImpl: vi.fn<typeof fetch>(k) });
      expect(JSON.stringify(hasil)).not.toContain(TOKEN);
    }
  });
});

describe("picuRutin", () => {
  const nama = { id: "KERJA_TRIGGER_ID", token: "KERJA_TRIGGER_TOKEN" };
  const teks = '{"keputusanId":"kep_1"}';

  it("mengirim teks apa adanya ke alamat dan header yang sama", async () => {
    const f = palsu(jawab(200, {}));
    await picuRutin(teks, { id: "trig_abc123", token: TOKEN, nama, fetchImpl: f });
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe("https://api.anthropic.com/v1/claude_code/routines/trig_abc123/fire");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe(JSON.stringify({ text: teks }));
    const h = init?.headers as Record<string, string>;
    expect(h.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(h["anthropic-version"]).toBe("2023-06-01");
    expect(h["anthropic-beta"]).toBe("experimental-cc-routine-2026-04-01");
  });

  it("id tidak valid menyebut nama variabel", async () => {
    const f = palsu(jawab(200, {}));
    const r = await picuRutin(teks, { id: "salah", token: TOKEN, nama, fetchImpl: f });
    expect(r).toEqual({ ok: false, error: "KERJA_TRIGGER_ID tidak valid" });
    expect(f).not.toHaveBeenCalled();
  });

  it("401 dan 404 menyebut nama variabel; token tidak bocor", async () => {
    const r401 = await picuRutin(teks, {
      id: "trig_abc123",
      token: TOKEN,
      nama,
      fetchImpl: palsu(jawab(401, {})),
    });
    expect(r401).toEqual({
      ok: false,
      error:
        "Kunci pemicu ditolak. Buat kunci baru di claude.ai lalu perbarui KERJA_TRIGGER_TOKEN di Coolify",
    });
    const r404 = await picuRutin(teks, {
      id: "trig_abc123",
      token: TOKEN,
      nama,
      fetchImpl: palsu(jawab(404, {})),
    });
    expect(r404).toEqual({
      ok: false,
      error: "Tugas terjadwal tidak ditemukan. Periksa KERJA_TRIGGER_ID",
    });
    expect(JSON.stringify(r401)).not.toContain(TOKEN);
    expect(JSON.stringify(r404)).not.toContain(TOKEN);
  });

  it("token tidak muncul di hasil sukses maupun galat jaringan", async () => {
    const ok = await picuRutin(teks, {
      id: "trig_abc123",
      token: TOKEN,
      nama,
      fetchImpl: palsu(jawab(200, {})),
    });
    const gagal = await picuRutin(teks, {
      id: "trig_abc123",
      token: TOKEN,
      nama,
      fetchImpl: vi.fn<typeof fetch>(async () => {
        throw new Error(`Bearer ${TOKEN}`);
      }),
    });
    expect(JSON.stringify(ok)).not.toContain(TOKEN);
    expect(JSON.stringify(gagal)).not.toContain(TOKEN);
  });
});

describe("pemicuKerjaSiap", () => {
  it("siap hanya bila id dan token keduanya terisi", () => {
    expect(pemicuKerjaSiap({ KERJA_TRIGGER_ID: "trig_a", KERJA_TRIGGER_TOKEN: "t" })).toBe(true);
    expect(pemicuKerjaSiap({ KERJA_TRIGGER_ID: "trig_a" })).toBe(false);
    expect(pemicuKerjaSiap({ KERJA_TRIGGER_TOKEN: "t" })).toBe(false);
    expect(pemicuKerjaSiap({})).toBe(false);
  });
});
