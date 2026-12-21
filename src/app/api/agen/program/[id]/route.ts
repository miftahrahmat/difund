import { NextResponse } from "next/server";
import { agentGuard } from "../../../../../lib/agen/auth";
import { createSheetsContext } from "../../../../../lib/config/createRepo";
import { slugProgram, urlHalamanProgram, urlTujuanProgram } from "../../../../../lib/config/slug";
import { daftarAsetKonten } from "../../../../../lib/drive/asetKonten";
import { MAKS_KLIP, createGoogleDriveGateway } from "../../../../../lib/drive/gateway";
import { buatTautanBerkas, buatTautanFotoWeb, buatTautanVideo, tautanLogoAmalsholeh } from "../../../../../lib/drive/tautan";
import { namaFotoWeb } from "../../../../../lib/program/fotoWeb";
import { bacaBiayaSejak, hitungBudget, type Budget } from "../../../../../lib/program/budget";
import { bacaHalamanProgram, type HalamanProgram } from "../../../../../lib/program/halaman";
import { webProgram } from "../../../../../lib/program/web";
import { errorResponse } from "../../../../../lib/pull/errors";
import { safeMessage } from "../../../../../lib/safeMessage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAKS_FOTO = 60;
const MAKS_KLIP_DAFTAR = 30;
const MB = 1024 * 1024;

type Foto = { id: string; nama: string; folder: string; url: string; diubah: string };
type Klip = {
  id: string;
  nama: string;
  folder: string;
  url: string | null;
  durasi: number | null;
  ukuran: number;
  diubah: string;
  catatan: string;
};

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
      (async (): Promise<{ foto: Foto[]; fotoGalat: string; klip: Klip[]; klipGalat: string }> => {
        if (!p.folderKontenId) {
          const galat = "Link konten belum diisi di Pengaturan";
          return { foto: [], fotoGalat: galat, klip: [], klipGalat: galat };
        }
        try {
          const drive = await createGoogleDriveGateway();
          const aset = await daftarAsetKonten(drive, p.folderKontenId, { foto: MAKS_FOTO, klip: MAKS_KLIP_DAFTAR });
          const foto: Foto[] = aset.foto.map((b) => ({
            id: b.id,
            nama: b.nama,
            folder: b.folder,
            url: buatTautanBerkas(b.id),
            diubah: b.diubah,
          }));
          const klip: Klip[] = aset.klip.map((k) => {
            const terlaluBesar = k.ukuran > MAKS_KLIP;
            return {
              id: k.id,
              nama: k.nama,
              folder: k.folder,
              url: terlaluBesar ? null : buatTautanVideo(k.id),
              durasi: k.durasi,
              ukuran: k.ukuran,
              diubah: k.diubah,
              catatan: terlaluBesar
                ? `Terlalu besar (${Math.round(k.ukuran / MB)} MB); kompres di bawah 200 MB lalu unggah ulang ke folder`
                : "",
            };
          });
          return {
            foto,
            fotoGalat:
              foto.length > 0
                ? ""
                : "Folder Link konten dan subfolder langsungnya tidak berisi foto JPG, PNG, atau WebP (subfolder yang lebih dalam tidak dibaca).",
            klip,
            klipGalat:
              klip.length > 0 || aset.klipGalat
                ? aset.klipGalat
                : "Folder Link konten dan subfolder langsungnya tidak berisi video MP4 atau MOV (subfolder yang lebih dalam tidak dibaca).",
          };
        } catch (e) {
          return { foto: [], fotoGalat: safeMessage(e), klip: [], klipGalat: safeMessage(e) };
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
      klip: ft.klip,
      klipGalat: ft.klipGalat,
      iklan,
      web: webProgram(urlTujuanProgram(p)),
    });
  } catch (err) {
    return errorResponse(err);
  }
}
