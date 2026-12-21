import type { VersiVideo } from "../../lib/konten/paket";
import { waktuLabel } from "../../lib/laporan/tampil";
import { card } from "../ui";

const tautanKecil = "text-[13px] font-medium underline underline-offset-2";

function IsiVersi({ v }: { v: VersiVideo }) {
  const baris: [string, string][] = [
    ["Teks utama", v.teks.utama],
    ["Judul", v.teks.judul],
    ["Deskripsi", v.teks.deskripsi],
    ["CTA", v.teks.cta],
    ["Durasi", `${v.durasi} detik`],
    ["Musik", v.musik],
    ["Suara", `${v.suara} (AI)`],
  ];
  return (
    <div className="flex flex-col gap-5 sm:flex-row">
      <figure className="flex min-w-0 shrink-0 flex-col gap-2">
        <div className="overflow-hidden rounded-xl border border-line bg-zinc-50">
          <video
            controls
            playsInline
            preload="metadata"
            poster={v.urlSampul}
            src={v.url}
            className="mx-auto max-h-[480px] w-auto max-w-full"
          />
        </div>
        <figcaption>
          <a
            href={`https://drive.google.com/file/d/${v.driveFileId}/view`}
            target="_blank"
            rel="noopener noreferrer"
            className={tautanKecil}
          >
            Buka di Drive
          </a>
        </figcaption>
      </figure>

      <dl className="flex min-w-0 max-w-3xl flex-col gap-3 text-[15px]">
        {baris.map(([label, isi]) => (
          <div key={label} className="flex flex-col gap-0.5">
            <dt className="text-xs font-medium text-muted">{label}</dt>
            <dd className="whitespace-pre-line break-words leading-relaxed">{isi || "-"}</dd>
          </div>
        ))}
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs font-medium text-muted">Foto dan klip asli dipakai</dt>
          <dd>
            {v.fotoDipakai.length === 0 ? (
              <span className="text-muted">Tidak ada</span>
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

export function PaketVideo({ versi }: { versi: VersiVideo[] }) {
  const [terbaru, ...lama] = versi;
  return (
    <section aria-labelledby="h-paket" className="flex flex-col gap-3">
      {!terbaru ? (
        <>
          <h2 id="h-paket" className="text-lg font-semibold">Paket video</h2>
          <p className="text-sm text-muted">Belum ada video yang diunggah.</p>
        </>
      ) : (
        <>
          <h2 id="h-paket" className="text-lg font-semibold">
            Paket video · versi {terbaru.versi}
            <span className="ml-2 text-xs font-normal text-muted">{waktuLabel(terbaru.dibuat)} WIB</span>
          </h2>
          <div className={`${card} p-5`}>
            <IsiVersi v={terbaru} />
          </div>
        </>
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
