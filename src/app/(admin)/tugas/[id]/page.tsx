import { susunKartuMeta, type KartuMetaData } from "../../../../lib/aksi/kartu";
import { jenisMeta } from "../../../../lib/aksi/types";
import { sisaBudgetDari } from "../../../../lib/program/budget";
import { safeMessage } from "../../../../lib/safeMessage";
import { createKerjaRepo } from "../../../../lib/tugas/createRepo";
import { buatTautanBerkas, buatTautanVideo } from "../../../../lib/drive/tautan";
import { pilihBriefAsal, susunPaket, susunPaketVideo, type VersiPaket, type VersiVideo } from "../../../../lib/konten/paket";
import { judulMusik } from "../../../../lib/konten/musik";
import { putaranBerikutnya } from "../../../../lib/tugas/putaran";
import { LoadError } from "../../../../components/loadError";
import { TugasDetailView, TugasTidakAdaView } from "../../../../components/tugas/TugasView";

export const dynamic = "force-dynamic";

export default async function DetailTugas({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const { keputusan, tugas, riwayat, config, konten, aksi, sheets } = await createKerjaRepo();
    const t = await tugas.get(id);
    if (!t) return <TugasTidakAdaView />;
    const [k, induk, sub, log, programs] = await Promise.all([
      t.keputusanId ? keputusan.get(t.keputusanId) : Promise.resolve(null),
      t.indukId ? tugas.get(t.indukId) : Promise.resolve(null),
      tugas.list({ indukId: t.id }),
      riwayat.list({ objekId: [t.id] }),
      config.listPrograms(),
    ]);
    let paket: VersiPaket[] | undefined;
    let paketVideo: VersiVideo[] | undefined;
    let galatPaket: string | undefined;
    let briefAsal: { judul: string; isi: string } | null = induk ? { judul: induk.judul, isi: induk.isi } : null;
    if (t.jenis === "konten gambar") {
      try {
        const [baris, saudara] = await Promise.all([
          konten.list({ tugasId: t.id }),
          t.indukId ? tugas.list({ indukId: t.indukId }) : Promise.resolve([]),
        ]);
        paket = susunPaket(baris, buatTautanBerkas);
        briefAsal = pilihBriefAsal(induk, saudara);
      } catch {
        galatPaket = "Konten tidak bisa dimuat. Muat ulang halaman untuk mencoba lagi.";
      }
    }
    if (t.jenis === "konten video") {
      try {
        paketVideo = susunPaketVideo(await konten.list({ tugasId: t.id }), buatTautanVideo, buatTautanBerkas, judulMusik);
      } catch {
        galatPaket = "Konten tidak bisa dimuat. Muat ulang halaman untuk mencoba lagi.";
      }
    }
    let kartu: KartuMetaData | undefined;
    let galatKartu: string | undefined;
    const program = programs.find((p) => p.id === t.programId);
    if (jenisMeta(t.jenis)) {
      if (!program) {
        galatKartu = "Program tugas ini tidak ditemukan di Pengaturan.";
      } else {
        try {
          kartu = await susunKartuMeta({ konten, tugas, config, aksi, sheets, fetchImpl: fetch, now: () => new Date(), sisaBudget: sisaBudgetDari(sheets) }, t, program);
        } catch (e) {
          galatKartu = `Kartu Meta tidak bisa dimuat: ${safeMessage(e)}`;
        }
      }
    }
    const nama = programs.find((p) => p.id === t.programId)?.nama ?? t.programId;
    return (
      <TugasDetailView
        tugas={t}
        namaProgram={nama}
        keputusan={k}
        induk={induk}
        sub={sub}
        riwayat={log.filter((r) => r.objek === "tugas")}
        putaran={putaranBerikutnya(new Date())}
        paket={paket}
        paketVideo={paketVideo}
        briefAsal={briefAsal}
        galatPaket={galatPaket}
        kartu={kartu}
        galatKartu={galatKartu}
      />
    );
  } catch (e) {
    return <LoadError error={e} />;
  }
}
