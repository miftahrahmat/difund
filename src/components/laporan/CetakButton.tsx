"use client";

import { Printer } from "lucide-react";
import { btnSecondary } from "../ui";

export function CetakButton() {
  return (
    <button type="button" onClick={() => window.print()} className={`${btnSecondary} print:hidden`}>
      <Printer aria-hidden="true" className="size-4" />
      Cetak
    </button>
  );
}
