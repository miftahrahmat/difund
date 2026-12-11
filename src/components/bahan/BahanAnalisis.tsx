import Link from "next/link";
import type { Bahan, DonasiRingkas } from "../../lib/analysis/bahan";
import { loadBahanCached } from "../../lib/analysis/cache";
import { FATIGUE_CTR_DROP, FATIGUE_MIN_FREQUENCY, FATIGUE_MIN_IMPRESSIONS } from "../../lib/analysis/fatigue";
import { createSheetsContext } from "../../lib/config/createRepo";
import type { Program } from "../../lib/config/types";
import type { ISODate } from "../../lib/dates";
import { angka, bagi, rupiah, rupiahAtauStrip } from "../../lib/format";
import { ErrorBox } from "../ErrorBox";
import { LoadError } from "../loadError";
import { CardHeader, btnPrimary, card } from "../ui";
import { Audiens } from "./Audiens";
import { Kelelahan } from "./Kelelahan";
import { KontenIklanTabel } from "./KontenIklan";
import { Riwayat } from "./Riwayat";
import { SectionError } from "./SectionError";
import { Waktu } from "./Waktu";

const fmtTgl = new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
const tgl = (iso: ISODate) => fmtTgl.format(new Date(`${iso}T00:00:00Z`));

const SUB_KELELAHAN =
  `Iklan dengan spend terbesar. Ditandai bila frekuensi 7 hari > ${FATIGUE_MIN_FREQUENCY}, ` +
  `tayangan ≥ ${angka(FATIGUE_MIN_IMPRESSIONS)}, dan CTR turun ≥ ${Math.round(FATIGUE_CTR_DROP * 100)}%`;

function Judul({ since, until }: { since: ISODate; until: ISODate }) {
  return (
    <div className="flex flex-col gap-1 pt-2">
      <h2 className="text-lg font-semibold tracking-tight">Bahan analisis</h2>
      <p className="text-sm text-muted">
        {tgl(since)} – {tgl(until)} · Per iklan dan per segmen langsung dari Meta, disimpan sementara hingga 10 menit.
      </p>
    </div>
  );
}

function Donasi({ d }: { d: DonasiRingkas }) {
  const items = [
    { label: "Biaya iklan", value: rupiah(d.biaya) },
    { label: "Raihan web", value: rupiah(d.raihanWeb) },
    { label: "Isi form", value: angka(d.isiForm) },
    { label: "Transaksi", value: angka(d.transaksi) },
    { label: "Donatur baru", value: angka(d.donaturBaru) },
    { label: "Biaya/donatur baru", value: rupiahAtauStrip(bagi(d.biaya, d.donaturBaru)) },
  ];
  return (
    <dl className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-zinc-50 p-1 sm:grid-cols-3">
      {items.map((it) => (
        <div key={it.label} className="flex min-w-0 flex-col gap-1 rounded-lg border border-line bg-white px-3 py-2.5">
          <dt className="break-words text-xs text-muted">{it.label}</dt>
          <dd className="truncate text-sm font-semibold">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Seluruh kartu bahan analisis dari satu objek Bahan (tanpa mengambil data). */
export function BahanKartu({ bahan }: { bahan: Bahan }) {
  const { since, until } = bahan;
  if (!bahan.adaKampanye) {
    return (
      <div className="flex flex-col gap-4">
        <Judul since={since} until={until} />
        <div className={`${card} flex flex-col items-start gap-3 p-6`}>
          <p className="text-sm text-muted">Belum ada kampanye untuk program ini. Tambahkan di Pengaturan.</p>
          <Link href="/pengaturan" className={btnPrimary}>Buka Pengaturan</Link>
        </div>
      </div>
    );
  }

  const { konten, kelelahan, audiens, waktu, riwayat, donasi } = bahan;
  return (
    <div className="flex flex-col gap-6">
      <Judul since={since} until={until} />

      <section className={`${card} overflow-hidden`}>
        <CardHeader
          title="Konten iklan"
          sub={`Result = aksi ${bahan.resultActionType}. Klik judul kolom untuk mengurutkan. Hook dan hold hanya untuk iklan video.`}
        />
        {konten.ok ? <KontenIklanTabel items={konten.data} /> : <SectionError error={konten.error} />}
      </section>

      <section className={`${card} overflow-hidden`}>
        <CardHeader title="Kelelahan kreatif" sub={SUB_KELELAHAN} />
        {kelelahan.ok ? <Kelelahan items={kelelahan.data} /> : <SectionError error={kelelahan.error} />}
      </section>

      <section className={`${card} overflow-hidden`}>
        <CardHeader title="Audiens" sub="Spend, result, biaya per result, dan CTR per segmen." />
        {audiens.ok ? <Audiens data={audiens.data} /> : <SectionError error={audiens.error} />}
      </section>

      <section className={`${card} overflow-hidden`}>
        <CardHeader title="Waktu" sub="Kapan iklan menghasilkan result: per jam dan per hari dalam seminggu." />
        {waktu.ok ? <Waktu data={waktu.data} /> : <SectionError error={waktu.error} />}
      </section>

      <section className={`${card} overflow-hidden`}>
        <CardHeader title="Riwayat perubahan" sub="Seluruh akun iklan (100 kejadian terbaru)" />
        {riwayat.ok ? <Riwayat items={riwayat.data} /> : <SectionError error={riwayat.error} />}
      </section>

      <section className={card}>
        <CardHeader title="Catatan" sub="Batasan data yang perlu diingat saat membaca bahan ini." />
        <div className="flex flex-col gap-4 px-5 pb-5">
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-zinc-600">
            {bahan.catatan.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <div className="flex flex-col gap-2">
            <h3 className="text-[13px] font-semibold">Donasi program (spreadsheet), {tgl(since)} – {tgl(until)}</h3>
            {donasi.ok ? (
              <Donasi d={donasi.data} />
            ) : (
              <ErrorBox>Bagian ini gagal dimuat: {donasi.error}</ErrorBox>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

export function BahanSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      <div className="flex flex-col gap-1 pt-2">
        <h2 className="text-lg font-semibold tracking-tight">Bahan analisis</h2>
        <p className="text-sm text-muted">Memuat data per iklan dari Meta…</p>
      </div>
      {[0, 1, 2].map((i) => (
        <div key={i} className={`${card} flex flex-col gap-3 p-5`}>
          <div className="h-4 w-40 animate-pulse rounded bg-zinc-100" />
          <div className="h-3 w-72 max-w-full animate-pulse rounded bg-zinc-100" />
          <div className="h-24 w-full animate-pulse rounded-lg bg-zinc-50" />
        </div>
      ))}
    </div>
  );
}

/** Ambil kampanye program lalu bahan analisis; galat tingkat atas ditampilkan, tidak menjatuhkan halaman. */
export async function BahanAnalisis({ program, since, until }: { program: Program; since: ISODate; until: ISODate }) {
  let bahan: Bahan;
  try {
    const { gw, repo } = await createSheetsContext();
    const kampanye = await repo.listKampanye(program.id);
    const campaignIds = kampanye.map((k) => k.metaCampaignId).filter(Boolean);
    bahan = await loadBahanCached({ program, campaignIds, since, until }, { gw });
  } catch (e) {
    return (
      <div className="flex flex-col gap-4">
        <Judul since={since} until={until} />
        <LoadError error={e} />
      </div>
    );
  }
  return <BahanKartu bahan={bahan} />;
}
