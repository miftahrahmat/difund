"use client";

import { useState, useTransition } from "react";
import { saveProgram } from "../app/(admin)/pengaturan/actions";
import type { Program } from "../lib/config/types";

const input = "w-full rounded border border-gray-300 px-3 py-2 text-sm";

export function ProgramForm({ program }: { program?: Program }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const editing = !!program;

  function submit(fd: FormData, form: HTMLFormElement) {
    setMsg(null);
    start(async () => {
      const r = await saveProgram(fd);
      if (r.ok) {
        setMsg({ ok: true, text: "Tersimpan" });
        if (!editing) form.reset();
      } else setMsg({ ok: false, text: r.error });
    });
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit(new FormData(e.currentTarget), e.currentTarget);
      }}
      className="grid gap-3 sm:grid-cols-2"
    >
      <input type="hidden" name="mode" value={editing ? "ubah" : "tambah"} />
      <label className="text-sm">
        ID program
        <input name="id" defaultValue={program?.id} readOnly={editing} required placeholder="mis. sudan" className={`${input} ${editing ? "bg-gray-100" : ""}`} />
      </label>
      <label className="text-sm">
        Nama
        <input name="nama" defaultValue={program?.nama} required className={input} />
      </label>
      <label className="text-sm sm:col-span-2">
        Spreadsheet program (tautan atau ID)
        <input name="spreadsheet_url" defaultValue={program?.spreadsheetId} required className={input} />
      </label>
      <label className="text-sm">
        ID akun iklan Meta
        <input name="meta_ad_account_id" defaultValue={program?.metaAdAccountId} required placeholder="act_123456 atau 123456" className={input} />
      </label>
      <label className="text-sm">
        Tipe aksi hasil Meta
        <input name="meta_result_action_type" defaultValue={program?.metaResultActionType} required className={input} />
        <span className="mt-1 block text-xs text-gray-500">
          Contoh: offsite_conversion.fb_pixel_purchase, offsite_conversion.fb_pixel_lead,
          offsite_conversion.custom.&lt;id&gt;
        </span>
      </label>
      <label className="text-sm">
        ID question Metabase (pisahkan dengan koma)
        <input name="metabase_card_ids" defaultValue={program?.metabaseCardIds.join(", ")} required placeholder="56, 57" className={input} />
      </label>
      <label className="text-sm">
        Parameter program Metabase (opsional)
        <input name="metabase_program_param" defaultValue={program?.metabaseProgramParam} className={input} />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="aktif" defaultChecked={program ? program.aktif : true} />
        Aktif (ikut tarikan harian)
      </label>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button type="submit" disabled={pending} className="rounded bg-black px-4 py-2 text-sm text-white disabled:opacity-50">
          {pending ? "Menyimpan..." : editing ? "Simpan perubahan" : "Tambah program"}
        </button>
        {msg && (
          <span role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-green-700" : "text-red-700"}`}>
            {msg.text}
          </span>
        )}
      </div>
    </form>
  );
}
