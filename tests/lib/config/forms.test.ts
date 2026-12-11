import { describe, expect, it } from "vitest";
import { parseKampanyeText, parseProgramForm } from "../../../src/lib/config/forms";

const valid = {
  id: "sudan",
  nama: "Sudan",
  spreadsheet_url: "https://docs.google.com/spreadsheets/d/1Mmj_abc-123/edit#gid=0",
  meta_ad_account_id: "act_123",
  meta_result_action_type: "offsite_conversion.fb_pixel_lead",
  metabase_card_ids: "56, 57",
  metabase_program_param: "",
  aktif: "on",
};
const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

describe("parseProgramForm", () => {
  it("mengurai form valid", () => {
    expect(parseProgramForm(fd(valid))).toEqual({
      ok: true,
      program: {
        id: "sudan",
        nama: "Sudan",
        spreadsheetId: "1Mmj_abc-123",
        metaAdAccountId: "123",
        metaResultActionType: "offsite_conversion.fb_pixel_lead",
        metabaseCardIds: [56, 57],
        metabaseProgramParam: "",
        aktif: true,
      },
    });
  });
  it("menerima ID spreadsheet polos dan aktif tak dicentang", () => {
    const rest: Record<string, string> = { ...valid };
    delete rest.aktif;
    const r = parseProgramForm(fd({ ...rest, spreadsheet_url: "1Mmj_abc-123" }));
    expect(r).toMatchObject({ ok: true, program: { spreadsheetId: "1Mmj_abc-123", aktif: false } });
  });
  it("menolak id kosong atau tidak valid", () => {
    expect(parseProgramForm(fd({ ...valid, id: "" }))).toEqual({ ok: false, error: expect.stringContaining("ID") });
    expect(parseProgramForm(fd({ ...valid, id: "Sudan X" }))).toEqual({ ok: false, error: expect.stringContaining("ID") });
  });
  it("menolak nama kosong", () => {
    expect(parseProgramForm(fd({ ...valid, nama: " " })).ok).toBe(false);
  });
  it("menolak card id tidak valid", () => {
    for (const bad of ["abc", "", "0", "1,,2", "-3"]) {
      expect(parseProgramForm(fd({ ...valid, metabase_card_ids: bad }))).toEqual({
        ok: false,
        error: expect.stringContaining("question Metabase"),
      });
    }
  });
  it("menolak akun iklan non-angka dan action type kosong dan spreadsheet kosong", () => {
    expect(parseProgramForm(fd({ ...valid, meta_ad_account_id: "act_abc" })).ok).toBe(false);
    expect(parseProgramForm(fd({ ...valid, meta_result_action_type: "" })).ok).toBe(false);
    expect(parseProgramForm(fd({ ...valid, spreadsheet_url: "" })).ok).toBe(false);
  });
});

describe("parseKampanyeText", () => {
  it("memangkas, mengabaikan baris kosong, nama opsional", () => {
    expect(parseKampanyeText("sudan", "120201,Sudan Video\n\n120202 \n")).toEqual([
      { programId: "sudan", metaCampaignId: "120201", nama: "Sudan Video" },
      { programId: "sudan", metaCampaignId: "120202", nama: "" },
    ]);
  });
  it("nama boleh mengandung koma", () => {
    expect(parseKampanyeText("p", "1, A, B")[0].nama).toBe("A, B");
  });
});
