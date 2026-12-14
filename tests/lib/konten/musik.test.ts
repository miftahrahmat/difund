import { describe, expect, it } from "vitest";
import { judulMusik } from "../../../src/lib/konten/musik";

describe("judulMusik", () => {
  it("judul trek dengan nama sumber dari host", () => {
    expect(judulMusik("mixkit-614")).toBe("Silent Descent (Mixkit)");
  });
  it("id tidak dikenal dikembalikan apa adanya", () => {
    expect(judulMusik("lama-123")).toBe("lama-123");
  });
});
