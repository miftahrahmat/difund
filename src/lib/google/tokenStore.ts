import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { getEnv } from "../env";
import { decrypt, encrypt } from "./crypto";

export async function saveRefreshToken(token: string): Promise<void> {
  const env = getEnv();
  await mkdir(dirname(env.TOKEN_STORE_PATH), { recursive: true });
  await writeFile(env.TOKEN_STORE_PATH, encrypt(token, env.TOKEN_ENC_KEY), {
    mode: 0o600,
  });
  await chmod(env.TOKEN_STORE_PATH, 0o600);
}

export async function loadRefreshToken(): Promise<string | null> {
  const env = getEnv();
  try {
    const blob = await readFile(env.TOKEN_STORE_PATH, "utf8");
    return decrypt(blob.trim(), env.TOKEN_ENC_KEY);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}
