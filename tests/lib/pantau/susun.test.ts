import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AksiMeta } from "../../../src/lib/aksi/types";
import type { LogEntry, Program } from "../../../src/lib/config/types";
import { resetEnvCacheForTests } from "../../../src/lib/env";
import { susunPantau, type DepsPantau } from "../../../src/lib/pantau/susun";
import type { PerubahanAgen } from "../../../src/lib/perubahan/types";
import type { DayData } from "../../../src/lib/report/readMonth";

const saved = { ...process.env };
beforeEach(() => {
  Object.assign(process.env, {
    OWNER_EMAIL: "o@example.org", AUTH_SECRET: "s", AUTH_GOOGLE_ID: "i", AUTH_GOOGLE_SECRET: "g",
    TOKEN_ENC_KEY: "a".repeat(64), CONFIG_SPREADSHEET_ID: "sheet", META_ACCESS_TOKEN: "m",
    METABASE_URL: "https://mb.example.org", METABASE_API_KEY: "k", CRON_SECRET: "c",
  });
  delete process.env.META_API_VERSION;
  resetEnvCacheForTests();
});
afterEach(() => {
  process.env = { ...saved };
  resetEnvCacheForTests();
});

const program: Program = {
  id: "sudan", nama: "Sudan", spreadsheetId: "s", metaAdAccountId: "77", metaResultActionType: "purchase",
  metabaseCardIds: [1], metabaseProgramParam: "", aktif: true, namaMitra: "", logoFileId: "",
  budgetIklan: 50_000_000, tanggalMulaiIklan: "2026-12-01", folderKontenId: "", metaPageId: "pg1", metaIgUserId: "",
  urlTujuan: "", agenUbahLangsung: true,
};

// 2026-12-13 09.00 WIB → kemarin 2026-12-12.
const NOW = new Date("2026-12-13T02:00:00Z");

const STRUKTUR = {
  "1": {
    id: "1", name: "K1", effective_status: "ACTIVE", created_time: "2026-12-01T10:00:00+0700", daily_budget: "300000",
    adsets: {
      data: [
        { id: "801", name: "AS1", effective_status: "ACTIVE", created_time: "2026-12-01T10:01:00+0700" },
        { id: "802", name: "AS2", effective_status: "ACTIVE", created_time: "2026-12-01T10:02:00+0700" },
      ],
    },
    ads: {
      data: [
        { id: "701", name: "Iklan A", effective_status: "ACTIVE", created_time: "2026-12-01T10:03:00+0700", adset_id: "801" },
        { id: "702", name: "Iklan B", effective_status: "ACTIVE", created_time: "2026-12-01T10:04:00+0700", adset_id: "801" },
        { id: "703", name: "Iklan C", effective_status: "ACTIVE", created_time: "2026-12-01T10:05:00+0700", adset_id: "802" },
      ],
    },
  },
  "2": {
    id: "2", name: "K2 lama", effective_status: "PAUSED", created_time: "2026-11-01T10:00:00+0700",
    adsets: { data: [{ id: "803", name: "AS3", effective_status: "PAUSED", created_time: "t", daily_budget: "50000" }] },
    ads: { data: [{ id: "704", name: "Iklan D", effective_status: "PAUSED", created_time: "t", adset_id: "803" }] },
  },
};

const row = (adId: string, adsetId: string, campaignId: string, spend: number, hasil: number, imp: number, klik: number, o: object = {}) => ({
  ad_id: adId, adset_id: adsetId, campaign_id: campaignId, spend: String(spend), impressions: String(imp),
  inline_link_clicks: String(klik), frequency: "2", quality_ranking: "AVERAGE",
  actions: hasil ? [{ action_type: "purchase", value: String(hasil) }] : [], ...o,
});

