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
            Huruf kecil, angka, dan tanda hubung. Tidak bisa diubah setelah disimpan.
          </span>
        )}
      </label>
      <label className={fieldLabel}>
        Nama program
        <input name="nama" defaultValue={program?.nama} required className={input} />
      </label>
      <label className={fieldLabel}>
        Nama mitra
        <input name="nama_mitra" defaultValue={program?.namaMitra} className={input} />
      </label>
      <label className={fieldLabel}>
        Slug program
        <input name="metabase_program_param" defaultValue={program?.metabaseProgramParam} placeholder={program?.id ?? "kosongkan = pakai ID program"} className={input} />
        <span className="text-xs font-normal text-muted">
          Bagian akhir alamat amalsholeh.com/&lt;slug&gt;. Kosongkan bila sama dengan ID program. Dipakai juga untuk Metabase dan untuk membaca info program.
        </span>
      </label>
      <label className={fieldLabel}>
        Budget iklan (Rp, total program)
        <input name="budget_iklan" inputMode="numeric" defaultValue={program?.budgetIklan ?? ""} placeholder="50.000.000" className={input} />
      </label>
      <label className={fieldLabel}>
        Tanggal mulai iklan
        <input name="tanggal_mulai_iklan" type="date" defaultValue={program?.tanggalMulaiIklan} className={input} />
      </label>
      <label className={`${fieldLabel} col-span-full`}>
        Link konten
        <input
          name="link_konten"
          defaultValue={program?.folderKontenId ? `https://drive.google.com/drive/folders/${program.folderKontenId}` : ""}
          className={input}
        />
        <span className="text-xs font-normal text-muted">
          Tautan folder Google Drive berisi foto dan video asli program. Foto (JPG, PNG, WebP) dan video (MP4, MOV) di subfolder langsungnya (misalnya per kategori) ikut dibaca.
        </span>
      </label>
      <label className={`${fieldLabel} col-span-full`}>
        Spreadsheet laporan (tautan atau ID)
        <input name="spreadsheet_url" defaultValue={program?.spreadsheetId} required className={input} />
      </label>
      <label className={fieldLabel}>
        ID akun iklan Meta
        <input name="meta_ad_account_id" defaultValue={program?.metaAdAccountId} required placeholder="act_123456 atau 123456" className={input} />
      </label>
      <label className={fieldLabel}>
        ID question Metabase (pisahkan dengan koma)
        <input name="metabase_card_ids" defaultValue={program?.metabaseCardIds.join(", ")} required placeholder="56, 57" className={input} />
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
        ID Page Facebook
        <input name="meta_page_id" inputMode="numeric" defaultValue={program?.metaPageId} className={input} />
        <span className="text-xs font-normal text-muted">
          Angka ID Page yang dipakai iklan. Lihat di Business Settings → Pages.
        </span>
      </label>
      <label className={fieldLabel}>
        ID akun Instagram
        <input name="meta_ig_user_id" inputMode="numeric" defaultValue={program?.metaIgUserId} className={input} />
        <span className="text-xs font-normal text-muted">
          Opsional. Angka ID akun Instagram (Business Settings → Instagram accounts). Kosong = iklan tampil atas nama Page.
        </span>
      </label>
      <label className={`${fieldLabel} col-span-full`}>
        URL tujuan
        <input name="url_tujuan" type="url" defaultValue={program?.urlTujuan} placeholder="https://www.amalsholeh.com/..." className={input} />
        <span className="text-xs font-normal text-muted">
          Opsional. Kosong = halaman program amalsholeh.com/&lt;slug&gt;.
        </span>
      </label>
      <label className="col-span-full flex min-h-11 items-center gap-2.5 text-sm">
        <input type="checkbox" className={checkbox} name="aktif" defaultChecked={program ? program.aktif : true} />
        Aktif (ikut tarikan harian)
      </label>
      <label className="col-span-full flex min-h-11 items-start gap-2.5 text-sm">
        <input type="checkbox" className={`${checkbox} mt-1`} name="agen_ubah_langsung" defaultChecked={program?.agenUbahLangsung ?? false} />
        <span className="flex flex-col gap-0.5">
          Agen boleh mengubah iklan langsung
          <span className="text-xs font-normal text-muted">
            Agen boleh menjeda iklan yang kalah dan mengubah anggaran harian sampai 20% tanpa menunggu persetujuan. Semua perubahan tercatat dan bisa dibatalkan.
          </span>
        </span>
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
