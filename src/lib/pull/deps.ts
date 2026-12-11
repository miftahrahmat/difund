import { createConfigRepo } from "../config/createRepo";
import { createGoogleSheetsGateway } from "../sheets/gateway";
import {
  fetchAccountTimezone,
  fetchActiveCampaignIds,
  fetchDailyMeta,
  fetchReach,
} from "../meta/insights";
import { fetchDailyWeb } from "../metabase/card";
import type { PullDeps } from "./runPull";

export async function createPullDeps(): Promise<PullDeps> {
  const gw = await createGoogleSheetsGateway();
  const repo = await createConfigRepo();
  return {
    repo,
    gw,
    meta: { fetchDailyMeta, fetchReach, fetchActiveCampaignIds, fetchAccountTimezone },
    web: { fetchDailyWeb },
    now: () => new Date(),
  };
}
