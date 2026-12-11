import { describe, expect, it } from "vitest";
import { readList } from "../../../src/app/(admin)/tarik/selection";

describe("readList", () => {
  it("mengembalikan array bila ada", () => {
    expect(readList({ preview: [1, 2] }, "preview")).toEqual([1, 2]);
  });
  it("null bila kunci hilang atau bukan array (mis. sesi berakhir)", () => {
    expect(readList({}, "preview")).toBeNull();
    expect(readList({ preview: "x" }, "preview")).toBeNull();
    expect(readList(null, "results")).toBeNull();
  });
});
