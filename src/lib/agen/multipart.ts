import busboy from "busboy";
import { NextResponse } from "next/server";

/** Batas satu bagian berkas dan pesan bila terlewati. */
export type BatasBagian = { maks: number; pesan: string };

export type HasilMultipart =
  | {
      ok: true;
      /** Bagian berkas yang dikenal; hanya kemunculan pertama tiap nama. */
      berkas: Map<string, Buffer>;
      /** Bagian teks (tanpa nama berkas); hanya kemunculan pertama tiap nama. */
      teks: Map<string, string>;
      /** Nama bagian berkas lain yang isinya dibuang. */
      berkasLain: Set<string>;
    }
  | { ok: false; response: Response };

const gagal = (error: string, status: number) => ({
  ok: false as const,
  response: NextResponse.json({ error }, { status }),
});

/** Penampung satu bagian: satu alokasi seukuran perkiraan, tumbuh berlipat sampai batasnya. */
class Penampung {
  private buf: Buffer | null = null;
  private n = 0;
  constructor(
    private readonly maks: number,
    private readonly perkiraan: number,
  ) {}
  /** false bila isi melewati batas. */
  tambah(potong: Buffer): boolean {
    const perlu = this.n + potong.length;
    if (perlu > this.maks) return false;
    if (!this.buf || perlu > this.buf.length) {
      let kap = Math.min(this.maks, Math.max(this.buf ? this.buf.length * 2 : this.perkiraan, perlu));
      if (kap < perlu) kap = perlu;
      const baru = Buffer.allocUnsafe(kap);
      if (this.buf) this.buf.copy(baru, 0, 0, this.n);
      this.buf = baru;
    }
    potong.copy(this.buf, this.n);
    this.n = perlu;
    return true;
  }
  isi(): Buffer {
    return this.buf ? this.buf.subarray(0, this.n) : Buffer.alloc(0);
  }
}

/**
 * Baca body multipart sambil mengalir: setiap bagian berkas dibatasi ukurannya saat datang,
 * seluruh body dibatasi `maksBody`, dan aliran dibatalkan begitu salah satu batas terlewati.
 * Isi tiap bagian berkas disimpan sekali saja di memori.
 */
export async function bacaMultipart(
  request: Request,
  opsi: { maksBody: number; berkas: Record<string, BatasBagian>; maksTeks: number },
): Promise<HasilMultipart> {
  const terlaluBesar = () => gagal("Body terlalu besar", 413);
  const bukanMultipart = () => gagal("Body harus multipart/form-data", 400);

  const len = Number(request.headers.get("content-length") || NaN);
  if (Number.isFinite(len) && len > opsi.maksBody) return terlaluBesar();
  const jenis = request.headers.get("content-type") ?? "";
  if (!/^multipart\/form-data\s*;/i.test(jenis) || !request.body) return bukanMultipart();

  let bb: busboy.Busboy;
  try {
    bb = busboy({
      headers: { "content-type": jenis },
      limits: { fieldSize: opsi.maksTeks },
    });
  } catch {
    return bukanMultipart();
  }

  // Perkiraan ukuran tiap bagian: Content-Length bila ada, supaya video cukup dialokasikan sekali.
  const perkiraan = Number.isFinite(len) && len > 0 ? len : 1024 * 1024;
  const penampung = new Map<string, Penampung>();
  const teks = new Map<string, string>();
  const berkasLain = new Set<string>();
  // Diubah dari dalam penangan peristiwa busboy.
  const st: { tolak: { ok: false; response: Response } | null; rusak: boolean } = { tolak: null, rusak: false };

  bb.on("file", (nama, aliran) => {
    aliran.on("error", () => undefined);
    // Hanya kunci milik objek sendiri: nama seperti "constructor" atau "__proto__" adalah bagian tak dikenal.
    const batas = Object.hasOwn(opsi.berkas, nama) ? opsi.berkas[nama] : undefined;
    if (!batas || penampung.has(nama)) {
      if (!batas) berkasLain.add(nama);
      aliran.resume();
      return;
    }
    const p = new Penampung(batas.maks, Math.min(batas.maks, perkiraan));
    penampung.set(nama, p);
    aliran.on("data", (potong: Buffer) => {
      if (st.tolak) return;
      if (!p.tambah(potong)) st.tolak = gagal(batas.pesan, 413);
    });
  });
  bb.on("field", (nama, nilai, info) => {
    if (info.valueTruncated) {
      st.tolak ??= gagal(`Bagian ${nama} lebih dari ${Math.round(opsi.maksTeks / 1000)} KB`, 413);
      return;
    }
    if (!teks.has(nama)) teks.set(nama, nilai);
  });
  // Penangan tetap: galat busboy berikutnya (mis. sesudah destroy) tidak pernah tanpa penangan.
  bb.on("error", () => {
    st.rusak = true;
  });
  const selesai = new Promise<void>((resolve) => {
    bb.once("close", resolve);
    bb.once("error", () => resolve());
  });
  const tungguAlir = () =>
    new Promise<void>((resolve) => {
      const lepas = () => {
        bb.off("drain", lepas);
        bb.off("close", lepas);
        bb.off("error", lepas);
        resolve();
      };
      bb.on("drain", lepas);
      bb.on("close", lepas);
      bb.on("error", lepas);
    });

  const reader = request.body.getReader();
  let jumlah = 0;
  try {
    for (;;) {
      if (st.tolak || st.rusak) break;
      const { done, value } = await reader.read();
      if (done) {
        bb.end();
        break;
      }
      jumlah += value.byteLength;
      if (jumlah > opsi.maksBody) {
        st.tolak = terlaluBesar();
        break;
      }
      if (!bb.write(Buffer.from(value.buffer, value.byteOffset, value.byteLength))) await tungguAlir();
    }
  } catch {
    st.rusak = true;
  }
  if (!st.tolak && !st.rusak) await selesai;
  if (st.tolak || st.rusak) {
    await reader.cancel().catch(() => undefined);
    bb.destroy();
    return st.tolak ?? bukanMultipart();
  }

  const berkas = new Map<string, Buffer>();
  for (const [nama, p] of penampung) berkas.set(nama, p.isi());
  return { ok: true, berkas, teks, berkasLain };
}
