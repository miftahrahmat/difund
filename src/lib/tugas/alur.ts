import type { LaporanRepo } from "../laporan/repo";
import { LaporanTidakBoleh } from "../laporan/repo";
import type { KeputusanAgenInput, KeputusanPemilikInput, PesanKontenInput, SubTugasAgenInput } from "./schema";
import { MAKS_SUB_TUGAS } from "./schema";
import { susunPesanan } from "./pesanan";
import { copySaudaraDisetujui, storyboardSaudaraDisetujui } from "./siap";
import { bolehAgenUbahHasil, bolehAgenUbahStatus, bolehPemilikUbahStatus, statusAktif } from "./status";
import type { AksiRepo } from "../aksi/repo";
import { jenisMeta } from "../aksi/types";
import type { KontenRepo } from "../konten/repo";
import type { KeputusanRepo, RiwayatRepo, TugasRepo } from "./repo";
import type { Keputusan, Peran, RencanaTugas, Riwayat, Tugas, TugasStatus } from "./types";

export class AlurTidakBoleh extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "AlurTidakBoleh";
  }
}

export type Repos = {
  keputusan: KeputusanRepo;
  tugas: TugasRepo;
  riwayat: RiwayatRepo;
  laporan: LaporanRepo;
  konten: KontenRepo;
  aksi: AksiRepo;
};

const waktu = () => new Date().toISOString();

const riwayatKeputusan = (id: string, dari: string, ke: string, pelaku: Riwayat["pelaku"]): Riwayat => ({
  waktu: waktu(), objek: "keputusan", objekId: id, dari, ke, pelaku, catatan: "",
});
const riwayatTugasBaru = (t: Tugas, pelaku: Riwayat["pelaku"]): Riwayat => ({
  waktu: waktu(), objek: "tugas", objekId: t.id, dari: "", ke: "antre", pelaku, catatan: "",
});

export async function usulkanKeputusan(r: Repos, input: KeputusanAgenInput): Promise<Keputusan> {
  const ada = await r.keputusan.list({ rapatId: input.rapatId });
  const norm = (t: string) => t.trim().toLowerCase().replace(/\s+/g, " ");
  if (ada.some((k) => norm(k.teks) === norm(input.teks))) throw new AlurTidakBoleh("Keputusan ini sudah ada");
  const k = await r.keputusan.create({ ...input, status: "usulan", oleh: "agen" });
  await r.riwayat.append([riwayatKeputusan(k.id, "", "usulan", "strategi")]);
  return k;
}

function tugasDariRencana(k: Pick<Keputusan, "id" | "programId">, rencana: RencanaTugas[]) {
  return rencana.map((x) => ({
    keputusanId: k.id,
    indukId: "",
    programId: k.programId,
    jenis: x.jenis,
    peran: x.peran,
    judul: x.judul,
    isi: "",
  }));
}

export async function buatKeputusanPemilik(
  r: Repos,
  input: KeputusanPemilikInput,
): Promise<{ keputusan: Keputusan; tugas: Tugas[] }> {
  const usulan = await r.keputusan.create({ ...input, status: "usulan", oleh: "pemilik" });
  await r.riwayat.append([riwayatKeputusan(usulan.id, "", "usulan", "pemilik")]);
  const hasil = await konfirmasiKeputusan(r, usulan.id);
  if (!hasil) throw new AlurTidakBoleh("Keputusan tidak ditemukan");
  return hasil;
}

/**
 * Pesanan konten dari pemilik: keputusan terkonfirmasi, satu tugas induk berisi brief, dan sub-tugas konten.
 * Bila gagal setelah keputusan dibuat, pemilik diarahkan ke keputusan itu; konfirmasi ulang tidak menggandakan tugas.
 * Bila belum ada tugas sama sekali, konfirmasi ulang akan membuat induk tanpa brief, jadi pemilik diminta menolak
 * keputusan itu lalu mengirim ulang pesanan.
 */
