import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  bacaHalamanProgram,
  resetHalamanCacheForTests,
  uraiHalaman,
} from "../../../src/lib/program/halaman";

const DOA = "Segera ujian Promosi Doktoral mohon doanya";

function utama(cerita = "<p>Kapan terakhir kali kita bersedekah?</p><p>Alhamdulillah program ini berjalan.</p>") {
  return `<html><head>
<meta property="og:title" content="Klik untuk donasi - Sedekah Rutin Setiap Subuh">
<meta property="og:description" content="Awali Hari Dengan Hal Yang Bermakna &amp; Mengundang Keberkahan!">
</head><body>
<div class="text-sm text-gray-600 inline-flex items-center gap-2">Dana tersedia <svg viewBox="0 0 1 1"><path d="M0"/></svg></div>
<div class="text-orange-600 font-bold text-lg leading-none tracking-tight">Rp 245.359.524</div>
<h3 class="font-semibold mb-3 text-md">Informasi Mitra</h3>
<a class="x" href="/lembaga/706925"><div class="flex-shrink-0"><img alt="Sedekah Rutin" src="/a.png"/></div>
<div class="flex-1"><h3 class="text-gray-900 font-semibold text-xs mb-2">Sedekah Rutin</h3></div></a>
<h3 class="font-semibold mb-3 text-md">Tentang Program</h3>
<div class="text-gray-600 leading-relaxed text-sm"><div class="content"><!---->${cerita}<!----></div>
<div class="pt-4"><a id="btn-donate" href="/slug/story">Selengkapnya</a></div></div>
<h3 class="font-semibold mb-3 text-md">Fundraiser</h3><div><p>Ultraman Merah</p><span>Rp 1.000.000</span></div>
<h3 class="font-semibold mb-3 text-md">Berita Terbaru</h3><div><p>Berita satu</p></div>
<h3 class="font-semibold mb-3 text-md">Donatur</h3><div id="donatur-list"><p>Hamba Allah</p><p>${DOA}</p><span>Rp 50.000</span></div>
</body></html>`;
}

const cerita = `<html><head><title>Tentang Sedekah Rutin Setiap Subuh - Amalsholeh.com</title></head><body>
<div><span class="flex-1 font-semibold text-sm truncate">Tentang Program</span></div><!----> <div class="p-4 bg-white min-h-screen pb-8"><h1 class="font-semibold text-base mb-4">Sedekah Rutin Setiap Subuh</h1> <div class="content text-gray-600 leading-relaxed text-sm"><!----><h2>JUDUL CERITA</h2><p>Paragraf pertama &amp; penting.</p>
<p>Paragraf kedua.</p>
<p>Salam, <strong>Amalsholeh.com</strong></p><p>=====</p><!----></div> <div class="border border-blue-300 bg-blue-100 p-3 mt-8 text-gray-600 text-xs"><strong class="text-gray-600">Disclaimer :</strong> Informasi dan opini yang tertulis adalah tanggung jawab penggalang. Laporkan</div></div>
<h3>Donatur</h3><p>Hamba Allah</p>
</body></html>`;

describe("uraiHalaman batas blok", () => {
  it("tanpa batas setelah Tentang Program, cerita kosong dan tanpa donatur", () => {
    const html = `<h3 class="a">Tentang Program</h3><div><p>Isi</p>Hamba Allah ${DOA}</div>`;
    const h = uraiHalaman(html, null, "u");
    expect(h.cerita).toBe("");
    expect(JSON.stringify(h)).not.toContain("Hamba Allah");
  });

  it("blok tanpa <p> menghasilkan cerita kosong", () => {
    const html = `<h3>Tentang Program</h3><div>Hamba Allah</div><h3>Donatur</h3>`;
    const h = uraiHalaman(html, null, "u");
    expect(h.cerita).toBe("");
  });

  it("mitra kosong bila h3 berikutnya adalah judul seksi", () => {
    const html = `<h3>Informasi Mitra</h3><h3 class="x">Tentang Program</h3><p>x</p>`;
    expect(uraiHalaman(html, null, "u").mitra).toBe("");
    const html2 = `<h3>Informasi Mitra</h3><h3>Donatur</h3>`;
    expect(uraiHalaman(html2, null, "u").mitra).toBe("");
  });

  it("memotong pada batas code point", () => {
    const p = `<p>${"a".repeat(5999)}\u{1F600}</p>`;
    const c = uraiHalaman(utama(p), null, "u").cerita;
    expect(c).toBe("a".repeat(5999));
  });
});

