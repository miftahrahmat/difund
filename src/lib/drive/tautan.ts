import { createHmac, timingSafeEqual } from "node:crypto";
import { getEnv } from "../env";

const JAM = 3600;

function kunci(): Buffer {
  return createHmac("sha256", Buffer.from(getEnv().TOKEN_ENC_KEY, "hex")).update("berkas-v1").digest();
}

function tanda(fileId: string, exp: string): Buffer {
  return createHmac("sha256", kunci()).update(`${fileId}.${exp}`).digest();
}

/**
 * `now` dalam milidetik; exp dalam detik. Kedaluwarsa dibulatkan ke batas jam
 * (berlaku 1 sampai 2 jam) supaya tautan stabil dalam satu jam dan bisa di-cache peramban.
 */
export function buatTautanBerkas(fileId: string, now: number = Date.now()): string {
  const exp = String((Math.floor(now / 1000 / JAM) + 2) * JAM);
  const sig = tanda(fileId, exp).toString("hex");
  return `${getEnv().DIFUND_URL}/api/berkas/${encodeURIComponent(fileId)}?exp=${exp}&sig=${sig}`;
}

export function periksaTanda(fileId: string, exp: string, sig: string, now: number = Date.now()): boolean {
  if (!/^\d+$/.test(exp) || Number(exp) < Math.floor(now / 1000)) return false;
  if (!/^[0-9a-f]{64}$/i.test(sig)) return false;
  return timingSafeEqual(tanda(fileId, exp), Buffer.from(sig, "hex"));
}

/**
 * Tautan bertanda ke foto halaman program di amalsholeh.com, lewat Difund (sesi agen hanya bisa membuka Difund).
 * Tanda memakai kunci yang sama dengan berkas Drive, dengan awalan "web:" supaya tidak bisa dipertukarkan.
 */
export function buatTautanFotoWeb(src: string, now: number = Date.now()): string {
  const exp = String((Math.floor(now / 1000 / JAM) + 2) * JAM);
  const sig = tanda(`web:${src}`, exp).toString("hex");
  return `${getEnv().DIFUND_URL}/api/berkas/web?u=${encodeURIComponent(src)}&exp=${exp}&sig=${sig}`;
}

export function periksaTandaFotoWeb(src: string, exp: string, sig: string, now: number = Date.now()): boolean {
  return periksaTanda(`web:${src}`, exp, sig, now);
}

/** Logo Amalsholeh (aset statis Difund); tidak perlu tanda karena publik. */
export function tautanLogoAmalsholeh(): string {
  return `${getEnv().DIFUND_URL}/aset/logo-amalsholeh.png`;
}

/** Tautan bertanda ke video/narasi/kata di Drive; awalan "video:" supaya tanda tidak bisa dipertukarkan dengan rute gambar. */
export function buatTautanVideo(fileId: string, now: number = Date.now()): string {
  const exp = String((Math.floor(now / 1000 / JAM) + 2) * JAM);
  const sig = tanda(`video:${fileId}`, exp).toString("hex");
  return `${getEnv().DIFUND_URL}/api/berkas/video/${encodeURIComponent(fileId)}?exp=${exp}&sig=${sig}`;
}

export function periksaTandaVideo(fileId: string, exp: string, sig: string, now: number = Date.now()): boolean {
  return periksaTanda(`video:${fileId}`, exp, sig, now);
}
