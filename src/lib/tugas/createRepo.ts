import { AksiRepo } from "../aksi/repo";
import { createSheetsContext } from "../config/createRepo";
import type { ConfigRepo } from "../config/repo";
import type { SheetsGateway } from "../sheets/gateway";
import { getEnv } from "../env";
import { KontenRepo } from "../konten/repo";
import { LaporanRepo } from "../laporan/repo";
import { KeputusanRepo, RiwayatRepo, TugasRepo } from "./repo";

/** Satu gateway Sheets untuk semua repo keputusan, tugas, riwayat, laporan, konten, aksi, dan konfigurasi. */
export async function createKerjaRepo(): Promise<{
  keputusan: KeputusanRepo;
  tugas: TugasRepo;
  riwayat: RiwayatRepo;
  laporan: LaporanRepo;
  konten: KontenRepo;
  aksi: AksiRepo;
  config: ConfigRepo;
  /** Gateway yang sama dengan repo di atas (mis. untuk membaca biaya iklan). */
  sheets: SheetsGateway;
}> {
  const { gw, repo } = await createSheetsContext();
  const id = getEnv().CONFIG_SPREADSHEET_ID;
  return {
    keputusan: new KeputusanRepo(gw, id),
    tugas: new TugasRepo(gw, id),
    riwayat: new RiwayatRepo(gw, id),
    laporan: new LaporanRepo(gw, id),
    konten: new KontenRepo(gw, id),
    aksi: new AksiRepo(gw, id),
    config: repo,
    sheets: gw,
  };
}