export async function buatPesananKonten(
  r: Repos,
  p: PesanKontenInput,
): Promise<{ keputusan: Keputusan; tugas: Tugas[] }> {
  const rencana = susunPesanan(p);
  const usulan = await r.keputusan.create({
    programId: p.programId,
    laporanId: "",
    rapatId: "",
    rapatJudul: "",
    teks: rencana.teks,
    kutipan: "",
    rencana: [{ jenis: "umum", peran: "strategi", judul: p.judul }],
    status: "usulan",
    oleh: "pemilik",
  });
  try {
    await r.riwayat.append([riwayatKeputusan(usulan.id, "", "usulan", "pemilik")]);
    const [induk] = await r.tugas.createMany([
      {
        keputusanId: usulan.id,
        indukId: "",
        programId: p.programId,
        jenis: "umum",
        peran: "strategi",
        judul: rencana.induk.judul,
        isi: rencana.induk.isi,
      },
    ]);
    await r.tugas.createMany(
      rencana.sub.map((x) => ({
        keputusanId: usulan.id,
        indukId: induk.id,
        programId: p.programId,
        jenis: x.jenis,
        peran: x.peran,
        judul: x.judul,
        isi: x.isi,
      })),
    );
    const hasil = await konfirmasiKeputusan(r, usulan.id);
    if (!hasil) throw new Error("Keputusan tidak ditemukan");
    return hasil;
  } catch (err) {
    let adaTugas = true;
    try {
      adaTugas = (await r.tugas.list({ keputusanId: usulan.id })).length > 0;
    } catch {
      // daftar tugas tidak terbaca: pakai pesan umum
    }
    throw new AlurTidakBoleh(
      adaTugas
        ? `Pesanan belum lengkap. Periksa keputusan "${rencana.teks}" di halaman Tugas`
        : `Pesanan belum lengkap. Tolak keputusan "${rencana.teks}" di halaman Tugas lalu kirim ulang pesanan`,
      { cause: err },
    );
  }
}

/** Laporan terkait ditandai sudah dibahas; laporan yang hilang atau tidak boleh diubah diabaikan. */
async function tandaiLaporanDibahas(r: Repos, laporanId: string): Promise<void> {
  if (!laporanId) return;
  try {
    await r.laporan.update(laporanId, { status: "sudah dibahas" }, "pemilik");
  } catch (err) {
    if (!(err instanceof LaporanTidakBoleh)) throw err;
  }
}

export async function konfirmasiKeputusan(
  r: Repos,
  id: string,
  edit?: { teks?: string; kutipan?: string; rencana?: RencanaTugas[] },
): Promise<{ keputusan: Keputusan; tugas: Tugas[] } | null> {
  const k = await r.keputusan.get(id);
  if (!k) return null;
  if (k.status !== "usulan") throw new AlurTidakBoleh("Keputusan sudah diproses");

  let rencana = edit?.rencana ?? k.rencana;
  // 1. tugas hanya dibuat bila belum ada (aman diulang setelah kegagalan di tengah jalan)
  let tugas = await r.tugas.list({ keputusanId: id });
  if (tugas.length === 0) {
    tugas = await r.tugas.createMany(tugasDariRencana(k, rencana));
  } else {
    // pengulangan: rencana mengikuti tugas yang sudah ada, bukan edit baru
    rencana = tugas
      .filter((t) => t.indukId === "")
      .map((t) => ({ jenis: t.jenis, peran: t.peran, judul: t.judul }));
  }
  // 2. status keputusan
  const keputusan = await r.keputusan.update(id, { ...edit, rencana, status: "dikonfirmasi" });
  if (!keputusan) return null;
  // 3. riwayat
  await r.riwayat.append([
    riwayatKeputusan(id, "usulan", "dikonfirmasi", "pemilik"),
    ...tugas.map((t) => riwayatTugasBaru(t, "pemilik")),
  ]);
  // 4. laporan terkait
  await tandaiLaporanDibahas(r, keputusan.laporanId);
  return { keputusan, tugas };
}

export async function tolakKeputusan(r: Repos, id: string): Promise<Keputusan | null> {
  const k = await r.keputusan.get(id);
  if (!k) return null;
  if (k.status !== "usulan") throw new AlurTidakBoleh("Keputusan sudah diproses");
  if ((await r.tugas.list({ keputusanId: id })).length > 0) {
    throw new AlurTidakBoleh("Keputusan sudah punya tugas, konfirmasi ulang");
  }
  const hasil = await r.keputusan.update(id, { status: "ditolak" });
  if (!hasil) return null;
  await r.riwayat.append([riwayatKeputusan(id, "usulan", "ditolak", "pemilik")]);
  return hasil;
}

export async function buatSubTugas(r: Repos, input: SubTugasAgenInput): Promise<Tugas | null> {
  const induk = await r.tugas.get(input.indukId);
  if (!induk) return null;
  if (induk.indukId !== "") throw new AlurTidakBoleh("Sub-tugas tidak boleh punya sub-tugas");
  if (!statusAktif(induk.status)) throw new AlurTidakBoleh("Induk tidak bisa diberi sub-tugas");
  const anak = await r.tugas.list({ indukId: induk.id });
  if (anak.length >= MAKS_SUB_TUGAS) throw new AlurTidakBoleh("Sub-tugas maksimal 16");
  const [t] = await r.tugas.createMany([
    {
      keputusanId: induk.keputusanId,
      indukId: induk.id,
      programId: induk.programId,
      jenis: input.jenis,
      peran: input.peran,
      judul: input.judul,
      isi: input.isi,
    },
  ]);
  await r.riwayat.append([riwayatTugasBaru(t, induk.peran as Peran)]);
  return t;
}

