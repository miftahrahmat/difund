import { getEnv } from "../env";
import { createGoogleSheetsGateway } from "../sheets/gateway";
import type { SheetsGateway } from "../sheets/gateway";
import { ConfigRepo } from "./repo";

export async function createConfigRepo(): Promise<ConfigRepo> {
  return (await createSheetsContext()).repo;
}

/** Gateway Sheets dan repo konfigurasi yang memakai gateway yang sama. */
export async function createSheetsContext(): Promise<{ gw: SheetsGateway; repo: ConfigRepo }> {
  const gw = await createGoogleSheetsGateway();
  return { gw, repo: new ConfigRepo(gw, getEnv().CONFIG_SPREADSHEET_ID) };
}
