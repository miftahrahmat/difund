import type { Program } from "../config/types";
import type { ISODate } from "../dates";
import { monthTabs, readMonth, type DayData } from "../report/readMonth";
import type { SheetsGateway } from "../sheets/gateway";

export type Budget = { total: number; terpakai: number; sisa: number; sejak: ISODate; sampai: ISODate | null };

type Hari = { date: ISODate; biaya: number };

export function hitungBudget(total: number | null, mulai: ISODate | "", hari: Hari[]): Budget | null {
  if (total === null || mulai === "") return null;
  let jumlah = 0;
  let sampai: ISODate | null = null;
  for (const h of hari) {
    if (h.date < mulai) continue;
    jumlah += h.biaya;
    if (h.biaya > 0 && (sampai === null || h.date > sampai)) sampai = h.date;
  }
  const terpakai = Math.round(jumlah);
  return { total, terpakai, sisa: total - terpakai, sejak: mulai, sampai };
}

/** Angka harian dari tab bulan yang bulannya >= bulan `mulai` (hari sebelum `mulai` di bulan itu ikut). */
export async function bacaHariSejak(gw: SheetsGateway, spreadsheetId: string, mulai: ISODate): Promise<DayData[]> {
  const awal = `${mulai.slice(0, 8)}01`;
  const tabs = monthTabs(await gw.listTabs(spreadsheetId)).filter((t) => t.month >= awal);
  const bulan = await Promise.all(tabs.map((t) => readMonth(gw, spreadsheetId, t)));
  return bulan.flatMap((m) => m.days);
}

/** Biaya harian dari tab bulan yang bulannya >= bulan `mulai`. */
export async function bacaBiayaSejak(gw: SheetsGateway, spreadsheetId: string, mulai: ISODate): Promise<Hari[]> {
  return (await bacaHariSejak(gw, spreadsheetId, mulai)).map((d) => ({ date: d.date, biaya: d.biaya }));
}

/** Sisa budget iklan program (null bila budget atau tanggal mulai belum diisi). Galat bacaan diteruskan. */
export function sisaBudgetDari(gw: SheetsGateway): (p: Program) => Promise<number | null> {
  return async (p) => {
    const mulai = p.tanggalMulaiIklan;
    if (p.budgetIklan === null || mulai === "") return null;
    const hari = await bacaBiayaSejak(gw, p.spreadsheetId, mulai);
    return hitungBudget(p.budgetIklan, mulai, hari)?.sisa ?? null;
  };
}
