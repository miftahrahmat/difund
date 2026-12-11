import type { ConfigRepo } from "../config/repo";
import type { LogEntry, Program } from "../config/types";
import { GoogleNotConnectedError } from "../google/client";
import { safeMessage } from "../safeMessage";
import { daysInMonth, eachDate, monthTabName, yesterdayJakarta, type ISODate } from "../dates";
import type {
  fetchAccountTimezone,
  fetchActiveCampaignIds,
  fetchDailyMeta,
  fetchReach,
} from "../meta/insights";
import type { fetchDailyWeb } from "../metabase/card";
import { diffCount, writeRows } from "../report/monthTab";
import { buildRows, type DailyRow } from "../report/rows";
import type { SheetsGateway } from "../sheets/gateway";

export type PullDeps = {
  repo: ConfigRepo;
  gw: SheetsGateway;
  meta: {
    fetchDailyMeta: typeof fetchDailyMeta;
    fetchReach: typeof fetchReach;
    fetchActiveCampaignIds: typeof fetchActiveCampaignIds;
    fetchAccountTimezone: typeof fetchAccountTimezone;
  };
  web: { fetchDailyWeb: typeof fetchDailyWeb };
  now: () => Date;
};

export type PullRequest =
  | { mode: "terjadwal" }
  | { mode: "manual"; programIds: string[]; since: ISODate; until: ISODate };

export type ProgramResult = {
  programId: string;
  status: "berhasil" | "gagal" | "dilewati";
  pesan: string;
  rowsWritten: number;
};

const NO_CAMPAIGN = "Belum ada kampanye yang dipetakan";

function skip(programId: string, pesan: string): ProgramResult {
  return { programId, status: "dilewati", pesan, rowsWritten: 0 };
}

function fail(programId: string, err: unknown): ProgramResult {
  return { programId, status: "gagal", pesan: safeMessage(err), rowsWritten: 0 };
}

async function fetchRows(
  program: Program,
  campaignIds: string[],
  since: ISODate,
  until: ISODate,
  deps: PullDeps,
): Promise<{ dates: ISODate[]; rows: DailyRow[] }> {
  const dates = eachDate(since, until);
  const meta = await deps.meta.fetchDailyMeta({
    adAccountId: program.metaAdAccountId,
    campaignIds,
    resultActionType: program.metaResultActionType,
    since,
    until,
  });
  const web = [];
  for (const cardId of program.metabaseCardIds) {
    web.push(
      ...(await deps.web.fetchDailyWeb({
        cardId,
        // Slug program = isian khusus di Pengaturan, atau ID program bila kosong.
        programParam: program.metabaseProgramParam || program.id,
        since,
        until,
      })),
    );
  }
  // buildRows menjumlahkan entri ganda per tanggal, jadi gabungan kartu cukup digabung.
  return { dates, rows: buildRows(dates, meta, web) };
}

async function monthlyReach(
  program: Program,
  campaignIds: string[],
  dates: ISODate[],
  deps: PullDeps,
): Promise<Map<string, number>> {
  const yesterday = yesterdayJakarta(deps.now());
  const months = new Map<string, ISODate>();
  for (const d of dates) {
    const tab = monthTabName(d);
    if (!months.has(tab)) months.set(tab, d);
  }
  const out = new Map<string, number>();
  for (const [tab, sample] of months) {
    const first = `${sample.slice(0, 7)}-01`;
    const last = `${sample.slice(0, 7)}-${String(daysInMonth(sample)).padStart(2, "0")}`;
    const until = last < yesterday ? last : yesterday;
    out.set(
      tab,
      await deps.meta.fetchReach({
        adAccountId: program.metaAdAccountId,
        campaignIds,
        since: first,
        until,
      }),
    );
  }
  return out;
}

const JAKARTA = "Asia/Jakarta";

/** Peringatan (bukan penghalang) bila akun iklan tidak memakai zona waktu WIB. */
async function timezoneWarning(program: Program, deps: PullDeps): Promise<string> {
  let tz: string;
  try {
    tz = await deps.meta.fetchAccountTimezone(program.metaAdAccountId);
  } catch {
    return "";
  }
  return tz && tz !== JAKARTA ? ` (Perhatian: zona waktu akun iklan ${tz}, bukan ${JAKARTA})` : "";
}

