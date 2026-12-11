import { google } from "googleapis";
import type { OAuth2Client } from "google-auth-library";
import { getEnv } from "../env";
import { loadRefreshToken } from "./tokenStore";

export class GoogleNotConnectedError extends Error {
  constructor() {
    super("Akun Google belum terhubung. Silakan masuk dengan Google terlebih dahulu.");
    this.name = "GoogleNotConnectedError";
  }
}

export async function getGoogleAuth(): Promise<OAuth2Client> {
  const refreshToken = await loadRefreshToken();
  if (!refreshToken) throw new GoogleNotConnectedError();
  const env = getEnv();
  const client = new google.auth.OAuth2(env.AUTH_GOOGLE_ID, env.AUTH_GOOGLE_SECRET);
  client.setCredentials({ refresh_token: refreshToken });
  return client;
}
