/* Mesin tata letak kit desain Amal Sholeh.
 * Membaca window.DESAIN (dari data.js) dan ?ukuran=1080x1080|1080x1920, menyusun pola A/B/C,
 * lalu menyetel window.SIAP = true. Masalah (gambar gagal dimuat, teks terlalu panjang) dicatat
 * di window.MASALAH. Jangan diubah oleh agen; cukup tulis data.js. */
(function () {
  "use strict";
  var MASALAH = (window.MASALAH = []);
  window.SIAP = false;

  var D = window.DESAIN || {};
  var ukuran = new URLSearchParams(location.search).get("ukuran") || "1080x1080";
  var story = ukuran === "1080x1920";
  var k = document.getElementById("k");
  k.className = story ? "story" : "feed";
  var H = story ? 1920 : 1080;

  var IKON = {
    subuh: '<path d="M3 18h18M6 18a6 6 0 0 1 12 0M12 4v3M4.9 8.9l2.1 2.1M19.1 8.9 17 11M2 22h20"/>',
    mudah: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.6 2.6L16.5 9"/>',
    berkah: '<path d="M12 3l1.9 5.6L19.5 10.5 13.9 12.4 12 18l-1.9-5.6L4.5 10.5l5.6-1.9z"/><path d="M19 3v4M17 5h4"/>',
    hati: '<path d="M12 20s-7-4.4-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.6-9 9-9 9z"/>',
    tangan: '<path d="M7 11V6.5a1.5 1.5 0 0 1 3 0V11M10 10V4.5a1.5 1.5 0 0 1 3 0V10M13 10V5.5a1.5 1.5 0 0 1 3 0V12M16 9.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-2.7L3.6 14a1.5 1.5 0 0 1 2.4-1.8L7 13.5"/>',
    rumah: '<path d="M3 11 12 4l9 7M5 10v10h14V10M10 20v-6h4v6"/>',
    kalender: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M8 14h3"/>',
    air: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
    makan: '<path d="M3 12h18a9 9 0 0 1-18 0zM8 8c0-2 2-2 2-4M12 8c0-2 2-2 2-4M16 8c0-2 2-2 2-4"/>',
    buku: '<path d="M12 6c-2-1.5-5-2-8-1.5v14c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-14c-3-.5-6 0-8 1.5zM12 6v14"/>',
    masjid: '<path d="M4 21V12a8 6 0 0 1 16 0v9M2 21h20M12 3v3M9 21v-4a3 3 0 0 1 6 0v4"/>',
    orang: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.8M21.5 20a6.5 6.5 0 0 0-4.5-6.2"/>',
  };
  function svgIkon(nama, warna) {
    var isi = IKON[nama] || IKON.berkah;
    if (!IKON[nama]) MASALAH.push('Ikon "' + nama + '" tidak ada; dipakai "berkah". Pilihan: ' + Object.keys(IKON).join(", "));
    return '<svg viewBox="0 0 24 24" fill="none" stroke="' + warna + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + isi + "</svg>";
  }
  var PANAH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function wajib(nama) {
    if (!D[nama] || !String(D[nama]).trim()) MASALAH.push("Isian " + nama + " kosong");
    return D[nama] || "";
  }
  /* "Jangan Tunggu *Kaya*" -> kata bertanda bintang jadi aksen */
  function judulHtml(teks, sapuan) {
    return esc(teks).replace(/\*([^*]+)\*/g, function (_, w) {
      var garis = sapuan
        ? '<svg class="sapuan" viewBox="0 0 200 24" preserveAspectRatio="none"><path d="M4 15C55 7 128 5 196 11" stroke="' + sapuan + '" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M14 20C70 14 130 13 186 17" stroke="' + sapuan + '" stroke-width="4" fill="none" stroke-linecap="round" opacity=".7"/></svg>'
        : "";
      return '<span class="a">' + w + garis + "</span>";
    });
  }
  function logoEl(pita) {
    var b = el("div", "logo" + (pita ? " pita" : ""));
    b.innerHTML = '<img src="' + esc(D.logo || "logo-amalsholeh.png") + '" alt="">';
    if (D.logoMitra) b.innerHTML += '<span class="x">×</span><img src="' + esc(D.logoMitra) + '" alt="">';
    return b;
  }
  function ctaEl(gaya) {
    return el("div", "cta " + gaya, esc(D.cta || "Donasi Sekarang") + PANAH);
  }
  function fotoEl(src, cls, fokus) {
    var f = el("div", "foto " + (cls || ""));
    var img = document.createElement("img");
    img.src = src;
    img.style.objectPosition = fokus || D.fokus || "50% 40%";
    f.appendChild(img);
    return f;
  }
  function pasang(node, gaya) {
    node.style.position = "absolute";
    for (var p in gaya) node.style[p] = typeof gaya[p] === "number" ? gaya[p] + "px" : gaya[p];
    k.appendChild(node);
    return node;
  }
  /* kecilkan huruf sampai muat di kotak; catat bila sampai batas minimum */
  function muatkan(node, maks, min, lebar, tinggi, nama) {
    var lo = min, hi = maks, ok = min;
    node.style.width = lebar + "px";
    while (lo <= hi) {
      var mid = Math.floor((lo + hi) / 2);
      node.style.fontSize = mid + "px";
      if (node.scrollWidth <= lebar + 1 && node.scrollHeight <= tinggi + 1) { ok = mid; lo = mid + 1; } else { hi = mid - 1; }
    }
    node.style.fontSize = ok + "px";
    if (node.scrollWidth > lebar + 1 || node.scrollHeight > tinggi + 1) MASALAH.push(nama + " terlalu panjang; pendekkan teksnya");
    return ok;
  }

  /* ---------------- Pola A: foto penuh + judul raksasa ---------------- */
  function polaA() {
    var M = 64;
    pasang(fotoEl(wajib("foto"), "", D.fokus), { left: 0, top: 0, width: 1080, height: H });
    pasang(el("div", "lapis"), {
      left: 0, top: 0, width: 1080, height: H,
      background: "linear-gradient(180deg, rgba(20,20,20,.35) 0%, rgba(20,20,20,0) 22%, rgba(20,20,20,0) 38%, rgba(20,20,20,.72) 62%, rgba(20,20,20,.94) 100%)",
    });
    pasang(logoEl(true), story ? { left: M, top: 260 } : { left: M, top: M });

    var bawah = story ? 360 : M;
    var blok = pasang(el("div", "lapis"), { left: M, right: M, bottom: bawah });
    blok.appendChild(el("div", "", "")).style.cssText = "width:96px;height:10px;border-radius:6px;background:var(--oranye);margin-bottom:26px";
    var j = el("div", "judul", judulHtml(wajib("judul"), "#ff7600"));
    j.style.color = "#fff";
    blok.appendChild(j);
    k.querySelectorAll(".judul .a").forEach(function (a) { a.style.color = "var(--oranye)"; });
    muatkan(j, story ? 150 : 128, 64, 1080 - 2 * M, story ? 560 : 390, "Judul");
    if (D.subjudul) {
      var s = el("div", "sub", esc(D.subjudul));
      s.style.cssText += ";color:rgba(255,255,255,.92);margin-top:30px";
      blok.appendChild(s);
      muatkan(s, story ? 50 : 42, 30, story ? 900 : 860, story ? 190 : 110, "Subjudul");
    }
    var baris = el("div", "");
    baris.style.cssText = "display:flex;align-items:center;justify-content:space-between;margin-top:" + (story ? 54 : 40) + "px";
    baris.appendChild(ctaEl("oranye"));
    if (D.tagar !== false) { var t = el("div", "tagar", "#jembatankebaikan"); t.style.color = "rgba(255,255,255,.8)"; baris.appendChild(t); }
    blok.appendChild(baris);
  }

  /* ------------- Pola B: bidang oranye + foto bingkai lengkung ------------- */
  function lengkung(lebar, tinggi, src) {
    var w = el("div", "lapis");
    w.style.width = lebar + "px"; w.style.height = tinggi + "px";
    var garis = el("div", "lapis");
    garis.style.cssText = "left:-26px;top:-26px;right:-26px;bottom:0;border:4px solid rgba(255,255,255,.45);border-bottom:none;border-radius:" + (lebar / 2 + 26) + "px " + (lebar / 2 + 26) + "px 0 0";
    w.appendChild(garis);
    var f = fotoEl(src, "", D.fokus);
    f.style.cssText += ";left:0;top:0;width:100%;height:100%;border:12px solid #fff;border-bottom:none;border-radius:" + lebar / 2 + "px " + lebar / 2 + "px 0 0;box-shadow:0 20px 60px rgba(120,40,0,.35)";
    w.appendChild(f);
    return w;
  }
  function ikonBaris(lebar, tegak) {
    var daftar = (D.ikon || []).slice(0, 3);
    if (!daftar.length) return null;
    var b = el("div", "ikonbaris");
    b.style.width = lebar + "px";
    b.style.justifyContent = tegak ? "space-between" : "center";
    daftar.forEach(function (i) {
      var it = el("div", "ikon");
      if (tegak) { it.style.flexDirection = "column"; it.style.textAlign = "center"; it.style.width = Math.floor((lebar - 44) / 3) + "px"; }
      it.innerHTML = '<div class="bulat" style="background:rgba(255,255,255,.95)">' + svgIkon(i.ikon, "#ff7600") + "</div><span style=\"color:#fff\">" + esc(i.label) + "</span>";
      b.appendChild(it);
    });
    return b;
  }
  function polaB() {
    pasang(el("div", "lapis"), { left: 0, top: 0, width: 1080, height: H, background: "radial-gradient(circle at 12% 8%, #ffa24d 0%, #ff7600 42%, #e45f00 100%)" });
    pasang(el("div", "lapis"), { left: -260, top: story ? 1100 : 560, width: 760, height: 760, borderRadius: "50%", background: "rgba(255,255,255,.07)" });
    pasang(el("div", "lapis"), { right: -180, top: -220, width: 620, height: 620, borderRadius: "50%", border: "60px solid rgba(255,255,255,.06)" });
    var aksenGaya = function () {
      k.querySelectorAll(".judul .a").forEach(function (a) {
        a.style.cssText += ";background:var(--arang-gelap);color:#fff;padding:0 .14em;margin:.04em 0;transform:rotate(-2deg);border-radius:.08em";
      });
    };
    if (!story) {
      var M = 64;
      pasang(lengkung(420, 760, wajib("foto")), { left: 596, top: 320 });
      pasang(logoEl(true), { left: M, top: M });
      var j = pasang(el("div", "judul lapis", judulHtml(wajib("judul"))), { left: M, top: 214, color: "#fff" });
      aksenGaya();
      muatkan(j, 112, 56, 500, 330, "Judul");
      var y = 214 + j.offsetHeight + 30;
      if (D.subjudul) {
        var s = pasang(el("div", "sub lapis", esc(D.subjudul)), { left: M, top: y, color: "rgba(255,255,255,.95)" });
        muatkan(s, 38, 28, 500, 140, "Subjudul");
        y += s.offsetHeight + 34;
      }
      var ib = ikonBaris(500, true);
      if (ib) { pasang(ib, { left: M, top: y }); ib.style.position = "absolute"; }
      pasang(ctaEl("putih"), { left: M, bottom: 70 });
      if (D.tagar !== false) pasang(el("div", "tagar lapis", "#jembatankebaikan"), { left: M + 8, bottom: 18, color: "rgba(255,255,255,.85)", fontSize: "22px" });
    } else {
      var kol = pasang(el("div", "lapis"), { left: 64, right: 64, top: 250, bottom: 340, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "space-between", textAlign: "center" });
      kol.appendChild(logoEl(true));
      var j2 = el("div", "judul", judulHtml(wajib("judul")));
      j2.style.color = "#fff";
      kol.appendChild(j2);
      aksenGaya();
      muatkan(j2, 124, 64, 952, 330, "Judul");
      var bingkai = el("div", "");
      bingkai.style.cssText = "position:relative;width:540px;height:470px;flex:none;margin-top:36px";
      var lk = lengkung(540, 470, wajib("foto"));
      lk.style.left = "0"; lk.style.top = "0";
      bingkai.appendChild(lk);
      kol.appendChild(bingkai);
      if (D.subjudul) {
        var s2 = el("div", "sub", esc(D.subjudul));
        s2.style.color = "#fff";
        kol.appendChild(s2);
        muatkan(s2, 44, 30, 900, 110, "Subjudul");
      }
      var ib2 = ikonBaris(952, true);
      if (ib2) kol.appendChild(ib2);
      kol.appendChild(ctaEl("putih"));
      if (D.tagar !== false) pasang(el("div", "tagar lapis", "#jembatankebaikan"), { left: 0, right: 0, bottom: 300, textAlign: "center", color: "rgba(255,255,255,.85)" });
    }
  }

  /* ------------- Pola C: krem hangat + lingkaran foto ------------- */
  function lingkaran(d, src, cincin) {
    var f = fotoEl(src, "", D.fokus);
    f.style.cssText += ";width:" + d + "px;height:" + d + "px;border-radius:50%;border:" + (cincin ? 14 : 10) + "px solid #fff;box-shadow:0 0 0 " + (cincin ? 10 : 6) + "px #ff7600, 0 24px 50px rgba(120,60,0,.22)";
    return f;
  }
  function polaC() {
    pasang(el("div", "lapis"), { left: 0, top: 0, width: 1080, height: H, background: "var(--krem)" });
    pasang(el("div", "lapis"), { right: -200, top: -240, width: 640, height: 640, borderRadius: "50%", background: "radial-gradient(circle at 35% 65%, #ffa24d, #ff7600)" });
    pasang(el("div", "lapis"), { left: -160, bottom: -200, width: 520, height: 520, borderRadius: "46% 54% 40% 60%", background: "rgba(255,118,0,.14)" });
    var kecil = (D.fotoKecil || []).slice(0, 3);
    var aksenGaya = function () {
      k.querySelectorAll(".judul .a").forEach(function (a) { a.style.color = "var(--oranye)"; });
    };
    if (!story) {
      var M = 64;
      pasang(lingkaran(kecil.length ? 440 : 480, wajib("foto"), true), { left: kecil.length ? 580 : 548, top: kecil.length ? 150 : 250 });
      kecil.forEach(function (src, i) { pasang(lingkaran(150, src, false), { left: [548, 726, 904][i], top: [668, 712, 668][i] }); });
      pasang(logoEl(false), { left: M, top: M, position: "absolute" });
      var j = pasang(el("div", "judul lapis", judulHtml(wajib("judul"))), { left: M, top: 200, color: "var(--arang-gelap)", textTransform: "none", lineHeight: ".98" });
      aksenGaya();
      muatkan(j, 104, 52, 460, 360, "Judul");
      var y = 200 + j.offsetHeight;
      if (D.aksen) {
        var a = pasang(el("div", "lapis", esc(D.aksen)), { left: M + 10, top: y - 6, fontFamily: "var(--aksen)", fontWeight: "700", color: "var(--oranye-gelap)", transform: "rotate(-6deg)", transformOrigin: "left center", whiteSpace: "nowrap" });
        muatkan(a, 84, 44, 430, 120, "Aksen");
        y += a.offsetHeight + 6;
      }
      if (D.subjudul) {
        var s = pasang(el("div", "sub lapis", esc(D.subjudul)), { left: M, top: y + 22, color: "var(--arang)" });
        muatkan(s, 36, 26, 440, 170, "Subjudul");
      }
      pasang(ctaEl("oranye"), { left: M, bottom: 70 });
      if (D.tagar !== false) pasang(el("div", "tagar lapis", "#jembatankebaikan"), { left: M + 8, bottom: 18, color: "var(--arang)", fontSize: "22px", opacity: ".7" });
    } else {
      var kol = pasang(el("div", "lapis"), { left: 64, right: 64, top: 250, bottom: 340, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "space-between", textAlign: "center" });
      kol.appendChild(logoEl(false));
      var jj = el("div", "judul", judulHtml(wajib("judul")));
      jj.style.cssText += ";color:var(--arang-gelap);text-transform:none;line-height:.98";
      kol.appendChild(jj);
      aksenGaya();
      muatkan(jj, 118, 60, 952, 300, "Judul");
      if (D.aksen) { var ak = el("div", "", esc(D.aksen)); ak.style.cssText = "font:700 92px var(--aksen);color:var(--oranye-gelap);transform:rotate(-5deg);margin-top:-30px"; kol.appendChild(ak); }
      var grup = el("div", "");
      grup.style.cssText = "position:relative;width:952px;height:" + (kecil.length ? 640 : 560) + "px;flex:none";
      var besar = lingkaran(540, wajib("foto"), true);
      besar.style.left = "206px"; besar.style.top = "0";
      grup.appendChild(besar);
      kecil.forEach(function (src, i) { var c = lingkaran(190, src, false); c.style.left = [40, 381, 722][i] + "px"; c.style.top = [430, 450, 430][i] + "px"; grup.appendChild(c); });
      kol.appendChild(grup);
      if (D.subjudul) { var s3 = el("div", "sub", esc(D.subjudul)); s3.style.color = "var(--arang)"; kol.appendChild(s3); muatkan(s3, 44, 30, 900, 120, "Subjudul"); }
      kol.appendChild(ctaEl("oranye"));
      if (D.tagar !== false) pasang(el("div", "tagar lapis", "#jembatankebaikan"), { left: 0, right: 0, bottom: 300, textAlign: "center", color: "var(--arang)", opacity: ".7" });
    }
  }

  function tungguGambar() {
    return Promise.all(Array.prototype.map.call(k.querySelectorAll("img"), function (img) {
      return img.decode().catch(function () { MASALAH.push("Gambar gagal dimuat: " + img.getAttribute("src")); });
    }));
  }

  var MUAT = ["700 40px Montserrat", "800 40px Montserrat", "900 40px Montserrat", "400 40px \"Source Sans 3\"", "600 40px \"Source Sans 3\"", "700 40px \"Source Sans 3\"", "700 40px \"Dancing Script\""];
  Promise.all(MUAT.map(function (f) {
    return document.fonts.load(f).then(function (r) { if (!r.length) MASALAH.push("Huruf tidak termuat: " + f + "; periksa folder font/"); });
  })).then(function () {
    var pola = String(D.pola || "a").toLowerCase();
    if (pola === "b") polaB(); else if (pola === "c") polaC(); else polaA();
    return tungguGambar();
  }).then(function () {
    window.SIAP = true;
  }).catch(function (e) {
    MASALAH.push("Galat kanvas: " + (e && e.message));
    window.SIAP = true;
  });
})();