async function pullOne(
  program: Program,
  since: ISODate,
  until: ISODate,
  campaignIds: string[],
  deps: PullDeps,
): Promise<ProgramResult> {
  const { dates, rows } = await fetchRows(program, campaignIds, since, until, deps);
  const reach = await monthlyReach(program, campaignIds, dates, deps);
  await writeRows(deps.gw, program.spreadsheetId, rows, reach);
  const warning = await timezoneWarning(program, deps);
  return {
    programId: program.id,
    status: "berhasil",
    pesan: `${rows.length} hari ditulis${warning}`,
    rowsWritten: rows.length,
  };
}

export async function runPull(req: PullRequest, deps: PullDeps): Promise<ProgramResult[]> {
  const yesterday = yesterdayJakarta(deps.now());
  const since = req.mode === "manual" ? req.since : yesterday;
  const until = req.mode === "manual" ? req.until : yesterday;
  const results: ProgramResult[] = [];

  try {
    const programs = await deps.repo.listPrograms();
    const targets: { id: string; program?: Program }[] =
      req.mode === "manual"
        ? req.programIds.map((id) => ({ id, program: programs.find((p) => p.id === id) }))
        : programs.filter((p) => p.aktif).map((p) => ({ id: p.id, program: p }));

    for (const { id, program } of targets) {
      if (!program) {
        results.push(fail(id, new Error("Program tidak ditemukan")));
        continue;
      }
      try {
        const campaignIds = (await deps.repo.listKampanye(program.id)).map((k) => k.metaCampaignId);
        if (campaignIds.length === 0) {
          results.push(skip(program.id, NO_CAMPAIGN));
          continue;
        }
        if (req.mode === "terjadwal") {
          const active = await deps.meta.fetchActiveCampaignIds({
            adAccountId: program.metaAdAccountId,
            campaignIds,
            date: yesterday,
          });
          if (active.length === 0) {
            results.push(skip(program.id, "Tidak ada kampanye aktif"));
            continue;
          }
        }
        results.push(await pullOne(program, since, until, campaignIds, deps));
      } catch (err) {
        results.push(fail(program.id, err));
      }
    }
  } catch (err) {
    // Token Google kedaluwarsa/dicabut: Log juga tidak bisa ditulis. Lempar supaya
    // API membalas 409 dan dashboard menampilkan banner login ulang.
    if (err instanceof GoogleNotConnectedError) {
      console.error(`Tarikan ${req.mode} dibatalkan: ${err.message}`);
      throw err;
    }
    // Kegagalan membaca konfigurasi: tidak ada program yang bisa diproses.
    results.push(fail("-", err));
  }

  // Tarikan terjadwal selalu meninggalkan jejak di Log, supaya Beranda bisa
  // membedakan "tidak ada yang diproses" dari "tidak berjalan sama sekali".
  if (req.mode === "terjadwal" && results.length === 0) {
    results.push(skip("-", "Tidak ada program aktif"));
  }

  const waktu = deps.now().toISOString();
  const entries: LogEntry[] = results.map((r) => ({
    waktu,
    jenis: req.mode,
    programId: r.programId,
    tanggalMulai: since,
    tanggalSelesai: until,
    status: r.status,
    pesan: r.pesan,
  }));
  try {
    await deps.repo.appendLog(entries);
  } catch (err) {
    console.error(`Gagal menulis Log: ${safeMessage(err)}`);
  }
  return results;
}

export async function previewPull(
  req: Extract<PullRequest, { mode: "manual" }>,
  deps: PullDeps,
): Promise<{ programId: string; changedCells: number; error?: string }[]> {
  const out: { programId: string; changedCells: number; error?: string }[] = [];
  let programs: Program[];
  try {
    programs = await deps.repo.listPrograms();
  } catch (err) {
    if (err instanceof GoogleNotConnectedError) throw err;
    return req.programIds.map((programId) => ({ programId, changedCells: 0, error: safeMessage(err) }));
  }
  for (const id of req.programIds) {
    const program = programs.find((p) => p.id === id);
    if (!program) {
      out.push({ programId: id, changedCells: 0, error: "Program tidak ditemukan" });
      continue;
    }
    try {
      const campaignIds = (await deps.repo.listKampanye(id)).map((k) => k.metaCampaignId);
      if (campaignIds.length === 0) {
        out.push({ programId: id, changedCells: 0, error: NO_CAMPAIGN });
        continue;
      }
      const { rows } = await fetchRows(program, campaignIds, req.since, req.until, deps);
      out.push({
        programId: id,
        changedCells: await diffCount(deps.gw, program.spreadsheetId, rows),
      });
    } catch (err) {
      out.push({ programId: id, changedCells: 0, error: safeMessage(err) });
    }
  }
  return out;
}
