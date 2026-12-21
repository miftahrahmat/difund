import { NextResponse } from "next/server";
import { agentGuard } from "../../../../../lib/agen/auth";
import { createSheetsContext } from "../../../../../lib/config/createRepo";
import { slugProgram, urlHalamanProgram, urlTujuanProgram } from "../../../../../lib/config/slug";
import { daftarAsetKonten } from "../../../../../lib/drive/asetKonten";
import { createGoogleDriveGateway } from "../../../../../lib/drive/gateway";
import { buatTautanBerkas, buatTautanFotoWeb, tautanLogoAmalsholeh } from "../../../../../lib/drive/tautan";
import { namaFotoWeb } from "../../../../../lib/program/fotoWeb";
import { bacaBiayaSejak, hitungBudget, type Budget } from "../../../../../lib/program/budget";
import { bacaHalamanProgram, type HalamanProgram } from "../../../../../lib/program/halaman";
import { webProgram } from "../../../../../lib/program/web";
import { errorResponse } from "../../../../../lib/pull/errors";
import { safeMessage } from "../../../../../lib/safeMessage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAKS_FOTO = 60;

type Foto = { id: string; nama: string; folder: string; url: string; diubah: string };

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const denied = agentGuard(request);
  if (denied) return denied;
  try {
    const { id } = await ctx.params;
    const { gw, repo } = await createSheetsContext();
    const p = await repo.getProgram(id);
    if (!p) return NextResponse.json({ error: "Program tidak ditemukan" }, { status: 404 });
    const kampanye = await repo.listKampanye(p.id);

    const [bg, hl, ft] = await Promise.all([
      (async (): Promise<{ budget: Budget | null; budgetGalat?: string }> => {
        try {
          if (p.budgetIklan === null || p.tanggalMulaiIklan === "") return { budget: null };
          const hari = await bacaBiayaSejak(gw, p.spreadsheetId, p.tanggalMulaiIklan);
          return { budget: hitungBudget(p.budgetIklan, p.tanggalMulaiIklan, hari) };
        } catch (e) {
          return { budget: null, budgetGalat: safeMessage(e) };
        }
      })(),
      (async (): Promise<{ halaman: HalamanProgram | null; galat: string }> => {
        try {
          return await bacaHalamanProgram(slugProgram(p));
        } catch (e) {
          return { halaman: null, galat: safeMessage(e) };
        }
      })(),
      (async (): Promise<{ foto: Foto[]; fotoGalat: string }> => {
        if (!p.folderKontenId) return { foto: [], fotoGalat: "Link konten belum diisi di Pengaturan" };
        try {
          const drive = await createGoogleDriveGateway();
          const berkas = (await daftarAsetKonten(drive, p.folderKontenId, { foto: MAKS_FOTO, klip: 30 })).foto;
          if (berkas.length === 0) {
            return {
              foto: [],
              fotoGalat:
                "Folder Link konten dan subfolder langsungnya tidak berisi foto JPG, PNG, atau WebP (subfolder yang lebih dalam tidak dibaca).",
            };
          }
          return {
            foto: berkas.map((b) => ({
              id: b.id,
              nama: b.nama,
              folder: b.folder,
              url: buatTautanBerkas(b.id),
              diubah: b.diubah,
            })),
            fotoGalat: "",
          };
        } catch (e) {
          return { foto: [], fotoGalat: safeMessage(e) };
        }
      })(),
    ]);

    let mitra: string | null = null;
    try {
      mitra = p.logoFileId ? buatTautanBerkas(p.logoFileId) : null;
    } catch {
      mitra = null;
    }

    // Foto halaman program dikirim terpisah sebagai tautan bertanda lewat Difund, bukan alamat CDN mentah.
    const { foto: fotoHalaman = [], ...halaman } = hl.halaman ?? { foto: [] };
    const fotoWeb = fotoHalaman.map((src) => ({ nama: namaFotoWeb(src), url: buatTautanFotoWeb(src) }));

    const iklanSiap = p.metaPageId !== "" && kampanye.length > 0;
    const iklan = {
      siap: iklanSiap,
      alasan: iklanSiap
        ? ""
        : p.metaPageId === ""
          ? "Isi ID Page Facebook program di Pengaturan dulu"
          : "Tambahkan kampanye Meta program di Pengaturan dulu",
      pageId: p.metaPageId,
      igUserId: p.metaIgUserId,
      urlTujuan: urlTujuanProgram(p),
    };

    return NextResponse.json({
      program: {
        id: p.id,
        nama: p.nama,
        aktif: p.aktif,
        namaMitra: p.namaMitra,
        slug: slugProgram(p),
        urlHalaman: urlHalamanProgram(p),
        budgetIklan: p.budgetIklan,
        tanggalMulaiIklan: p.tanggalMulaiIklan,
        adaLogo: p.logoFileId !== "",
        adaLinkKonten: p.folderKontenId !== "",
        metaResultActionType: p.metaResultActionType,
        kampanye: kampanye.map((k) => ({ id: k.metaCampaignId, nama: k.nama })),
      },
      budget: bg.budget,
      ...(bg.budgetGalat ? { budgetGalat: bg.budgetGalat } : {}),
      logo: { amalsholeh: tautanLogoAmalsholeh(), mitra },
      halaman: hl.halaman ? halaman : null,
      halamanGalat: hl.galat,
      foto: ft.foto,
      fotoGalat: ft.fotoGalat,
      fotoWeb,
      iklan,
      web: webProgram(urlTujuanProgram(p)),
    });
  } catch (err) {
    return errorResponse(err);
  }
}
