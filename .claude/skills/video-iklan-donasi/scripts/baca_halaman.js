// Baca teks halaman yang dirender JavaScript (mis. halaman lisensi Mixkit yang memakai modal),
// lalu cetak potongan di sekitar kata kunci. Playwright + Chromium sudah terpasang di lingkungan ini.
// Pakai:  node baca_halaman.js "https://mixkit.co/license/#musicFree" "Stock Music Free License" [panjang]
const { chromium } = require('playwright');
(async () => {
  const [url, kunci = '', panjang = '3500'] = process.argv.slice(2);
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
  await p.waitForTimeout(2500);
  const t = await p.evaluate(() => document.body.innerText);
  // Ambil kemunculan TERAKHIR kata kunci: biasanya judul bagian isi, bukan menu navigasi.
  const i = kunci ? t.lastIndexOf(kunci) : 0;
  console.log(i < 0 ? t.slice(0, +panjang) : t.slice(Math.max(0, i - 200), i + +panjang));
  await b.close();
})();
