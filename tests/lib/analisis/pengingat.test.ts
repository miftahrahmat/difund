import { beforeEach, describe, expect, it, vi } from "vitest";
import { muatPengingat } from "../../../src/lib/analisis/pengingat";
import type { Kampanye, Program } from "../../../src/lib/config/types";
import type { StrukturKampanye } from "../../../src/lib/meta/pantau";

vi.mock("../../../src/lib/meta/pantau", () => ({ fetchStrukturIklan: vi.fn() }));
import { fetchStrukturIklan } from "../../../src/lib/meta/pantau";

const fetchStruktur = vi.mocked(fetchStrukturIklan);

// Jumat 2026-12-11 10.00 WIB
const SEKARANG = new Date("2026-12-11T03:00:00Z");
const now = () => SEKARANG;

function program(id: string, nama: string, aktif = true): Program {
  return { id, nama, aktif } as Program;
}

function kamp(programId: string, metaCampaignId: string): Kampanye {
  return { programId, metaCampaignId, nama: metaCampaignId };
}

function struktur(dibuat: string, status = "ACTIVE"): StrukturKampanye[] {
  return [
    {
      id: "k",
      nama: "K",
      status: "ACTIVE",
      dibuat,
      anggaranHarianMeta: null,
      adset: [
        {
          id: "s",
          nama: "S",
          status: "ACTIVE",
          dibuat,
          anggaranHarianMeta: null,
          iklan: [{ id: "i", nama: "I", status, dibuat }],
        },
      ],
    },
  ];
}

function deps(opts: {
  programs: Program[] | Error;
  kampanye: Kampanye[];
  laporan?: { programId: string; sampai: string }[] | Error;
}) {
  const listPrograms = vi.fn(async () => {
    if (opts.programs instanceof Error) throw opts.programs;
    return opts.programs;
  });
  const listKampanye = vi.fn(async (programId?: string) =>
    opts.kampanye.filter((k) => programId === undefined || k.programId === programId),
  );
  const list = vi.fn(async () => {
    if (opts.laporan instanceof Error) throw opts.laporan;
    return opts.laporan ?? [];
  });
  return {
    config: { listPrograms, listKampanye },
    laporan: { list } as never,
    now,
    list,
  };
}

beforeEach(() => {
  fetchStruktur.mockReset();
});

describe("muatPengingat", () => {
  it("memberi pengingat umur 4 untuk iklan aktif dibuat Selasa tanpa laporan", async () => {
    fetchStruktur.mockResolvedValue(struktur("2026-12-08T09:00:00+0700"));
    const d = deps({ programs: [program("p1", "Palestina")], kampanye: [kamp("p1", "c1")] });
    expect(await muatPengingat(d)).toEqual([
      { programId: "p1", nama: "Palestina", umur: 4, dibuat: "2026-12-08" },
    ]);
  });

  it("melewati program nonaktif dan program tanpa kampanye tanpa memanggil Meta", async () => {
    const d = deps({
      programs: [program("p1", "Mati", false), program("p2", "Kosong")],
      kampanye: [kamp("p1", "c1"), kamp("p2", "  ")],
    });
    expect(await muatPengingat(d)).toEqual([]);
    expect(fetchStruktur).not.toHaveBeenCalled();
  });

  it("membersihkan ID kampanye: trim, buang kosong, unik", async () => {
    fetchStruktur.mockResolvedValue([]);
    const d = deps({
      programs: [program("p1", "A")],
      kampanye: [kamp("p1", " c1 "), kamp("p1", "c1"), kamp("p1", ""), kamp("p1", "c2")],
    });
    await muatPengingat(d);
    expect(fetchStruktur).toHaveBeenCalledTimes(1);
    expect(fetchStruktur.mock.calls[0][0]).toEqual(["c1", "c2"]);
  });

  it("galat Meta pada satu program tidak menghapus pengingat program lain", async () => {
    fetchStruktur.mockImplementation(async (ids) => {
      if (ids[0] === "cA") throw new Error("Meta gagal");
      return struktur("2026-12-08T09:00:00+0700");
    });
    const d = deps({
      programs: [program("pA", "A"), program("pB", "B")],
      kampanye: [kamp("pA", "cA"), kamp("pB", "cB")],
    });
    const hasil = await muatPengingat(d);
    expect(hasil.map((p) => p.programId)).toEqual(["pB"]);
  });

  it("memberi [] bila laporan.list melempar", async () => {
    fetchStruktur.mockResolvedValue(struktur("2026-12-08T09:00:00+0700"));
    const d = deps({
      programs: [program("p1", "A")],
      kampanye: [kamp("p1", "c1")],
      laporan: new Error("sheet gagal"),
    });
    expect(await muatPengingat(d)).toEqual([]);
  });

  it("memberi [] bila listPrograms melempar", async () => {
    const d = deps({ programs: new Error("config gagal"), kampanye: [] });
    expect(await muatPengingat(d)).toEqual([]);
  });

  it("menyembunyikan pengingat bila sudah ada laporan sesudah tanggal dibuat + 2 hari", async () => {
    fetchStruktur.mockResolvedValue(struktur("2026-12-08T09:00:00+0700"));
    const d = deps({
      programs: [program("p1", "A")],
      kampanye: [kamp("p1", "c1")],
      laporan: [{ programId: "p1", sampai: "2026-12-10" }],
    });
    expect(await muatPengingat(d)).toEqual([]);
  });

  it("mengurutkan menurut umur terbesar dulu", async () => {
    fetchStruktur.mockImplementation(async (ids) =>
      ids[0] === "cA" ? struktur("2026-12-08T09:00:00+0700") : struktur("2026-12-06T09:00:00+0700"),
    );
    const d = deps({
      programs: [program("pA", "A"), program("pB", "B")],
      kampanye: [kamp("pA", "cA"), kamp("pB", "cB")],
    });
    const hasil = await muatPengingat(d);
    expect(hasil.map((p) => [p.programId, p.umur])).toEqual([
      ["pB", 6],
      ["pA", 4],
    ]);
  });

  it("memanggil laporan.list sekali untuk semua program dan meneruskan fetchImpl", async () => {
    fetchStruktur.mockResolvedValue([]);
    const fetchImpl = vi.fn() as unknown as typeof fetch;
    const d = deps({
      programs: [program("pA", "A"), program("pB", "B")],
      kampanye: [kamp("pA", "cA"), kamp("pB", "cB")],
    });
    await muatPengingat({ ...d, fetchImpl });
    expect(d.list).toHaveBeenCalledTimes(1);
    expect(fetchStruktur.mock.calls[0][1]).toBe(fetchImpl);
  });
});
