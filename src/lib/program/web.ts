/**
 * Situs tujuan iklan yang kodenya bisa dikerjakan agen developer. Host di luar daftar ini tidak punya repo:
 * agen developer tidak mengerjakan tugas web untuk program itu.
 */
const REPO_WEB: Record<string, string> = {
  "ads.amalsholeh.com": "miftahrahmat/rutin-subuh",
};

export type WebProgram = { url: string; host: string; repo: string | null };

/** Repo situs dari URL tujuan iklan program; `repo` null bila host tidak dikenal atau URL rusak. */
export function webProgram(url: string): WebProgram {
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return { url, host: "", repo: null };
  }
  return { url, host, repo: REPO_WEB[host] ?? null };
}
