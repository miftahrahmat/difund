import { google } from "googleapis";
import type { OAuth2Client } from "google-auth-library";
import { getEnv } from "../env";
import { loadRefreshToken } from "./tokenStore";

export class GoogleNotConnectedError extends Error {
  constructor(
    message = "Akun Google belum terhubung. Silakan masuk dengan Google terlebih dahulu.",
  ) {
    super(message);
    this.name = "GoogleNotConnectedError";
  }
}

const EXPIRED_MESSAGE =
  "Izin Google kedaluwarsa atau dicabut (invalid_grant). Silakan login ulang dengan Google di dashboard.";

/** True kalau error berasal dari refresh token Google yang kedaluwarsa/dicabut. */
export function isInvalidGrant(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { message?: unknown; response?: { data?: { error?: unknown } } };
  if (e.response?.data?.error === "invalid_grant") return true;
  return typeof e.message === "string" && /\binvalid_grant\b/.test(e.message);
}

/**
 * Bungkus setiap method async: error `invalid_grant` (refresh token kedaluwarsa,
 * misalnya aplikasi OAuth masih berstatus "Testing") menjadi GoogleNotConnectedError
 * supaya dashboard menampilkan banner login ulang dan API membalas 409.
 */
export function withGoogleErrors<T extends object>(target: T): T {
  const out = {} as Record<string, unknown>;
  for (const [key, value] of Object.entries(target)) {
    if (typeof value !== "function") {
      out[key] = value;
      continue;
    }
    out[key] = async (...args: unknown[]) => {
      try {
        return await (value as (...a: unknown[]) => unknown).apply(target, args);
      } catch (err) {
        if (isInvalidGrant(err)) throw new GoogleNotConnectedError(EXPIRED_MESSAGE);
        throw err;
      }
    };
  }
  return out as T;
}

export async function getGoogleAuth(): Promise<OAuth2Client> {
  const refreshToken = await loadRefreshToken();
  if (!refreshToken) throw new GoogleNotConnectedError();
  const env = getEnv();
  const client = new google.auth.OAuth2(env.AUTH_GOOGLE_ID, env.AUTH_GOOGLE_SECRET);
  client.setCredentials({ refresh_token: refreshToken });
  return client;
}
