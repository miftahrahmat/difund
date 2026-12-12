import type { Program } from "../config/types";
import { safeMessage } from "../safeMessage";
import { getJson, graphUrl } from "./graph";

export type AksesMeta = {
  izin: { adsManagement: boolean } | { galat: string };
  page: { nama: string } | { galat: string } | null;
  instagram: { username: string } | { galat: string } | null;
};

async function tangkap<T>(fn: () => Promise<T>): Promise<T | { galat: string }> {
  try {
    return await fn();
  } catch (e) {
    return { galat: safeMessage(e) };
  }
}

/** Pemeriksaan baca-saja: izin token, Page, dan akun Instagram. Tiap bagian berdiri sendiri. */
export async function periksaAksesMeta(
  p: Pick<Program, "metaPageId" | "metaIgUserId">,
  fetchImpl: typeof fetch = fetch,
): Promise<AksesMeta> {
  const [izin, page, instagram] = await Promise.all([
    tangkap(async () => {
      const body = (await getJson(graphUrl("me/permissions", {}), fetchImpl)) as {
        data?: { permission?: string; status?: string }[];
      };
      return {
        adsManagement: (body.data ?? []).some(
          (d) => d.permission === "ads_management" && d.status === "granted",
        ),
      };
    }),
    p.metaPageId
      ? tangkap(async () => {
          const body = (await getJson(graphUrl(p.metaPageId, { fields: "name" }), fetchImpl)) as { name?: string };
          return { nama: body.name ?? p.metaPageId };
        })
      : Promise.resolve(null),
    p.metaIgUserId
      ? tangkap(async () => {
          const body = (await getJson(graphUrl(p.metaIgUserId, { fields: "username" }), fetchImpl)) as {
            username?: string;
          };
          return { username: body.username ?? p.metaIgUserId };
        })
      : Promise.resolve(null),
  ]);
  return { izin, page, instagram };
}
