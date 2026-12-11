"use client";

import { useState, useTransition } from "react";
import { saveKampanye } from "../app/(admin)/pengaturan/actions";
import { btnSecondary, fieldLabel } from "./ui";

export function KampanyeForm({ programId, initial }: { programId: string; initial: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [text, setText] = useState(initial);

  return (
    <div className="flex flex-col gap-3">
      <label className={fieldLabel}>
        Kampanye Meta (satu ID per baris, boleh diikuti nama setelah koma)
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          placeholder={"120201234567,Nama kampanye\n120201234568"}
          className="w-full resize-y rounded-lg border border-field bg-white px-3 py-2.5 font-mono text-sm font-normal"
        />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            setMsg(null);
            start(async () => {
              const r = await saveKampanye(programId, text);
              setMsg(r.ok ? { ok: true, text: "Tersimpan" } : { ok: false, text: r.error });
            });
          }}
          className={btnSecondary}
        >
          {pending ? "Menyimpan..." : "Simpan kampanye"}
        </button>
        {msg && <span role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-green-800" : "text-red-800"}`}>{msg.text}</span>}
      </div>
    </div>
  );
}
