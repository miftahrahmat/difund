import { slugProgram, urlHalamanProgram, urlTujuanProgram } from "../../../src/lib/config/slug";
import { describe, expect, it } from "vitest";
import { extractDriveFolderId, parseKampanyeText, parseProgramForm, parseRupiah } from "../../../src/lib/config/forms";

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
        namaMitra: "",
        logoFileId: "",
        budgetIklan: null,
        tanggalMulaiIklan: "",
        folderKontenId: "",
        metaPageId: "",
        metaIgUserId: "",
        urlTujuan: "",
        agenUbahLangsung: false,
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

describe("kolom baru program", () => {
  it("menerima field baru", () => {
    const r = parseProgramForm(fd({
      ...valid,
      nama_mitra: "Sedekah Rutin",
      budget_iklan: "Rp 50.000.000",
      tanggal_mulai_iklan: "2026-11-01",
      link_konten: "https://drive.google.com/drive/folders/1AbC_d-9?usp=sharing",
    }));
    expect(r).toMatchObject({
      ok: true,
      program: { namaMitra: "Sedekah Rutin", budgetIklan: 50000000, tanggalMulaiIklan: "2026-11-01", folderKontenId: "1AbC_d-9" },
    });
  });
  it("field baru boleh kosong", () => {
    expect(parseProgramForm(fd(valid))).toMatchObject({
      ok: true,
      program: { budgetIklan: null, tanggalMulaiIklan: "", folderKontenId: "" },
    });
  });
  it("menolak budget, tanggal, dan link yang salah", () => {
    expect(parseProgramForm(fd({ ...valid, budget_iklan: "lima juta" }))).toEqual({ ok: false, error: "Budget iklan harus berupa angka rupiah" });
    expect(parseProgramForm(fd({ ...valid, tanggal_mulai_iklan: "2026-13-40" }))).toEqual({ ok: false, error: "Tanggal mulai iklan tidak valid" });
    expect(parseProgramForm(fd({ ...valid, link_konten: "https://example.com/x" }))).toEqual({
      ok: false,
      error: "Link konten tidak dikenali. Tempel tautan folder Google Drive",
    });
  });
  it("logoFileId tidak diambil dari formulir", () => {
    expect(parseProgramForm(fd({ ...valid, logo_file_id: "1Hack" }))).toMatchObject({ ok: true, program: { logoFileId: "" } });
  });
  it("extractDriveFolderId dan parseRupiah", () => {
    expect(extractDriveFolderId("https://drive.google.com/open?id=1AbC_d-9xyz")).toBe("1AbC_d-9xyz");
    expect(extractDriveFolderId("1AbC_d-9xyz")).toBe("1AbC_d-9xyz");
    expect(extractDriveFolderId("pendek")).toBeNull();
    expect(parseRupiah("")).toBeNull();
    expect(parseRupiah("Rp 1.500")).toBe(1500);
    expect(parseRupiah("1,5")).toBe("salah");
  });
  it("kasus tepi tanggal, rupiah, dan folder", () => {
    expect(parseProgramForm(fd({ ...valid, tanggal_mulai_iklan: "2026-02-30" }))).toEqual({ ok: false, error: "Tanggal mulai iklan tidak valid" });
    expect(parseRupiah("-5")).toBe("salah");
    expect(parseRupiah("50.000.000,00")).toBe("salah");
    expect(extractDriveFolderId("https://drive.google.com/open?id=1AbCdEfGhIjK")).toBe("1AbCdEfGhIjK");
  });
  it("slugProgram dan urlHalamanProgram", () => {
    expect(slugProgram({ id: "a", metabaseProgramParam: "b" })).toBe("b");
    expect(slugProgram({ id: "a", metabaseProgramParam: "" })).toBe("a");
    expect(urlHalamanProgram({ id: "a", metabaseProgramParam: "" })).toBe("https://www.amalsholeh.com/a");
  });
});

describe("kolom Meta per program", () => {
  it("meta_page_id dan meta_ig_user_id harus angka atau kosong", () => {
    expect(parseProgramForm(fd({ ...valid, meta_page_id: "abc" }))).toEqual({ ok: false, error: "ID Page Facebook harus berupa angka" });
    expect(parseProgramForm(fd({ ...valid, meta_ig_user_id: "abc" }))).toEqual({ ok: false, error: "ID akun Instagram harus berupa angka" });
    expect(parseProgramForm(fd({ ...valid, meta_page_id: " 123 ", meta_ig_user_id: "456" }))).toMatchObject({
      ok: true, program: { metaPageId: "123", metaIgUserId: "456" },
    });
  });

  it("agen_ubah_langsung: dicentang → true, bawaan false", () => {
    expect(parseProgramForm(fd({ ...valid, agen_ubah_langsung: "on" }))).toMatchObject({ ok: true, program: { agenUbahLangsung: true } });
    expect(parseProgramForm(fd(valid))).toMatchObject({ ok: true, program: { agenUbahLangsung: false } });
  });
  it("url_tujuan harus https atau kosong", () => {
    expect(parseProgramForm(fd({ ...valid, url_tujuan: "http://x.com" }))).toEqual({ ok: false, error: "URL tujuan harus berupa alamat https:// yang valid" });
    expect(parseProgramForm(fd({ ...valid, url_tujuan: "https://x.com/a b" }))).toMatchObject({
      ok: true, program: { urlTujuan: "https://x.com/a%20b" },
    });
    expect(parseProgramForm(fd({ ...valid, url_tujuan: "https://" }))).toEqual({ ok: false, error: "URL tujuan harus berupa alamat https:// yang valid" });
    expect(parseProgramForm(fd({ ...valid, url_tujuan: "https://x.com:abc/" }))).toEqual({ ok: false, error: "URL tujuan harus berupa alamat https:// yang valid" });
    expect(parseProgramForm(fd({ ...valid, url_tujuan: "https://x.com/a?b=1" }))).toMatchObject({
      ok: true, program: { urlTujuan: "https://x.com/a?b=1" },
    });
  });

  it("urlTujuanProgram memakai urlTujuan atau halaman program", () => {
    const p = { id: "sudan", metabaseProgramParam: "", urlTujuan: "" };
    expect(urlTujuanProgram(p)).toBe("https://www.amalsholeh.com/sudan");
    expect(urlTujuanProgram({ ...p, metabaseProgramParam: "slug" })).toBe("https://www.amalsholeh.com/slug");
    expect(urlTujuanProgram({ ...p, urlTujuan: "https://x.com/y" })).toBe("https://x.com/y");
  });
});
