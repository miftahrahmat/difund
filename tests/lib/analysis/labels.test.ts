import { describe, expect, it } from "vitest";
import { ctaLabel, genderLabel, placementLabel, rankingLabel } from "../../../src/lib/analysis/labels";

describe("labels", () => {
  it("rankingLabel", () => {
    expect(rankingLabel("ABOVE_AVERAGE")).toBe("Di atas rata-rata");
    expect(rankingLabel("AVERAGE")).toBe("Rata-rata");
    expect(rankingLabel("BELOW_AVERAGE_20")).toBe("Di bawah rata-rata (20% terbawah)");
    expect(rankingLabel("UNKNOWN")).toBe("–");
    expect(rankingLabel("")).toBe("–");
  });
  it("genderLabel", () => {
    expect(genderLabel("male")).toBe("Laki-laki");
    expect(genderLabel("female")).toBe("Perempuan");
    expect(genderLabel("unknown")).toBe("Tidak diketahui");
  });
  it("placementLabel", () => {
    expect(placementLabel("facebook", "facebook_reels")).toBe("Facebook · Reels");
    expect(placementLabel("instagram", "instagram_stories")).toBe("Instagram · Stories");
    expect(placementLabel("audience_network", "an_classic")).toBe("Audience Network · An Classic");
  });
  it("ctaLabel", () => {
    expect(ctaLabel("DONATE_NOW")).toBe("Donasi Sekarang");
    expect(ctaLabel("LEARN_MORE")).toBe("Selengkapnya");
    expect(ctaLabel("SOMETHING_NEW")).toBe("Something New");
    expect(ctaLabel("")).toBe("–");
  });
});
