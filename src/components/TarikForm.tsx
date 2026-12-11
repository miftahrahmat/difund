"use client";

import { useState } from "react";
import { ErrorBox } from "./ErrorBox";
import { Chip, btnPrimary, btnSecondary, card, checkbox, field, fieldLabel, td, th } from "./ui";
import { canPull, readList, selectionKey } from "../app/(admin)/tarik/selection";

type ProgramOpt = { id: string; nama: string; aktif?: boolean };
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

  const nPreviewErrors = preview?.items.filter((p) => p.error).length ?? 0;
  const hint =
    selected.length === 0
      ? "Pilih minimal satu program."
      : !ready && busy === null
        ? "Jalankan pratinjau dulu sebelum menarik data."
        : "";

  return (
    <div className="flex flex-col gap-5">
      <section className={`${card} flex flex-col gap-[18px] p-5`}>
        <fieldset className="flex flex-col gap-2.5">
          <legend className="mb-2.5 text-sm font-semibold">Program</legend>
          {programs.length === 0 && (
            <p className="text-sm text-muted">
              Belum ada program. Tambahkan di <a href="/pengaturan">Pengaturan</a>.
            </p>
          )}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-2">
            {programs.map((p) => {
              const on = selected.includes(p.id);
              return (
                <label
                  key={p.id}
                  className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border px-3 text-sm ${
                    on ? "border-accent bg-accent-soft" : "border-line bg-white hover:border-field"
                  }`}
                >
                  <input
                    type="checkbox"
                    className={checkbox}
                    disabled={busy !== null}
                    checked={on}
                    onChange={(e) => {
                      setSelected(e.target.checked ? [...selected, p.id] : selected.filter((x) => x !== p.id));
                      reset();
                    }}
                  />
                  <span className="flex-1">{p.nama}</span>
                  {!p.aktif && <span className="text-xs text-muted">nonaktif</span>}
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="flex flex-wrap gap-4">
          <label className={fieldLabel}>
            Dari tanggal
            <input type="date" disabled={busy !== null} value={since} max={defaultDate} onChange={(e) => { setSince(e.target.value); reset(); }} className={field} />
          </label>
          <label className={fieldLabel}>
            Sampai tanggal
            <input type="date" disabled={busy !== null} value={until} max={defaultDate} onChange={(e) => { setUntil(e.target.value); reset(); }} className={field} />
          </label>
          <p className="self-end pb-3 text-[13px] text-muted">Paling akhir kemarin, rentang paling lama 93 hari.</p>
        </div>

        {error && <ErrorBox>{error}</ErrorBox>}

        <div className="flex flex-wrap items-center gap-2.5">
          <button type="button" onClick={doPreview} disabled={busy !== null || selected.length === 0} className={btnSecondary}>
            {busy === "preview" ? "Menghitung..." : "Pratinjau"}
          </button>
          <button type="button" onClick={doPull} disabled={!ready} className={btnPrimary}>
            {busy === "pull" ? "Menarik data..." : "Tarik sekarang"}
          </button>
          {hint && <span className="text-[13px] text-muted">{hint}</span>}
        </div>
      </section>

      {preview && preview.key === currentKey && (
        <section className={`${card} flex flex-col gap-2.5 p-5`}>
          <h2 className="text-base font-semibold">Pratinjau: {total} sel akan berubah</h2>
          <p className="text-sm text-muted">
            {nPreviewErrors > 0
              ? "Program yang gagal dihitung akan ikut gagal saat ditarik. Perbaiki dulu atau hilangkan centangnya."
              : "Belum ada yang ditulis. Tekan Tarik sekarang untuk menulis ke spreadsheet."}
          </p>
          <ResultTable
            head={["Program", "Sel berubah", "Keterangan"]}
            rows={preview.items.map((p) => ({
              key: p.programId,
              cells: [nama(p.programId), p.error ? "–" : String(p.changedCells), p.error ?? "siap ditarik"],
              bad: !!p.error,
            }))}
          />
        </section>
      )}

      {results && (
        <section className={`${card} flex flex-col gap-2.5 p-5`}>
          <h2 className="text-base font-semibold">Hasil tarikan</h2>
          <ResultTable
            head={["Program", "Status", "Keterangan"]}
            rows={results.map((r) => ({
              key: r.programId,
              cells: [nama(r.programId), <Chip key="s" status={r.status} />, `${r.pesan} (${r.rowsWritten} baris)`],
              bad: r.status === "gagal",
            }))}
          />
        </section>
      )}
    </div>
  );
}

function ResultTable({
  head,
  rows,
}: {
  head: [string, string, string];
  rows: { key: string; cells: [React.ReactNode, React.ReactNode, React.ReactNode]; bad: boolean }[];
}) {
  return (
    <div className="overflow-x-auto rounded-[10px] border border-line">
      <table className="w-full text-sm">
        <thead>
          <tr>
            <th scope="col" className={`${th} w-[40%]`}>{head[0]}</th>
            <th scope="col" className={`${th} w-[25%]`}>{head[1]}</th>
            <th scope="col" className={`${th} w-[35%]`}>{head[2]}</th>
          </tr>
        </thead>
        <tbody className="[&_tr:last-child>*]:border-b-0">
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row" className={`${td} font-medium`}>{r.cells[0]}</th>
              <td className={td}>{r.cells[1]}</td>
              <td className={`${td} break-words ${r.bad ? "text-red-800" : "text-muted"}`}>{r.cells[2]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
