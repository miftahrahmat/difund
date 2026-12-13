/** Pilihan target ad set tanpa ketergantungan server, agar bisa dipakai komponen klien. */

export const GENDER_ADSET = ["semua", "pria", "wanita"] as const;
export type GenderAdset = (typeof GENDER_ADSET)[number];

/** Posisi yang boleh dipilih; Audience Network dan Messenger sengaja tidak ada (tidak dipakai bila penempatan dipilih). */
export const POSISI: Record<string, { platform: "facebook" | "instagram"; meta: string; label: string }> = {
  facebook_feed: { platform: "facebook", meta: "feed", label: "Facebook Feed" },
  facebook_reels: { platform: "facebook", meta: "facebook_reels", label: "Facebook Reels" },
  facebook_story: { platform: "facebook", meta: "story", label: "Facebook Stories" },
  facebook_video_feeds: { platform: "facebook", meta: "video_feeds", label: "Facebook Video Feeds" },
  facebook_marketplace: { platform: "facebook", meta: "marketplace", label: "Facebook Marketplace" },
  facebook_search: { platform: "facebook", meta: "search", label: "Facebook Search" },
  facebook_profile_feed: { platform: "facebook", meta: "profile_feed", label: "Facebook Profile Feed" },
  facebook_instream_video: { platform: "facebook", meta: "instream_video", label: "Facebook In-stream Video" },
  instagram_feed: { platform: "instagram", meta: "stream", label: "Instagram Feed" },
  instagram_story: { platform: "instagram", meta: "story", label: "Instagram Stories" },
  instagram_reels: { platform: "instagram", meta: "reels", label: "Instagram Reels" },
  instagram_explore: { platform: "instagram", meta: "explore", label: "Instagram Explore" },
  instagram_explore_home: { platform: "instagram", meta: "explore_home", label: "Instagram Explore Home" },
  instagram_profile_feed: { platform: "instagram", meta: "profile_feed", label: "Instagram Profile Feed" },
  instagram_search: { platform: "instagram", meta: "ig_search", label: "Instagram Search" },
};
export const NAMA_POSISI = Object.keys(POSISI) as [string, ...string[]];

/** `otomatis` (Advantage+ placements), satu platform penuh, atau daftar posisi. */
export type Penempatan = "otomatis" | "instagram" | "facebook" | string[];

/** Label penempatan rencana untuk kartu. */
export function labelPenempatan(p: Penempatan): string {
  if (p === "otomatis") return "Otomatis (Advantage+)";
  if (p === "instagram") return "Instagram saja";
  if (p === "facebook") return "Facebook saja";
  return p.map((x) => POSISI[x]?.label ?? x).join(", ");
}