/** Waktu revisi terakhir tugas ("" bila belum pernah direvisi). */
async function revisiTerakhir(r: Repos, id: string): Promise<string> {
  const riwayat = await r.riwayat.list({ objekId: [id] });
  return riwayat
    .filter((x) => x.objek === "tugas" && x.ke === "revisi")
    .reduce((m, x) => (x.waktu > m ? x.waktu : m), "");
}

/**
 * Pengajuan butuh minimal satu konten yang diunggah setelah revisi terakhir (atau kapan saja bila belum pernah direvisi).
 * Pesannya menunjuk rute unggah yang sesuai jenis tugas.
 */
async function pastikanKontenSudahDiunggah(r: Repos, t: Pick<Tugas, "id" | "jenis">): Promise<void> {
  const [konten, terakhir] = await Promise.all([r.konten.list({ tugasId: t.id }), revisiTerakhir(r, t.id)]);
  if (!konten.some((k) => k.dibuat > terakhir)) {
    throw new AlurTidakBoleh(
      t.jenis === "konten video"
        ? `Unggah video dulu lewat POST /api/agen/tugas/${t.id}/video sebelum mengajukan persetujuan`
        : `Unggah konten dulu lewat POST /api/agen/tugas/${t.id}/konten sebelum mengajukan persetujuan`,
    );
  }
}

/**
 * Konten gambar, storyboard video dan konten video dikerjakan dari copy yang sudah disetujui pemilik: semua tugas \`copy\` saudaranya
 * (induk dan keputusan sama) yang tidak dibatalkan harus \`disetujui\`. Tanpa tugas copy, tidak ada syarat.
 */
export async function pastikanCopyDisetujui(r: Repos, t: Pick<Tugas, "id" | "keputusanId" | "indukId">): Promise<void> {
  const saudara = await r.tugas.list({ keputusanId: t.keputusanId, indukId: t.indukId });
  if (!copySaudaraDisetujui(saudara, t)) {
    throw new AlurTidakBoleh("Copy belum disetujui pemilik: kerjakan setelah tugas copy disetujui");
  }
}

/**
 * Konten video butuh storyboard saudara (keputusan dan induk sama, bukan dirinya) yang sudah \`disetujui\`.
 * Dengan \`storyboardId\`, storyboard itu sendiri yang harus saudara dan \`disetujui\`.
 * Video berjudul "Video varian X: …" hanya memakai storyboard "Storyboard varian X: …" (huruf sama).
 */
export async function pastikanStoryboardDisetujui(
  r: Repos,
  t: Pick<Tugas, "id" | "keputusanId" | "indukId" | "judul">,
  storyboardId?: string,
): Promise<void> {
  const saudara = await r.tugas.list({ keputusanId: t.keputusanId, indukId: t.indukId });
  if (storyboardId !== undefined) {
    if (!storyboardSaudaraDisetujui(saudara, t, storyboardId)) {
      throw new AlurTidakBoleh("Storyboard tidak ditemukan atau belum disetujui");
    }
    return;
  }
  if (!storyboardSaudaraDisetujui(saudara, t)) {
    throw new AlurTidakBoleh("Storyboard belum disetujui pemilik: kerjakan konten video setelah storyboard disetujui");
  }
}

/** Pengajuan tugas Meta butuh aksi berstatus rencana yang dikirim (diubah) setelah revisi terakhir. */
async function pastikanAksiSudahDikirim(r: Repos, id: string): Promise<void> {
  const [aksi, terakhir] = await Promise.all([r.aksi.getByTugas(id), revisiTerakhir(r, id)]);
  if (!aksi || aksi.status !== "rencana" || !(aksi.diubah > terakhir)) {
    throw new AlurTidakBoleh(
      `Kirim aksi dulu lewat POST /api/agen/tugas/${id}/aksi sebelum mengajukan persetujuan`,
    );
  }
}

