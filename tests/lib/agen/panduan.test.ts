import { describe, expect, it } from "vitest";
import { PANDUAN } from "../../../src/lib/agen/panduan";
import { parseLaporanBaru } from "../../../src/lib/laporan/schema";
import { parseKeputusanAgen, parseSubTugasAgen } from "../../../src/lib/tugas/schema";
import { JENIS_TUGAS, PERAN } from "../../../src/lib/tugas/types";

const blokJson = (judul: string) =>
  JSON.parse(PANDUAN.split(judul)[1].split("```json")[1].split("```")[0]);

describe("PANDUAN", () => {
  it("memuat bagian wajib", () => {
    for (const judul of [
      "## Peranmu",
      "## Akses ke Difund",
      "## Analisis mingguan",
      "## Aturan isi laporan",
      "## Contoh body laporan",
      "## Sebelum mengirim",
      "## Akhir sesi",
    ]) {
      expect(PANDUAN).toContain(judul);
    }
  });
  it("menyebut semua endpoint yang dipakai", () => {
    for (const ep of ["/api/agen/program", "/api/agen/bahan", "/api/agen/laporan"]) {
      expect(PANDUAN).toContain(ep);
    }
  });
  it("tidak memuat token atau pola rahasia", () => {
    expect(PANDUAN).not.toMatch(/Bearer\s+[A-Za-z0-9]{16,}/);
    expect(PANDUAN).not.toMatch(/[a-f0-9]{32,}/);
  });
  it("contoh body lolos parseLaporanBaru", () => {
    const json = PANDUAN.split("```json")[1].split("```")[0];
    expect(parseLaporanBaru(JSON.parse(json)).ok).toBe(true);
  });
  it("memberi aturan format tanggal dan rupiah", () => {
    expect(PANDUAN).toContain("8 Des 2026");
    expect(PANDUAN).toContain("Rp 16.281.234.567");
  });
  it("memuat aturan penanganan galat per kode status", () => {
    expect(PANDUAN).toContain("409: jangan kirim ulang");
    expect(PANDUAN).toContain("404 \"Program tidak ditemukan\": lewati program itu");
    expect(PANDUAN).toContain("413 \"Body terlalu besar\": pendekkan isi lalu kirim ulang sekali");
    expect(PANDUAN).toContain("5xx: coba sekali lagi, lalu lewati dan laporkan");
    expect(PANDUAN).not.toContain("409 atau 400");
  });
  it("memuat aturan salah tolak penjaga nomor telepon", () => {
    expect(PANDUAN).toContain("Laporan tidak boleh memuat email atau nomor telepon");
    expect(PANDUAN).toContain("Rp 6,28 miliar");
    expect(PANDUAN).toContain("Rp 62,8 miliar");
    expect(PANDUAN).toContain("08-12-2026 12.30");
  });
  it("memuat aturan Keterbatasan data dan filter persis", () => {
    expect(PANDUAN).toContain("catatan\` menyebut data gagal dimuat");
    expect(PANDUAN).toContain("kecuali temuan Keterbatasan data");
    expect(PANDUAN).toContain("persis sama, bukan rentang");
  });
  it("memuat bagian pekerja", () => {
    for (const j of ["## Pekerja", "## Memproses rapat", "## Mengerjakan tugas", "## Contoh body keputusan", "## Contoh body sub-tugas"])
      expect(PANDUAN).toContain(j);
  });
  it("menyebut endpoint baru", () => {
    for (const ep of ["/api/agen/keputusan", "/api/agen/tugas"]) expect(PANDUAN).toContain(ep);
  });
  it("contoh body keputusan lolos parseKeputusanAgen", () => {
    expect(parseKeputusanAgen(blokJson("## Contoh body keputusan")).ok).toBe(true);
  });
  it("contoh body sub-tugas lolos parseSubTugasAgen", () => {
    expect(parseSubTugasAgen(blokJson("## Contoh body sub-tugas")).ok).toBe(true);
  });
  it("menyebut semua peran, jenis, dan status yang boleh dipakai agen", () => {
    for (const v of [...PERAN, ...JENIS_TUGAS, "antre", "dikerjakan", "menunggu persetujuan", "revisi"]) {
      expect(PANDUAN).toContain(v);
    }
  });
  it("developer me-merge pull request hanya setelah tugas web disetujui", () => {
    expect(PANDUAN).toContain("## Merge tugas web yang disetujui");
    expect(PANDUAN).toContain("lalu Merge tugas web yang disetujui, lalu Akhir sesi");
    const bagian = PANDUAN.split("## Merge tugas web yang disetujui")[1].split("\n## ")[0];
    expect(bagian).toContain("/api/agen/tugas?status=disetujui");
    expect(bagian).toContain("pulls/<nomor>/merge -f merge_method=merge");
    expect(bagian).toContain("Tugas Difund: <id tugas>");
    expect(bagian).toContain("jangan merge");
    expect(PANDUAN).toContain("Jangan pernah push langsung ke branch utama");
    expect(PANDUAN).not.toContain("merge pull request, deploy");
  });
  it("desainer boleh mencari foto stok lewat Difund dengan batasan", () => {
    expect(PANDUAN).toContain("/api/agen/foto-stok?q=");
    expect(PANDUAN).toContain("tidak pernah tampil sebagai penerima manfaat");
    expect(PANDUAN).toContain("Jangan mengambil gambar dari Pinterest");
    expect(PANDUAN).toContain("fotografer\` dan \`sumber\` di \`hasil\`");
  });
  it("pola monokrom sudah dihapus", () => {
    expect(PANDUAN.toLowerCase()).not.toContain("monokrom");
    expect(PANDUAN).not.toContain("ikon: []");
  });
  it("melarang agen menyetujui", () => {
    expect(PANDUAN).toContain("Hanya pemilik yang mengonfirmasi keputusan");
  });
  it("pekerja mengambil antre, dikerjakan, dan revisi", () => {
    expect(PANDUAN).toContain("status=antre,dikerjakan,revisi");
  });
  it("jenis sub-tugas diizinkan dan contohnya patuh", () => {
    expect(PANDUAN).toContain("Sub-tugas boleh berjenis `brief`, `copy`, `konten gambar` (peran `desainer`), atau `storyboard video`");
    const c = blokJson("## Contoh body sub-tugas");
    expect(["brief", "copy", "storyboard video"]).toContain(c.jenis);
  });
  it("tidak memecah ulang induk umum yang sudah punya sub-tugas", () => {
    expect(PANDUAN).toContain("jangan pecah ulang");
    expect(PANDUAN).toContain("dilewati: menunggu sub-tugas");
  });
  it("sub-tugas buatan sesi dikerjakan langsung dan daftar diperiksa ulang sekali", () => {
    expect(PANDUAN).toContain("kerjakan langsung di sesi yang sama");
    expect(PANDUAN).toContain("ulangi langkah 1 satu kali");
  });
  it("membandingkan keputusan menurut makna, termasuk yang ditolak", () => {
    expect(PANDUAN).toContain("bukan kata per kata");
    expect(PANDUAN).toContain("termasuk yang ditolak");
  });
  it("memeriksa sub-tugas sebelum mengirim ulang setelah 5xx", () => {
    expect(PANDUAN).toContain("jangan kirim bila `judul` yang sama sudah ada");
  });
  it("aturan umum: revisi, semua sub-tugas dibatalkan, dan catatan kebutuhan", () => {
    expect(PANDUAN).toContain("`hasil` baru harus menjawab `catatanPemilik`");
    expect(PANDUAN).toContain("semua sub-tugas `dibatalkan`");
    expect(PANDUAN).toContain("catatan kebutuhan gambar atau Meta tetap ditulis di `hasil` induk");
  });
  it("memuat panduan info program dan konten gambar", () => {
    for (const j of ["## Info program", "## Mengerjakan konten gambar"]) expect(PANDUAN).toContain(j);
    for (const t of [
      "GET /api/agen/program/<id>",
      "POST /api/agen/tugas/<id>/konten",
      "https://indit.amalsholeh.com/aset/desain",
      "berkas.txt",
      "node render.cjs",
      "1080x1350",
      "1080x1920",
      "Foto penerima manfaat, penyaluran, atau kegiatan Amal Sholeh harus foto asli dari Link konten",
      "Fakta program hanya dari `halaman` di detail program",
      "amalsholeh × mitra",
      "logo.amalsholeh",
      "Jangan membuat atau menggambar ulang logo",
      "\"berkas\"",
      "Jangan memakai Canva",
      "fotoDipakai",
    ]) {
      expect(PANDUAN).toContain(t);
    }
  });
  it("jenis konten gambar dan copy menunjuk bagian baru", () => {
    expect(PANDUAN).not.toContain("`konten gambar`, `iklan baru`, `jeda iklan`, `ubah anggaran`: belum didukung");
    expect(PANDUAN).toContain('bagian "Mengerjakan konten gambar"');
    expect(PANDUAN).toContain('bagian "Info program"');
  });
  it("galat konten gambar: 5xx cek versi dulu, 400 ukuran render ulang", () => {
    expect(PANDUAN).toContain("5xx dari `POST` konten: `GET /api/agen/tugas/<id>/konten` dulu; kirim ulang hanya bila versi baru belum ada.");
    expect(PANDUAN).toContain("400 karena ukuran tidak sesuai: render ulang dengan `node render.cjs . 1080x1350 1080x1920`, lalu kirim sekali lagi.");
    expect(PANDUAN).not.toContain("ekspor ulang");
  });
  it("sub-tugas konten gambar (peran desainer) diizinkan dan larangan lama hilang", () => {
    expect(PANDUAN).not.toContain("Sub-tugas hanya boleh berjenis");
    expect(PANDUAN).toContain("`konten gambar` (peran `desainer`)");
    expect(PANDUAN).toContain("SETELAH sub-tugas `brief` dan `copy` dibuat");
    const r = parseSubTugasAgen({ indukId: "t1", jenis: "konten gambar", peran: "desainer", judul: "Desain", isi: "" });
    expect(r.ok).toBe(true);
  });
  it("konten gambar membaca brief dan copy dari sub-tugas saudara", () => {
    expect(PANDUAN).toContain("`GET /api/agen/tugas/<indukId>`");
    expect(PANDUAN).toContain("`hasil` dari sub-tugas `brief` dan `copy`");
    expect(PANDUAN).toContain("pakai `isi` tugas induk");
  });
  it("galat Google belum tersambung menghentikan konten gambar", () => {
    expect(PANDUAN).toContain(
      '409 dengan pesan "Akun Google belum tersambung" atau "Difund belum punya izin Google Drive": berhenti mengerjakan konten gambar dan laporkan di akhir sesi; pemilik perlu masuk ulang.',
    );
  });
  it("memuat SOP desain dengan identitas merek dan zona aman story", () => {
    expect(PANDUAN).toContain("## SOP desain");
    expect(PANDUAN).toContain("Pilih pola dari bagian \"SOP desain\"");
    for (const t of ["#FF7600", "#333333", "Montserrat", "Source Sans Pro", "Pola poster", "Pola oranye", "Pola editorial", "python3 potong.py foto.jpg subjek", "subjek-cek.jpg", "**Nuansa sesuai jenis program**", "nuansa: \"gelap\"", "hanya untuk program kemanusiaan, bencana", "250 px teratas dan 340 px terbawah", "SOP desain: lolos"]) {
      expect(PANDUAN).toContain(t);
    }
  });
  it("kanvas memeriksa kontras teks dan oranye teks digelapkan di latar terang", () => {
    for (const t of ["kontras setiap potongan teks terhadap piksel di belakangnya", "4,5:1", "kurang terbaca", "#C84D00", "Jangan menurunkan ukuran teks"]) {
      expect(PANDUAN).toContain(t);
    }
  });
  it("memuat SOP copywriting dengan hook, sudut emosi, etika, dan cek", () => {
    expect(PANDUAN).toContain("## SOP copywriting");
    expect(PANDUAN).toContain('wajib mengikuti bagian "SOP copywriting"');
    for (const t of ["**3. Tulis hook yang kuat.**", "Maksimal 125 karakter", "**2. Pilih satu sudut emosi utama**", "Tunjukkan, jangan katakan.", "jangan menyebut atau menebak keadaan pribadi pembaca", "3–5 varian", "Judul visual", "SOP copywriting: lolos"]) {
      expect(PANDUAN).toContain(t);
    }
    expect(PANDUAN.indexOf("## SOP copywriting")).toBeLessThan(PANDUAN.indexOf("## SOP desain"));
  });
  it("desainer memakai kata dari copywriter, bukan menulis sendiri", () => {
    for (const t of ["**Semua kata di gambar dan teks iklan berasal dari copywriter.**", "diambil dari **Judul visual** varian itu", "tidak menulis kalimat baru", "varian copy yang dipakai, dan perubahan teks bila ada"]) {
      expect(PANDUAN).toContain(t);
    }
  });
});
