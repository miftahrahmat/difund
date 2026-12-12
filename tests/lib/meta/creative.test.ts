import { describe, expect, it } from "vitest";
import { susunCreative } from "../../../src/lib/meta/creative";

const dasar = {
  nama: "Difund tgs_1 v2",
  pageId: "P",
  igUserId: "I",
  hashFeed: "HF" as string | null,
  hashStory: "HS" as string | null,
  teks: { utama: "Teks utama", judul: "Judul", deskripsi: "Desk" },
  url: "https://www.amalsholeh.com/x",
  cta: "DONATE_NOW" as const,
};

describe("susunCreative", () => {
  it("dua ukuran memakai asset_feed_spec", () => {
    const f = susunCreative(dasar);
    expect(f.name).toBe("Difund tgs_1 v2");
    expect(JSON.parse(f.object_story_spec)).toEqual({ page_id: "P", instagram_user_id: "I" });
    const a = JSON.parse(f.asset_feed_spec);
    expect(a.ad_formats).toEqual(["SINGLE_IMAGE"]);
    expect(a.optimization_type).toBe("PLACEMENT");
    expect(a.images).toEqual([
      { hash: "HF", adlabels: [{ name: "feed" }] },
      { hash: "HS", adlabels: [{ name: "story" }] },
    ]);
    const lab = [{ name: "feed" }, { name: "story" }];
    expect(a.bodies).toEqual([{ text: "Teks utama", adlabels: lab }]);
    expect(a.titles).toEqual([{ text: "Judul", adlabels: lab }]);
    expect(a.link_urls).toEqual([{ website_url: dasar.url, adlabels: lab }]);
    expect(a.descriptions).toBeDefined();
    expect(a.call_to_action_types).toEqual(["DONATE_NOW"]);
    expect(a.asset_customization_rules).toEqual([
      {
        customization_spec: {
          publisher_platforms: ["facebook", "instagram"],
          facebook_positions: ["feed"],
          instagram_positions: ["stream"],
        },
        image_label: { name: "feed" },
      },
      {
        customization_spec: {
          publisher_platforms: ["facebook", "instagram"],
          facebook_positions: ["story"],
          instagram_positions: ["story"],
        },
        image_label: { name: "story" },
      },
    ]);
  });
  it("tanpa deskripsi, descriptions tidak ada", () => {
    const f = susunCreative({ ...dasar, teks: { ...dasar.teks, deskripsi: "" } });
    expect(JSON.parse(f.asset_feed_spec).descriptions).toBeUndefined();
  });
  it("satu ukuran memakai link_data", () => {
    const f = susunCreative({ ...dasar, hashStory: null });
    expect(f.asset_feed_spec).toBeUndefined();
    expect(JSON.parse(f.object_story_spec).link_data).toEqual({
      image_hash: "HF",
      link: dasar.url,
      message: "Teks utama",
      name: "Judul",
      description: "Desk",
      call_to_action: { type: "DONATE_NOW", value: { link: dasar.url } },
    });
  });
  it("hanya story juga link_data", () => {
    const f = susunCreative({ ...dasar, hashFeed: null });
    expect(JSON.parse(f.object_story_spec).link_data.image_hash).toBe("HS");
  });
  it("igUserId kosong", () => {
    const f = susunCreative({ ...dasar, igUserId: "" });
    expect(JSON.parse(f.object_story_spec)).not.toHaveProperty("instagram_user_id");
  });
  it("tanpa hash melempar", () => {
    expect(() => susunCreative({ ...dasar, hashFeed: null, hashStory: null })).toThrow();
  });
});
