import { describe, expect, it } from "vitest";
import { FakeSheetsGateway } from "../../../src/lib/sheets/fakeGateway";

const SS = "ss1";

function make() {
  const gw = new FakeSheetsGateway();
  gw.seedTab(SS, "Program", [
    ["a", "b", "c"],
    ["1", 2, "=SUM(B2:B2)"],
    [],
    ["x"],
  ]);
  return gw;
}

describe("FakeSheetsGateway", () => {
  it("listTabs mengembalikan judul dan sheetId", async () => {
    const gw = make();
    const tabs = await gw.listTabs(SS);
    expect(tabs).toHaveLength(1);
    expect(tabs[0].title).toBe("Program");
    expect(typeof tabs[0].sheetId).toBe("number");
  });

  it("read mendukung rentang tertutup dan terbuka, memangkas sel kosong di ujung", async () => {
    const gw = make();
    expect(await gw.read(SS, "Program!A1:C1")).toEqual([["a", "b", "c"]]);
    expect(await gw.read(SS, "Program!B2:B2")).toEqual([[2]]);
    expect(await gw.read(SS, "Program!A2:H")).toEqual([["1", 2, "=SUM(B2:B2)"], [], ["x"]]);
    expect(await gw.read(SS, "Program!A1:C4")).toEqual([
      ["a", "b", "c"],
      ["1", 2, "=SUM(B2:B2)"],
      [],
      ["x"],
    ]);
  });

  it("readFormulas mengembalikan isi sel tersimpan apa adanya (rumus tetap teks)", async () => {
    const gw = make();
    expect(await gw.readFormulas(SS, "Program!A2:C2")).toEqual([["1", 2, "=SUM(B2:B2)"]]);
  });

  it("read mendukung nama tab berkutip", async () => {
    const gw = new FakeSheetsGateway();
    gw.seedTab(SS, "Desember 2026", [["j"], ["k", 5]]);
    expect(await gw.read(SS, "'Desember 2026'!A2:B2")).toEqual([["k", 5]]);
  });

  it("read tab kosong mengembalikan []", async () => {
    const gw = new FakeSheetsGateway();
    gw.seedTab(SS, "T", []);
    expect(await gw.read(SS, "T!A2:H")).toEqual([]);
  });

  it("writeRanges menulis sel dan menyimpan angka sebagai angka", async () => {
    const gw = make();
    await gw.writeRanges(SS, [
      { range: "'Program'!B3:C3", values: [[7, "t"]] },
      { range: "Program!A6:B6", values: [["n", 0]] },
    ]);
    expect(gw.snapshot(SS, "Program")[2]).toEqual(["", 7, "t"]);
    expect(gw.snapshot(SS, "Program")[5]).toEqual(["n", 0]);
  });

  it("appendRows menambah setelah baris terisi terakhir", async () => {
    const gw = make();
    await gw.appendRows(SS, "Program", [["p", 1], ["q", 2]]);
    const snap = gw.snapshot(SS, "Program");
    expect(snap[4]).toEqual(["p", 1]);
    expect(snap[5]).toEqual(["q", 2]);
  });

  it("duplicateTab menyalin semua sel", async () => {
    const gw = make();
    const src = (await gw.listTabs(SS))[0].sheetId;
    const newId = await gw.duplicateTab(SS, src, "Salinan");
    const tabs = await gw.listTabs(SS);
    expect(tabs.map((t) => t.title)).toEqual(["Program", "Salinan"]);
    expect(tabs[1].sheetId).toBe(newId);
    expect(newId).not.toBe(src);
    expect(gw.snapshot(SS, "Salinan")).toEqual(gw.snapshot(SS, "Program"));
  });

  it("addTab membuat tab kosong", async () => {
    const gw = new FakeSheetsGateway();
    const id = await gw.addTab(SS, "Baru");
    expect(await gw.listTabs(SS)).toEqual([{ title: "Baru", sheetId: id }]);
  });

  it("insertRowsCopyingAbove menggeser baris dan menyalin baris di atas apa adanya", async () => {
    const gw = new FakeSheetsGateway();
    gw.seedTab(SS, "T", [["h"], ["r1", "=B2"], ["r2", "=B3"], ["tot"]]);
    const id = (await gw.listTabs(SS))[0].sheetId;
    await gw.insertRowsCopyingAbove(SS, id, 4, 2);
    expect(gw.snapshot(SS, "T")).toEqual([
      ["h"],
      ["r1", "=B2"],
      ["r2", "=B3"],
      ["r2", "=B3"],
      ["r2", "=B3"],
      ["tot"],
    ]);
  });

  it("deleteRows menggeser baris ke atas", async () => {
    const gw = new FakeSheetsGateway();
    gw.seedTab(SS, "T", [["1"], ["2"], ["3"], ["4"]]);
    const id = (await gw.listTabs(SS))[0].sheetId;
    await gw.deleteRows(SS, id, 2, 2);
    expect(gw.snapshot(SS, "T")).toEqual([["1"], ["4"]]);
  });

  it("renameTab dan deleteTab", async () => {
    const gw = make();
    const [{ sheetId }] = await gw.listTabs(SS);
    await gw.renameTab(SS, sheetId, "Baru");
    expect((await gw.listTabs(SS)).map((t) => t.title)).toEqual(["Baru"]);
    await gw.deleteTab(SS, sheetId);
    expect(await gw.listTabs(SS)).toEqual([]);
  });
});