const INSIGHTS: Record<string, unknown[]> = {
  // h3: 2026-12-10..2026-12-12
  "2026-12-10": [row("701", "801", "1", 60000, 2, 4000, 40), row("704", "803", "2", 10000, 1, 1000, 5)],
  // h7: 2026-12-06..2026-12-12
  "2026-12-06": [
    row("701", "801", "1", 100000, 4, 10000, 100, { frequency: "2.5", quality_ranking: "ABOVE_AVERAGE" }),
    row("702", "801", "1", 50000, 0, 5000, 25),
    row("703", "802", "1", 30000, 1, 3000, 30),
    row("704", "803", "2", 20000, 2, 2000, 10),
  ],
  // h7Sebelum: 2026-11-29..2026-12-05
  "2026-11-29": [row("701", "801", "1", 70000, 7, 7000, 140)],
  // 30 hari: 2026-11-13..2026-12-12
  "2026-11-13": [row("701", "801", "1", 400000, 15, 1, 1), row("704", "803", "2", 200000, 5, 1, 1)],
  // sejak dibuat: 2023-12-13..2026-12-12 (1096 hari)
  "2023-12-13": [row("701", "801", "1", 500000, 20, 50000, 500), row("702", "801", "1", 90000, 0, 9000, 45)],
};

function metaStub(insights = INSIGHTS) {
  return vi.fn(async (u: unknown) => {
    const url = new URL(String(u));
    if (url.searchParams.get("fields") === "currency") return new Response(JSON.stringify({ currency: "IDR" }));
    if (url.searchParams.has("ids")) return new Response(JSON.stringify(STRUKTUR));
    if (url.pathname.endsWith("/insights")) {
      const tr = url.searchParams.get("time_range");
      if (url.searchParams.has("date_preset")) throw new Error("date_preset tidak boleh dipakai");
      const key = JSON.parse(tr ?? "{}").since as string;
      const data = insights[key];
      if (!data) throw new Error(`jendela tak terduga: ${key}`);
      return new Response(JSON.stringify({ data }));
    }
    throw new Error(`tak terduga: ${url}`);
  });
}

const aksi = (o: Partial<AksiMeta>): AksiMeta =>
  ({ id: "a", tugasId: "t", programId: "sudan", jenis: "iklan baru", rincian: {}, meta: {}, status: "selesai", pesan: "", dibuat: "", diubah: "", ...o }) as AksiMeta;

const prb = (o: Partial<PerubahanAgen>): PerubahanAgen => ({
  id: "p", programId: "sudan", waktu: "", jenis: "jeda", level: "ad", targetId: "", namaTarget: "", sebelum: "ACTIVE",
  sesudah: "PAUSED", alasan: "x", status: "berhasil", pesan: "", dibatalkanPada: "", ...o,
});

const log = (o: Partial<LogEntry>): LogEntry => ({
  waktu: "", jenis: "pantau", programId: "sudan", tanggalMulai: "2026-12-12", tanggalSelesai: "2026-12-12", status: "berhasil",
  pesan: "ok", ...o,
});

const hari = (date: string, transaksi: number): DayData => ({
  date, day: Number(date.slice(8)), jangkauan: 0, tayangan: 0, klik: 0, isiForm: 0, result: 0, transaksi, donaturBaru: 0,
  raihanMeta: 0, raihanWeb: 0, biaya: 0,
});

