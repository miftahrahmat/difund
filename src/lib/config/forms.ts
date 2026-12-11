import type { Kampanye, Program } from "./types";

type Result = { ok: true; program: Program } | { ok: false; error: string };

const field = (fd: FormData, key: string): string => {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
};

function extractSpreadsheetId(raw: string): string | null {
  const m = /\/spreadsheets\/d\/([A-Za-z0-9_-]+)/.exec(raw);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]+$/.test(raw) ? raw : null;
}

export function parseProgramForm(fd: FormData): Result {
  const id = field(fd, "id");
  if (!id) return { ok: false, error: "ID program wajib diisi" };
  if (!/^[a-z0-9-]+$/.test(id)) {
    return { ok: false, error: "ID program hanya boleh huruf kecil, angka, dan tanda hubung (-)" };
  }
  const nama = field(fd, "nama");
  if (!nama) return { ok: false, error: "Nama program wajib diisi" };

  const sheetRaw = field(fd, "spreadsheet_url");
  if (!sheetRaw) return { ok: false, error: "Spreadsheet wajib diisi (tautan atau ID)" };
  const spreadsheetId = extractSpreadsheetId(sheetRaw);
  if (!spreadsheetId) return { ok: false, error: "Spreadsheet tidak dikenali. Tempel tautan Google Sheets atau ID-nya" };

  const metaAdAccountId = field(fd, "meta_ad_account_id").replace(/^act_/, "");
  if (!/^\d+$/.test(metaAdAccountId)) {
    return { ok: false, error: "ID akun iklan Meta harus berupa angka (boleh diawali act_)" };
  }
  const metaResultActionType = field(fd, "meta_result_action_type");
  if (!metaResultActionType) return { ok: false, error: "Tipe aksi hasil Meta wajib diisi" };

  const parts = field(fd, "metabase_card_ids").split(",").map((s) => s.trim());
  if (parts.some((p) => !/^\d+$/.test(p) || Number(p) <= 0)) {
    return { ok: false, error: "ID question Metabase harus berupa angka positif, pisahkan dengan koma" };
  }

  return {
    ok: true,
    program: {
      id,
      nama,
      spreadsheetId,
      metaAdAccountId,
      metaResultActionType,
      metabaseCardIds: parts.map(Number),
      metabaseProgramParam: field(fd, "metabase_program_param"),
      aktif: fd.get("aktif") === "on",
    },
  };
}

/** Satu kampanye per baris: `id` atau `id,nama`. Baris kosong diabaikan. */
export function parseKampanyeText(programId: string, raw: string): Kampanye[] {
  const out: Kampanye[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const i = t.indexOf(",");
    const metaCampaignId = (i === -1 ? t : t.slice(0, i)).trim();
    if (!metaCampaignId) continue;
    out.push({ programId, metaCampaignId, nama: i === -1 ? "" : t.slice(i + 1).trim() });
  }
  return out;
}
