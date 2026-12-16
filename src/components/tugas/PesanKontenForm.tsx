"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { pesanKonten } from "../../app/(admin)/tugas/actions";
import { JENIS_PESANAN, type JenisPesanan } from "../../lib/tugas/pesanan";
import { ErrorBox } from "../ErrorBox";
import { btnPrimary, field, fieldLabel } from "../ui";

/** Varian bawaan dan pilihan per jenis; copy saja tidak punya varian. */
const VARIAN_BAWAAN: Record<JenisPesanan, number> = { "copy saja": 1, "konten gambar": 2, video: 1 };
const VARIAN_MAKS: Record<JenisPesanan, number> = { "copy saja": 0, "konten gambar": 4, video: 2 };

export function PesanKontenForm({
  programs,
  programId: programAwal,
  putaran,
}: {
  programs: { id: string; nama: string }[];
  programId: string;
  /** Mis. "±13.00" atau "besok ±08.00". */
  putaran: string;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  const sibuk = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const [programId, setProgramId] = useState(programAwal);
  const [jenis, setJenis] = useState<JenisPesanan>("konten gambar");
  const [varian, setVarian] = useState(VARIAN_BAWAAN["konten gambar"]);
  const [judul, setJudul] = useState("");
  const [brief, setBrief] = useState("");

  function ubahJenis(j: JenisPesanan) {
    setJenis(j);
    setVarian(VARIAN_BAWAAN[j]);
  }

  function kirim() {
    if (sibuk.current) return;
    sibuk.current = true;
    setError(null);
    start(async () => {
      try {
        const r = await pesanKonten({ programId, jenis, varian, judul, brief });
        if (r.ok) router.push(r.data ? `/tugas/keputusan/${r.data.id}` : "/tugas");
        else {
          setError(r.error);
          sibuk.current = false;
        }
      } catch {
        setError("Gagal mengirim pesanan. Coba lagi.");
        sibuk.current = false;
      }
    });
  }

  return (
    <form
      ref={formRef}
      onSubmit={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") e.preventDefault();
      }}
      className="flex flex-col gap-5"
    >
      <label className={`${fieldLabel} max-w-md`}>
        Program
        <select
          name="programId"
          value={programId}
          required
          disabled={pending}
          onChange={(e) => setProgramId(e.target.value)}
          className={field}
        >
          {programAwal === "" && <option value="">Pilih program</option>}
          {programs.map((p) => (
            <option key={p.id} value={p.id}>{p.nama}</option>
          ))}
        </select>
      </label>

      <fieldset className="flex flex-col gap-2" disabled={pending}>
        <legend className="mb-1 text-[13px] font-medium">Jenis konten</legend>
        <div className="flex flex-wrap gap-4">
          {JENIS_PESANAN.map((j) => (
            <label key={j} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="jenis"
                value={j}
                checked={jenis === j}
                onChange={() => ubahJenis(j)}
              />
              {j}
            </label>
          ))}
        </div>
      </fieldset>

      {jenis !== "copy saja" && (
        <label className={`${fieldLabel} max-w-xs`}>
          Jumlah varian
          <select
            name="varian"
            value={varian}
            disabled={pending}
            onChange={(e) => setVarian(Number(e.target.value))}
            className={field}
          >
            {Array.from({ length: VARIAN_MAKS[jenis] }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </label>
      )}

      <label className={fieldLabel}>
        Judul pesanan
        <input
          name="judul"
          value={judul}
          required
          maxLength={120}
          disabled={pending}
          onChange={(e) => setJudul(e.target.value)}
          className={field}
        />
      </label>

      <label className={fieldLabel}>
        Brief
        <textarea
          name="brief"
          value={brief}
          required
          minLength={20}
          maxLength={2000}
          rows={6}
          disabled={pending}
          onChange={(e) => setBrief(e.target.value)}
          className={`${field} py-2`}
        />
        <span className="text-xs font-normal text-muted">20 sampai 2000 karakter.</span>
        <span className="text-xs font-normal text-muted">
          Tulis tanggal seperti &quot;8 Desember&quot; dan nominal seperti &quot;Rp 6,28 miliar&quot;. Deretan angka panjang
          terbaca sebagai nomor telepon dan ditolak.
        </span>
      </label>

      {error && <ErrorBox>{error}</ErrorBox>}

      <div className="flex flex-col gap-3">
        <div>
          <button
            type="button"
            disabled={pending}
            onClick={() => formRef.current?.reportValidity() && kirim()}
            className={btnPrimary}
          >
            {pending ? "Mengirim…" : "Kirim pesanan"}
          </button>
        </div>
        <p className="text-sm text-muted">Copy perlu kamu setujui dulu sebelum gambar atau video dibuat.</p>
        <p className="text-sm text-muted">Tugas mulai dikerjakan pada putaran berikutnya, {putaran}</p>
      </div>
    </form>
  );
}