function deps(o: Partial<DepsPantau> = {}): DepsPantau & { fetchImpl: ReturnType<typeof metaStub> } {
  return {
    config: {
      listKampanye: vi.fn(async () => [
        { programId: "sudan", metaCampaignId: "1", nama: "K1" },
        { programId: "sudan", metaCampaignId: "2", nama: "K2" },
      ]),
      recentLogs: vi.fn(async () => [
        log({ waktu: "2026-12-12T05:00:00.000Z", jenis: "meta" }),
        log({ waktu: "2026-12-12T04:00:00.000Z", programId: "gaza" }),
        log({ waktu: "2026-12-12T01:00:00.000Z" }),
        log({ waktu: "2026-12-11T01:00:00.000Z" }),
      ]),
    },
    perubahan: {
      list: vi.fn(async () => [
        prb({ waktu: "2026-12-11T03:00:00.000Z", targetId: "702", status: "gagal" }),
        prb({ waktu: "2026-12-10T03:00:00.000Z", targetId: "702" }),
        prb({
          waktu: "2026-12-11T02:00:00.000Z", jenis: "anggaran", level: "campaign", targetId: "1", sebelum: "250000",
          sesudah: "300000", status: "dibatalkan",
        }),
      ]),
    },
    aksi: {
      list: vi.fn(async () => [
        aksi({ jenis: "iklan baru", rincian: { kontenTugasId: "T-konten-1" } as never, meta: { adId: "701" }, diubah: "2026-12-01T03:00:00.000Z" }),
        aksi({ jenis: "kampanye baru", status: "disiapkan", meta: { iklanIds: { "1:T-konten-2": "703" } } }),
        aksi({ jenis: "jeda iklan", status: "gagal", rincian: { level: "ad", targetId: "701", alasan: "x" }, diubah: "2026-12-12T03:00:00.000Z" }),
        aksi({
          jenis: "ubah target", rincian: { adsetId: "802", target: {}, alasan: "x" } as never, pesan: "Target AS2: umur 25–45",
          diubah: "2026-12-09T03:00:00.000Z",
        }),
      ]),
    },
    sisaBudget: vi.fn(async () => 5_000_000),
    hariSejak: vi.fn(async () => [hari("2026-12-05", 9), hari("2026-12-06", 2), hari("2026-12-10", 1), hari("2026-12-12", 3)]),
    fetchImpl: metaStub(),
    now: () => NOW,
    ...o,
  } as DepsPantau & { fetchImpl: ReturnType<typeof metaStub> };
}

