const JAM_PUTARAN = [8, 13, 19] as const;
const WIB_MS = 7 * 60 * 60 * 1000;

/** Putaran pekerja berikutnya (08.00, 13.00, 19.00 WIB). Tepat di jam putaran, yang berikutnya. */
export function putaranBerikutnya(now: Date): string {
  const wib = new Date(now.getTime() + WIB_MS);
  const menit = wib.getUTCHours() * 60 + wib.getUTCMinutes();
  const jam = JAM_PUTARAN.find((j) => j * 60 > menit);
  if (jam !== undefined) return `±${String(jam).padStart(2, "0")}.00`;
  return "besok ±08.00";
}
