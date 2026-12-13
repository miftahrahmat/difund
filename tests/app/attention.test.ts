import { describe, expect, it } from "vitest";
import { attentionLogs, keteranganLog, scheduledRunMissing, tarikanTerakhir } from "../../src/app/(admin)/attention";
import type { LogEntry } from "../../src/lib/config/types";

const log = (waktu: string, over: Partial<LogEntry> = {}): LogEntry => ({
  waktu,
  jenis: "terjadwal",
  programId: "A",
  tanggalMulai: "2026-12-10",
  tanggalSelesai: "2026-12-10",
  status: "berhasil",
  pesan: "1 hari ditulis",
  ...over,
});

// 2026-12-11 06:30 WIB = 2026-12-10T23:30:00Z
const at = (wib: string) => new Date(`${wib}+07:00`);

describe("scheduledRunMissing", () => {
  const todayRun = log("2026-12-10T23:03:00.000Z"); // 06:03 WIB tanggal 11
  const yesterdayRun = log("2026-12-09T23:02:00.000Z"); // 06:02 WIB tanggal 10

  it("sebelum 06:30 WIB tidak pernah menandai", () => {
    expect(scheduledRunMissing([yesterdayRun], at("2026-12-11T06:29:59"))).toBe(false);
    expect(scheduledRunMissing([], at("2026-12-11T01:00:00"))).toBe(false);
  });

  it("setelah 06:30 WIB: tandai bila entri terjadwal terbaru dari hari sebelumnya", () => {
    expect(scheduledRunMissing([yesterdayRun], at("2026-12-11T06:30:00"))).toBe(true);
    expect(scheduledRunMissing([yesterdayRun], at("2026-12-11T20:00:00"))).toBe(true);
  });

  it("tidak menandai bila tarikan hari ini (selesai sebelum 06:30) tercatat", () => {
    expect(scheduledRunMissing([todayRun, yesterdayRun], at("2026-12-11T09:00:00"))).toBe(false);
    // urutan masukan tidak penting
    expect(scheduledRunMissing([yesterdayRun, todayRun], at("2026-12-11T09:00:00"))).toBe(false);
  });

  it("entri manual hari ini tidak dihitung", () => {
    const manual = log("2026-12-11T02:00:00.000Z", { jenis: "manual" });
    expect(scheduledRunMissing([manual, yesterdayRun], at("2026-12-11T10:00:00"))).toBe(true);
  });

  it("tanpa entri terjadwal sama sekali: tandai setelah 06:30", () => {
    expect(scheduledRunMissing([], at("2026-12-11T07:00:00"))).toBe(true);
  });

  it("batas hari memakai WIB, bukan UTC", () => {
    // 2026-12-10T17:30Z = 00:30 WIB tanggal 11 → sudah "hari ini" dalam WIB
    const earlyRun = log("2026-12-10T17:30:00.000Z");
    expect(scheduledRunMissing([earlyRun], at("2026-12-11T08:00:00"))).toBe(false);
  });
});

describe("attentionLogs", () => {
  const now = at("2026-12-11T09:00:00");
  it("memuat gagal dan peringatan 'Perhatian:' dalam 7 hari, terbaru dulu sesuai masukan", () => {
    const gagal = log("2026-12-10T23:00:00.000Z", { status: "gagal", pesan: "rusak" });
    const tz = log("2026-12-09T23:00:00.000Z", {
      pesan: "1 hari ditulis (Perhatian: zona waktu akun iklan America/Los_Angeles, bukan Asia/Jakarta)",
    });
    const ok = log("2026-12-08T23:00:00.000Z");
    const lama = log("2026-12-01T23:00:00.000Z", { status: "gagal", pesan: "lama" });
    expect(attentionLogs([gagal, tz, ok, lama], now)).toEqual([gagal, tz]);
  });
});

describe("log aksi Meta", () => {
  const meta = log("2026-12-11T03:00:00.000Z", { jenis: "meta", status: "gagal", pesan: "Iklan: Meta API: x" });
  const tarik = log("2026-12-10T23:03:00.000Z");

  it("gagal tampil di perhatian, tetapi bukan tarikan terjadwal", () => {
    expect(attentionLogs([meta, tarik], at("2026-12-11T12:00:00"))).toEqual([meta]);
    expect(scheduledRunMissing([meta], at("2026-12-11T12:00:00"))).toBe(true);
  });

  it("tarikanTerakhir melewati log Meta dan pemantauan", () => {
    const pantau = log("2026-12-11T04:00:00.000Z", { jenis: "pantau", pesan: "Semua iklan masih belajar." });
    const per = tarikanTerakhir([pantau, meta, tarik, log("2026-12-09T23:00:00.000Z", { programId: "B" })]);
    expect(per.get("A")).toBe(tarik);
    expect(per.get("B")?.programId).toBe("B");
  });
});

describe("keteranganLog", () => {
  it("label per jenis log", () => {
    expect(keteranganLog(log("2026-12-11T04:00:00.000Z", { jenis: "pantau" }))).toBe("Pemantauan");
    expect(keteranganLog(log("2026-12-11T04:00:00.000Z", { jenis: "meta" }))).toBe("Aksi Meta");
    expect(keteranganLog(log("2026-12-11T04:00:00.000Z", { tanggalMulai: "2026-12-10", tanggalSelesai: "2026-12-10" }))).toBe(
      "2026-12-10 s/d 2026-12-10",
    );
  });
});
