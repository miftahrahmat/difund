import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../auth";
import { isOwner } from "../auth/isOwner";
import { eachDate, yesterdayJakarta } from "../dates";
import { getEnv } from "../env";

function isRealDate(s: string): boolean {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const isoDate = (label: string) =>
  z
    .string({ error: `${label} wajib diisi` })
    .regex(/^\d{4}-\d{2}-\d{2}$/, `${label} harus berformat YYYY-MM-DD`)
    .refine(isRealDate, `${label} bukan tanggal yang valid`);

const manualSchema = z
  .object({
    programIds: z
      .array(z.string().min(1, "ID program tidak boleh kosong"), { error: "Daftar program wajib diisi" })
      .min(1, "Pilih minimal satu program"),
    since: isoDate("Tanggal mulai"),
    until: isoDate("Tanggal selesai"),
  })
  .superRefine((v, ctx) => {
    if (!isRealDate(v.since) || !isRealDate(v.until)) return;
    if (v.since > v.until) {
      ctx.addIssue({ code: "custom", path: ["since"], message: "Tanggal mulai tidak boleh setelah tanggal selesai" });
      return;
    }
    if (v.until > yesterdayJakarta()) {
      ctx.addIssue({ code: "custom", path: ["until"], message: "Tanggal selesai paling lambat kemarin" });
      return;
    }
    try {
      eachDate(v.since, v.until);
    } catch {
      ctx.addIssue({ code: "custom", path: ["until"], message: "Rentang tanggal maksimal 93 hari" });
    }
  });

export type ManualBody = z.infer<typeof manualSchema>;

/** Cek sesi pemilik + validasi body. Mengembalikan body valid atau Response error. */
export async function guardManual(
  request: Request,
): Promise<{ body: ManualBody } | { response: NextResponse }> {
  const session = await auth();
  if (!isOwner(session?.user?.email, getEnv().OWNER_EMAIL)) {
    return { response: NextResponse.json({ error: "Belum login" }, { status: 401 }) };
  }
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return { response: NextResponse.json({ error: "Body bukan JSON yang valid" }, { status: 400 }) };
  }
  const parsed = manualSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      response: NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Permintaan tidak valid" },
        { status: 400 },
      ),
    };
  }
  return { body: parsed.data };
}
