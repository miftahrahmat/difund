import { describe, expect, it } from "vitest";
import { isOwner } from "../../../src/lib/auth/isOwner";

describe("isOwner", () => {
  it("mencocokkan tanpa peduli huruf besar dan spasi", () => {
    expect(isOwner(" Pemilik@AmalSholeh.org ", "pemilik@amalsholeh.org")).toBe(true);
  });
  it("menolak email lain", () => {
    expect(isOwner("orang@lain.org", "pemilik@amalsholeh.org")).toBe(false);
  });
  it("menolak email kosong", () => {
    expect(isOwner(undefined, "pemilik@amalsholeh.org")).toBe(false);
    expect(isOwner(null, "pemilik@amalsholeh.org")).toBe(false);
    expect(isOwner("", "")).toBe(false);
  });
});
