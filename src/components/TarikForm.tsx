"use client";

import { useState } from "react";
import { ErrorBox } from "./ErrorBox";

type ProgramOpt = { id: string; nama: string };
type Preview = { programId: string; changedCells: number; error?: string };
type Result = { programId: string; status: string; pesan: string; rowsWritten: number };

async function post<T>(url: string, body: unknown): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: json.error ?? `Permintaan gagal (${res.status})` };
    return { ok: true, data: json as T };
  } catch {
    return { ok: false, error: "Tidak bisa menghubungi server" };
  }
}

export function TarikForm({ programs, defaultDate }: { programs: ProgramOpt[]; defaultDate: string }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [since, setSince] = useState(defaultDate);
  const [until, setUntil] = useState(defaultDate);
  const [busy, setBusy] = useState<null | "preview" | "pull">(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview[] | null>(null);
  const [results, setResults] = useState<Result[] | null>(null);

  const nama = (id: string) => programs.find((p) => p.id === id)?.nama ?? id;
  const body = () => ({ programIds: selected, since, until });
  const reset = () => {
    setPreview(null);
    setResults(null);
    setError(null);
  };
  const total = preview?.reduce((n, p) => n + p.changedCells, 0) ?? 0;

  async function doPreview() {
    reset();
    setBusy("preview");
    const r = await post<{ preview: Preview[] }>("/api/tarik/pratinjau", body());
    setBusy(null);
    if (r.ok) setPreview(r.data.preview);
    else setError(r.error);
  }

  async function doPull() {
    if (total > 0 && !window.confirm(`${total} sel akan berubah. Lanjutkan tarik data?`)) return;
    setError(null);
    setBusy("pull");
    const r = await post<{ results: Result[] }>("/api/tarik", body());
    setBusy(null);
    if (r.ok) {
      setResults(r.data.results);
      setPreview(null);
    } else setError(r.error);
  }

  const field = "rounded border border-gray-300 px-3 py-2 text-sm";

  return (
    <div className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Program</legend>
        {programs.length === 0 && <p className="text-sm text-gray-600">Belum ada program. Tambahkan di Pengaturan.</p>}
        {programs.map((p) => (
          <label key={p.id} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={selected.includes(p.id)}
              onChange={(e) => {
                setSelected(e.target.checked ? [...selected, p.id] : selected.filter((x) => x !== p.id));
                reset();
              }}
            />
            {p.nama}
          </label>
        ))}
      </fieldset>

      <div className="flex flex-wrap gap-4">
        <label className="text-sm">
          Tanggal mulai
          <input type="date" value={since} max={defaultDate} onChange={(e) => { setSince(e.target.value); reset(); }} className={`${field} block`} />
        </label>
        <label className="text-sm">
          Tanggal selesai
          <input type="date" value={until} max={defaultDate} onChange={(e) => { setUntil(e.target.value); reset(); }} className={`${field} block`} />
        </label>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={doPreview}
          disabled={busy !== null || selected.length === 0}
          className="rounded border border-black px-4 py-2 text-sm disabled:opacity-50"
        >
          {busy === "preview" ? "Menghitung..." : "Pratinjau"}
        </button>
        <button
          type="button"
          onClick={doPull}
          disabled={busy !== null || preview === null}
          className="rounded bg-black px-4 py-2 text-sm text-white disabled:opacity-50"
        >
          {busy === "pull" ? "Menarik data..." : "Tarik sekarang"}
        </button>
      </div>

      {error && <ErrorBox>{error}</ErrorBox>}

      {preview && (
        <section className="space-y-2 rounded border border-gray-200 p-4 text-sm">
          <p className="font-medium">{total} sel akan berubah</p>
          <ul className="space-y-1">
            {preview.map((p) => (
              <li key={p.programId}>
                {nama(p.programId)}:{" "}
                {p.error ? <span className="text-red-700">{p.error}</span> : `${p.changedCells} sel`}
              </li>
            ))}
          </ul>
        </section>
      )}

      {results && (
        <section className="space-y-2 rounded border border-gray-200 p-4 text-sm">
          <p className="font-medium">Hasil</p>
          <ul className="space-y-1">
            {results.map((r) => (
              <li key={r.programId} className={r.status === "gagal" ? "text-red-700" : ""}>
                {nama(r.programId)}: {r.status}. {r.pesan} ({r.rowsWritten} baris)
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
