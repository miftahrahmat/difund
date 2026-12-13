import { describe, expect, it } from "vitest";
import { labelPenempatan } from "../../../src/lib/meta/posisi";
import { fieldPenempatan, ringkasTarget, terapkanTarget } from "../../../src/lib/meta/target";

const LAMA = {
  geo_locations: { countries: ["ID"] },
  age_min: 25,
  age_max: 65,
  flexible_spec: [{ interests: [{ id: "1" }] }],
  publisher_platforms: ["facebook", "instagram", "audience_network"],
  facebook_positions: ["feed", "facebook_reels"],
  instagram_positions: ["stream", "story"],
  audience_network_positions: ["classic"],
  targeting_automation: { advantage_audience: 1, individual_setting: { age: 1 } },
};

describe("fieldPenempatan", () => {
  it("otomatis kosong; platform penuh; daftar posisi dikelompokkan per platform", () => {
    expect(fieldPenempatan("otomatis")).toEqual({});
    expect(fieldPenempatan("facebook")).toEqual({ publisher_platforms: ["facebook"] });
    expect(fieldPenempatan(["instagram_feed", "facebook_reels", "instagram_reels"])).toEqual({
      publisher_platforms: ["instagram", "facebook"],
      instagram_positions: ["stream", "reels"],
      facebook_positions: ["facebook_reels"],
    });
  });
});

describe("terapkanTarget", () => {
  it("penempatan saja: posisi lama diganti, Audience Network hilang, audiens dan Advantage+ tetap", () => {
    const t = terapkanTarget(LAMA, { penempatan: ["facebook_reels", "instagram_feed"] });
    expect(t).toEqual({
      geo_locations: { countries: ["ID"] },
      age_min: 25,
      age_max: 65,
      flexible_spec: [{ interests: [{ id: "1" }] }],
      targeting_automation: LAMA.targeting_automation,
      publisher_platforms: ["facebook", "instagram"],
      facebook_positions: ["facebook_reels"],
      instagram_positions: ["stream"],
    });
  });
  it("umur dan gender: Advantage+ audience dimatikan, pengaturan lain targeting_automation tetap", () => {
    const t = terapkanTarget(LAMA, { umurMaks: 44, gender: "pria" });
    expect(t).toMatchObject({ age_min: 25, age_max: 44, genders: [1] });
    expect(t.targeting_automation).toEqual({ advantage_audience: 0, individual_setting: { age: 1 } });
    expect(terapkanTarget({ ...LAMA, genders: [2] }, { gender: "semua" }).genders).toBeUndefined();
  });
  it("penempatan otomatis menghapus semua field penempatan", () => {
    const t = terapkanTarget(LAMA, { penempatan: "otomatis" });
    expect(t.publisher_platforms).toBeUndefined();
    expect(t.audience_network_positions).toBeUndefined();
  });
});

describe("ringkasTarget dan labelPenempatan", () => {
  it("ringkasan terbaca manusia", () => {
    expect(ringkasTarget(LAMA)).toEqual({
      umur: "25–65+",
      gender: "Semua",
      penempatan: "Facebook Feed, Facebook Reels, Instagram Feed, Instagram Stories, Audience Network",
    });
    expect(ringkasTarget({ age_min: 25, age_max: 44, genders: [2] })).toEqual({
      umur: "25–44",
      gender: "Wanita",
      penempatan: "Otomatis (Advantage+)",
    });
  });
  it("label penempatan rencana", () => {
    expect(labelPenempatan("otomatis")).toBe("Otomatis (Advantage+)");
    expect(labelPenempatan(["facebook_reels", "instagram_feed"])).toBe("Facebook Reels, Instagram Feed");
  });
});