describe("uraiHalaman", () => {
  it("mengurai fakta program", () => {
    const h = uraiHalaman(utama(), cerita, "https://www.amalsholeh.com/slug");
    expect(h.judul).toBe("Sedekah Rutin Setiap Subuh");
    expect(h.tagline).toBe("Awali Hari Dengan Hal Yang Bermakna & Mengundang Keberkahan!");
    expect(h.danaTersedia).toBe("Rp 245.359.524");
    expect(h.mitra).toBe("Sedekah Rutin");
    expect(h.url).toBe("https://www.amalsholeh.com/slug");
  });

  it("cerita memuat paragraf, dipisah \\n, tanpa Disclaimer", () => {
    const h = uraiHalaman(utama(), cerita, "u");
    expect(h.cerita).toContain("Paragraf pertama & penting.");
    expect(h.cerita).toBe("JUDUL CERITA\nParagraf pertama & penting.\nParagraf kedua.\nSalam, Amalsholeh.com");
    expect(h.cerita).not.toContain("Disclaimer");
    expect(h.cerita).not.toContain("=====");
  });

  it("tidak memuat data donatur/fundraiser", () => {
    const s = JSON.stringify(uraiHalaman(utama(), cerita, "u"));
    expect(s).not.toContain("Hamba Allah");
    expect(s).not.toContain("Ultraman");
    expect(s).not.toContain("Promosi Doktoral");
    const s2 = JSON.stringify(uraiHalaman(utama(), null, "u"));
    expect(s2).not.toContain("Hamba Allah");
    expect(s2).not.toContain("Ultraman");
    expect(s2).not.toContain("Promosi Doktoral");
  });

  it("htmlCerita null memakai blok Tentang Program", () => {
    const h = uraiHalaman(utama(), null, "u");
    expect(h.cerita).toBe("Kapan terakhir kali kita bersedekah?\nAlhamdulillah program ini berjalan.");
  });

  it("memotong cerita 6000 karakter", () => {
    const panjang = `<p>${"a".repeat(7000)}</p>`;
    expect(uraiHalaman(utama(panjang), null, "u").cerita.length).toBe(6000);
  });
});

function resp(body: string, status = 200) {
  return new Response(body, { status });
}

