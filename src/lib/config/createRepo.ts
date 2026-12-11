import { getEnv } from "../env";
import { createGoogleSheetsGateway } from "../sheets/gateway";
import { ConfigRepo } from "./repo";

export async function createConfigRepo(): Promise<ConfigRepo> {
  const gw = await createGoogleSheetsGateway();
  return new ConfigRepo(gw, getEnv().CONFIG_SPREADSHEET_ID);
}
