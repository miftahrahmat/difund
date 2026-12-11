"use client";

import { useState, useTransition } from "react";
import { saveKampanye } from "../app/(admin)/pengaturan/actions";

export function KampanyeForm({ programId, initial }: { programId: string; initial: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [text, setText] = useState(initial);

  return (
    <div className="space-y-2">
      <label className="block text-sm">
        Kampanye Meta (satu ID per baris, boleh diikuti nama setelah koma)
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          placeholder={"120201234567,Nama kampanye\n120201234568"}
          className="mt-1 w-full rounded border border-gray-300 px-3 py-2 font-mono text-sm"
        />
      </label>
      <div className="flex items-center gap-3">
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
          className="rounded bg-black px-4 py-2 text-sm text-white disabled:opacity-50"
        >
          {pending ? "Menyimpan..." : "Simpan kampanye"}
        </button>
        {msg && <span role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-green-700" : "text-red-700"}`}>{msg.text}</span>}
      </div>
    </div>
  );
}
