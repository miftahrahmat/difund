import { getEnv } from "../env";
import { createGoogleSheetsGateway } from "../sheets/gateway";
import type { SheetsGateway } from "../sheets/gateway";
import { memoListTabs } from "../sheets/memoListTabs";
import { ConfigRepo } from "./repo";

export async function createConfigRepo(): Promise<ConfigRepo> {
  return (await createSheetsContext()).repo;
}

/**
 * Gateway Sheets dan repo konfigurasi yang memakai gateway yang sama. Dibuat per permintaan;
 * `listTabs` diingat selama umur gateway ini (lihat `memoListTabs`) untuk menghemat kuota.
 */
export async function createSheetsContext(): Promise<{ gw: SheetsGateway; repo: ConfigRepo }> {
  const gw = memoListTabs(await createGoogleSheetsGateway());
  return { gw, repo: new ConfigRepo(gw, getEnv().CONFIG_SPREADSHEET_ID) };
}
