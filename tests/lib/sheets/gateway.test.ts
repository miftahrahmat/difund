import { beforeEach, describe, expect, it, vi } from "vitest";

const api = {
  spreadsheets: {
    get: vi.fn(),
    batchUpdate: vi.fn(),
    values: { get: vi.fn(), batchUpdate: vi.fn(), append: vi.fn() },
  },
};

vi.mock("googleapis", () => ({ google: { sheets: vi.fn(() => api) } }));
vi.mock("../../../src/lib/google/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../src/lib/google/client")>()),
  getGoogleAuth: vi.fn(async () => ({})),
}));

import { createGoogleSheetsGateway } from "../../../src/lib/sheets/gateway";
import { GoogleNotConnectedError } from "../../../src/lib/google/client";

beforeEach(() => vi.clearAllMocks());

describe("createGoogleSheetsGateway", () => {
  it("invalid_grant dari Google menjadi GoogleNotConnectedError", async () => {
    api.spreadsheets.values.get.mockRejectedValueOnce(
      Object.assign(new Error("invalid_grant"), { response: { data: { error: "invalid_grant" } } }),
    );
    const gw = await createGoogleSheetsGateway();
    await expect(gw.read("ss", "Program!A2:H")).rejects.toBeInstanceOf(GoogleNotConnectedError);
  });

  it("readFormulas meminta valueRenderOption FORMULA", async () => {
    api.spreadsheets.values.get.mockResolvedValueOnce({ data: { values: [["=SUM(C3:C4)", 5]] } });
    const gw = await createGoogleSheetsGateway();
    expect(await gw.readFormulas("ss", "'Desember 2026'!A1:Q34")).toEqual([["=SUM(C3:C4)", 5]]);
    expect(api.spreadsheets.values.get).toHaveBeenCalledWith({
      spreadsheetId: "ss",
      range: "'Desember 2026'!A1:Q34",
      valueRenderOption: "FORMULA",
    });
  });

  it("error Google lain diteruskan apa adanya", async () => {
    const err = new Error("The caller does not have permission");
    api.spreadsheets.values.get.mockRejectedValueOnce(err);
    const gw = await createGoogleSheetsGateway();
    await expect(gw.read("ss", "Program!A2:H")).rejects.toBe(err);
  });

  it("addTab/duplicateTab melempar error bila Google tidak mengembalikan sheetId", async () => {
    api.spreadsheets.batchUpdate.mockResolvedValue({ data: { replies: [{}] } });
    const gw = await createGoogleSheetsGateway();
    await expect(gw.addTab("ss", "Baru")).rejects.toThrow("ID tab baru");
    await expect(gw.duplicateTab("ss", 5, "Salinan")).rejects.toThrow("ID tab baru");
  });

  it("sheetId 0 tetap sah", async () => {
    api.spreadsheets.batchUpdate.mockResolvedValueOnce({
      data: { replies: [{ addSheet: { properties: { sheetId: 0 } } }] },
    });
    const gw = await createGoogleSheetsGateway();
    expect(await gw.addTab("ss", "Baru")).toBe(0);
  });
});
