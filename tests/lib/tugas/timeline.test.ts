import { describe, expect, it } from "vitest";
import { susunTimeline } from "../../../src/lib/tugas/timeline";
import type { Keputusan, Riwayat, Tugas } from "../../../src/lib/tugas/types";

const k = { id: "kep_1", teks: "Keputusan A" } as Keputusan;
const t = (id: string, status: Tugas["status"], dibuat: string): Tugas =>
  ({ id, judul: "Judul " + id, status, dibuat, keputusanId: "kep_1" }) as Tugas;
const rw = (waktu: string, objek: Riwayat["objek"], objekId: string, dari: string, ke: string): Riwayat => ({
  waktu, objek, objekId, dari, ke, pelaku: "pemilik", catatan: "",
});

describe("susunTimeline", () => {
  it("menggabungkan riwayat keputusan dan tugasnya urut waktu; tugas aktif masuk 'belum'", () => {
    const tugas = [t("tgs_2", "antre", "2026-12-08T00:00:03Z"), t("tgs_1", "disetujui", "2026-12-08T00:00:02Z"), t("tgs_3", "dibatalkan", "2026-12-08T00:00:04Z")];
    const riwayat = [
      rw("2026-12-08T00:00:03Z", "tugas", "tgs_1", "antre", "disetujui"),
      rw("2026-12-08T00:00:01Z", "keputusan", "kep_1", "", "usulan"),
      rw("2026-12-08T00:00:02Z", "tugas", "tgs_1", "", "antre"),
      rw("2026-12-08T00:00:09Z", "tugas", "tgs_lain", "", "antre"),
    ];
    const hasil = susunTimeline(k, tugas, riwayat);
    expect(hasil.lewat.map((x) => [x.judul, x.ke])).toEqual([
      ["Keputusan A", "usulan"],
      ["Judul tgs_1", "antre"],
      ["Judul tgs_1", "disetujui"],
    ]);
    expect(hasil.belum.map((x) => x.id)).toEqual(["tgs_2"]);
  });
});
