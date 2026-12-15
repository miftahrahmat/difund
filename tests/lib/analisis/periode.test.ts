import { describe, expect, it } from "vitest";
import {
  cariPengingat,
  hariIniJakarta,
  hitungRentang,
  iklanAktifTerbaru,
  tanggalWib,
  umurHari,
} from "../../../src/lib/analisis/periode";
import { addDays } from "../../../src/lib/dates";
import type { StrukturIklan, StrukturKampanye } from "../../../src/lib/meta/pantau";

function iklan(id: string, status: string, dibuat: string): StrukturIklan {
  return { id, nama: `Iklan ${id}`, status, dibuat };
}

function kampanye(iklanPerAdset: StrukturIklan[][]): StrukturKampanye {
  return {
    id: "k1",
    nama: "Kampanye",
    status: "ACTIVE",
    dibuat: "2026-12-01T10:00:00+0700",
    anggaranHarianMeta: null,
    adset: iklanPerAdset.map((daftar, i) => ({
      id: `s${i}`,
      nama: `Adset ${i}`,
      status: "ACTIVE",
      dibuat: "2026-12-01T10:00:00+0700",
      anggaranHarianMeta: null,
      iklan: daftar,
    })),
  };
}

const program = { id: "p1", nama: "Program Satu" };

describe("tanggalWib", () => {
  it("membaca tanggal WIB dari stempel Meta", () => {
    expect(tanggalWib("2026-12-14T23:30:00+0700")).toBe("2026-12-14");
    expect(tanggalWib("2026-12-14T00:30:00+0700")).toBe("2026-12-14");
    expect(tanggalWib("2026-12-14T10:00:00+07:00")).toBe("2026-12-14");
  });

  it("menggeser zona waktu lain ke WIB", () => {
    expect(tanggalWib("2026-12-14T23:30:00-0500")).toBe("2026-12-15");
  });

  it("null bila stempel tidak terbaca", () => {
    expect(tanggalWib("")).toBeNull();
    expect(tanggalWib("bukan tanggal")).toBeNull();
  });
});

describe("hariIniJakarta", () => {
  it("memakai tanggal WIB", () => {
    expect(hariIniJakarta(new Date("2026-12-14T17:30:00Z"))).toBe("2026-12-15");
    expect(hariIniJakarta(new Date("2026-12-14T16:30:00Z"))).toBe("2026-12-14");
  });
});

describe("umurHari", () => {
  it("menghitung hari dibuat sebagai hari ke-1", () => {
    expect(umurHari("2026-12-08", "2026-12-11")).toBe(4);
    expect(umurHari("2026-12-08", "2026-12-08")).toBe(1);
  });
});

describe("iklanAktifTerbaru", () => {
  it("memilih iklan ACTIVE terbaru lintas kampanye dan ad set", () => {
    const a = kampanye([[iklan("a1", "ACTIVE", "2026-12-01T10:00:00+0700")], [iklan("a2", "ACTIVE", "2026-12-05T10:00:00+0700")]]);
    const b = kampanye([[iklan("b1", "ACTIVE", "2026-12-03T10:00:00+0700")]]);
    expect(iklanAktifTerbaru([a, b])).toEqual({ id: "a2", nama: "Iklan a2", dibuat: "2026-12-05" });
  });

  it("mengabaikan iklan PAUSED dan stempel yang tidak terbaca", () => {
    const k = kampanye([
      [
        iklan("a1", "ACTIVE", "2026-12-01T10:00:00+0700"),
        iklan("a2", "PAUSED", "2026-12-09T10:00:00+0700"),
        iklan("a3", "ACTIVE", "rusak"),
      ],
    ]);
    expect(iklanAktifTerbaru([k])?.id).toBe("a1");
  });

  it("null bila tidak ada iklan aktif", () => {
    expect(iklanAktifTerbaru([])).toBeNull();
    expect(iklanAktifTerbaru([kampanye([[iklan("a1", "PAUSED", "2026-12-01T10:00:00+0700")]])])).toBeNull();
  });
});

