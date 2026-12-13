import type { ISODate } from "../dates";
import type { Kampanye, Program } from "./types";

type Result = { ok: true; program: Program } | { ok: false; error: string };

export function isValidDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const field = (fd: FormData, key: string): string => {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
};

function extractSpreadsheetId(raw: string): string | null {
  const m = /\/spreadsheets\/d\/([A-Za-z0-9_-]+)/.exec(raw);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]+$/.test(raw) ? raw : null;
}

export function extractDriveFolderId(raw: string): string | null {
  const m = /\/folders\/([A-Za-z0-9_-]+)/.exec(raw) ?? /[?&]id=([A-Za-z0-9_-]+)/.exec(raw);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{10,}$/.test(raw) ? raw : null;
}

export function parseRupiah(raw: string): number | null | "salah" {
  const s = raw.replace(/rp/gi, "").replace(/[\s.]/g, "");
  if (s === "") return null;
  return /^\d+$/.test(s) ? Number(s) : "salah";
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

  const budgetIklan = parseRupiah(field(fd, "budget_iklan"));
  if (budgetIklan === "salah") return { ok: false, error: "Budget iklan harus berupa angka rupiah" };

  const tanggalMulaiIklan = field(fd, "tanggal_mulai_iklan");
  if (tanggalMulaiIklan && !isValidDate(tanggalMulaiIklan)) {
    return { ok: false, error: "Tanggal mulai iklan tidak valid" };
  }

  const linkKonten = field(fd, "link_konten");
  let folderKontenId = "";
  if (linkKonten) {
    const id = extractDriveFolderId(linkKonten);
    if (!id) return { ok: false, error: "Link konten tidak dikenali. Tempel tautan folder Google Drive" };
    folderKontenId = id;
  }

  const metaPageId = field(fd, "meta_page_id");
  if (metaPageId && !/^\d+$/.test(metaPageId)) return { ok: false, error: "ID Page Facebook harus berupa angka" };
  const metaIgUserId = field(fd, "meta_ig_user_id");
  if (metaIgUserId && !/^\d+$/.test(metaIgUserId)) return { ok: false, error: "ID akun Instagram harus berupa angka" };
  const urlTujuanMentah = field(fd, "url_tujuan");
  let urlTujuan = "";
  if (urlTujuanMentah) {
    try {
      const u = new URL(urlTujuanMentah);
      if (u.protocol !== "https:") throw new Error("bukan https");
      urlTujuan = u.toString();
    } catch {
      return { ok: false, error: "URL tujuan harus berupa alamat https:// yang valid" };
    }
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
      namaMitra: field(fd, "nama_mitra"),
      // Logo hanya diubah lewat unggah logo; saveProgram mempertahankan nilai lama.
      logoFileId: "",
      budgetIklan,
      tanggalMulaiIklan: tanggalMulaiIklan as ISODate | "",
      folderKontenId,
      metaPageId,
      metaIgUserId,
      urlTujuan,
      agenUbahLangsung: fd.get("agen_ubah_langsung") === "on",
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
