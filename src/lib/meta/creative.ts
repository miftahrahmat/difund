export const CTA_META = ["DONATE_NOW", "LEARN_MORE", "SIGN_UP"] as const;
export type CtaMeta = (typeof CTA_META)[number];

/**
 * Field form untuk POST adcreatives. Dua ukuran (feed + story) memakai
 * placement asset customization; satu ukuran memakai link_data biasa.
 */
export function susunCreative(a: {
  nama: string;
  pageId: string;
  igUserId: string;
  hashFeed: string | null;
  hashStory: string | null;
  teks: { utama: string; judul: string; deskripsi: string };
  url: string;
  cta: CtaMeta;
}): Record<string, string> {
  if (!a.hashFeed && !a.hashStory) {
    throw new Error("Creative butuh minimal satu gambar (feed atau story).");
  }
  const story: Record<string, unknown> = { page_id: a.pageId };
  if (a.igUserId) story.instagram_user_id = a.igUserId;

  if (a.hashFeed && a.hashStory) {
    const lab = [{ name: "feed" }, { name: "story" }];
    const feedSpec: Record<string, unknown> = {
      ad_formats: ["SINGLE_IMAGE"],
      optimization_type: "PLACEMENT",
      images: [
        { hash: a.hashFeed, adlabels: [{ name: "feed" }] },
        { hash: a.hashStory, adlabels: [{ name: "story" }] },
      ],
      bodies: [{ text: a.teks.utama, adlabels: lab }],
      titles: [{ text: a.teks.judul, adlabels: lab }],
      link_urls: [{ website_url: a.url, adlabels: lab }],
      call_to_action_types: [a.cta],
      asset_customization_rules: [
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
      ],
    };
    if (a.teks.deskripsi) {
      feedSpec.descriptions = [{ text: a.teks.deskripsi, adlabels: lab }];
    }
    return {
      name: a.nama,
      object_story_spec: JSON.stringify(story),
      asset_feed_spec: JSON.stringify(feedSpec),
    };
  }

  story.link_data = {
    image_hash: (a.hashFeed ?? a.hashStory) as string,
    link: a.url,
    message: a.teks.utama,
    name: a.teks.judul,
    description: a.teks.deskripsi,
    call_to_action: { type: a.cta, value: { link: a.url } },
  };
  return { name: a.nama, object_story_spec: JSON.stringify(story) };
}
