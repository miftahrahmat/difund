// Render kanvas desain Amal Sholeh ke PNG, lalu periksa keterbacaan teks.
// Pakai: node render.cjs <folder-kit> <ukuran...>
//   contoh: node render.cjs ./kit 1080x1080 1080x1920
// Folder kit berisi kanvas.html, kanvas.css, kanvas.js, font/, data.js, dan gambar yang dirujuk data.js.
// Hasil: <folder-kit>/hasil-<ukuran>.png. Keluar dengan kode 1 bila ada masalah (dicetak ke layar).
//
// Pemeriksaan kontras: setelah render, semua teks disembunyikan dan latarnya difoto ulang. Untuk tiap
// potongan teks, kontras warna teks dihitung terhadap piksel latar tepat di belakangnya (rumus WCAG);
// 10% piksel terburuk menentukan nilainya. Batas: 3:1 untuk teks besar (>= 48 px, atau >= 30 px dengan
// tebal >= 600), 4,5:1 untuk teks lain. Teks di bawah 22 px dianggap terlalu kecil untuk layar HP.
/* eslint-disable @typescript-eslint/no-require-imports -- skrip Node CommonJS yang dijalankan agen, bukan kode aplikasi */
const path = require("path");
const { chromium } = require("playwright");

const SEMBUNYI = `
#k [data-teks], #k [data-teks] * { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; }
#k .gradasi > span { background: none !important; }
#k [data-teks] svg { visibility: hidden !important; }`;

/* Dijalankan di halaman: daftar potongan teks (per simpul teks) beserta warna dan ukurannya. */
function ambilTeks() {
  const k = document.getElementById("k");
  const b = k.getBoundingClientRect();
  const hasil = [];
  for (const blok of k.querySelectorAll("[data-teks]")) {
    if (blok.classList.contains("logo")) continue;
    const jalan = document.createTreeWalker(blok, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = jalan.nextNode())) {
      const isi = n.textContent.trim();
      if (!isi) continue;
      const induk = n.parentElement;
      if (induk.closest(".logo")) continue;
      const r = document.createRange();
      r.selectNodeContents(n);
      const kotak = r.getBoundingClientRect();
      if (kotak.width < 2 || kotak.height < 2) continue;
      const cs = getComputedStyle(induk);
      const m = cs.color.match(/[\d.]+/g).map(Number);
      hasil.push({
        nama: blok.getAttribute("data-teks"),
        isi: isi.slice(0, 40),
        x: kotak.left - b.left, y: kotak.top - b.top, w: kotak.width, h: kotak.height,
        warna: [m[0], m[1], m[2], m.length > 3 ? m[3] : 1],
        gradasi: induk.closest(".gradasi") ? (function () { const s = induk.closest(".gradasi").firstElementChild.getBoundingClientRect(); return [s.left - b.left, s.right - b.left]; })() : null,
        ukuran: parseFloat(cs.fontSize),
        tebal: parseInt(cs.fontWeight, 10) || 400,
      });
    }
  }
  return hasil;
}

