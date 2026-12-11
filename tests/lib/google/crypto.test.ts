import { describe, expect, it } from "vitest";
import { decrypt, encrypt } from "../../../src/lib/google/crypto";

const KEY = "a".repeat(64);
const OTHER_KEY = "b".repeat(64);

describe("crypto", () => {
  it("round trip", () => {
    expect(decrypt(encrypt("rahasia", KEY), KEY)).toBe("rahasia");
  });
  it("format iv.tag.ciphertext", () => {
    expect(encrypt("x", KEY).split(".")).toHaveLength(3);
  });
  it("kunci salah gagal", () => {
    expect(() => decrypt(encrypt("x", KEY), OTHER_KEY)).toThrow();
  });
  it("blob rusak gagal", () => {
    expect(() => decrypt("abc", KEY)).toThrow();
  });
});
