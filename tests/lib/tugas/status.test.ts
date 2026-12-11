import { describe, expect, it } from "vitest";
import {
  bolehAgenUbahHasil,
  bolehAgenUbahStatus,
  bolehPemilikUbahStatus,
  labelStatusKeputusan,
  labelStatusTugas,
  statusAktif,
} from "../../../src/lib/tugas/status";
import { TUGAS_STATUS } from "../../../src/lib/tugas/types";

describe("status tugas", () => {
  it("agen: tabel lengkap", () => {
    for (const dari of ["antre", "dikerjakan", "revisi"] as const)
      for (const ke of ["dikerjakan", "menunggu persetujuan"] as const)
        expect(bolehAgenUbahStatus(dari, ke)).toBe(true);
    for (const ke of ["disetujui", "revisi", "dibatalkan", "antre"] as const)
      expect(bolehAgenUbahStatus("dikerjakan", ke)).toBe(false);
    for (const dari of ["menunggu persetujuan", "disetujui", "dibatalkan"] as const)
      expect(bolehAgenUbahStatus(dari, "dikerjakan")).toBe(false);
  });
  it("agen ubah hasil", () => {
    expect(bolehAgenUbahHasil("revisi")).toBe(true);
    expect(bolehAgenUbahHasil("antre")).toBe(true);
    expect(bolehAgenUbahHasil("menunggu persetujuan")).toBe(false);
    expect(bolehAgenUbahHasil("disetujui")).toBe(false);
    expect(bolehAgenUbahHasil("dibatalkan")).toBe(false);
  });
  it("pemilik", () => {
    expect(bolehPemilikUbahStatus("menunggu persetujuan", "disetujui")).toBe(true);
    expect(bolehPemilikUbahStatus("menunggu persetujuan", "revisi")).toBe(true);
    expect(bolehPemilikUbahStatus("dikerjakan", "disetujui")).toBe(false);
    expect(bolehPemilikUbahStatus("antre", "dibatalkan")).toBe(true);
    expect(bolehPemilikUbahStatus("disetujui", "dibatalkan")).toBe(false);
    expect(bolehPemilikUbahStatus("dibatalkan", "antre")).toBe(false);
  });
  it("statusAktif dan label", () => {
    expect(TUGAS_STATUS.filter(statusAktif)).toEqual(["antre", "dikerjakan", "revisi"]);
    expect(labelStatusTugas("menunggu persetujuan")).toBe("Menunggu persetujuan");
    expect(labelStatusKeputusan("usulan")).toBe("Usulan");
  });
});
