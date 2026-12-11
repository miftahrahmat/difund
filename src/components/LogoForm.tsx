"use client";

import { useState, useTransition } from "react";
import { hapusLogo, unggahLogo } from "../app/(admin)/pengaturan/actions";
import { btnPrimary, btnSecondary, field as input, fieldLabel } from "./ui";

export function LogoForm({ programId, logoUrl }: { programId: string; logoUrl: string | null }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function submit(fd: FormData, form: HTMLFormElement) {
    setMsg(null);
    start(async () => {
      const r = await unggahLogo(fd);
      if (r.ok) {
        setMsg({ ok: true, text: "Logo tersimpan" });
        form.reset();
      } else setMsg({ ok: false, text: r.error });
    });
  }

  function lepas(form: HTMLFormElement | null) {
    if (!form || !confirm("Lepas logo mitra dari program ini? Berkas di Google Drive tidak dihapus.")) return;
    setMsg(null);
    const fd = new FormData();
    fd.set("programId", programId);
    start(async () => {
      const r = await hapusLogo(fd);
      if (r.ok) {
        setMsg({ ok: true, text: "Logo dilepas dari program; desain kembali memakai logo Amal Sholeh saja." });
        form.reset();
      } else setMsg({ ok: false, text: r.error });
    });
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit(new FormData(e.currentTarget), e.currentTarget);
      }}
      className="flex flex-wrap items-start gap-4"
    >
      <input type="hidden" name="programId" value={programId} />
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt="Logo mitra saat ini" width={64} height={64} className="size-16 rounded-md border border-line bg-white object-contain" />
      ) : (
        <div className="grid size-16 place-items-center rounded-md border border-dashed border-line text-xs text-muted">Belum ada</div>
      )}
      <div className="flex min-w-[260px] flex-1 flex-col gap-2">
        <label className={fieldLabel}>
          Logo mitra
          <input name="logo" type="file" required accept="image/png,image/jpeg,image/webp" className={input} />
          <span className="text-xs font-normal text-muted">
            PNG, JPEG, atau WebP, maksimal 2 MB. Opsional. Bila kosong, desain memakai logo Amal Sholeh saja.
          </span>
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={pending} className={btnPrimary}>
            {pending ? "Mengunggah..." : "Unggah logo"}
          </button>
          {logoUrl && (
            <button
              type="button"
              disabled={pending}
              onClick={(e) => lepas(e.currentTarget.form)}
              className={btnSecondary}
            >
              Hapus logo
            </button>
          )}
          {msg && (
            <span role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-green-800" : "text-red-800"}`}>
              {msg.text}
            </span>
          )}
        </div>
      </div>
    </form>
  );
}
