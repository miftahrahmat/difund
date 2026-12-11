import { describe, expect, it } from "vitest";
import { putaranBerikutnya } from "../../../src/lib/tugas/putaran";

describe("putaranBerikutnya", () => {
  it("memilih putaran WIB berikutnya", () => {
    expect(putaranBerikutnya(new Date("2026-12-14T00:30:00Z"))).toBe("±08.00");
    expect(putaranBerikutnya(new Date("2026-12-14T01:00:00Z"))).toBe("±13.00");
    expect(putaranBerikutnya(new Date("2026-12-14T09:00:00Z"))).toBe("±19.00");
    expect(putaranBerikutnya(new Date("2026-12-14T12:30:00Z"))).toBe("besok ±08.00");
    expect(putaranBerikutnya(new Date("2026-12-14T12:00:00Z"))).toBe("besok ±08.00");
    expect(putaranBerikutnya(new Date("2026-12-14T20:00:00Z"))).toBe("±08.00"); // 03.00 WIB
  });
});
