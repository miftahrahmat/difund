import { describe, expect, it } from "vitest";
import {
  dariSatuanMeta,
  keSatuanMeta,
  offsetMataUang,
} from "../../../src/lib/meta/uang";

describe("uang", () => {
  it("offsetMataUang", () => {
    expect(offsetMataUang("IDR")).toBe(1);
    expect(offsetMataUang("USD")).toBe(100);
    expect(offsetMataUang("idr")).toBe(1);
  });
  it("konversi", () => {
    expect(keSatuanMeta(50000, "IDR")).toBe(50000);
    expect(keSatuanMeta(12.5, "USD")).toBe(1250);
    expect(dariSatuanMeta("1250", "USD")).toBe(12.5);
  });
});
