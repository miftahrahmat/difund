import type { VersiPaket } from "../../lib/konten/paket";
import { waktuLabel } from "../../lib/laporan/tampil";
import { card } from "../ui";

const tautanKecil = "text-[13px] font-medium underline underline-offset-2";

function IsiVersi({ v }: { v: VersiPaket }) {
  const teks: [string, string][] = [
    ["Teks utama", v.teks.utama],
    ["Judul", v.teks.judul],
    ["Deskripsi", v.teks.deskripsi],
    ["CTA", v.teks.cta],
  ];
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {v.gambar.map((g) => (
          <figure key={g.id} className="flex min-w-0 flex-col gap-2">
            <div className="overflow-hidden rounded-xl border border-line bg-zinc-50">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={g.url}
                alt={`Konten ${g.ukuran} versi ${v.versi}`}
                loading="lazy"
                className={g.ukuran === "1080x1920" ? "mx-auto max-h-[480px] w-auto max-w-full object-contain" : "block w-full"}
              />
            </div>
            <figcaption className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-xs font-medium text-muted">{LABEL_UKURAN[g.ukuran] ?? g.ukuran}</span>
              {g.tautanDesain && (
                <a href={g.tautanDesain} target="_blank" rel="noopener noreferrer" className={tautanKecil}>Buka di Canva</a>
              )}
              <a
                href={`https://drive.google.com/file/d/${g.driveFileId}/view`}
                target="_blank"
                rel="noopener noreferrer"
                className={tautanKecil}
              >
                Buka di Drive
              </a>
            </figcaption>
          </figure>
        ))}
      </div>

      <dl className="flex max-w-3xl flex-col gap-3 text-[15px]">
        {teks.map(([label, isi]) => (
          <div key={label} className="flex flex-col gap-0.5">
            <dt className="text-xs font-medium text-muted">{label}</dt>
            <dd className="whitespace-pre-line break-words leading-relaxed">{isi || "-"}</dd>
          </div>
        ))}
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs font-medium text-muted">Foto asli dipakai</dt>
          <dd>
            {v.fotoDipakai.length === 0 ? (
              <span className="text-muted">Tidak ada (desain tipografi/ilustrasi)</span>
            ) : (
              <ul className="list-disc pl-5">
                {v.fotoDipakai.map((f) => (
                  <li key={f} className="break-all">{f}</li>
                ))}
              </ul>
            )}
          </dd>
        </div>
      </dl>
    </div>
  );
}


const LABEL_UKURAN: Record<string, string> = {
  "1080x1350": "Feed 4:5 · 1080x1350",
  "1080x1080": "Feed 1:1 · 1080x1080",
  "1080x1920": "Story/Reels 9:16 · 1080x1920",
};
export function PaketKonten({ versi, brief }: { versi: VersiPaket[]; brief: { judul: string; isi: string } | null }) {
  const [terbaru, ...lama] = versi;
  return (
    <section aria-labelledby="h-paket" className="flex flex-col gap-3">
      {!terbaru ? (
        <>
          <h2 id="h-paket" className="text-lg font-semibold">Paket konten</h2>
          <p className="text-sm text-muted">Belum ada konten yang diunggah.</p>
        </>
      ) : (
        <>
          <h2 id="h-paket" className="text-lg font-semibold">
            Paket konten · versi {terbaru.versi}
            <span className="ml-2 text-xs font-normal text-muted">{waktuLabel(terbaru.dibuat)} WIB</span>
          </h2>
          <div className={`${card} p-5`}>
            <IsiVersi v={terbaru} />
          </div>
        </>
      )}

      {brief && (
        <details className={`${card} px-5 py-3`}>
          <summary className="cursor-pointer text-sm font-medium">Brief asal</summary>
          <div className="mt-3 flex max-w-3xl flex-col gap-1 text-sm">
            <p className="break-words font-medium">{brief.judul}</p>
            <p className="whitespace-pre-line break-words leading-relaxed text-muted">{brief.isi}</p>
          </div>
        </details>
      )}

      {lama.map((v) => (
        <details key={v.versi} className={`${card} px-5 py-3`}>
          <summary className="cursor-pointer text-sm font-medium">
            Versi {v.versi}
            <span className="ml-2 text-xs font-normal text-muted">{waktuLabel(v.dibuat)} WIB</span>
          </summary>
          <div className="mt-4">
            <IsiVersi v={v} />
          </div>
        </details>
      ))}
    </section>
  );
}