export async function ubahTugasAgen(
  r: Repos,
  id: string,
  patch: { status?: TugasStatus; hasil?: string },
): Promise<Tugas | null> {
  const cur = await r.tugas.get(id);
  if (!cur) return null;
  if (patch.status !== undefined && !bolehAgenUbahStatus(cur.status, patch.status)) {
    throw new AlurTidakBoleh("Perubahan status tidak diizinkan");
  }
  if (patch.hasil !== undefined && !bolehAgenUbahHasil(cur.status)) {
    throw new AlurTidakBoleh("Tugas sedang menunggu atau sudah selesai, tidak bisa diubah agen");
  }
  const gerbang = patch.status === "dikerjakan" || patch.status === "menunggu persetujuan";
  if ((cur.jenis === "konten gambar" || cur.jenis === "storyboard video" || cur.jenis === "konten video") && gerbang) {
    await pastikanCopyDisetujui(r, cur);
  }
  if (cur.jenis === "konten video" && gerbang) {
    await pastikanStoryboardDisetujui(r, cur);
  }
  if ((cur.jenis === "konten gambar" || cur.jenis === "konten video") && patch.status === "menunggu persetujuan") {
    await pastikanKontenSudahDiunggah(r, cur);
  }
  if (jenisMeta(cur.jenis) && patch.status === "menunggu persetujuan") {
    await pastikanAksiSudahDikirim(r, id);
  }
  const baru = await r.tugas.update(id, { status: patch.status, hasil: patch.hasil });
  if (!baru) return null;
  if (patch.status !== undefined && patch.status !== cur.status) {
    await r.riwayat.append([
      { waktu: waktu(), objek: "tugas", objekId: id, dari: cur.status, ke: patch.status, pelaku: cur.peran, catatan: "" },
    ]);
  }
  return baru;
}

/**
 * Aturan perubahan status oleh pemilik, tanpa menulis apa pun. Mengembalikan catatan revisi yang sudah dirapikan
 * ("" bila bukan revisi). Dipakai juga sebelum mengarsipkan iklan Meta agar iklan tidak diarsipkan untuk
 * perubahan yang akan ditolak.
 */
export function periksaUbahStatusPemilik(
  cur: Pick<Tugas, "status" | "jenis">,
  ke: TugasStatus,
  catatan?: string,
  opsi?: { olehEksekusiMeta?: boolean },
): string {
  if (!bolehPemilikUbahStatus(cur.status, ke)) throw new AlurTidakBoleh("Perubahan status tidak diizinkan");
  if (ke === "disetujui" && jenisMeta(cur.jenis) && opsi?.olehEksekusiMeta !== true) {
    throw new AlurTidakBoleh("Tugas Meta disetujui lewat tombol di kartu, bukan tombol Setujui");
  }
  if (ke !== "revisi") return "";
  const catatanRevisi = (catatan ?? "").trim();
  if (catatanRevisi.length === 0) throw new AlurTidakBoleh("Catatan revisi wajib diisi");
  if (catatanRevisi.length > 1000) throw new AlurTidakBoleh("Catatan revisi maksimal 1000 karakter");
  return catatanRevisi;
}

/**
 * `catatan` = catatan revisi (wajib untuk revisi). `opsi.catatan` masuk riwayat saat disetujui.
 * Tugas Meta hanya bisa disetujui oleh eksekusi aksi (`opsi.olehEksekusiMeta`), bukan tombol Setujui biasa.
 */
export async function ubahStatusTugasPemilik(
  r: Repos,
  id: string,
  ke: TugasStatus,
  catatan?: string,
  opsi?: { olehEksekusiMeta?: boolean; catatan?: string },
): Promise<Tugas | null> {
  const cur = await r.tugas.get(id);
  if (!cur) return null;
  const catatanRevisi = periksaUbahStatusPemilik(cur, ke, catatan, opsi);
  const baru = await r.tugas.update(id, {
    status: ke,
    catatanPemilik: ke === "revisi" ? catatanRevisi : undefined,
  });
  if (!baru) return null;
  const entri: Riwayat[] = [
    {
      waktu: waktu(), objek: "tugas", objekId: id, dari: cur.status, ke, pelaku: "pemilik",
      catatan: ke === "revisi" ? catatanRevisi : ke === "disetujui" ? (opsi?.catatan ?? "").trim() : "",
    },
  ];
  if (ke === "dibatalkan" && cur.indukId === "") {
    const anak = await r.tugas.list({ indukId: id });
    for (const a of anak) {
      if (a.status === "disetujui" || a.status === "dibatalkan") continue;
      if (!(await r.tugas.update(a.id, { status: "dibatalkan" }))) continue;
      entri.push({
        waktu: waktu(), objek: "tugas", objekId: a.id, dari: a.status, ke: "dibatalkan",
        pelaku: "pemilik", catatan: "Induk dibatalkan",
      });
    }
  }
  await r.riwayat.append(entri);
  return baru;
}
