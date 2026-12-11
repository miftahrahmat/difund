import { describe, expect, it } from "vitest";
import { menungguKamu, susunPapan } from "../../../src/lib/tugas/papan";
import type { Keputusan, Tugas } from "../../../src/lib/tugas/types";

const now = new Date("2026-12-11T05:00:00Z");
const t = (id: string, status: Tugas["status"], diubah = "2026-12-11T01:00:00Z"): Tugas =>
  ({ id, status, diubah, judul: id }) as Tugas;
const k = (id: string, status: Keputusan["status"]): Keputusan => ({ id, status }) as Keputusan;

describe("susunPapan", () => {
  it("memetakan status ke kolom; disetujui 8 hari lalu dan dibatalkan tidak tampil", () => {
    const papan = susunPapan(
      [
        t("a", "antre"),
        t("b", "dikerjakan"),
        t("c", "revisi"),
        t("d", "menunggu persetujuan"),
        t("e", "disetujui", "2026-12-05T05:00:00Z"),
        t("f", "disetujui", "2026-12-03T04:59:00Z"),
        t("g", "dibatalkan"),
        t("h", "disetujui", "rusak"),
      ],
      now,
    );
    expect(papan.Antre.map((x) => x.id)).toEqual(["a"]);
    expect(papan.Dikerjakan.map((x) => x.id)).toEqual(["b"]);
    expect(papan.Revisi.map((x) => x.id)).toEqual(["c"]);
    expect(papan["Menunggu kamu"].map((x) => x.id)).toEqual(["d"]);
    expect(papan.Selesai.map((x) => x.id)).toEqual(["e"]);
  });
});

describe("menungguKamu", () => {
  it("mengambil usulan dan tugas menunggu persetujuan saja", () => {
    const r = menungguKamu(
      [k("k1", "usulan"), k("k2", "dikonfirmasi"), k("k3", "ditolak")],
      [t("a", "antre"), t("b", "menunggu persetujuan"), t("c", "disetujui")],
    );
    expect(r.usulan.map((x) => x.id)).toEqual(["k1"]);
    expect(r.tugas.map((x) => x.id)).toEqual(["b"]);
  });
});
