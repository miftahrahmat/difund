import { createSheetsContext } from "../config/createRepo";
import type { ConfigRepo } from "../config/repo";
import { getEnv } from "../env";
import { KontenRepo } from "../konten/repo";
import { LaporanRepo } from "../laporan/repo";
import { KeputusanRepo, RiwayatRepo, TugasRepo } from "./repo";

/** Satu gateway Sheets untuk semua repo keputusan, tugas, riwayat, laporan, dan konfigurasi. */
export async function createKerjaRepo(): Promise<{
  keputusan: KeputusanRepo;
  tugas: TugasRepo;
  riwayat: RiwayatRepo;
  laporan: LaporanRepo;
  konten: KontenRepo;
  config: ConfigRepo;
}> {
  const { gw, repo } = await createSheetsContext();
  const id = getEnv().CONFIG_SPREADSHEET_ID;
  return {
    keputusan: new KeputusanRepo(gw, id),
    tugas: new TugasRepo(gw, id),
    riwayat: new RiwayatRepo(gw, id),
    laporan: new LaporanRepo(gw, id),
    konten: new KontenRepo(gw, id),
    config: repo,
  };
}
