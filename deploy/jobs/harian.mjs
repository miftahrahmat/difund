// Memicu tarikan harian dari DALAM container app.
// Dipakai Scheduled Task Coolify:  node /app/jobs/harian.mjs
// Rahasia dibaca dari env CRON_SECRET, tidak pernah muncul di perintah/log.
import http from "node:http";

const secret = process.env.CRON_SECRET;
if (!secret) {
  console.error("CRON_SECRET belum diisi");
  process.exit(1);
}
const port = Number(process.env.PORT || 3000);
const ATTEMPTS = 3;
const RETRY_DELAY_MS = 30_000;
const TIMEOUT_MS = 15 * 60_000;

function call() {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: "127.0.0.1",
        port,
        path: "/api/jobs/harian",
        method: "POST",
        headers: { Authorization: `Bearer ${secret}`, "Content-Length": 0 },
      },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => (body += chunk));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, body }));
      },
    );
    req.setTimeout(TIMEOUT_MS, () => req.destroy(new Error("waktu habis (15 menit)")));
    req.on("error", reject);
    req.end();
  });
}

for (let attempt = 1; ; attempt++) {
  try {
    const { status, body } = await call();
    console.log(status, body);
    process.exit(status >= 200 && status < 300 ? 0 : 1);
  } catch (err) {
    // Ulangi hanya bila app belum siap menerima koneksi; respons HTTP apa pun
    // (termasuk gagal) tidak diulang supaya tarikan tidak jalan dua kali.
    const retryable = err?.code === "ECONNREFUSED" || err?.code === "ECONNRESET";
    console.error(`Percobaan ${attempt}: ${err?.message ?? err}`);
    if (!retryable || attempt >= ATTEMPTS) process.exit(1);
    await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
  }
}
