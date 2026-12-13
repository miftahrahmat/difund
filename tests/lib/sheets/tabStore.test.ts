import { describe, expect, it, vi } from "vitest";
import { FakeSheetsGateway } from "../../../src/lib/sheets/fakeGateway";
import { TabStore } from "../../../src/lib/sheets/tabStore";

const CFG = "cfg";
const H = ["a", "b", "c"];

describe("TabStore", () => {
  it("rows() pada tab yang belum ada → [] dan tab tidak dibuat", async () => {
    const gw = new FakeSheetsGateway();
    gw.seedTab(CFG, "Lain", [["x"]]);
    expect(await new TabStore(gw, CFG, "T", H).rows()).toEqual([]);
    expect((await gw.listTabs(CFG)).map((t) => t.title)).toEqual(["Lain"]);
  });

  it("append pertama membuat tab dengan header lalu menambah baris", async () => {
    const gw = new FakeSheetsGateway();
    gw.seedTab(CFG, "Lain", [["x"]]);
    const s = new TabStore(gw, CFG, "T", H);
    await s.append([["1", "2", "3"]]);
    await s.append([["4", "5", "6"]]);
    expect(gw.snapshot(CFG, "T")).toEqual([H, ["1", "2", "3"], ["4", "5", "6"]]);
    expect(await s.rows()).toEqual([["1", "2", "3"], ["4", "5", "6"]]);
  });

  it("addTab gagal tetapi tab sudah ada (balapan) → tetap menambah baris", async () => {
    const gw = new FakeSheetsGateway();
    gw.seedTab(CFG, "Lain", [["x"]]);
    const s = new TabStore(gw, CFG, "T", H);
    vi.spyOn(gw, "addTab").mockImplementation(async (id, title) => {
      gw.seedTab(id, title, []);
      throw new Error("sudah ada");
    });
    await s.append([["1", "2", "3"]]);
    expect(gw.snapshot(CFG, "T")).toEqual([H, ["1", "2", "3"]]);
  });

  it("header lama yang lebih pendek dilebarkan saat append; baris data tetap", async () => {
    const gw = new FakeSheetsGateway();
    gw.seedTab(CFG, "T", [["a", "b"], ["1", "2"]]);
    const s = new TabStore(gw, CFG, "T", H);
    await s.append([["4", "5", "6"]]);
    expect(gw.snapshot(CFG, "T")).toEqual([H, ["1", "2"], ["4", "5", "6"]]);
  });

  it("writeRow menulis baris data ke-index (0 = baris 2)", async () => {
    const gw = new FakeSheetsGateway();
    const s = new TabStore(gw, CFG, "T", H);
    await s.append([["1", "2", "3"], ["4", "5", "6"]]);
    await s.writeRow(1, ["x", "y", "z"]);
    expect(gw.snapshot(CFG, "T")).toEqual([H, ["1", "2", "3"], ["x", "y", "z"]]);
  });
});
