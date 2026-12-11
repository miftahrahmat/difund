"use client";

import { useState, useTransition } from "react";
import { saveProgram } from "../app/(admin)/pengaturan/actions";
import type { Program } from "../lib/config/types";
import { btnPrimary, checkbox, field as input, fieldLabel } from "./ui";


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
      className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-3.5"
    >
      <input type="hidden" name="mode" value={editing ? "ubah" : "tambah"} />
      <label className={fieldLabel}>
        ID program
        <input name="id" defaultValue={program?.id} readOnly={editing} required placeholder="mis. sedekah-rutin-subuh" className={input} />
        {!editing && (
          <span className="text-xs font-normal text-muted">
            Samakan dengan slug program di website (bagian akhir URL halaman donasi). Dipakai juga untuk Metabase.
          </span>
        )}
      </label>
      <label className={fieldLabel}>
        Nama
        <input name="nama" defaultValue={program?.nama} required className={input} />
      </label>
      <label className={`${fieldLabel} col-span-full`}>
        Spreadsheet program (tautan atau ID)
        <input name="spreadsheet_url" defaultValue={program?.spreadsheetId} required className={input} />
      </label>
      <label className={fieldLabel}>
        ID akun iklan Meta
        <input name="meta_ad_account_id" defaultValue={program?.metaAdAccountId} required placeholder="act_123456 atau 123456" className={input} />
      </label>
      <label className={fieldLabel}>
        Tipe aksi hasil Meta
        <input name="meta_result_action_type" defaultValue={program?.metaResultActionType} required className={input} />
        <span className="text-xs font-normal text-muted">
          Contoh: offsite_conversion.fb_pixel_purchase, offsite_conversion.fb_pixel_lead,
          offsite_conversion.custom.&lt;id&gt;
        </span>
      </label>
      <label className={fieldLabel}>
        ID question Metabase (pisahkan dengan koma)
        <input name="metabase_card_ids" defaultValue={program?.metabaseCardIds.join(", ")} required placeholder="56, 57" className={input} />
      </label>
      <label className={fieldLabel}>
        Slug program di Metabase (opsional)
        <input name="metabase_program_param" defaultValue={program?.metabaseProgramParam} placeholder={program?.id ?? "kosongkan = pakai ID program"} className={input} />
        <span className="text-xs font-normal text-muted">
          Kosongkan untuk memakai ID program. Isi hanya bila slug di website berbeda dari ID program.
        </span>
      </label>
      <label className="col-span-full flex min-h-11 items-center gap-2.5 text-sm">
        <input type="checkbox" className={checkbox} name="aktif" defaultChecked={program ? program.aktif : true} />
        Aktif (ikut tarikan harian)
      </label>
      <div className="col-span-full flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={btnPrimary}>
          {pending ? "Menyimpan..." : editing ? "Simpan perubahan" : "Tambah program"}
        </button>
        {msg && (
          <span role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-green-800" : "text-red-800"}`}>
            {msg.text}
          </span>
        )}
      </div>
    </form>
  );
}
