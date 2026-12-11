import { describe, expect, it } from "vitest";
import {
  GoogleNotConnectedError,
  isInvalidGrant,
  withGoogleErrors,
} from "../../../src/lib/google/client";

function gaxiosLike(message: string, data?: unknown): Error {
  return Object.assign(new Error(message), { response: { status: 400, data } });
}

describe("isInvalidGrant", () => {
  it("mengenali invalid_grant dari pesan atau body respons token", () => {
    expect(isInvalidGrant(new Error("invalid_grant"))).toBe(true);
    expect(isInvalidGrant(gaxiosLike("Request failed", { error: "invalid_grant" }))).toBe(true);
    expect(
      isInvalidGrant(gaxiosLike("invalid_grant: Token has been expired or revoked.")),
    ).toBe(true);
  });

  it("tidak salah mengenali error lain", () => {
    expect(isInvalidGrant(new Error("The caller does not have permission"))).toBe(false);
    expect(isInvalidGrant(gaxiosLike("x", { error: "invalid_client" }))).toBe(false);
    expect(isInvalidGrant("invalid_grantx")).toBe(false);
    expect(isInvalidGrant(null)).toBe(false);
  });
});

describe("withGoogleErrors", () => {
  it("mengubah invalid_grant menjadi GoogleNotConnectedError", async () => {
    const wrapped = withGoogleErrors({
      async a() {
        throw gaxiosLike("invalid_grant", { error: "invalid_grant" });
      },
    });
    const p = wrapped.a();
    await expect(p).rejects.toBeInstanceOf(GoogleNotConnectedError);
    await expect(p).rejects.toThrow("login ulang");
  });

  it("meneruskan hasil dan error lain apa adanya", async () => {
    const boom = new Error("quota");
    const wrapped = withGoogleErrors({
      async ok(x: number) {
        return x * 2;
      },
      async bad() {
        throw boom;
      },
    });
    expect(await wrapped.ok(21)).toBe(42);
    await expect(wrapped.bad()).rejects.toBe(boom);
  });
});
