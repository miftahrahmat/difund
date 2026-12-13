"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setujuiDanJalankan, siapkanDiMeta, tayangkan } from "../../app/(admin)/tugas/aksi-actions";
import type { ActionResult } from "../../app/(admin)/tugas/actions";
import type { KartuMetaData } from "../../lib/aksi/kartu";
import type { AdsetBaru, MetaIds, RincianAnggaran, RincianJeda, RincianKampanyeBaru, RincianTarget } from "../../lib/aksi/types";
import { rupiah } from "../../lib/format";
import { labelPenempatan } from "../../lib/meta/posisi";
import type { TugasStatus } from "../../lib/tugas/types";
import { ErrorBox } from "../ErrorBox";
import { btnPrimary, card } from "../ui";
import { PaketKonten } from "./PaketKonten";

type Props = { tugasId: string; statusTugas: TugasStatus; data: KartuMetaData };

const KONFIRMASI_TAYANG = "Tayangkan iklan ini sekarang? Iklan mulai memakai anggaran.";

function Baris({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
      <dt className="w-36 shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

function IdMeta({ meta }: { meta: MetaIds }) {
  const baris: [string, string | undefined][] = [
    ["Creative", meta.creativeId],
    ["Kampanye", meta.kampanyeId],
    ["Ad set baru", meta.adsetBaruId],
    ["Iklan", meta.adId],
  ];
  const ada = baris.filter(([, v]) => v);
  if (ada.length === 0) return null;
  return (
    <>
      {ada.map(([l, v]) => (
        <Baris key={l} label={`ID ${l} di Meta`}>
          <span className="break-all">{v}</span>
        </Baris>
      ))}
    </>
  );
}

function Pratinjau({ judul, src, lebar, tinggi }: { judul: string; src: string; lebar: number; tinggi: number }) {
  return (
    <figure className="flex min-w-0 max-w-full flex-col gap-1">
      <figcaption className="text-xs text-muted">{judul}</figcaption>
      <iframe
        src={src}
        title={judul}
        width={lebar}
        height={tinggi}
        sandbox="allow-scripts allow-same-origin allow-popups"
        referrerPolicy="no-referrer"
        loading="lazy"
        className="max-w-full rounded-lg border border-line bg-white"
      />
    </figure>
  );
}

const LABEL_GENDER: Record<AdsetBaru["gender"], string> = { semua: "Semua", pria: "Pria", wanita: "Wanita" };

function uangHarian(n: number, mataUang: string): string {
  return !mataUang || mataUang.toUpperCase() === "IDR" ? rupiah(n) : `${mataUang} ${n}`;
}

type DataIklan = Extract<KartuMetaData, { jenis: "iklan baru" }>;

/** Baris rencana ad set baru: target, anggaran, dan pengaturan yang disalin dari ad set acuan. */
function RincianAdsetBaru({ data }: { data: NonNullable<DataIklan["adsetBaru"]> }) {
  const a = data.rincian;
  return (
    <>
      <Baris label="Ad set">
        Ad set baru: {a.nama}
        <span className="ml-1 text-muted">(dibuat PAUSED saat Siapkan di Meta)</span>
      </Baris>
      <Baris label="Kampanye">
        {data.kampanye || "Tidak terbaca dari Meta"}
        {data.objective && <span className="ml-1 text-muted">· {data.objective}</span>}
      </Baris>
      <Baris label="Target">
        Umur {a.umurMin}–{a.umurMaks}
        {a.umurMaks === 65 ? "+" : ""} · {LABEL_GENDER[a.gender]} · lokasi sama dengan ad set acuan
      </Baris>
      <Baris label="Penempatan">{labelPenempatan(a.penempatan)}</Baris>
      <Baris label="Anggaran harian">
        {a.anggaranHarian === null ? "Memakai anggaran kampanye" : `${uangHarian(a.anggaranHarian, data.mataUang)} per hari`}
      </Baris>
      {data.sisaBudgetProgram !== null && <Baris label="Sisa budget program">{rupiah(data.sisaBudgetProgram)}</Baris>}
      <Baris label="Disalin dari">
        {data.acuan || "Ad set acuan"}
        <span className="ml-1 text-muted">· ID {a.acuanAdsetId} (tujuan optimasi, piksel, atribusi, lokasi)</span>
      </Baris>
      <Baris label="Alasan agen">{a.alasan}</Baris>
    </>
  );
}

type DataKampanye = Extract<KartuMetaData, { jenis: "kampanye baru" }>;

function PratinjauIklan({ p }: { p: { feed?: string; story?: string } }) {
  if (!p.feed && !p.story) return null;
  return (
    <div className="flex flex-col items-start gap-3">
      {p.feed && <Pratinjau judul="Pratinjau di feed" src={p.feed} lebar={320} tinggi={420} />}
      {p.story && <Pratinjau judul="Pratinjau di Story" src={p.story} lebar={240} tinggi={430} />}
    </div>
  );
}

/** Kartu kampanye baru: kampanye, ad set, dan grid iklan. */
function RincianKampanyeBaruKartu({ data, disiapkan }: { data: DataKampanye; disiapkan: boolean }) {
  const r = data.aksi?.rincian as RincianKampanyeBaru;
  const harian = r.kampanye.anggaranHarian;
  const perkiraan = data.anggaranAktif === null ? null : (data.anggaranAktif + harian) * 14;
  return (
    <>
      <section className="flex flex-col gap-1.5">
        <h3 className="text-sm font-semibold">Kampanye</h3>
        <dl className="flex flex-col gap-1.5 text-sm">
          <Baris label="Nama">
            {r.kampanye.nama}
            <span className="ml-1 text-muted">(dibuat PAUSED saat Siapkan di Meta)</span>
          </Baris>
          <Baris label="Anggaran harian">{uangHarian(harian, data.mataUang)} per hari (tingkat kampanye)</Baris>
          {perkiraan !== null && data.sisaBudgetProgram !== null && (
            <Baris label="Plafon budget">
              Perkiraan 14 hari {rupiah(perkiraan)} dari sisa budget {rupiah(data.sisaBudgetProgram)}
            </Baris>
          )}
          <Baris label="Disalin dari">
            {data.acuan ? `${data.acuan.nama} (kampanye ${data.acuan.kampanye})` : "Ad set acuan"}
            <span className="ml-1 text-muted">· ID {r.kampanye.acuanAdsetId} (tujuan optimasi, piksel, atribusi, lokasi)</span>
          </Baris>
          <Baris label="Page Facebook">{data.page}</Baris>
          <Baris label="Instagram">{data.instagram}</Baris>
          <Baris label="URL tujuan"><span className="break-all">{data.url}</span></Baris>
          <Baris label="Alasan agen">{r.kampanye.alasan}</Baris>
        </dl>
      </section>
      <section className="flex flex-col gap-1.5">
        <h3 className="text-sm font-semibold">Ad set ({data.adset.length})</h3>
        <ul className="flex flex-col gap-1.5 text-sm">
          {data.adset.map((a, i) => (
            <li key={i} className="rounded-lg border border-line p-3">
              <p className="font-medium">{a.nama}</p>
              <p className="text-muted">
                Umur {a.umurMin}–{a.umurMaks}
                {a.umurMaks === 65 ? "+" : ""} · {LABEL_GENDER[a.gender]} · {labelPenempatan(a.penempatan)}
              </p>
            </li>
          ))}
        </ul>
      </section>
      <section className="flex flex-col gap-1.5">
        <h3 className="text-sm font-semibold">Iklan ({data.iklan.length})</h3>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.iklan.map((k, i) => (
            <li key={i} className="flex min-w-0 flex-col gap-1 rounded-lg border border-line p-3 text-sm">
              <p className="break-words font-medium">{k.rencana.namaIklan}</p>
              <p className="break-words text-muted">
                {k.judulTugas || "Tugas konten tidak ditemukan"} · versi {k.rencana.versi} · {k.rencana.cta}
              </p>
              {disiapkan && <PratinjauIklan p={k.pratinjau} />}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function selisih(sekarang: number, usulan: number): string {
  const d = usulan - sekarang;
  return `${d >= 0 ? "+" : "-"}${rupiah(Math.abs(d))}`;
}

export function KartuMeta({ tugasId, statusTugas, data }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const sibuk = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const aksi = data.aksi;
  // Kunci `diproses` yang basi (lihat kunciBasi di kartu.ts) diperlakukan seperti gagal: bisa dicoba lagi.
  const status = aksi && aksi.status === "diproses" && data.kunciBasi ? "gagal" : aksi?.status;
  const pesanGagal = aksi && aksi.status === "diproses" ? "Proses sebelumnya tidak selesai. Coba lagi." : aksi?.pesan;

  /** Satu pengiriman pada satu waktu. */
  function kirim(fn: () => Promise<ActionResult>) {
    if (sibuk.current) return;
    sibuk.current = true;
    setError(null);
    start(async () => {
      try {
        const r = await fn();
        if (r.ok) router.refresh();
        else setError(r.error);
      } catch {
        setError("Gagal menjalankan. Coba lagi.");
      } finally {
        sibuk.current = false;
      }
    });
  }

  const bisaAksi = statusTugas === "menunggu persetujuan";
  const tombol = (label: string, jalankan: () => Promise<ActionResult>, konfirmasi?: string) => (
    <button
      type="button"
      className={btnPrimary}
      disabled={pending}
      onClick={() => {
        if (konfirmasi && !window.confirm(konfirmasi)) return;
        kirim(jalankan);
      }}
    >
      {label}
    </button>
  );
  const nyalakan = data.jenis === "jeda iklan" && data.tindakan === "Nyalakan kembali";
  const tombolJalankan = (label = nyalakan ? "Setujui & nyalakan kembali" : "Setujui & jalankan") =>
    tombol(
      label,
      () => setujuiDanJalankan(tugasId),
      data.jenis === "jeda iklan"
        ? nyalakan
          ? "Nyalakan kembali sekarang? Target akan aktif lagi di Meta dan mulai memakai anggaran."
          : "Jalankan sekarang? Target akan dijeda di Meta."
        : data.jenis === "ubah target"
          ? "Jalankan sekarang? Target ad set di Meta akan berubah dan ad set bisa kembali ke fase pembelajaran."
          : "Jalankan sekarang? Anggaran harian di Meta akan berubah.",
    );
  const adsetBaru = data.jenis === "iklan baru" ? data.adsetBaru : null;
  const konfirmasiTayang = adsetBaru
    ? `Tayangkan ad set baru dan iklannya sekarang? Ad set mulai memakai anggaran${
        adsetBaru.rincian.anggaranHarian === null
          ? " kampanye"
          : ` ${uangHarian(adsetBaru.rincian.anggaranHarian, adsetBaru.mataUang)} per hari`
      }.`
    : KONFIRMASI_TAYANG;
  const konfirmasiKampanye =
    data.jenis === "kampanye baru" && data.aksi
      ? `Tayangkan kampanye, ad set, dan iklannya sekarang? Kampanye mulai memakai anggaran ${uangHarian(
          (data.aksi.rincian as RincianKampanyeBaru).kampanye.anggaranHarian,
          data.mataUang,
        )} per hari.`
      : konfirmasiTayang;
  const tombolTayang = () => tombol("Tayangkan", () => tayangkan(tugasId), konfirmasiKampanye);
  const alurSiapkan = data.jenis === "iklan baru" || data.jenis === "kampanye baru";

  let isi: React.ReactNode;
  let aksiTombol: React.ReactNode = null;

  if (!aksi) {
    isi = <p className="text-sm text-muted">Agen belum menyiapkan rincian aksi.</p>;
  } else if (status === "diproses") {
    isi = (
      <>
        <p className="text-sm" role="status">Sedang diproses di Meta…</p>
        {RincianRingkas(data)}
      </>
    );
    aksiTombol = (
      <button type="button" className={btnPrimary} disabled>
        Sedang diproses
      </button>
    );
  } else if (status === "selesai" || status === "diarsipkan") {
    isi = (
      <>
        <p className="text-sm">
          {status === "selesai"
            ? "Aksi sudah dijalankan di Meta."
            : data.jenis === "kampanye baru"
              ? "Kampanye, ad set, dan iklan PAUSED di Meta sudah diarsipkan."
              : aksi.meta.adsetBaruId
                ? "Iklan dan ad set baru PAUSED di Meta sudah diarsipkan."
                : "Iklan PAUSED di Meta sudah diarsipkan."}
        </p>
        {aksi.pesan && <p className="break-words text-sm text-muted">{aksi.pesan}</p>}
        <dl className="flex flex-col gap-1.5 text-sm"><IdMeta meta={aksi.meta} /></dl>
        {RincianRingkas(data)}
      </>
    );
    // Pemulihan: aksi selesai tetapi tugas masih menunggu; satu klik lagi menuntaskan tugas.
    if (status === "selesai" && bisaAksi) {
      aksiTombol = alurSiapkan ? tombolTayang() : tombolJalankan();
    }
  } else if (data.jenis === "kampanye baru") {
    const disiapkan = status === "disiapkan";
    isi = (
      <>
        {status === "gagal" && <ErrorBox>{pesanGagal || "Gagal menyiapkan di Meta."}</ErrorBox>}
        <RincianKampanyeBaruKartu data={data} disiapkan={disiapkan} />
        {disiapkan && (
          <p className="text-sm">Kampanye, ad set, dan iklan sudah dibuat di Meta dengan status PAUSED (belum tayang).</p>
        )}
      </>
    );
    if (bisaAksi) {
      aksiTombol = disiapkan
        ? tombolTayang()
        : tombol(status === "gagal" ? "Coba lagi" : "Siapkan di Meta", () => siapkanDiMeta(tugasId));
    }
  } else if (data.jenis === "iklan baru") {
    const disiapkan = status === "disiapkan";
    isi = (
      <>
        {status === "gagal" && <ErrorBox>{pesanGagal || "Gagal menyiapkan di Meta."}</ErrorBox>}
        {data.paket ? (
          <PaketKonten versi={[data.paket]} brief={null} />
        ) : (
          <p className="text-sm text-muted">Versi konten yang dikunci tidak ditemukan.</p>
        )}
        <dl className="flex flex-col gap-1.5 text-sm">
          {data.adsetBaru ? (
            <>
              <RincianAdsetBaru data={data.adsetBaru} />
              {data.adset && <Baris label="Ad set di Meta">{`${data.adset.nama} (${data.adset.status})`}</Baris>}
            </>
          ) : (
            <>
              <Baris label="Ad set">
                {data.adset ? `${data.adset.nama} (${data.adset.status})` : "Tidak terbaca dari Meta"}
              </Baris>
              <Baris label="Kampanye">{data.adset?.kampanye || "Tidak terbaca dari Meta"}</Baris>
            </>
          )}
          <Baris label="Page Facebook">{data.page}</Baris>
          <Baris label="Instagram">{data.instagram}</Baris>
          <Baris label="URL tujuan"><span className="break-all">{data.url}</span></Baris>
          <Baris label="CTA">{data.cta}</Baris>
        </dl>
        {disiapkan && (
          <>
            <p className="text-sm">
              {data.adsetBaru
                ? "Ad set baru dan iklan sudah dibuat di Meta dengan status PAUSED (belum tayang)."
                : "Iklan sudah dibuat di Meta dengan status PAUSED (belum tayang)."}
            </p>
            {(data.pratinjau.feed || data.pratinjau.story) && (
              <div className="flex flex-col items-start gap-4 lg:flex-row">
                {data.pratinjau.feed && (
                  <Pratinjau judul="Pratinjau iklan di feed Instagram dan Facebook" src={data.pratinjau.feed} lebar={540} tinggi={690} />
                )}
                {data.pratinjau.story && (
                  <Pratinjau judul="Pratinjau iklan di Instagram Story" src={data.pratinjau.story} lebar={320} tinggi={570} />
                )}
              </div>
            )}
          </>
        )}
      </>
    );
    if (bisaAksi) {
      aksiTombol = disiapkan
        ? tombolTayang()
        : tombol(status === "gagal" ? "Coba lagi" : "Siapkan di Meta", () => siapkanDiMeta(tugasId));
    }
  } else {
    isi = (
      <>
        {status === "gagal" && <ErrorBox>{pesanGagal || "Gagal menjalankan di Meta."}</ErrorBox>}
        {RincianRingkas(data)}
      </>
    );
    if (bisaAksi) aksiTombol = tombolJalankan(status === "gagal" ? "Coba lagi" : undefined);
  }

  return (
    <section aria-labelledby="h-meta" className="flex flex-col gap-3">
      <h2 id="h-meta" className="text-lg font-semibold">Pemasangan di Meta</h2>
      <div className={`${card} flex flex-col gap-4 p-5`}>
        {isi}
        {data.galat.length > 0 && (
          <ErrorBox>
            <p className="font-medium">Sebagian data Meta tidak terbaca:</p>
            <ul className="list-disc pl-5">
              {data.galat.map((g, i) => <li key={i}>{g}</li>)}
            </ul>
          </ErrorBox>
        )}
        {aksiTombol && <div className="flex flex-wrap gap-2">{aksiTombol}</div>}
        {error && <ErrorBox>{error}</ErrorBox>}
      </div>
    </section>
  );
}

/** Ringkasan target dan alasan untuk jeda, anggaran, dan target; iklan baru sudah tampil di kartu. */
function RincianRingkas(data: KartuMetaData): React.ReactNode {
  if (data.jenis === "jeda iklan" && data.aksi) {
    const r = data.aksi.rincian as RincianJeda;
    return (
      <dl className="flex flex-col gap-1.5 text-sm">
        <Baris label="Tindakan">{data.tindakan}</Baris>
        <Baris label="Target">
          {data.target ? `${data.target.nama} (${data.target.status})` : "Tidak terbaca dari Meta"}
          <span className="ml-1 text-muted">· ID {r.targetId}</span>
        </Baris>
        <Baris label="Alasan agen">{r.alasan}</Baris>
      </dl>
    );
  }
  if (data.jenis === "ubah anggaran" && data.aksi) {
    const r = data.aksi.rincian as RincianAnggaran;
    return (
      <dl className="flex flex-col gap-1.5 text-sm">
        <Baris label="Target">
          {data.tempat ? `${data.tempat.nama} (${data.tempat.level === "adset" ? "ad set" : "kampanye"})` : "Tidak terbaca dari Meta"}
          <span className="ml-1 text-muted">· ID {r.targetId}</span>
        </Baris>
        {data.tempat && (
          <Baris label="Anggaran harian">
            Anggaran harian sekarang {rupiah(data.tempat.harianSekarang)} → usulan {rupiah(data.usulan)} (selisih{" "}
            {selisih(data.tempat.harianSekarang, data.usulan)} per hari)
          </Baris>
        )}
        {!data.tempat && <Baris label="Usulan">{rupiah(data.usulan)} per hari</Baris>}
        {data.sisaBudgetProgram !== null && <Baris label="Sisa budget program">{rupiah(data.sisaBudgetProgram)}</Baris>}
        <Baris label="Alasan agen">{r.alasan}</Baris>
      </dl>
    );
  }
  if (data.jenis === "ubah target" && data.aksi) {
    const r = data.aksi.rincian as RincianTarget;
    const s = data.sekarang;
    const u = data.usulan;
    const baris = (label: string, kunci: "umur" | "gender" | "penempatan") =>
      s && u ? (
        <Baris label={label}>
          {s[kunci] === u[kunci] ? (
            <span className="text-muted">{s[kunci]} (tetap)</span>
          ) : (
            <>
              {s[kunci]} → <span className="font-medium">{u[kunci]}</span>
            </>
          )}
        </Baris>
      ) : null;
    const ubahAudiens = r.target.umurMin !== undefined || r.target.umurMaks !== undefined || r.target.gender !== undefined;
    return (
      <dl className="flex flex-col gap-1.5 text-sm">
        <Baris label="Ad set">
          {data.adset ? `${data.adset.nama} (${data.adset.status})` : "Tidak terbaca dari Meta"}
          <span className="ml-1 text-muted">· ID {r.adsetId}</span>
        </Baris>
        {baris("Umur", "umur")}
        {baris("Gender", "gender")}
        {baris("Penempatan", "penempatan")}
        {!s && r.target.penempatan !== undefined && <Baris label="Penempatan baru">{labelPenempatan(r.target.penempatan)}</Baris>}
        <Baris label="Catatan">
          Lokasi, minat, dan audiens ad set tetap.{ubahAudiens ? " Advantage+ audience dimatikan agar umur dan gender dipakai persis." : ""}{" "}
          Mengubah target bisa membuat ad set kembali ke fase pembelajaran.
        </Baris>
        <Baris label="Alasan agen">{r.alasan}</Baris>
      </dl>
    );
  }
  return null;
}
