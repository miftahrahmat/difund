import { describe, expect, it } from "vitest";
import { checkFatigue, fatigueWindows } from "../../../src/lib/analysis/fatigue";
import type { AdPerf } from "../../../src/lib/meta/ads";

const prev = { impressions: 10000, linkClicks: 200, frequency: 2.5 } as AdPerf;
const now = { impressions: 10000, linkClicks: 150, frequency: 3.4 } as AdPerf;

describe("fatigue", () => {
  it("fatigueWindows", () => {
    expect(fatigueWindows("2026-12-14")).toEqual({ recent: { since: "2026-12-08", until: "2026-12-14" }, previous: { since: "2026-12-01", until: "2026-12-07" } });
  });
  it("lelah bila semua syarat terpenuhi", () => {
    expect(checkFatigue(now, prev)).toMatchObject({ lelah: true, turun: 0.25, frekuensi: 3.4, ctrBaru: 0.015, ctrSebelumnya: 0.02 });
  });
  it("frekuensi harus > 3", () => {
    expect(checkFatigue({ ...now, frequency: 3 }, prev).lelah).toBe(false);
  });
  it("tayangan minimal 1000", () => {
    expect(checkFatigue({ ...now, impressions: 999, linkClicks: 10 }, prev).lelah).toBe(false);
  });
  it("tanpa jendela sebelumnya", () => {
    expect(checkFatigue(now, undefined)).toMatchObject({ lelah: false, ctrSebelumnya: null, turun: null });
  });
  it("tanpa jendela baru", () => {
    expect(checkFatigue(undefined, prev)).toMatchObject({ lelah: false, frekuensi: 0, ctrBaru: null, turun: null });
  });
  it("CTR sebelumnya 0", () => {
    expect(checkFatigue(now, { ...prev, linkClicks: 0 })).toMatchObject({ lelah: false, turun: null });
  });
});
