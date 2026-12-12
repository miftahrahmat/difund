// Render kanvas desain Amal Sholeh ke PNG.
// Pakai: node render.cjs <folder-kit> <ukuran...>
//   contoh: node render.cjs ./kit 1080x1080 1080x1920
// Folder kit berisi kanvas.html, kanvas.css, kanvas.js, font/, data.js, dan gambar yang dirujuk data.js.
// Hasil: <folder-kit>/hasil-<ukuran>.png. Keluar dengan kode 1 bila ada masalah (dicetak ke layar).
/* eslint-disable @typescript-eslint/no-require-imports -- skrip Node CommonJS yang dijalankan agen, bukan kode aplikasi */
const path = require("path");
const { chromium } = require("playwright");

(async () => {
  const folder = path.resolve(process.argv[2] || ".");
  const daftar = process.argv.slice(3);
  const ukuranList = daftar.length ? daftar : ["1080x1080", "1080x1920"];
  const browser = await chromium.launch();
  let gagal = false;
  try {
    for (const ukuran of ukuranList) {
      if (!/^1080x(1080|1920)$/.test(ukuran)) throw new Error(`Ukuran ${ukuran} tidak didukung`);
      const [w, h] = ukuran.split("x").map(Number);
      const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
      const galatHalaman = [];
      page.on("pageerror", (e) => galatHalaman.push(String(e.message || e)));
      await page.goto("file://" + path.join(folder, "kanvas.html") + "?ukuran=" + ukuran);
      await page.waitForFunction(() => window.SIAP === true, null, { timeout: 30000 });
      const masalah = (await page.evaluate(() => window.MASALAH || [])).concat(galatHalaman);
      const keluar = path.join(folder, `hasil-${ukuran}.png`);
      await page.locator("#k").screenshot({ path: keluar });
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
