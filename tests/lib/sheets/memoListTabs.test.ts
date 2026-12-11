import { describe, expect, it, vi } from "vitest";
import { FakeSheetsGateway } from "../../../src/lib/sheets/fakeGateway";
import { memoListTabs } from "../../../src/lib/sheets/memoListTabs";

function siapkan() {
  const asli = new FakeSheetsGateway();
  const listTabs = vi.spyOn(asli, "listTabs");
  return { asli, listTabs, gw: memoListTabs(asli) };
}

describe("memoListTabs", () => {
  it("dua listTabs untuk spreadsheet yang sama → satu panggilan ke gateway asli", async () => {
    const { gw, listTabs } = siapkan();
    await gw.addTab("ss", "A");
    listTabs.mockClear();
    const [a, b] = await Promise.all([gw.listTabs("ss"), gw.listTabs("ss")]);
    const c = await gw.listTabs("ss");
    expect(listTabs).toHaveBeenCalledTimes(1);
    expect(a.map((t) => t.title)).toEqual(["A"]);
    expect(b).toEqual(a);
    expect(c).toEqual(a);
  });

  it("spreadsheet berbeda di-cache terpisah", async () => {
    const { gw, listTabs } = siapkan();
    await gw.listTabs("ss1");
    await gw.listTabs("ss2");
    await gw.listTabs("ss1");
    expect(listTabs).toHaveBeenCalledTimes(2);
  });

  it("addTab (berhasil) membuang cache spreadsheet itu saja", async () => {
    const { gw, listTabs } = siapkan();
    expect(await gw.listTabs("ss")).toEqual([]);
    await gw.listTabs("lain");
    await gw.addTab("ss", "Baru");
    expect((await gw.listTabs("ss")).map((t) => t.title)).toEqual(["Baru"]);
    await gw.listTabs("lain");
    expect(listTabs).toHaveBeenCalledTimes(3);
  });

  it("addTab yang gagal tetap membuang cache (ensureTab membaca ulang daftar tab)", async () => {
    const { gw, asli, listTabs } = siapkan();
    expect(await gw.listTabs("ss")).toEqual([]);
    // Tab dibuat proses lain setelah daftar di-cache, lalu addTab di sini gagal karena sudah ada.
    await asli.addTab("ss", "Laporan");
    await expect(gw.addTab("ss", "Laporan")).rejects.toThrow("Tab sudah ada");
    expect((await gw.listTabs("ss")).map((t) => t.title)).toEqual(["Laporan"]);
    expect(listTabs).toHaveBeenCalledTimes(2);
  });

  it("duplicateTab, renameTab, dan deleteTab juga membuang cache", async () => {
    const { gw, listTabs } = siapkan();
    const id = await gw.addTab("ss", "A");
    await gw.listTabs("ss");
    const salinan = await gw.duplicateTab("ss", id, "B");
    expect((await gw.listTabs("ss")).map((t) => t.title)).toEqual(["A", "B"]);
    await gw.renameTab("ss", salinan, "C");
    expect((await gw.listTabs("ss")).map((t) => t.title)).toEqual(["A", "C"]);
    await gw.deleteTab("ss", id);
    expect((await gw.listTabs("ss")).map((t) => t.title)).toEqual(["C"]);
    expect(listTabs).toHaveBeenCalledTimes(4);
  });

  it("penolakan tidak di-cache", async () => {
    const { gw, listTabs } = siapkan();
    listTabs.mockRejectedValueOnce(new Error("429"));
    await expect(gw.listTabs("ss")).rejects.toThrow("429");
    expect(await gw.listTabs("ss")).toEqual([]);
    expect(listTabs).toHaveBeenCalledTimes(2);
  });

  it("metode lain diteruskan apa adanya", async () => {
    const { gw, asli } = siapkan();
    await gw.addTab("ss", "T");
    await gw.writeRanges("ss", [{ range: "T!A1:B1", values: [["x", 1]] }]);
    await gw.appendRows("ss", "T", [["y", 2]]);
    expect(await gw.read("ss", "T!A1:B2")).toEqual([["x", 1], ["y", 2]]);
    expect(asli.snapshot("ss", "T")).toEqual([["x", 1], ["y", 2]]);
  });
});
