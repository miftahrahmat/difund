import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSheetsGateway } from "../../../src/lib/sheets/fakeGateway";
import { diffCount, ensureMonthTab, writeRows } from "../../../src/lib/report/monthTab";
import { quoteTab } from "../../../src/lib/sheets/a1";
import { buildRows, type DailyRow } from "../../../src/lib/report/rows";
import { eachDate } from "../../../src/lib/dates";

const SID = "sheet1";
const FORMULA = '=IFERROR(D3/C3,"")';
// Kolom I–N di baris tanggal dan C–Q di baris TOTAL harus rumus (lihat assertFormulas).
const RATIOS = [FORMULA, "=j", "=k", "=l", "=m", "=n"];
const totalFormulas = (days: number): string[] =>
  "CDEFGHIJKLMNOPQ".split("").map((c) => `=SUM(${c}3:${c}${days + 2})`);

const HEADER = [
  "Tanggal",
  "Jangkauan",
  "Tayangan",
  "Link diklik",
  "Isi form",
  "Result",
  "Transaksi",
  "Donatur Baru",
  "Konversi (Tayang→Klik)",
  "Konversi (Klik→Form)",
  "Konversi (Form→Donasi)",
  "Cost per Klik",
  "Cost per Lead",
  "Cost per Donor",
  "Raihan Donasi (conversion value Meta)",
  "Raihan Donasi (website)",
  "Biaya Iklan",
];

function monthRows(days: number, total = "TOTAL"): (string | number)[][] {
  const rows: (string | number)[][] = [[...HEADER], ["Keterangan"]];
  for (let d = 1; d <= days; d++) {
    rows.push([d, 1, 1, 1, 1, 1, 1, 1, ...RATIOS, 9, 9, 9]);
  }
  rows.push([total, 777, ...totalFormulas(days)]);
  return rows;
}

let gw: FakeSheetsGateway;
beforeEach(() => {
  gw = new FakeSheetsGateway();
  gw.seedTab(SID, "November 2026", monthRows(30));
});

const cell = (title: string, row: number, col: number) => gw.snapshot(SID, title)[row - 1]?.[col];

