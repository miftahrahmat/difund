import { describe, expect, it } from "vitest";
import { webProgram } from "../../../src/lib/program/web";

describe("webProgram", () => {
  it("ads.amalsholeh.com → rutin-subuh, tanpa peduli huruf besar dan path", () => {
    expect(webProgram("https://ADS.amalsholeh.com/sedekah?x=1")).toEqual({
      url: "https://ADS.amalsholeh.com/sedekah?x=1",
      host: "ads.amalsholeh.com",
      repo: "miftahrahmat/rutin-subuh",
    });
  });
  it("host lain atau URL rusak → repo null", () => {
    expect(webProgram("https://www.amalsholeh.com/sudan").repo).toBeNull();
    expect(webProgram("bukan url")).toEqual({ url: "bukan url", host: "", repo: null });
  });
});
