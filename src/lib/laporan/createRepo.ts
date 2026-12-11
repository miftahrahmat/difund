import { ConfigRepo } from "../config/repo";
import { getEnv } from "../env";
import { createGoogleSheetsGateway } from "../sheets/gateway";
import { LaporanRepo } from "./repo";

/** Satu gateway Sheets untuk repo laporan dan repo konfigurasi. */
export async function createLaporanRepo(): Promise<{
  laporan: LaporanRepo;
  config: ConfigRepo;
}> {
  const gw = await createGoogleSheetsGateway();
  const id = getEnv().CONFIG_SPREADSHEET_ID;
  return { laporan: new LaporanRepo(gw, id), config: new ConfigRepo(gw, id) };
}
