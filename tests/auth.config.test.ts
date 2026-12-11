import { describe, expect, it } from "vitest";
import { authConfig } from "../src/auth.config";

type AuthorizedArgs = Parameters<typeof authConfig.callbacks.authorized>[0];
const call = (path: string, user?: { email: string }) =>
  authConfig.callbacks.authorized({
    auth: user ? { user, expires: "2099-01-01" } : null,
    request: { nextUrl: new URL(`https://difund.test${path}`) },
  } as unknown as AuthorizedArgs);

describe("authConfig.callbacks.authorized", () => {
  it("halaman tanpa sesi: false (dialihkan ke /login)", () => {
    expect(call("/pengaturan")).toBe(false);
  });

  it("API tanpa sesi: 401 JSON, bukan redirect", async () => {
    const res = call("/api/tarik");
    expect(res).toBeInstanceOf(Response);
    expect((res as Response).status).toBe(401);
    expect(await (res as Response).json()).toEqual({ error: "Belum login" });
  });

  it("dengan sesi: diizinkan", () => {
    expect(call("/api/tarik", { email: "o@x.id" })).toBe(true);
    expect(call("/", { email: "o@x.id" })).toBe(true);
  });
});