describe("bacaHalamanProgram", () => {
  beforeEach(() => resetHalamanCacheForTests());

  it("mengambil dua URL dengan User-Agent dan menyimpan sementara", async () => {
    const f = vi.fn(async (u: string | URL | Request, init?: RequestInit) => {
      void init;
      return String(u).endsWith("/story") ? resp(cerita) : resp(utama());
    });
    let t = 1000;
    const opts = { fetchImpl: f as unknown as typeof fetch, now: () => t };
    const r = await bacaHalamanProgram("slug-1", opts);
    expect(r.galat).toBe("");
    expect(r.halaman?.judul).toBe("Sedekah Rutin Setiap Subuh");
    expect(r.halaman?.diambil).toBeTruthy();
    const urls = f.mock.calls.map((c) => String(c[0]));
    expect(urls).toContain("https://www.amalsholeh.com/slug-1");
    expect(urls).toContain("https://www.amalsholeh.com/slug-1/story");
    const init = f.mock.calls[0][1] as RequestInit;
    expect((init.headers as Record<string, string>)["User-Agent"]).toBe("Difund/1.0");
    const n = f.mock.calls.length;
    t += 5 * 3600_000;
    await bacaHalamanProgram("slug-1", opts);
    expect(f.mock.calls.length).toBe(n);
    t += 2 * 3600_000;
    await bacaHalamanProgram("slug-1", opts);
    expect(f.mock.calls.length).toBeGreaterThan(n);
  });

  it("404 halaman utama", async () => {
    const f = vi.fn(async () => resp("nf", 404));
    const r = await bacaHalamanProgram("nope", { fetchImpl: f as unknown as typeof fetch });
    expect(r).toEqual({
      halaman: null,
      galat: "Halaman program tidak ditemukan di amalsholeh.com (404). Periksa slug program di Pengaturan.",
    });
  });

  it("galat jaringan dicoba sekali lagi", async () => {
    let n = 0;
    const f = vi.fn(async (u: string) => {
      if (u.endsWith("/coba") && n++ === 0) throw new TypeError("fetch failed");
      return new Response("<html><title>Coba</title></html>", { status: u.endsWith("/story") ? 404 : 200 });
    });
    const r = await bacaHalamanProgram("coba", { fetchImpl: f as unknown as typeof fetch, now: () => 0 });
    expect(r.galat).toBe("");
    expect(r.halaman).not.toBeNull();
  });

  it("galat jaringan menyebut kode penyebabnya", async () => {
    const f = vi.fn(async () => {
      throw new TypeError("fetch failed", { cause: Object.assign(new Error("x"), { code: "ECONNREFUSED" }) });
    });
    const r = await bacaHalamanProgram("sebab", { fetchImpl: f as unknown as typeof fetch, now: () => 0 });
    expect(r.galat).toBe("Halaman program tidak bisa dibaca: fetch failed (ECONNREFUSED)");
  });

  it("galat jaringan disimpan 10 menit", async () => {
    const f = vi.fn(async () => {
      throw new Error("boom");
    });
    let t = 0;
    const opts = { fetchImpl: f as unknown as typeof fetch, now: () => t };
    const r = await bacaHalamanProgram("net", opts);
    expect(r.halaman).toBeNull();
    expect(r.galat).toBe("Halaman program tidak bisa dibaca: boom");
    const n = f.mock.calls.length;
    t += 9 * 60_000;
    await bacaHalamanProgram("net", opts);
    expect(f.mock.calls.length).toBe(n);
    t += 2 * 60_000;
    await bacaHalamanProgram("net", opts);
    expect(f.mock.calls.length).toBeGreaterThan(n);
  });

  it("/story 404 tetap berhasil", async () => {
    const f = vi.fn(async (u: string | URL | Request) =>
      String(u).endsWith("/story") ? resp("nf", 404) : resp(utama()),
    );
    const r = await bacaHalamanProgram("s2", { fetchImpl: f as unknown as typeof fetch });
    expect(r.galat).toBe("");
    expect(r.halaman?.cerita).toContain("Alhamdulillah program ini berjalan.");
  });

  it("halaman utama dialihkan (302) menjadi galat dan fetch memakai redirect manual", async () => {
    const f = vi.fn(async (u: string | URL | Request, init?: RequestInit) => {
      void init;
      return String(u).endsWith("/story") ? resp(cerita) : resp("", 302);
    });
    const r = await bacaHalamanProgram("lama", { fetchImpl: f as unknown as typeof fetch });
    expect(r).toEqual({
      halaman: null,
      galat: "Halaman program dialihkan oleh amalsholeh.com (kemungkinan slug berubah). Periksa slug program di Pengaturan.",
    });
    for (const c of f.mock.calls) expect((c[1] as RequestInit).redirect).toBe("manual");
  });

  it("/story dialihkan (302) memakai cerita halaman utama", async () => {
    const f = vi.fn(async (u: string | URL | Request) =>
      String(u).endsWith("/story") ? resp("", 302) : resp(utama()),
    );
    const r = await bacaHalamanProgram("s3", { fetchImpl: f as unknown as typeof fetch });
    expect(r.galat).toBe("");
    expect(r.halaman?.cerita).toBe("Kapan terakhir kali kita bersedekah?\nAlhamdulillah program ini berjalan.");
  });

  it("/story 200 tanpa Disclaimer memakai halaman utama dan tanpa donatur", async () => {
    const tanpa = `<html><body><span>Tentang Program</span><div class="content"><p>Cerita</p></div><h3>Donatur</h3><p>Hamba Allah</p><p>${DOA}</p></body></html>`;
    const f = vi.fn(async (u: string | URL | Request) =>
      String(u).endsWith("/story") ? resp(tanpa) : resp(utama()),
    );
    const r = await bacaHalamanProgram("s4", { fetchImpl: f as unknown as typeof fetch });
    expect(r.halaman?.cerita).toBe("Kapan terakhir kali kita bersedekah?\nAlhamdulillah program ini berjalan.");
    expect(JSON.stringify(r)).not.toContain("Hamba Allah");
    expect(JSON.stringify(r)).not.toContain("Promosi Doktoral");
  });

  it("slug tidak valid tanpa fetch", async () => {
    const f = vi.fn();
    const r = await bacaHalamanProgram("../x", { fetchImpl: f as unknown as typeof fetch });
    expect(r).toEqual({ halaman: null, galat: "Slug program tidak valid" });
    expect(f).not.toHaveBeenCalled();
  });
});