describe("hitungRentang", () => {
  it("7 hari: kemarin dikurangi 6 hari sampai kemarin", () => {
    expect(hitungRentang("7 hari", "2026-12-14", null)).toEqual({
      ok: true,
      rentang: { dari: "2026-12-08", sampai: "2026-12-14" },
    });
  });

  it("sejak tayang: dari tanggal dibuat sampai kemarin", () => {
    expect(hitungRentang("sejak tayang", "2026-12-14", "2026-12-11")).toEqual({
      ok: true,
      rentang: { dari: "2026-12-11", sampai: "2026-12-14" },
    });
  });

  it("sejak tayang tanpa iklan aktif", () => {
    expect(hitungRentang("sejak tayang", "2026-12-14", null)).toEqual({
      ok: false,
      error: "Program ini belum punya iklan aktif",
    });
  });

  it("sejak tayang untuk iklan yang baru dibuat hari ini", () => {
    expect(hitungRentang("sejak tayang", "2026-12-14", "2026-12-15")).toEqual({
      ok: false,
      error: "Iklan terbaru baru dibuat hari ini, datanya belum ada. Coba lagi besok",
    });
  });

  it("sejak tayang untuk iklan lebih dari 93 hari", () => {
    expect(hitungRentang("sejak tayang", "2026-12-14", "2026-08-01")).toEqual({
      ok: false,
      error: "Iklan terbaru sudah lebih dari 93 hari. Pakai 7 hari terakhir",
    });
  });
});

describe("hitungRentang: batas 93 hari", () => {
  const K = "2026-12-14";

  it("dibuat K-92 → ok dengan rentang 93 hari", () => {
    const dibuat = addDays(K, -92);
    expect(hitungRentang("sejak tayang", K, dibuat)).toEqual({ ok: true, rentang: { dari: dibuat, sampai: K } });
    expect(umurHari(dibuat, K)).toBe(93);
  });

  it("dibuat K-93 → galat lebih dari 93 hari", () => {
    expect(hitungRentang("sejak tayang", K, addDays(K, -93))).toEqual({
      ok: false,
      error: "Iklan terbaru sudah lebih dari 93 hari. Pakai 7 hari terakhir",
    });
  });

  it("dibuat = K → ok dengan rentang satu hari", () => {
    expect(hitungRentang("sejak tayang", K, K)).toEqual({ ok: true, rentang: { dari: K, sampai: K } });
  });
});

describe("cariPengingat", () => {
  const struktur = (dibuat: string) => [kampanye([[iklan("a1", "ACTIVE", dibuat)]])];

  it("muncul untuk umur 4 sampai 7", () => {
    expect(cariPengingat(program, struktur("2026-12-08T10:00:00+0700"), [], "2026-12-11")).toEqual({
      programId: "p1",
      nama: "Program Satu",
      umur: 4,
      dibuat: "2026-12-08",
    });
    expect(cariPengingat(program, struktur("2026-12-08T10:00:00+0700"), [], "2026-12-12")?.umur).toBe(5);
    expect(cariPengingat(program, struktur("2026-12-08T10:00:00+0700"), [], "2026-12-14")?.umur).toBe(7);
  });

  it("tidak muncul untuk umur 3 dan 8", () => {
    expect(cariPengingat(program, struktur("2026-12-08T10:00:00+0700"), [], "2026-12-10")).toBeNull();
    expect(cariPengingat(program, struktur("2026-12-08T10:00:00+0700"), [], "2026-12-15")).toBeNull();
  });

  it("hilang bila ada laporan program itu dengan sampai >= dibuat + 2 hari", () => {
    const s = struktur("2026-12-08T10:00:00+0700");
    expect(cariPengingat(program, s, [{ programId: "p1", sampai: "2026-12-10" }], "2026-12-12")).toBeNull();
    expect(cariPengingat(program, s, [{ programId: "p1", sampai: "2026-12-11" }], "2026-12-12")).toBeNull();
  });

  it("tetap muncul bila laporan terlalu dini (sampai = dibuat + 1 hari)", () => {
    const s = struktur("2026-12-08T10:00:00+0700");
    expect(cariPengingat(program, s, [{ programId: "p1", sampai: "2026-12-09" }], "2026-12-12")?.umur).toBe(5);
  });

  it("mengabaikan laporan program lain", () => {
    const s = struktur("2026-12-08T10:00:00+0700");
    expect(cariPengingat(program, s, [{ programId: "p2", sampai: "2026-12-12" }], "2026-12-12")?.umur).toBe(5);
  });

  it("null tanpa iklan aktif", () => {
    expect(cariPengingat(program, [], [], "2026-12-12")).toBeNull();
  });
});
