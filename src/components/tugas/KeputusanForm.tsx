"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Plus, Trash2 } from "lucide-react";
import { catatKeputusan, konfirmasiKeputusanAction, tolakKeputusanAction } from "../../app/(admin)/tugas/actions";
import type { Usulan } from "../../lib/laporan/types";
import { gabungUsulan } from "../../lib/tugas/usulan";
import { JENIS_TUGAS, PERAN, type JenisTugas, type Peran, type RencanaTugas } from "../../lib/tugas/types";
import { ErrorBox } from "../ErrorBox";
import { btnPrimary, btnSecondary, field, fieldLabel } from "../ui";

const MAKS_BARIS = 6;

type Baris = { key: number; jenis: JenisTugas; peran: Peran; judul: string };

type Props =
  | {
      mode: "baru";
      programs: { id: string; nama: string }[];
      programId: string;
      laporanId: string;
      /** Usulan tindakan dari laporan terkait, untuk tombol "Gunakan usulan". */
      usulan?: Usulan[];
    }
  | {
      mode: "sunting";
      id: string;
      teks: string;
      kutipan: string;
      rencana: RencanaTugas[];
      /** Mis. "±13.00" atau "besok ±08.00". */
      putaran: string;
    };

let nomor = 0;
const barisBaru = (r?: RencanaTugas): Baris => ({
  key: ++nomor,
  jenis: r?.jenis ?? "umum",
  peran: r?.peran ?? "strategi",
  judul: r?.judul ?? "",
});