/* Dijalankan di halaman: ukur kontras tiap potongan teks terhadap gambar latar (base64 PNG). */
async function ukurKontras({ gambar, daftar }) {
  const img = new Image();
  img.src = "data:image/png;base64," + gambar;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext("2d");
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, c.width, c.height).data;
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = (r, g, bb) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(bb);
  /* warna gradasi judul editorial (sama dengan kanvas.css): #2a2a2a 0%, #7a3a10 45%, #d95400 100% */
  const STOP = [[0, [42, 42, 42]], [0.45, [122, 58, 16]], [1, [217, 84, 0]]];
  const warnaDi = (t, x) => {
    if (!t.gradasi) return t.warna;
    const f = Math.min(1, Math.max(0, (x - t.gradasi[0]) / Math.max(1, t.gradasi[1] - t.gradasi[0])));
    let i = 0;
    while (i < STOP.length - 2 && f > STOP[i + 1][0]) i++;
    const [p0, c0] = STOP[i], [p1, c1] = STOP[i + 1];
    const u = (f - p0) / (p1 - p0);
    return [0, 1, 2].map((k) => c0[k] + (c1[k] - c0[k]) * u).concat([1]);
  };
  return daftar.map((t) => {
    const nilai = [];
    const langkah = Math.max(2, Math.floor(Math.min(t.w, t.h) / 14));
    const x0 = Math.max(0, Math.floor(t.x)), y0 = Math.max(0, Math.floor(t.y));
    const x1 = Math.min(c.width, Math.ceil(t.x + t.w)), y1 = Math.min(c.height, Math.ceil(t.y + t.h));
    for (let y = y0; y < y1; y += langkah) {
      for (let x = x0; x < x1; x += langkah) {
        const i = (y * c.width + x) * 4;
        const [r, g, bb] = [data[i], data[i + 1], data[i + 2]];
        const tw = warnaDi(t, x);
        const a = tw[3];
        const lt = lum(tw[0] * a + r * (1 - a), tw[1] * a + g * (1 - a), tw[2] * a + bb * (1 - a));
        const lb = lum(r, g, bb);
        nilai.push((Math.max(lt, lb) + 0.05) / (Math.min(lt, lb) + 0.05));
      }
    }
    nilai.sort((p, q) => p - q);
    return nilai.length ? nilai[Math.floor(nilai.length * 0.1)] : 21;
  });
}

(async () => {
  const folder = path.resolve(process.argv[2] || ".");
  const daftar = process.argv.slice(3);
  const ukuranList = daftar.length ? daftar : ["1080x1080", "1080x1920"];
  const browser = await chromium.launch();
  let gagal = false;
  try {
    for (const ukuran of ukuranList) {
      if (!/^1080x(1080|1350|1920)$/.test(ukuran)) throw new Error(`Ukuran ${ukuran} tidak didukung`);
      const [w, h] = ukuran.split("x").map(Number);
      const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
      const galatHalaman = [];
      page.on("pageerror", (e) => galatHalaman.push(String(e.message || e)));
      await page.goto("file://" + path.join(folder, "kanvas.html") + "?ukuran=" + ukuran);
      await page.waitForFunction(() => window.SIAP === true, null, { timeout: 30000 });
      const masalah = (await page.evaluate(() => window.MASALAH || [])).concat(galatHalaman);
      const kotakKanvas = await page.locator("#k").boundingBox();
      if (!kotakKanvas || Math.round(kotakKanvas.width) !== w || Math.round(kotakKanvas.height) !== h) {
        masalah.push(`Kanvas berukuran ${kotakKanvas ? Math.round(kotakKanvas.width) + "x" + Math.round(kotakKanvas.height) : "?"}, seharusnya ${ukuran}; periksa kanvas.css/kanvas.js`);
      }
      const keluar = path.join(folder, `hasil-${ukuran}.png`);
      await page.locator("#k").screenshot({ path: keluar });

      const teks = await page.evaluate(ambilTeks);
      await page.addStyleTag({ content: SEMBUNYI });
      const latar = await page.locator("#k").screenshot();
      const rasio = await page.evaluate(ukurKontras, { gambar: latar.toString("base64"), daftar: teks });
      teks.forEach((t, i) => {
        if (t.ukuran < 22) masalah.push(`Teks "${t.isi}" (${t.nama}) terlalu kecil (${Math.round(t.ukuran)} px); minimal 22 px`);
        const besar = t.ukuran >= 48 || (t.tebal >= 600 && t.ukuran >= 30);
        const batas = besar ? 3 : 4.5;
        if (rasio[i] < batas) {
          masalah.push(`Teks "${t.isi}" (${t.nama}) kurang terbaca: kontras ${rasio[i].toFixed(1)}:1, butuh ${batas}:1. ` +
            "Ganti warna baris, ubah fokus/perbesar supaya teks tidak di atas bagian foto yang terang/ramai, atau pilih pola/nuansa lain");
        }
      });

      console.log(`${ukuran}: ${keluar}`);
      for (const m of masalah) console.log(`  MASALAH: ${m}`);
      if (masalah.length) gagal = true;
      await page.close();
    }
  } finally {
    await browser.close();
  }
  process.exit(gagal ? 1 : 0);
})().catch((e) => {
  console.error("Gagal render:", e.message);
  process.exit(1);
});