describe("ensureMonthTab", () => {
  it("tidak melakukan apa-apa kalau tab sudah ada", async () => {
    const before = gw.snapshot(SID, "November 2026");
    await ensureMonthTab(gw, SID, "2026-11-15");
    expect(gw.snapshot(SID, "November 2026")).toEqual(before);
    expect((await gw.listTabs(SID)).length).toBe(1);
  });

  it("membuat Desember 2026 (31 hari) dari November", async () => {
    const insertSpy = vi.spyOn(gw, "insertRowsCopyingAbove");
    await ensureMonthTab(gw, SID, "2026-12-10");
    const snap = gw.snapshot(SID, "Desember 2026");
    for (let d = 1; d <= 31; d++) expect(snap[d + 1][0]).toBe(d);
    expect(snap[33][0]).toBe("TOTAL");
    expect(snap.length).toBe(34);
    expect(snap[32][8]).toBe(FORMULA); // rumus disalin dari baris di atasnya
    for (let r = 3; r <= 33; r++) {
      expect(snap[r - 1].slice(1, 8)).toEqual([0, 0, 0, 0, 0, 0, 0]);
      expect(snap[r - 1].slice(14, 17)).toEqual([0, 0, 0]);
      expect(snap[r - 1].slice(8, 14)).toEqual(RATIOS);
    }
    expect(insertSpy).toHaveBeenCalledTimes(1);
    expect(insertSpy.mock.calls[0].slice(2)).toEqual([32, 1]);
    expect(snap[33][1]).toBe(0);
    expect(snap[2][9]).toBe("=j"); // kolom I–N tidak disentuh
  });

  it("memakai tab terbaru sebagai sumber dan menghapus baris di dalam rentang (Februari 28 hari)", async () => {
    await ensureMonthTab(gw, SID, "2026-12-10");
    const deleteSpy = vi.spyOn(gw, "deleteRows");
    await ensureMonthTab(gw, SID, "2027-02-10");
    expect(deleteSpy).toHaveBeenCalledTimes(1);
    expect(deleteSpy.mock.calls[0].slice(2)).toEqual([31, 3]);
    const snap = gw.snapshot(SID, "Februari 2027");
    for (let r = 3; r <= 30; r++) {
      expect(snap[r - 1].slice(1, 8)).toEqual([0, 0, 0, 0, 0, 0, 0]);
      expect(snap[r - 1].slice(14, 17)).toEqual([0, 0, 0]);
    }
    expect(snap[30 - 0][1]).toBe(0);
    for (let d = 1; d <= 28; d++) expect(snap[d + 1][0]).toBe(d);
    expect(snap[30][0]).toBe("TOTAL");
    expect(snap.length).toBe(31);
  });

  it("memilih sumber terbaru berdasarkan tahun*12+bulan, mengabaikan tab lain", async () => {
    gw.seedTab(SID, "Desember 2025", monthRows(31));
    gw.seedTab(SID, "Config", [["x"]]);
    gw.seedTab(SID, "Foo 2030", [["x"]]);
    await ensureMonthTab(gw, SID, "2026-12-10");
    expect(gw.snapshot(SID, "Desember 2026").length).toBe(34); // dari November, bukan Desember 2025
    expect(gw.snapshot(SID, "Desember 2026")[2][0]).toBe(1);
  });

  it("belum ada tab bulan: dibuat dari template bawaan dan lolos pemeriksaan format", async () => {
    const empty = new FakeSheetsGateway();
    empty.seedTab(SID, "Sheet1", [["x"]]);
    const spy = vi.spyOn(empty, "writeRanges");
    await ensureMonthTab(empty, SID, "2026-12-01");

    const titles = (await empty.listTabs(SID)).map((t) => t.title);
    expect(titles).toContain("Desember 2026");
    expect(titles).not.toContain("Desember 2026 (menyiapkan)");
    expect(spy.mock.calls[0][2]).toEqual({ formulas: true }); // rumus dihitung, bukan teks

    const grid = empty.snapshot(SID, "Desember 2026");
    expect(grid.length).toBe(34); // judul, keterangan, 31 tanggal, TOTAL
    expect(grid[2][0]).toBe(1);
    expect(grid[32][0]).toBe(31);
    expect(grid[2][8]).toBe('=IFERROR(D3/C3,"")');
    expect(grid[2][13]).toBe('=IFERROR(Q3/H3,"")');
    expect(grid[33][0]).toBe("TOTAL");
    expect(grid[33][2]).toBe("=SUM(C3:C33)");
    expect(grid[33][16]).toBe("=SUM(Q3:Q33)");
    expect(grid[33][8]).toBe('=IFERROR(D34/C34,"")');

    // Tab buatan template bisa langsung ditulis dan menjadi sumber bulan berikutnya.
    const rows: DailyRow[] = [
      { date: "2026-12-05", B: 1, C: 2, D: 3, E: 4, F: 5, G: 6, H: 7, O: 8, P: 9, Q: 10 },
    ];
    await writeRows(empty, SID, rows);
    expect(empty.snapshot(SID, "Desember 2026")[6].slice(1, 8)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    await ensureMonthTab(empty, SID, "2027-01-10");
    expect(empty.snapshot(SID, "Januari 2027").length).toBe(34);
  });

  it("template mengikuti jumlah hari bulan (Februari 2027 = 28 hari)", async () => {
    const empty = new FakeSheetsGateway();
    empty.seedTab(SID, "Sheet1", [["x"]]);
    await ensureMonthTab(empty, SID, "2027-02-14");
    const grid = empty.snapshot(SID, "Februari 2027");
    expect(grid.length).toBe(31);
    expect(grid[30][0]).toBe("TOTAL");
    expect(grid[30][3]).toBe("=SUM(D3:D30)");
  });

  it("error berbahasa Indonesia kalau baris TOTAL sumber tidak ditemukan, tanpa membuat tab", async () => {
    gw.seedTab(SID, "Agustus 2026", monthRows(31, "Jumlah"));
    gw.seedTab(SID, "November 2026", monthRows(30, "Jumlah"));
    await expect(ensureMonthTab(gw, SID, "2026-12-10")).rejects.toThrow(
      'Tab "November 2026" tidak sesuai format: baris TOTAL tidak ditemukan di baris 33',
    );
    expect((await gw.listTabs(SID)).map((t) => t.title)).not.toContain("Desember 2026");
  });

  it("TOTAL dikenali tanpa memandang huruf besar dan spasi", async () => {
    gw.seedTab(SID, "November 2026", monthRows(30, " total "));
    await expect(ensureMonthTab(gw, SID, "2026-12-10")).resolves.toBeUndefined();
  });
});

describe("tab dengan angka tetap di kolom rumus", () => {
  const MSG_TAIL = "Ubah kolom I–N dan baris TOTAL menjadi rumus";

  it("menolak sumber yang I–N-nya angka tetap, menyebut sel pertama, tanpa membuat tab", async () => {
    const rows = monthRows(30);
    rows[11][13] = 12345; // N12
    rows[20][9] = 0.5; // J21 (bukan yang pertama)
    gw.seedTab(SID, "November 2026", rows);
    const p = ensureMonthTab(gw, SID, "2026-12-10");
    await expect(p).rejects.toThrow('Tab "November 2026" masih berisi angka tetap di sel N12.');
    await expect(ensureMonthTab(gw, SID, "2026-12-10")).rejects.toThrow(MSG_TAIL);
    expect((await gw.listTabs(SID)).map((t) => t.title)).toEqual(["November 2026"]);
  });

  it("menolak sumber yang baris TOTAL-nya (C–Q) angka tetap; B boleh angka", async () => {
    const rows = monthRows(30);
    rows[32][16] = 999; // Q33
    gw.seedTab(SID, "November 2026", rows);
    await expect(ensureMonthTab(gw, SID, "2026-12-10")).rejects.toThrow(
      'Tab "November 2026" masih berisi angka tetap di sel Q33.',
    );
  });

  it("sel kosong di I–N dan TOTAL diperbolehkan", async () => {
    const rows = monthRows(30);
    rows[4] = rows[4].slice(0, 8).concat(["", "", "", "", "", ""], [9, 9, 9]);
    rows[32] = ["TOTAL", 777];
    gw.seedTab(SID, "November 2026", rows);
    await expect(ensureMonthTab(gw, SID, "2026-12-10")).resolves.toBeUndefined();
  });

  it("menolak menulis ke tab tujuan yang sudah ada dan berisi angka tetap, tanpa menulis apa pun", async () => {
    const dec = monthRows(31);
    dec[5][8] = 0.25; // I6
    gw.seedTab(SID, "Desember 2026", dec);
    const novBefore = gw.snapshot(SID, "November 2026");
    const decBefore = gw.snapshot(SID, "Desember 2026");
    await expect(writeRows(gw, SID, rowsNov29toDec2)).rejects.toThrow(
      'Tab "Desember 2026" masih berisi angka tetap di sel I6.',
    );
    expect(gw.snapshot(SID, "November 2026")).toEqual(novBefore);
    expect(gw.snapshot(SID, "Desember 2026")).toEqual(decBefore);
  });
});

describe("judul kolom baris 1", () => {
  it("menolak sumber yang judul kolomnya tidak cocok, menyebut tab dan kolom, tanpa membuat tab", async () => {
    const rows = monthRows(30);
    rows[0][6] = "Donasi masuk"; // G seharusnya memuat "transaksi"
    gw.seedTab(SID, "November 2026", rows);
    await expect(ensureMonthTab(gw, SID, "2026-12-10")).rejects.toThrow(
      'Tab "November 2026" tidak sesuai format: judul kolom G harus memuat "transaksi" (sekarang "Donasi masuk")',
    );
    expect((await gw.listTabs(SID)).map((t) => t.title)).toEqual(["November 2026"]);
  });

  it("judul kosong juga ditolak", async () => {
    const rows = monthRows(30);
    rows[0] = rows[0].slice(0, 16); // Q kosong
    gw.seedTab(SID, "November 2026", rows);
    await expect(ensureMonthTab(gw, SID, "2026-12-10")).rejects.toThrow(
      'judul kolom Q harus memuat "biaya" (sekarang "")',
    );
  });

  it("pencocokan mengabaikan huruf besar dan spasi, dan cukup 'memuat'", async () => {
    const rows = monthRows(30);
    rows[0][1] = "  JANGKAUAN harian ";
    rows[0][4] = "Jumlah ISI FORM";
    gw.seedTab(SID, "November 2026", rows);
    await expect(ensureMonthTab(gw, SID, "2026-12-10")).resolves.toBeUndefined();
  });

  it("menolak menulis ke tab tujuan yang judul kolomnya bergeser, tanpa menulis apa pun", async () => {
    const dec = monthRows(31);
    dec[0].splice(2, 0, "Kolom baru"); // semua judul setelah B bergeser
    gw.seedTab(SID, "Desember 2026", dec);
    const novBefore = gw.snapshot(SID, "November 2026");
    await expect(writeRows(gw, SID, rowsNov29toDec2)).rejects.toThrow(
      'Tab "Desember 2026" tidak sesuai format: judul kolom C harus memuat "tayangan"',
    );
    expect(gw.snapshot(SID, "November 2026")).toEqual(novBefore);
  });
});

describe("ensureMonthTab: kegagalan di tengah jalan", () => {
  it("tidak meninggalkan tab berjudul final; ulang membersihkan tab sementara", async () => {
    const orig = gw.writeRanges.bind(gw);
    let fail = true;
    gw.writeRanges = async (id, data) => {
      if (fail) {
        fail = false;
        throw new Error("gagal");
      }
      return orig(id, data);
    };
    await expect(ensureMonthTab(gw, SID, "2026-12-10")).rejects.toThrow("gagal");
    let titles = (await gw.listTabs(SID)).map((t) => t.title);
    expect(titles).not.toContain("Desember 2026");
    expect(titles).toContain("Desember 2026 (menyiapkan)");

    await ensureMonthTab(gw, SID, "2026-12-10");
    titles = (await gw.listTabs(SID)).map((t) => t.title);
    expect(titles.sort()).toEqual(["Desember 2026", "November 2026"]);
    const snap = gw.snapshot(SID, "Desember 2026");
    for (let r = 3; r <= 33; r++) {
      expect(snap[r - 1][0]).toBe(r - 2);
      expect(snap[r - 1].slice(1, 8)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    }
    expect(snap[33][0]).toBe("TOTAL");
  });
});

describe("quoteTab", () => {
  it("menggandakan apostrof", () => {
    expect(quoteTab("Bob's Tab")).toBe("'Bob''s Tab'");
  });
});

const rowsNov29toDec2: DailyRow[] = buildRows(
  eachDate("2026-11-29", "2026-12-02"),
  [
    { date: "2026-11-29", reach: 10, impressions: 20, linkClicks: 3, result: 1, resultValue: 500, spend: 99.5 },
    { date: "2026-12-01", reach: 11, impressions: 21, linkClicks: 4, result: 2, resultValue: 600, spend: 100 },
  ],
  [{ date: "2026-12-01", isiForm: 7, transaksi: 2, donaturBaru: 1, raihanDonasi: 250000 }],
);

describe("writeRows", () => {
  it("menulis ke dua tab, menulis TOTAL B, tidak menyentuh kolom A dan I–N", async () => {
    const novBefore = gw.snapshot(SID, "November 2026");
    await writeRows(gw, SID, rowsNov29toDec2, new Map([["Desember 2026", 9999]]));
    const nov = gw.snapshot(SID, "November 2026");
    expect(nov[30].slice(1, 8)).toEqual([10, 20, 3, 0, 1, 0, 0]); // tgl 29 → baris 31
    expect(nov[30].slice(14, 17)).toEqual([500, 0, 99.5]);
    expect(cell("Desember 2026", 3, 1)).toBe(11);
    expect(cell("Desember 2026", 3, 4)).toBe(7);
    expect(cell("Desember 2026", 3, 15)).toBe(250000);
    expect(cell("Desember 2026", 34, 1)).toBe(9999);
    const dec = gw.snapshot(SID, "Desember 2026");
    for (let r = 2; r < 33; r++) expect(dec[r].slice(8, 14)).toEqual(RATIOS);
    for (const [title, orig] of [["November 2026", novBefore]] as const) {
      const now = gw.snapshot(SID, title);
      orig.forEach((r, i) => {
        expect(now[i].slice(8, 14)).toEqual(r.slice(8, 14));
        expect(now[i][0]).toBe(r[0]);
      });
    }
    expect(cell("November 2026", 33, 1)).toBe(777); // TOTAL November tidak ditulis
  });

  it("idempoten", async () => {
    const m = new Map([["Desember 2026", 9999]]);
    await writeRows(gw, SID, rowsNov29toDec2, m);
    const a = [gw.snapshot(SID, "November 2026"), gw.snapshot(SID, "Desember 2026")];
    await writeRows(gw, SID, rowsNov29toDec2, m);
    expect([gw.snapshot(SID, "November 2026"), gw.snapshot(SID, "Desember 2026")]).toEqual(a);
  });

  it("menulis semua range dalam satu writeRanges setelah tab dibuat", async () => {
    let calls = 0;
    const orig = gw.writeRanges.bind(gw);
    const writes: number[] = [];
    gw.writeRanges = async (id, data) => {
      calls++;
      writes.push(data.length);
      return orig(id, data);
    };
    await writeRows(gw, SID, rowsNov29toDec2);
    // satu panggilan dari ensureMonthTab (tab baru) + tepat satu dari writeRows
    expect(calls).toBe(2);
    expect(writes[1]).toBe(8); // 4 baris x 2 range, tanpa monthlyReach
  });

  it("menolak menulis ke tab yang tata letaknya salah, tanpa menulis apa pun", async () => {
    gw.seedTab(SID, "Desember 2026", monthRows(31, "Jumlah"));
    const before = gw.snapshot(SID, "November 2026");
    await expect(writeRows(gw, SID, rowsNov29toDec2)).rejects.toThrow(
      'Tab "Desember 2026" tidak sesuai format: baris TOTAL tidak ditemukan di baris 34',
    );
    expect(gw.snapshot(SID, "November 2026")).toEqual(before);
  });
});

describe("diffCount", () => {
  it("0 setelah tulis, 1 kalau satu sel beda", async () => {
    await writeRows(gw, SID, rowsNov29toDec2);
    expect(await diffCount(gw, SID, rowsNov29toDec2)).toBe(0);
    expect(await diffCount(gw, SID, [{ ...rowsNov29toDec2[0], B: rowsNov29toDec2[0].B + 1 }])).toBe(1);
  });

  it("sel kosong dan non-numerik dianggap 0", async () => {
    const rows = monthRows(30);
    rows[4] = [3, "abc", "", "x"]; // tgl 3 → baris 5; sisanya kosong
    gw.seedTab(SID, "November 2026", rows);
    const zero = buildRows(["2026-11-03"], [], []);
    expect(await diffCount(gw, SID, zero)).toBe(0);
    expect(await diffCount(gw, SID, [{ ...zero[0], B: 1, H: 2 }])).toBe(2);
  });

  it("tab belum ada: hanya nilai non-nol dihitung, dan tidak membuat tab", async () => {
    const rows = buildRows(["2026-12-01", "2026-12-02"], [
      { date: "2026-12-01", reach: 1, impressions: 0, linkClicks: 0, result: 0, resultValue: 0, spend: 2 },
    ], []);
    expect(await diffCount(gw, SID, rows)).toBe(2);
    expect((await gw.listTabs(SID)).map((t) => t.title)).toEqual(["November 2026"]);
  });
});
