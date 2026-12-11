import { createKerjaRepo } from "../../../lib/tugas/createRepo";
import { susunGedung } from "../../../lib/gedung/susun";
import { LoadError } from "../../../components/loadError";
import { PageHeader } from "../../../components/ui";
import { RuangKerjaView } from "../../../components/gedung/RuangKerjaView";
import { Segarkan } from "../../../components/gedung/Segarkan";

export const dynamic = "force-dynamic";

const JUDUL = "Ruang kerja";
const INTRO = "Siapa sedang mengerjakan apa, dan apa yang menunggu kamu.";

export default async function RuangKerja() {
  try {
    const { laporan, keputusan, tugas, riwayat } = await createKerjaRepo();
    const [daftarLaporan, daftarKeputusan, daftarTugas, daftarRiwayat] = await Promise.all([
      laporan.list(),
      keputusan.list(),
      tugas.list(),
      riwayat.list(),
    ]);
    const gedung = susunGedung(
      { laporan: daftarLaporan, keputusan: daftarKeputusan, tugas: daftarTugas, riwayat: daftarRiwayat },
      new Date(),
    );
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={JUDUL} intro={INTRO} />
        <RuangKerjaView gedung={gedung} />
        <Segarkan />
      </div>
    );
  } catch (e) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={JUDUL} intro={INTRO} />
        <LoadError error={e} />
        {/* Tetap menyegarkan supaya galat sementara (kuota, jaringan) pulih sendiri. */}
        <Segarkan />
      </div>
    );
  }
}