export function KeputusanForm(props: Props) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  const sibuk = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const [programId, setProgramId] = useState(props.mode === "baru" ? props.programId : "");
  const [teks, setTeks] = useState(props.mode === "sunting" ? props.teks : "");
  const [kutipan, setKutipan] = useState(props.mode === "sunting" ? props.kutipan : "");
  const [baris, setBaris] = useState<Baris[]>(() =>
    props.mode === "sunting" && props.rencana.length > 0 ? props.rencana.map(barisBaru) : [barisBaru()],
  );

  const usulan = props.mode === "baru" ? (props.usulan ?? []) : [];
  const [dipakai, setDipakai] = useState<number[]>([]);

  /** Isi formulir dari satu usulan; usulan berikutnya ditambahkan ke keputusan yang sama. */
  function gunakan(i: number) {
    const u = usulan[i];
    const kosong = baris.length === 1 && baris[0].judul.trim() === "";
    const hasil = gabungUsulan({ teks, kutipan, rencana: kosong ? [] : rencana() }, u, MAKS_BARIS);
    setTeks(hasil.teks);
    setKutipan(hasil.kutipan);
    setBaris(hasil.rencana.map(barisBaru));
    setDipakai((d) => [...d, i]);
  }

  const ubah = (key: number, p: Partial<Baris>) => setBaris((b) => b.map((x) => (x.key === key ? { ...x, ...p } : x)));
  const rencana = () => baris.map(({ jenis, peran, judul }) => ({ jenis, peran, judul }));

  /** Satu pengiriman pada satu waktu: mencegah konfirmasi ganda. */
  function kirim(fn: () => Promise<{ ok: true; selesai: () => void } | { ok: false; error: string }>) {
    if (sibuk.current) return;
    sibuk.current = true;
    setError(null);
    start(async () => {
      try {
        const r = await fn();
        if (r.ok) r.selesai();
        else setError(r.error);
      } catch {
        setError("Gagal menyimpan. Coba lagi.");
      } finally {
        sibuk.current = false;
      }
    });
  }

  function simpanBaru() {
    if (props.mode !== "baru") return;
    kirim(async () => {
      const r = await catatKeputusan({ programId, laporanId: props.laporanId, teks, kutipan, rencana: rencana() });
      if (!r.ok) return r;
      const id = r.data?.id;
      return { ok: true, selesai: () => router.push(id ? `/tugas/keputusan/${id}` : "/tugas") };
    });
  }

  function konfirmasi() {
    if (props.mode !== "sunting") return;
    if (!window.confirm("Konfirmasi keputusan ini? Tugas akan dibuat dan dikerjakan agen.")) return;
    kirim(async () => {
      const r = await konfirmasiKeputusanAction(props.id, { teks, kutipan, rencana: rencana() });
      return r.ok ? { ok: true, selesai: () => router.refresh() } : r;
    });
  }

  function tolak() {
    if (props.mode !== "sunting") return;
    if (!window.confirm("Tolak keputusan ini? Tidak ada tugas yang dibuat.")) return;
    kirim(async () => {
      const r = await tolakKeputusanAction(props.id);
      return r.ok ? { ok: true, selesai: () => router.refresh() } : r;
    });
  }

  return (
    <form
      ref={formRef}
      onSubmit={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        // Enter di kolom isian tidak boleh menyimpan atau mengonfirmasi tanpa peringatan
        if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") e.preventDefault();
      }}
      className="flex flex-col gap-5"
    >
      {props.mode === "baru" && (
        <>
          <label className={`${fieldLabel} max-w-md`}>
            Program
            <select
              value={programId}
              required
              disabled={pending}
              onChange={(e) => setProgramId(e.target.value)}
              className={field}
            >
              <option value="" disabled>Pilih program</option>
              {props.programs.map((p) => (
                <option key={p.id} value={p.id}>{p.nama}</option>
              ))}
            </select>
          </label>
          {props.laporanId && (
            <p className="text-sm text-muted">
              Terkait laporan <span className="break-all font-medium text-ink">{props.laporanId}</span>. Laporan
              ditandai sudah dibahas setelah keputusan disimpan.
            </p>
          )}
        </>
      )}

      {usulan.length > 0 && (
        <section aria-labelledby="h-usulan" className="flex flex-col gap-2">
          <h2 id="h-usulan" className="text-[13px] font-medium">Usulan dari laporan</h2>
          <p className="text-xs text-muted">
            Tombol mengisi keputusan, kutipan, dan satu tugas strategi. Pilih beberapa usulan untuk digabung dalam satu keputusan.
          </p>
          <ul className="flex flex-col gap-2">
            {usulan.map((u, i) => {
              const sudah = dipakai.includes(i);
              return (
                <li key={i} className="flex flex-col gap-2 rounded-xl border border-line p-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 text-sm">
                    <p className="font-medium">{i + 1}. {u.judul}</p>
                    <p className="text-muted">{u.alasan}</p>
                  </div>
                  <button
                    type="button"
                    disabled={pending || sudah}
                    onClick={() => gunakan(i)}
                    className={`${btnSecondary} shrink-0`}
                  >
                    {sudah ? (
                      <>
                        <Check aria-hidden="true" className="size-4" />
                        Dipakai
                      </>
                    ) : (
                      "Gunakan usulan"
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <label className={fieldLabel}>
        Keputusan
        <textarea
          value={teks}
          required
          maxLength={500}
          rows={3}
          disabled={pending}
          onChange={(e) => setTeks(e.target.value)}
          className={`${field} py-2`}
        />
        <span className="text-xs font-normal text-muted">Maksimal 500 karakter.</span>
      </label>

      <label className={fieldLabel}>
        Kutipan dari rapat (opsional)
        <textarea
          value={kutipan}
          maxLength={1000}
          rows={3}
          disabled={pending}
          onChange={(e) => setKutipan(e.target.value)}
          className={`${field} py-2`}
        />
      </label>

      <fieldset className="flex flex-col gap-3" disabled={pending}>
        <legend className="mb-1 text-[13px] font-medium">Rencana tugas (maksimal {MAKS_BARIS})</legend>
        {baris.map((b, i) => (
          <div
            key={b.key}
            className="grid grid-cols-1 gap-2 rounded-xl border border-line p-3 sm:grid-cols-[10rem_10rem_1fr_auto] sm:items-end sm:border-0 sm:p-0"
          >
            <label className={fieldLabel}>
              <span className={i === 0 ? "" : "sm:sr-only"}>Jenis</span>
              <select value={b.jenis} onChange={(e) => ubah(b.key, { jenis: e.target.value as JenisTugas })} className={field}>
                {JENIS_TUGAS.map((j) => (
                  <option key={j} value={j}>{j}</option>
                ))}
              </select>
            </label>
            <label className={fieldLabel}>
              <span className={i === 0 ? "" : "sm:sr-only"}>Peran</span>
              <select value={b.peran} onChange={(e) => ubah(b.key, { peran: e.target.value as Peran })} className={field}>
                {PERAN.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </label>
            <label className={fieldLabel}>
              <span className={i === 0 ? "" : "sm:sr-only"}>Judul tugas</span>
              <input
                value={b.judul}
                required
                maxLength={160}
                onChange={(e) => ubah(b.key, { judul: e.target.value })}
                className={field}
              />
            </label>
            <button
              type="button"
              aria-label={`Hapus baris ${i + 1}`}
              disabled={baris.length === 1}
              onClick={() => setBaris((x) => x.filter((y) => y.key !== b.key))}
              className={`${btnSecondary} px-3`}
            >
              <Trash2 aria-hidden="true" className="size-4" />
            </button>
          </div>
        ))}
        <div>
          <button
            type="button"
            disabled={baris.length >= MAKS_BARIS}
            onClick={() => setBaris((x) => [...x, barisBaru()])}
            className={btnSecondary}
          >
            <Plus aria-hidden="true" className="size-4" />
            Tambah baris
          </button>
        </div>
      </fieldset>

      {error && <ErrorBox>{error}</ErrorBox>}

      {props.mode === "baru" ? (
        <div>
          <button
            type="button"
            disabled={pending}
            onClick={() => formRef.current?.reportValidity() && simpanBaru()}
            className={btnPrimary}
          >
            {pending ? "Menyimpan…" : "Simpan keputusan"}
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => formRef.current?.reportValidity() && konfirmasi()}
              className={btnPrimary}
            >
              {pending ? "Memproses…" : "Konfirmasi"}
            </button>
            <button type="button" disabled={pending} onClick={tolak} className={btnSecondary}>
              Tolak
            </button>
          </div>
          <p className="text-sm text-muted">Tugas mulai dikerjakan pada putaran berikutnya, {props.putaran}</p>
        </div>
      )}
    </form>
  );
}
