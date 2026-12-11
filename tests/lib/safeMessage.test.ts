import { describe, expect, it } from "vitest";
import { safeMessage } from "../../src/lib/safeMessage";

const H = "[disembunyikan]";
describe("safeMessage", () => {
  it("meneruskan pesan Indonesia biasa", () => {
    expect(safeMessage(new Error("Tab Kampanye tidak ditemukan"))).toBe("Tab Kampanye tidak ditemukan");
  });
  it("memakai String(err) untuk non-Error", () => {
    expect(safeMessage("oops")).toBe("oops");
  });
  it("membuang query string dari URL", () => {
    expect(safeMessage(new Error("GET https://graph.facebook.com/v21.0/act_1/insights?access_token=abc&x=1 gagal"))).toBe(
      "GET https://graph.facebook.com/v21.0/act_1/insights gagal",
    );
  });
  it("menyembunyikan token Google ya29", () => {
    expect(safeMessage(new Error("token ya29.a0AbC-d_e1 ditolak"))).toBe(`token ${H} ditolak`);
  });
  it("menyembunyikan token Meta EAA", () => {
    expect(safeMessage(new Error(`bad EAA${"B".repeat(25)} x`))).toBe(`bad ${H} x`);
  });
  it("menyembunyikan Bearer", () => {
    expect(safeMessage(new Error("Authorization: Bearer abc.def-123 ditolak"))).toBe(`Authorization: ${H} ditolak`);
  });
  it("menyembunyikan string panjang >=32 karakter", () => {
    expect(safeMessage(new Error(`kunci ${"a1".repeat(16)} salah`))).toBe(`kunci ${H} salah`);
  });
});
