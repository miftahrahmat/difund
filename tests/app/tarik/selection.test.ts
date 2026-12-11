import { describe, expect, it } from "vitest";
import { canPull, selectionKey } from "../../../src/app/(admin)/tarik/selection";

describe("selectionKey", () => {
  it("tidak peka urutan program", () => {
    expect(selectionKey(["b", "a"], "2026-12-01", "2026-12-02")).toBe(selectionKey(["a", "b"], "2026-12-01", "2026-12-02"));
  });
  it("berbeda jika tanggal atau program berbeda", () => {
    const k = selectionKey(["a"], "2026-12-01", "2026-12-02");
    expect(selectionKey(["a"], "2026-12-01", "2026-12-03")).not.toBe(k);
    expect(selectionKey(["a", "b"], "2026-12-01", "2026-12-02")).not.toBe(k);
  });
  it("tidak mengubah array masukan", () => {
    const ids = ["b", "a"];
    selectionKey(ids, "x", "y");
    expect(ids).toEqual(["b", "a"]);
  });
});
describe("canPull", () => {
  it("hanya jika kunci sama dan tidak sibuk", () => {
    expect(canPull("k", "k", null)).toBe(true);
    expect(canPull("k", "k", "pull")).toBe(false);
    expect(canPull("k", "j", null)).toBe(false);
    expect(canPull(null, "k", null)).toBe(false);
  });
});
