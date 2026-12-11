import { createSheetsContext } from "../config/createRepo";
import type { ConfigRepo } from "../config/repo";
import { getEnv } from "../env";
import { LaporanRepo } from "./repo";

/** Satu gateway Sheets untuk repo laporan dan repo konfigurasi. */
export async function createLaporanRepo(): Promise<{
  laporan: LaporanRepo;
  config: ConfigRepo;
}> {
  const { gw, repo } = await createSheetsContext();
  return { laporan: new LaporanRepo(gw, getEnv().CONFIG_SPREADSHEET_ID), config: repo };
}