describe("susunPantau", () => {
  it("menyusun program, pelacakan, dan pohon kampanye ACTIVE dengan 7 panggilan Graph", async () => {
    const d = deps();
    const data = await susunPantau(d, program);

    expect(d.fetchImpl).toHaveBeenCalledTimes(7);
    expect(data.program).toEqual({
      id: "sudan", nama: "Sudan", agenUbahLangsung: true, sisaBudget: 5_000_000,
      targetCpr: 30000, // (400.000 + 200.000) ÷ (15 + 5)
      terakhirDipantau: "2026-12-12T01:00:00.000Z",
    });
    expect(d.hariSejak).toHaveBeenCalledWith(program, "2026-12-06");
    // Hasil Meta dari semua kampanye program (termasuk yang PAUSED), transaksi dari tab bulan.
    expect(data.pelacakan).toEqual({ hasilMeta3: 3, hasilMeta7: 7, belanjaMeta3: 70000, transaksi3: 4, transaksi7: 6 });

    // Kampanye PAUSED tidak ikut.
    expect(data.kampanye.map((k) => k.id)).toEqual(["1"]);
    const k = data.kampanye[0];
    expect(k).toMatchObject({ id: "1", nama: "K1", status: "ACTIVE", dibuat: "2026-12-01T10:00:00+0700", anggaranHarian: 300000 });
    expect(k.adset.map((s) => s.id)).toEqual(["801", "802"]);
    expect(k.adset[0].anggaranHarian).toBeNull();
  });

  it("semua jendela insights berakhir kemarin (WIB), termasuk sejak dibuat", async () => {
    const d = deps();
    await susunPantau(d, program);
    const rentang = d.fetchImpl.mock.calls
      .map(([u]) => new URL(String(u)))
      .filter((u) => u.pathname.endsWith("/insights"))
      .map((u) => JSON.parse(u.searchParams.get("time_range") ?? "null"));
    expect(rentang).toEqual([
      { since: "2026-12-10", until: "2026-12-12" }, // h3
      { since: "2026-12-06", until: "2026-12-12" }, // h7
      { since: "2026-11-29", until: "2026-12-05" }, // h7Sebelum
      { since: "2023-12-13", until: "2026-12-12" }, // sejakDibuat
      { since: "2026-11-13", until: "2026-12-12" }, // 30 hari (targetCpr)
    ]);
  });

  it("menjumlahkan iklan ke ad set lalu ke kampanye; frekuensi dan kualitas hanya di level iklan", async () => {
    const data = await susunPantau(deps(), program);
    const k = data.kampanye[0];
    const [as1, as2] = k.adset;
    const [a, b] = as1.iklan;

    expect(a.angka.h7).toEqual({ belanja: 100000, hasil: 4, cpr: 25000, ctr: 0.01, frekuensi: 2.5, kualitas: "ABOVE_AVERAGE" });
    expect(as1.angka.h7).toEqual({ belanja: 150000, hasil: 4, cpr: 37500, ctr: 0.0083333, frekuensi: null, kualitas: "" });
    expect(as2.angka.h7).toEqual({ belanja: 30000, hasil: 1, cpr: 30000, ctr: 0.01, frekuensi: null, kualitas: "" });
    expect(k.angka.h7).toEqual({ belanja: 180000, hasil: 5, cpr: 36000, ctr: 0.0086111, frekuensi: null, kualitas: "" });

    expect(a.angka.h3.belanja).toBe(60000);
    expect(a.angka.h7Sebelum).toMatchObject({ belanja: 70000, hasil: 7, cpr: 10000, ctr: 0.02 });
    expect(k.angka.sejakDibuat).toMatchObject({ belanja: 590000, hasil: 20 });

    // CPR null saat hasil 0.
    expect(b.angka.h7).toMatchObject({ belanja: 50000, hasil: 0, cpr: null });
    // Iklan tanpa baris insights pada jendela itu: angka nol, CPR/CTR/frekuensi null.
    expect(b.angka.h3).toEqual({ belanja: 0, hasil: 0, cpr: null, ctr: null, frekuensi: null, kualitas: "" });
    expect(as2.angka.h3).toEqual({ belanja: 0, hasil: 0, cpr: null, ctr: null, frekuensi: null, kualitas: "" });
  });

  it("memetakan kontenTugasId dari aksi iklan baru dan kampanye baru", async () => {
    const data = await susunPantau(deps(), program);
    const iklan = data.kampanye[0].adset.flatMap((s) => s.iklan);
    expect(iklan.map((i) => [i.id, i.kontenTugasId])).toEqual([
      ["701", "T-konten-1"],
      ["702", ""],
      ["703", "T-konten-2"],
    ]);
  });

  it("perubahanTerakhir: perubahan agen selain gagal dan aksi selesai, terbaru per objek", async () => {
    const data = await susunPantau(deps(), program);
    const k = data.kampanye[0];
    const [as1, as2] = k.adset;
    expect(k.perubahanTerakhir).toEqual({
      waktu: "2026-12-11T02:00:00.000Z",
      ringkas: "Agen: anggaran harian Rp250.000 → Rp300.000 (dibatalkan)",
    });
    expect(as1.perubahanTerakhir).toBeNull();
    expect(as2.perubahanTerakhir).toEqual({ waktu: "2026-12-09T03:00:00.000Z", ringkas: "Tugas ubah target: Target AS2: umur 25–45" });
    // Aksi jeda yang gagal tidak dihitung; iklan baru yang selesai dihitung.
    expect(as1.iklan[0].perubahanTerakhir).toEqual({ waktu: "2026-12-01T03:00:00.000Z", ringkas: "Tugas iklan baru" });
    // Perubahan agen yang gagal (lebih baru) dilewati.
    expect(as1.iklan[1].perubahanTerakhir).toEqual({ waktu: "2026-12-10T03:00:00.000Z", ringkas: "Agen: jeda iklan" });
    // Aksi kampanye baru belum selesai: tidak dihitung.
    expect(as2.iklan[0].perubahanTerakhir).toBeNull();
  });

  it("perubahan agen yang dibatalkan memakai waktu pembatalan; baris lama tanpa waktu pembatalan memakai waktu", async () => {
    const d = deps({
      perubahan: {
        list: vi.fn(async () => [
          prb({
            waktu: "2026-12-08T02:00:00.000Z", jenis: "anggaran", level: "campaign", targetId: "1", sebelum: "250000",
            sesudah: "300000", status: "dibatalkan", dibatalkanPada: "2026-12-12T06:00:00.000Z",
          }),
          prb({ waktu: "2026-12-09T02:00:00.000Z", targetId: "702", status: "dibatalkan" }),
        ]),
      },
      aksi: { list: vi.fn(async () => []) },
    });
    const k = (await susunPantau(d, program)).kampanye[0];
    expect(k.perubahanTerakhir).toEqual({
      waktu: "2026-12-12T06:00:00.000Z",
      ringkas: "Agen: anggaran harian Rp250.000 → Rp300.000 (dibatalkan)",
    });
    expect(k.adset[0].iklan[1].perubahanTerakhir).toEqual({ waktu: "2026-12-09T02:00:00.000Z", ringkas: "Agen: jeda iklan (dibatalkan)" });
  });

  it("perubahan agen `belum pasti` dihitung sebagai perubahan, ditandai (belum pasti)", async () => {
    const d = deps({
      perubahan: { list: vi.fn(async () => [prb({ waktu: "2026-12-12T02:00:00.000Z", targetId: "702", status: "belum pasti" })]) },
      aksi: { list: vi.fn(async () => []) },
    });
    const k = (await susunPantau(d, program)).kampanye[0];
    expect(k.adset[0].iklan[1].perubahanTerakhir).toEqual({ waktu: "2026-12-12T02:00:00.000Z", ringkas: "Agen: jeda iklan (belum pasti)" });
  });

  it("ubah anggaran lewat tugas pada ad set di kampanye beranggaran kampanye: tercatat juga di kampanye", async () => {
    const d = deps({
      perubahan: { list: vi.fn(async () => []) },
      aksi: {
        list: vi.fn(async () => [
          aksi({
            jenis: "ubah anggaran", rincian: { level: "adset", targetId: "801", anggaranHarianBaru: 330000, alasan: "x" },
            pesan: "Anggaran harian K1: Rp300.000 → Rp330.000", diubah: "2026-12-12T03:00:00.000Z",
          }),
        ]),
      },
    });
    const k = (await susunPantau(d, program)).kampanye[0];
    const p = { waktu: "2026-12-12T03:00:00.000Z", ringkas: "Tugas ubah anggaran: Anggaran harian K1: Rp300.000 → Rp330.000" };
    expect(k.perubahanTerakhir).toEqual(p);
    expect(k.adset[0].perubahanTerakhir).toEqual(p);
  });

  it("belanjaMeta3 menjumlah belanja 3 hari semua kampanye program, termasuk yang PAUSED", async () => {
    const data = await susunPantau(deps(), program);
    // h3: K1 (ACTIVE) Rp60.000 + K2 (PAUSED) Rp10.000.
    expect(data.pelacakan.belanjaMeta3).toBe(70000);
    // Pohon hanya memuat K1, jadi jumlah belanja 3 hari di pohon lebih kecil.
    expect(data.kampanye.map((k) => k.id)).toEqual(["1"]);
    expect(data.kampanye.reduce((a, k) => a + k.angka.h3.belanja, 0)).toBe(60000);
  });

  it("targetCpr null bila hasil 30 hari 0; terakhirDipantau null bila belum pernah", async () => {
    const insights = { ...INSIGHTS, "2026-11-13": [row("701", "801", "1", 400000, 0, 1, 1)] };
    const d = deps({ fetchImpl: metaStub(insights), config: { listKampanye: deps().config.listKampanye, recentLogs: vi.fn(async () => []) } });
    const data = await susunPantau(d, program);
    expect(data.program.targetCpr).toBeNull();
    expect(data.program.terakhirDipantau).toBeNull();
  });

  it("program tanpa kampanye: tanpa panggilan Meta", async () => {
    const d = deps({ config: { listKampanye: vi.fn(async () => []), recentLogs: vi.fn(async () => []) } });
    const data = await susunPantau(d, program);
    expect(d.fetchImpl).not.toHaveBeenCalled();
    expect(data.kampanye).toEqual([]);
    expect(data.pelacakan).toEqual({ hasilMeta3: 0, hasilMeta7: 0, belanjaMeta3: 0, transaksi3: 4, transaksi7: 6 });
    expect(data.program.targetCpr).toBeNull();
  });
});
