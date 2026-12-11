import { addDays, type ISODate } from "../dates";
import { bagi } from "../format";
import type { AdPerf } from "../meta/ads";

export const FATIGUE_MIN_FREQUENCY = 3;
export const FATIGUE_CTR_DROP = 0.2;
export const FATIGUE_MIN_IMPRESSIONS = 1000;

type Window = { since: ISODate; until: ISODate };

export function fatigueWindows(until: ISODate): { recent: Window; previous: Window } {
  return {
    recent: { since: addDays(until, -6), until },
    previous: { since: addDays(until, -13), until: addDays(until, -7) },
  };
}

export type FatigueCheck = {
  lelah: boolean;
  frekuensi: number;
  ctrBaru: number | null;
  ctrSebelumnya: number | null;
  turun: number | null;
};

export function checkFatigue(recent: AdPerf | undefined, previous: AdPerf | undefined): FatigueCheck {
  const frekuensi = recent?.frequency ?? 0;
  const ctrBaru = recent ? bagi(recent.linkClicks, recent.impressions) : null;
  const ctrSebelumnya = previous ? bagi(previous.linkClicks, previous.impressions) : null;
  let turun: number | null = null;
  if (ctrSebelumnya !== null && ctrSebelumnya > 0 && ctrBaru !== null) {
    const d = bagi(ctrSebelumnya - ctrBaru, ctrSebelumnya);
    turun = d === null ? null : Math.round(d * 10000) / 10000;
  }
  const lelah =
    frekuensi > FATIGUE_MIN_FREQUENCY &&
    (recent?.impressions ?? 0) >= FATIGUE_MIN_IMPRESSIONS &&
    turun !== null &&
    turun >= FATIGUE_CTR_DROP;
  return { lelah, frekuensi, ctrBaru, ctrSebelumnya, turun };
}
