"use client";

import { useState } from "react";
import { ErrorBox } from "./ErrorBox";
import { canPull, readList, selectionKey } from "../app/(admin)/tarik/selection";

type ProgramOpt = { id: string; nama: string };
type Preview = { programId: string; changedCells: number; error?: string };
type Result = { programId: string; status: string; pesan: string; rowsWritten: number };

const BAD_RESPONSE = "Respons server tidak terbaca. Sesi mungkin sudah berakhir: muat ulang halaman lalu login lagi.";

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
  const [preview, setPreview] = useState<{ key: string; items: Preview[] } | null>(null);
  const [results, setResults] = useState<Result[] | null>(null);

  const nama = (id: string) => programs.find((p) => p.id === id)?.nama ?? id;
  const body = () => ({ programIds: selected, since, until });
  const reset = () => {
    setPreview(null);
    setResults(null);
    setError(null);
  };
  const currentKey = selectionKey(selected, since, until);
  const ready = canPull(preview?.key ?? null, currentKey, busy);
  const total = preview?.items.reduce((n, p) => n + p.changedCells, 0) ?? 0;

  async function doPreview() {
    reset();
    const key = currentKey;
    setBusy("preview");
    const r = await post<unknown>("/api/tarik/pratinjau", body());
    setBusy(null);
    if (!r.ok) return setError(r.error);
    const items = readList<Preview>(r.data, "preview");
    if (items) setPreview({ key, items });
    else setError(BAD_RESPONSE);
  }

  async function doPull() {
    if (!ready) return;
    if (total > 0 && !window.confirm(`${total} sel akan berubah. Lanjutkan tarik data?`)) return;
    setError(null);
    setBusy("pull");
    const r = await post<unknown>("/api/tarik", body());
    setBusy(null);
    if (!r.ok) return setError(r.error);
    const items = readList<Result>(r.data, "results");
    setPreview(null);
    if (items) setResults(items);
    else setError(BAD_RESPONSE);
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
              disabled={busy !== null}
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
          <input type="date" disabled={busy !== null} value={since} max={defaultDate} onChange={(e) => { setSince(e.target.value); reset(); }} className={`${field} block`} />
        </label>
        <label className="text-sm">
          Tanggal selesai
          <input type="date" disabled={busy !== null} value={until} max={defaultDate} onChange={(e) => { setUntil(e.target.value); reset(); }} className={`${field} block`} />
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
          disabled={!ready}
          className="rounded bg-black px-4 py-2 text-sm text-white disabled:opacity-50"
        >
          {busy === "pull" ? "Menarik data..." : "Tarik sekarang"}
        </button>
      </div>

      {error && <ErrorBox>{error}</ErrorBox>}

      {preview && preview.key === currentKey && (
        <section className="space-y-2 rounded border border-gray-200 p-4 text-sm">
          <p className="font-medium">{total} sel akan berubah</p>
          <ul className="space-y-1">
            {preview.items.map((p) => (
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
