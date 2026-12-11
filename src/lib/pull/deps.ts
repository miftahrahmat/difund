import { getEnv } from "../env";
import { ConfigRepo } from "../config/repo";
import { createGoogleSheetsGateway } from "../sheets/gateway";
import { fetchActiveCampaignIds, fetchDailyMeta, fetchReach } from "../meta/insights";
import { fetchDailyWeb } from "../metabase/card";
import type { PullDeps } from "./runPull";

export async function createPullDeps(): Promise<PullDeps> {
  const gw = await createGoogleSheetsGateway();
  const repo = new ConfigRepo(gw, getEnv().CONFIG_SPREADSHEET_ID);
  return {
    repo,
    gw,
    meta: { fetchDailyMeta, fetchReach, fetchActiveCampaignIds },
    web: { fetchDailyWeb },
    now: () => new Date(),
  };
}
