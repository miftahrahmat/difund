import { describe, expect, it } from "vitest";
import { paragraf, periodeLabel, waktuLabel } from "../../../src/lib/laporan/tampil";

describe("paragraf", () => {
  it("memecah di baris kosong atau baris baru, membuang yang kosong, trim", () => {
    expect(paragraf("Satu.\n\nDua.\nTiga.  ")).toEqual(["Satu.", "Dua.", "Tiga."]);
    expect(paragraf("A\r\n\r\nB")).toEqual(["A", "B"]);
    expect(paragraf("  \n \n")).toEqual([]);
  });
  it("tidak mengubah teks mirip HTML", () => {
    expect(paragraf("<b>x</b>")).toEqual(["<b>x</b>"]);
  });
});

describe("periodeLabel", () => {
  it("satu bulan", () => expect(periodeLabel("2026-12-01", "2026-12-07")).toBe("1–7 Des 2026"));
  it("beda bulan", () => expect(periodeLabel("2026-11-28", "2026-12-04")).toBe("28 Nov–4 Des 2026"));
  it("beda tahun", () => expect(periodeLabel("2026-12-29", "2027-01-04")).toBe("29 Des 2026–4 Jan 2027"));
  it("satu hari", () => expect(periodeLabel("2026-12-05", "2026-12-05")).toBe("5 Des 2026"));
});

describe("waktuLabel", () => {
  it("WIB", () => expect(waktuLabel("2026-12-08T00:05:00.000Z")).toBe("8 Des 2026 07.05"));
  it("lewat tengah malam WIB", () => expect(waktuLabel("2026-12-31T20:00:00.000Z")).toBe("1 Jan 2027 03.00"));
  it("tidak sah → teks apa adanya", () => expect(waktuLabel("bukan tanggal")).toBe("bukan tanggal"));
});
