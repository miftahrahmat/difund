"use client";

import { useState, useTransition } from "react";
import { ubahStatusLaporan } from "../../app/(admin)/laporan/actions";
import { labelStatus } from "../../lib/laporan/status";
import { LAPORAN_STATUS, type LaporanStatus } from "../../lib/laporan/types";
import { ErrorBox } from "../ErrorBox";
import { btnPrimary, field } from "../ui";

export function StatusForm({ id, status }: { id: string; status: LaporanStatus }) {
  const [nilai, setNilai] = useState<LaporanStatus>(status);
  const [pending, start] = useTransition();
  const [pesan, setPesan] = useState<{ ok: boolean; text: string } | null>(null);

  function simpan() {
    setPesan(null);
    start(async () => {
      const r = await ubahStatusLaporan(id, nilai);
      setPesan(r.ok ? { ok: true, text: "Tersimpan" } : { ok: false, text: r.error });
    });
  }

  return (
    <div className="flex flex-col gap-2 print:hidden">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          simpan();
        }}
        className="flex flex-wrap items-center gap-2"
      >
        <label className="sr-only" htmlFor="status-laporan">Status laporan</label>
        <select
          id="status-laporan"
          value={nilai}
          disabled={pending}
          onChange={(e) => {
            setNilai(e.target.value as LaporanStatus);
            setPesan(null);
          }}
          className={`${field} w-auto`}
        >
          {LAPORAN_STATUS.map((s) => (
            <option key={s} value={s}>{labelStatus(s)}</option>
          ))}
        </select>
        <button type="submit" disabled={pending || nilai === status} className={btnPrimary}>
          {pending ? "Menyimpan…" : "Simpan"}
        </button>
        {pesan?.ok && <span role="status" className="text-sm text-green-700">{pesan.text}</span>}
      </form>
      {pesan && !pesan.ok && <ErrorBox>{pesan.text}</ErrorBox>}
    </div>
  );
}
