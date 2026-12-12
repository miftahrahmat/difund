/* Mesin tata letak kit desain Amal Sholeh.
 * Membaca window.DESAIN (dari data.js) dan ?ukuran=1080x1080|1080x1350|1080x1920, menyusun pola
 * poster / oranye / editorial / monokrom, lalu menyetel window.SIAP = true. Masalah (gambar gagal
 * dimuat, teks terlalu panjang, teks bertumpuk, teks di zona aman story) dicatat di window.MASALAH.
 * Jangan diubah oleh agen; cukup tulis data.js. */
(function () {
  "use strict";
  var MASALAH = (window.MASALAH = []);
  window.SIAP = false;

  var D = window.DESAIN || {};
  var ukuran = new URLSearchParams(location.search).get("ukuran") || "1080x1080";
  var story = ukuran === "1080x1920";
  var potret = ukuran === "1080x1350";
  var k = document.getElementById("k");
  k.className = story ? "story" : potret ? "feed potret" : "feed";
  var W = 1080, H = story ? 1920 : potret ? 1350 : 1080, M = 64;
  var ATAS = story ? 250 : 0, BAWAH = story ? 340 : 0;

  /* ---------------- bahan ---------------- */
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
  var BOLA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>';
  var PANAH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  function svgIkon(nama) {
    if (!IKON[nama]) MASALAH.push('Ikon "' + nama + '" tidak ada; dipakai "berkah". Pilihan: ' + Object.keys(IKON).join(", "));
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (IKON[nama] || IKON.berkah) + "</svg>";
  }

  var WARNA = { putih: "#ffffff", oranye: "#ff7600", "oranye-gelap": "#d95400", arang: "#1f1f1f", krem: "#fff4e8" };
  /* di latar terang, teks oranye memakai oranye yang lebih tua supaya terbaca */
  function warnaTeks(nama, terang) { return terang && (nama === "oranye" || nama === "oranye-gelap") ? "#c84d00" : WARNA[nama]; }
  var PERLAKUAN = ["asli", "cerah", "hangat", "oranye-muda", "duoton", "hitamputih", "oranye"];
  var NUANSA = D.nuansa || "terang";
  if (NUANSA !== "terang" && NUANSA !== "gelap") { MASALAH.push('nuansa "' + NUANSA + '" tidak ada. Pilihan: terang, gelap'); NUANSA = "terang"; }
  var TERANG = NUANSA === "terang";

  /* Filter warna foto: duoton (arang-oranye-krem), oranye (monokrom), hitamputih, hangat. */
  document.body.insertAdjacentHTML("afterbegin",
    '<svg width="0" height="0" style="position:absolute"><defs>' +
    '<filter id="f-duoton" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0"/>' +
    '<feComponentTransfer><feFuncR type="linear" slope="1.25" intercept="-.1"/><feFuncG type="linear" slope="1.25" intercept="-.1"/><feFuncB type="linear" slope="1.25" intercept="-.1"/></feComponentTransfer>' +
    '<feComponentTransfer><feFuncR type="table" tableValues=".09 .62 1 1"/><feFuncG type="table" tableValues=".07 .26 .55 .95"/><feFuncB type="table" tableValues=".06 .08 .05 .86"/></feComponentTransfer></filter>' +
    '<filter id="f-oranye" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0"/>' +
    '<feComponentTransfer><feFuncR type="table" tableValues=".24 .78 1 1"/><feFuncG type="table" tableValues=".07 .3 .52 .86"/><feFuncB type="table" tableValues="0 0 .05 .5"/></feComponentTransfer></filter>' +
    '<filter id="f-hitamputih" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0"/>' +
    '<feComponentTransfer><feFuncR type="linear" slope="1.22" intercept="-.09"/><feFuncG type="linear" slope="1.22" intercept="-.09"/><feFuncB type="linear" slope="1.22" intercept="-.09"/></feComponentTransfer></filter>' +
    '<filter id="f-hangat" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values=".8"/>' +
    '<feColorMatrix type="matrix" values="1.08 0 0 0 .02  0 1 0 0 0  0 0 .84 0 0  0 0 0 1 0"/>' +
    '<feComponentTransfer><feFuncR type="linear" slope="1.1" intercept="-.04"/><feFuncG type="linear" slope="1.1" intercept="-.04"/><feFuncB type="linear" slope="1.1" intercept="-.04"/></feComponentTransfer></filter>' +
    '<filter id="f-cerah" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="1.08"/>' +
    '<feColorMatrix type="matrix" values="1.04 0 0 0 .02  0 1.01 0 0 .01  0 0 .94 0 0  0 0 0 1 0"/>' +
    '<feComponentTransfer><feFuncR type="linear" slope="1.02" intercept=".05"/><feFuncG type="linear" slope="1.02" intercept=".04"/><feFuncB type="linear" slope="1" intercept=".03"/></feComponentTransfer></filter>' +
    '<filter id="f-oranye-muda" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0"/>' +
    '<feComponentTransfer><feFuncR type="table" tableValues=".62 .93 1 1"/><feFuncG type="table" tableValues=".2 .42 .62 .9"/><feFuncB type="table" tableValues="0 .04 .2 .66"/></feComponentTransfer></filter>' +
    "</defs></svg>");

  /* ---------------- alat ---------------- */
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
  function gaya(node, g) {
    for (var p in g) node.style[p] = typeof g[p] === "number" && p !== "zIndex" && p !== "opacity" ? g[p] + "px" : g[p];
    return node;
  }
  function pasang(node, g) {
    k.appendChild(node);
    node.style.position = "absolute";
    return gaya(node, g || {});
  }
  function teks(node, nama) { node.setAttribute("data-teks", nama); return node; }
  function wajib(nama) {
    if (!D[nama] || !String(D[nama]).trim()) MASALAH.push("Isian " + nama + " kosong");
    return D[nama] || "";
  }
  function perlakuan(nama, bawaan) {
    var p = nama || bawaan;
    if (PERLAKUAN.indexOf(p) < 0) { MASALAH.push('warnaFoto "' + p + '" tidak ada. Pilihan: ' + PERLAKUAN.join(", ")); p = bawaan; }
    return p === "asli" ? "" : "url(#f-" + p + ")";
  }
  function filter() {
    var s = Array.prototype.filter.call(arguments, Boolean).join(" ");
    return s || "none";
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
  function bawahDari(node) { var r = node.getBoundingClientRect(), b = k.getBoundingClientRect(); return r.bottom - b.top; }

  /* ---------------- foto ---------------- */
  function foto(src, kotak, opsi) {
    opsi = opsi || {};
    var f = el("div", "foto");
    var img = document.createElement("img");
    img.src = src;
    img.style.objectPosition = opsi.fokus || D.fokus || "50% 40%";
    img.style.filter = opsi.filter || "none";
    if (opsi.perbesar) {
      var z = Math.min(2, Math.max(1, Number(D.perbesar) || 1));
      img.style.transform = "scale(" + z + ")";
      img.style.transformOrigin = img.style.objectPosition;
    }
    f.appendChild(img);
    return pasang(f, kotak);
  }
  function namaPangkas() { return String(D.subjek || "").replace(/\.png$/i, "") + "-pangkas.png"; }
  function subjek(kotak, posisi, saring, pudar) {
    var s = el("div", "subjek");
    if (pudar) s.style.webkitMaskImage = "linear-gradient(to bottom, #000 " + (100 - pudar) + "%, transparent 100%)";
    var img = document.createElement("img");
    img.src = namaPangkas();
    img.style.objectPosition = posisi;
    img.style.filter = saring || "none";
    s.appendChild(img);
    return pasang(s, kotak);
  }
  function butir() {
    var svg = "<svg xmlns='http://www.w3.org/2000/svg' width='260' height='260'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>";
    pasang(el("div", "penuh butir"), { opacity: TERANG ? ".1" : ".22", backgroundImage: 'url("data:image/svg+xml;utf8,' + svg + '")' });
  }

  /* ---------------- susunan judul ----------------
   * D.judul = [{ teks, gaya, warna, lebar }]. gaya: kecil | besar | tebal | ringan | padat | serif | kuas | halus.
   * Baris isi (selain kuas/halus) diperbesar sampai selebar kolom (atau `lebar` 0.3–1 dari kolom),
   * jadi kata pendek otomatis jadi raksasa. *kata* = kata aksen. */
  var GAYA = {
    kecil: { fam: "Montserrat", w: 800, up: true, ls: 0.14, lh: 1.2, isi: true, maks: 0.075 },
    besar: { fam: "Montserrat", w: 900, up: true, ls: -0.015, lh: 0.9, isi: true, maks: 0.36 },
    tebal: { fam: "Montserrat", w: 900, up: false, ls: -0.04, lh: 0.88, isi: true, maks: 0.36 },
    ringan: { fam: "Montserrat", w: 500, up: true, ls: -0.01, lh: 0.98, isi: true, maks: 0.2 },
    padat: { fam: "Anton", w: 400, up: true, ls: 0.01, lh: 1.0, isi: true, maks: 0.4 },
    serif: { fam: "DM Serif Display", w: 400, up: false, ls: -0.01, lh: 0.98, isi: true, maks: 0.34 },
    kuas: { fam: "Kaushan Script", w: 400, up: false, ls: 0, lh: 1.15, isi: false, uk: 0.095, putar: -5 },
    halus: { fam: "Dancing Script", w: 700, up: false, ls: 0, lh: 1.05, isi: false, uk: 0.12, putar: -6 },
  };
  function barisJudul() {
    var j = D.judul;
    if (typeof j === "string") j = j.split("\n").map(function (t) { return { teks: t, gaya: "besar" }; });
    if (!Array.isArray(j) || !j.length) { MASALAH.push("Isian judul kosong"); return []; }
    if (j.length > 6) MASALAH.push("Judul lebih dari 6 baris; ringkas");
    return j.map(function (b) { return typeof b === "string" ? { teks: b, gaya: "besar" } : b; });
  }
  function susun(daftar, o) {
    var box = teks(el("div", "susun " + (o.rata || "kiri")), "Judul");
    pasang(box, { left: 0, top: 0, width: o.lebar, zIndex: o.z || 3 });
    var aksen = warnaTeks(o.aksen || "oranye", o.terangLatar);
    var hasil = daftar.map(function (b) {
      var g = GAYA[b.gaya];
      if (!g) { MASALAH.push('Gaya judul "' + b.gaya + '" tidak ada. Pilihan: ' + Object.keys(GAYA).join(", ")); g = GAYA.besar; }
      var warna = b.warna || o.warna || "putih";
      // di atas foto yang diwarnai oranye, kata oranye pasti tenggelam: jadikan arang
      if (o.latarOranye && (warna === "oranye" || warna === "oranye-gelap")) warna = o.latarOranye === true ? "arang" : o.latarOranye;
      var row = el("div", "baris" + (warna === "gradasi" ? " gradasi" : ""));
      var isi = esc(b.teks || "").replace(/\*([^*]+)\*/g, function (_, w) {
        var c = warna === "oranye" ? WARNA[o.aksenLain || "putih"] : warna === "arang" && o.aksenArang ? WARNA[o.aksenArang] : aksen;
        return '<em style="font-style:normal;color:' + c + '">' + w + "</em>";
      });
      var sp = el("span", "", isi);
      gaya(sp, { fontFamily: '"' + g.fam + '"', fontWeight: String(g.w), textTransform: g.up ? "uppercase" : "none", letterSpacing: g.ls + "em", lineHeight: String(g.lh), color: warnaTeks(warna, o.terangLatar) || "#fff" });
      if (o.terangLatar && (warna === "putih" || warna === "krem")) MASALAH.push('Baris judul "' + b.teks + '" berwarna ' + warna + " di latar terang; pakai arang atau oranye");
      if (!WARNA[warna] && warna !== "gradasi") MASALAH.push('Warna "' + warna + '" tidak ada. Pilihan: ' + Object.keys(WARNA).join(", ") + ", gradasi");
      row.appendChild(sp);
      box.appendChild(row);
      return { row: row, sp: sp, g: g, b: b, warna: warna };
    });
    hasil.forEach(function (h) {
      var target = o.lebar * Math.min(1, Math.max(0.3, h.b.lebar || 1));
      if (h.g.isi) {
        h.sp.style.fontSize = "100px";
        h.uk = Math.min((100 * target) / h.sp.getBoundingClientRect().width, h.g.maks * o.lebar);
      } else {
        h.sp.style.fontSize = "100px";
        h.uk = Math.min(h.g.uk * o.lebar * (h.b.lebar || 1), (90 * target) / h.sp.getBoundingClientRect().width);
      }
    });
    function terapkan(f) {
      hasil.forEach(function (h) {
        var u = h.uk * f;
        h.sp.style.fontSize = u + "px";
        h.row.style.fontSize = u + "px";
        h.row.style.lineHeight = String(h.g.lh);
        if (!h.g.isi) {
          h.sp.style.transform = "rotate(" + h.g.putar + "deg)";
          h.sp.style.padding = "0 .12em";
          h.row.style.margin = "-.22em 0 -.18em";
          h.row.style.zIndex = "2";
        }
      });
    }
    terapkan(1);
    var tinggi = box.getBoundingClientRect().height;
    var f = o.tinggiMaks && tinggi > o.tinggiMaks ? o.tinggiMaks / tinggi : 1;
    if (f < 1) terapkan(f);
    hasil.forEach(function (h) {
      var u = h.uk * f, bayang = [];
      if (o.timbul && h.g.isi && h.warna !== "gradasi") {
        var dalam = Math.max(3, Math.round(u * 0.06));
        for (var i = 1; i <= dalam; i++) bayang.push(i + "px " + i + "px 0 " + o.timbul);
        bayang.push(dalam + 4 + "px " + (dalam + 10) + "px 24px rgba(70,20,0,.35)");
      } else if (o.bayang && h.warna !== "gradasi") {
        bayang.push("0 4px 24px rgba(0,0,0,.35)");
      }
      if (bayang.length) h.sp.style.textShadow = bayang.join(",");
      var min = h.g === GAYA.kecil ? 22 : h.g.isi ? 54 : 30;
      if (u < min - 0.5) MASALAH.push('Baris judul "' + h.b.teks + '" jadi terlalu kecil (' + Math.round(u) + "px); pecah jadi dua baris atau kurangi baris");
      if (h.sp.getBoundingClientRect().width > o.lebar + 3) MASALAH.push('Baris judul "' + h.b.teks + '" melebihi kolom; pendekkan');
    });
    return box;
  }

  /* ---------------- logo, ajakan, kaki ---------------- */
  function logoEl(varian) {
    var b = teks(el("div", "logo " + (varian || "")), "Logo");
    b.innerHTML = '<img src="' + esc(D.logo || "logo-amalsholeh.png") + '" alt="">';
    if (D.logoMitra) b.innerHTML += '<span class="x">×</span><img src="' + esc(D.logoMitra) + '" alt="">';
    return b;
  }
  function ctaTeks() { return esc(D.cta || "Donasi Sekarang"); }
  function barEl() {
    var b = teks(el("div", "bar"), "CTA");
    if (D.label) b.innerHTML = '<div class="label">' + esc(D.label) + "</div>";
    b.innerHTML += '<div class="aksi">' + ctaTeks() + PANAH + "</div>";
    return b;
  }
  function pilEl(latar, huruf) {
    var p = teks(el("div", "pil", ctaTeks() + PANAH), "CTA");
    p.style.background = latar;
    p.style.color = huruf;
    return p;
  }
  function kotakEl() { return teks(el("div", "kotak", svgIkon("hati") + ctaTeks()), "CTA"); }
  function situsEl() { return D.situs ? teks(el("div", "situs", BOLA + esc(D.situs)), "Situs") : null; }
  function fiturEl(warna) {
    var daftar = (D.ikon || []).slice(0, 3);
    if (!daftar.length) return null;
    var f = teks(el("div", "fitur"), "Ikon");
    f.style.color = warna;
    daftar.forEach(function (i) {
      var label = esc(i.label || "").split(" ");
      var tengah = Math.ceil(label.length / 2);
      f.appendChild(el("div", "it", svgIkon(i.ikon) + "<span>" + label.slice(0, tengah).join(" ") + "<br>" + label.slice(tengah).join(" ") + "</span>"));
    });
    return f;
  }
  function subEl(warna, rata) {
    if (!D.subjudul) return null;
    var s = teks(el("div", "sub", esc(D.subjudul)), "Subjudul");
    s.style.color = warna;
    if (rata) s.style.textAlign = rata;
    return s;
  }
  function pojokEl() {
    if (!D.pojok) return null;
    var p = String(D.pojok).split("|");
    return teks(el("div", "pojok", "<i>" + esc(p[0]) + "</i>" + (p[1] ? "<b>" + esc(p[1]) + "</b>" : "")), "Pojok");
  }
  function kolom(g) {
    var c = el("div", "");
    pasang(c, g);
    c.style.display = "flex";
    c.style.flexDirection = "column";
    return c;
  }
  function masuk(kol, node, g) {
    if (!node) return null;
    node.style.position = "relative";
    node.style.left = node.style.top = "auto";
    kol.appendChild(node);
    return gaya(node, g || {});
  }

  /* ================= Pola POSTER: foto penuh berwarna, judul bertumpuk (ref. 1 & 3) ================= */
  function polaPoster() {
    var p = perlakuan(D.warnaFoto, TERANG ? "cerah" : "duoton");
    var src = wajib("foto");
    var latar = TERANG ? "brightness(1.03) blur(3px)" : "brightness(.6) blur(3px)";
    var bidang = TERANG ? { left: 0, top: 0, width: W, height: story ? 1020 : 640 } : { left: 0, top: 0, width: W, height: H };
    if (TERANG) pasang(el("div", "penuh"), { background: "#fff4e8" });
    var lapisFoto = [foto(src, bidang, { perbesar: true, filter: filter(p, D.subjek ? latar : "") })];
    if (D.subjek) lapisFoto.push(foto(D.subjek, bidang, { perbesar: true, filter: filter(p, TERANG ? "" : "brightness(1.06)") }));
    if (TERANG) {
      lapisFoto.push(pasang(el("div", ""), Object.assign({}, bidang)));
      pasang(el("div", ""), { right: -220, bottom: story ? -260 : -300, width: story ? 760 : 640, height: story ? 760 : 640, borderRadius: "50%", background: "radial-gradient(circle at 35% 35%, #ffa24d, #ff7600 60%)", opacity: ".95" });
    } else {
      var gelapGrad = pasang(el("div", "penuh"), {});
      pasang(el("div", "penuh"), { background: "radial-gradient(circle at 100% 100%, rgba(255,118,0,.5), rgba(255,118,0,0) 48%)", mixBlendMode: "screen" });
    }
    butir();

    var tinta = TERANG ? "var(--arang-gelap)" : "#fff";
    var kol = kolom({ left: M, right: M, top: story ? ATAS : 56, bottom: story ? BAWAH : 44, zIndex: 3 });
    var atas = masuk(kol, el("div", ""), { display: "flex", justifyContent: "space-between", alignItems: "flex-start" });
    atas.appendChild(logoEl(TERANG ? "" : "putih"));
    var pj = pojokEl();
    if (pj) {
      pj.style.color = tinta;
      var tebal = pj.querySelector("b");
      if (tebal) tebal.style.color = TERANG ? "var(--oranye-teks)" : "var(--oranye)";
      gaya(pj, { background: TERANG ? "rgba(255,244,232,.92)" : "rgba(18,12,8,.6)", padding: "12px 18px 14px", borderRadius: "18px" });
      atas.appendChild(pj);
    }
    masuk(kol, el("div", ""), { flex: "1" });
    var j = susun(barisJudul(), { lebar: story ? W - 2 * M : 700, tinggiMaks: TERANG ? (story ? 480 : 300) : (story ? 620 : 400), warna: TERANG ? "arang" : "putih", aksen: "oranye", bayang: !TERANG, terangLatar: TERANG });
    masuk(kol, j);
    var s = masuk(kol, subEl(TERANG ? "var(--arang)" : "rgba(255,255,255,.92)"), { marginTop: "24px" });
    if (s) muatkan(s, story ? 44 : 36, 26, story ? 930 : 760, story ? 170 : 92, "Subjudul");
    var bar = masuk(kol, barEl(), { marginTop: story ? "40px" : "28px", alignSelf: "flex-start" });
    if (TERANG && bar.querySelector(".label")) gaya(bar.querySelector(".label"), { background: "var(--arang-gelap)", color: "#fff" });
    var kaki = teks(el("div", "kaki"), "Kaki");
    kaki.style.color = TERANG ? "rgba(31,31,31,.82)" : "rgba(255,255,255,.8)";
    kaki.innerHTML = "<span>" + (D.tagar === false ? "" : "#jembatankebaikan") + "</span><span>" + esc(D.situs || "") + "</span>";
    masuk(kol, kaki, { marginTop: story ? "34px" : "22px", paddingTop: "14px", borderTop: "2px solid " + (TERANG ? "rgba(31,31,31,.15)" : "rgba(255,255,255,.28)") });
    if (TERANG) {
      // foto berhenti tepat di atas judul: teks selalu berada di panel krem, tidak di atas foto
      var atasJudul = j.getBoundingClientRect().top - k.getBoundingClientRect().top;
      var tinggi = Math.max(story ? 640 : 380, Math.round(atasJudul + 30));
      var pudar = Math.max(0, tinggi - (story ? 360 : 260));
      lapisFoto.forEach(function (n) { n.style.height = tinggi + "px"; });
      lapisFoto[lapisFoto.length - 1].style.background = "linear-gradient(180deg, rgba(255,246,236,.94) 0px, rgba(255,246,236,.8) " + (ATAS + (story ? 120 : 90)) + "px, rgba(255,246,236,0) " + (ATAS + (story ? 260 : 200)) + "px, rgba(255,246,236,0) " + pudar + "px, #fff4e8 " + tinggi + "px)";
    } else {
      // gelap: bagian di belakang judul sampai bawah dibuat gelap pekat, foto tetap terlihat di atasnya
      var yJudul = j.getBoundingClientRect().top - k.getBoundingClientRect().top;
      var mulai = Math.max(story ? 420 : 200, yJudul - (story ? 260 : 200));
      gelapGrad.style.background = "linear-gradient(180deg, rgba(18,12,8,.6) 0px, rgba(18,12,8,0) " + Math.min(mulai, story ? 420 : 260) + "px, rgba(18,12,8,0) " + mulai + "px, rgba(18,12,8,.86) " + Math.max(mulai + 40, yJudul) + "px, rgba(18,12,8,.95) 100%)";
    }
  }

  /* ================= Pola ORANYE: bidang oranye + orang dipotong (ref. 5) ================= */
  function polaOranye() {
    pasang(el("div", "penuh"), { background: "radial-gradient(120% 90% at 85% 8%, #ff9a3a 0%, #f26c00 26%, #e05a00 52%, " + (TERANG ? "#d25200" : "#b54600") + " 100%)" });
    // lapisan gelap di belakang teks putih supaya kontrasnya cukup
    pasang(el("div", "penuh"), { background: story ? "linear-gradient(180deg, rgba(150,45,0,.4) 0%, rgba(150,45,0,.3) 42%, rgba(150,45,0,0) 62%)"
      : "linear-gradient(90deg, rgba(150,45,0,.42) 0%, rgba(150,45,0,.3) 45%, rgba(150,45,0,0) 72%)" });
    pasang(el("div", "penuh"), { background: "conic-gradient(from 198deg at 96% -4%, rgba(255,255,255,0) 0deg, rgba(255,255,255,.17) 7deg, rgba(255,255,255,0) 15deg, rgba(255,255,255,0) 22deg, rgba(255,255,255,.12) 28deg, rgba(255,255,255,0) 36deg, rgba(255,255,255,0) 360deg)", mixBlendMode: "screen" });
    var lk = story ? { left: 170, top: 820, width: 740, height: 1300 } : { left: 560, top: 230, width: 470, height: H - 180 };
    pasang(el("div", ""), { left: lk.left - 60, top: lk.top - 60, width: lk.width + 120, height: lk.width + 120, borderRadius: "50%", background: "radial-gradient(circle, rgba(255,214,170,.35), rgba(255,200,140,0) 66%)" });
    pasang(el("div", ""), Object.assign({ border: "30px solid rgba(255,255,255,.16)", borderBottom: "none", borderRadius: lk.width / 2 + "px " + lk.width / 2 + "px 0 0" }, lk));
    butir();
    pasang(logoEl("putih"), story ? { left: M, top: ATAS, zIndex: 4 } : { right: M, top: 56, zIndex: 4 });
    var top = story ? ATAS + 190 : 150;
    var j = susun(barisJudul(), { lebar: story ? W - 2 * M : 560, tinggiMaks: story ? 560 : 470, warna: "putih", aksen: "arang", aksenLain: "arang", timbul: "#b84800" });
    gaya(j, { left: M, top: top, transform: "rotate(-4deg)", transformOrigin: "0 50%" });
    var s = subEl("#fff");
    if (s) {
      // alas gelap transparan: subjudul putih tetap terbaca di bagian oranye yang terang
      pasang(s, { left: M - 18, top: bawahDari(j) + 22, zIndex: 3, padding: "12px 18px", borderRadius: "16px", background: "rgba(110,32,0,.5)" });
      muatkan(s, story ? 46 : 36, 26, story ? 700 : 440, story ? 170 : 132, "Subjudul");
    }
    var yBawah = s ? bawahDari(s) : bawahDari(j);
    var p = perlakuan(D.warnaFoto, "asli");
    if (D.subjek) {
      subjek(story ? { left: 30, top: Math.max(1000, yBawah + 30), width: 1020, height: H - Math.max(1000, yBawah + 30) } : (potret ? { left: 300, top: 330, width: 820, height: H - 330 } : { left: 420, top: 200, width: 690, height: 880 }), story ? "50% 100%" : "100% 100%",
        filter(p, "contrast(1.05) drop-shadow(0 30px 40px rgba(90,30,0,.4))"));
    } else {
      MASALAH.push("Pola oranye butuh subjek (jalankan potong.py); sementara dipakai foto berbingkai");
      foto(wajib("foto"), { left: lk.left + 30, top: lk.top + 30, width: lk.width - 60, height: lk.height }, { filter: filter(p) }).style.borderRadius = (lk.width - 60) / 2 + "px " + (lk.width - 60) / 2 + "px 0 0";
    }
    pasang(kotakEl(), { left: M, bottom: story ? BAWAH + 20 : 56, zIndex: 4 });
    var st = situsEl();
    if (st) pasang(st, { right: M, bottom: story ? BAWAH + 30 : 66, zIndex: 4 });
  }

  /* ================= Pola EDITORIAL: krem, judul gradasi di balik orang (ref. 2) ================= */
  function polaEditorial() {
    pasang(el("div", "penuh"), { background: "linear-gradient(160deg, #fff8f0 0%, #ffeedd 58%, #ffdcb8 100%)" });
    var hantu = foto(wajib("foto"), { left: 0, top: 0, width: story ? W : 640, height: story ? 1100 : 720 }, { filter: filter(perlakuan("hangat", "hangat"), "opacity(.14)") });
    hantu.style.webkitMaskImage = "linear-gradient(to right, #000 25%, transparent 100%), linear-gradient(to bottom, #000 45%, transparent 100%)";
    hantu.style.webkitMaskComposite = "source-in";
    pasang(el("div", ""), story ? { left: -380, top: 1250, width: 1100, height: 1100, borderRadius: "50%", background: "radial-gradient(circle at 60% 30%, #ff9a3d, #ff7600 45%, #d95400)" }
      : { left: -340, top: 650, width: 840, height: 840, borderRadius: "50%", background: "radial-gradient(circle at 60% 30%, #ff9a3d, #ff7600 45%, #d95400)" });
    pasang(el("div", ""), story ? { right: -260, top: -160, width: 700, height: 700, borderRadius: "50%", border: "60px solid rgba(255,118,0,.10)" }
      : { right: -220, top: -220, width: 560, height: 560, borderRadius: "50%", border: "50px solid rgba(255,118,0,.10)" });
    butir();

    var top = story ? ATAS + 120 : 56;
    if (story) pasang(logoEl(""), { left: M, top: ATAS, zIndex: 4 });
    var j = susun(barisJudul(), { lebar: W - 2 * M, tinggiMaks: story ? 320 : 290, warna: "gradasi", aksen: "oranye", z: 2, terangLatar: true });
    gaya(j, { left: M, top: top });
    var bj = bawahDari(j);
    var y = bj - (story ? 20 : 28);
    if (D.aksen) {
      var a = teks(el("div", "", esc(D.aksen)), "Aksen");
      pasang(a, { left: M + 40, top: y, zIndex: 4, fontFamily: '"Dancing Script"', fontWeight: "700", color: "var(--oranye-teks)", whiteSpace: "nowrap", transform: "rotate(-6deg)", transformOrigin: "0 50%", textShadow: "0 2px 0 #fff4e8" });
      muatkan(a, story ? 120 : 92, 48, story ? 800 : 440, story ? 160 : 120, "Aksen");
      y = bawahDari(a) + (story ? 10 : 6);
    } else {
      y = bj + 26;
    }
    var garis = null;
    var s = subEl("var(--arang-gelap)");
    if (s) {
      gaya(s, { fontFamily: '"Montserrat"', fontWeight: "800", lineHeight: "1.12", zIndex: "4" });
      pasang(s, { left: M, top: y, zIndex: 4 });
      muatkan(s, story ? 52 : 42, 28, story ? 900 : 430, story ? 130 : 150, "Subjudul");
      garis = pasang(el("div", ""), { left: M, top: bawahDari(s) + 18, width: 72, height: 8, borderRadius: "4px", background: "var(--oranye)", zIndex: 4 });
    }
    var p = perlakuan(D.warnaFoto, "hitamputih");
    var kecil = (D.fotoKecil || []).slice(0, 3);
    var kotak = { left: 500, top: 150, width: 580, height: 610 };
    if (story) {
      var atasKotak = top + Math.round((bj - top) * 0.45);
      var batas = H - BAWAH - 20 - 110 - 40 - (s ? s.offsetHeight + 30 : 0) - (kecil.length ? 100 : 24);
      kotak = { left: 160, top: atasKotak, width: 920, height: Math.max(300, batas - atasKotak) };
      // di story, subjudul turun ke bawah potongan orang
      if (s) {
        var yS = kotak.top + kotak.height + (kecil.length ? 100 : 24);
        s.style.top = yS + "px";
        if (garis) garis.style.top = bawahDari(s) + 16 + "px";
      }
    }
    if (D.subjek) {
      subjek(kotak, story ? "100% 100%" : "50% 100%", filter(p, "drop-shadow(0 20px 30px rgba(90,40,0,.25))"), 14).style.zIndex = "3";
    } else {
      MASALAH.push("Pola editorial butuh subjek (jalankan potong.py); sementara dipakai foto bulat");
      var d = Math.min(kotak.width, kotak.height) - 40;
      var c = foto(D.foto, { left: kotak.left + (kotak.width - d) / 2, top: kotak.top + 20, width: d, height: d }, { filter: filter(p) });
      gaya(c, { borderRadius: "50%", border: "14px solid #fff4e8", zIndex: 3 });
    }
    var dk = 200;
    kecil.forEach(function (src, i) {
      var c = foto(src, story ? { left: M + i * 170, top: kotak.top + kotak.height - 120, width: dk, height: dk } : { left: M + i * 170, top: 702, width: dk, height: dk }, { fokus: "50% 40%", filter: filter(perlakuan("hangat", "hangat")) });
      gaya(c, { borderRadius: "50%", border: (story ? 14 : 12) + "px solid #fff4e8", boxShadow: "0 16px 30px rgba(120,50,0,.25)", zIndex: 5 });
    });
    pasang(pilEl("var(--arang-gelap)", "#fff"), { left: M, bottom: story ? BAWAH + 20 : 44, zIndex: 6 });
    if (!story) pasang(logoEl(""), { right: M, bottom: 54, zIndex: 6 });
    else if (D.situs) pasang(teks(el("div", "", esc(D.situs)), "Situs"), { right: M, bottom: BAWAH + 50, zIndex: 6, font: '700 32px "Source Sans 3"', color: "var(--arang-gelap)" });
  }

  /* ================= Pola MONOKROM: foto satu warna oranye, teks di sisi (ref. 4) ================= */
  function polaMonokrom() {
    // Ref. 4 (poster minuman satu warna): seluruh bidang satu warna oranye, orang tajam dan besar di kiri bawah
    // (keluar dari tepi kiri dan bawah) dengan latar kabur di belakangnya, judul tebal rata kanan dengan baris
    // putih dan arang berselang, garis kecil subjudul, ajakan tanpa tombol, ikon di kanan bawah; logo di kiri atas.
    // Oranye di belakang teks: terang #ec6400 (arang 5,0:1, putih 3,3:1), gelap #c84800 (putih 4,8:1, arang 3,4:1).
    var p = perlakuan(D.warnaFoto, TERANG ? "oranye-muda" : "oranye");
    var c = TERANG ? "236,100,0" : "200,72,0";
    var tinta = TERANG ? "var(--arang-gelap)" : "#fff"; // teks kecil: ikon, kaki
    var adaSubjek = !!(D.subjek && SUBJ);
    pasang(el("div", "penuh"), { background: "rgb(" + c + ")" });
    foto(wajib("foto"), { left: 0, top: 0, width: W, height: H }, { perbesar: true, filter: filter(p, D.subjek ? "blur(16px) brightness(1.04)" : "") });
    var sapuan = pasang(el("div", "penuh"), { background: "rgba(" + c + "," + (adaSubjek ? ".3" : ".2") + ")" });

    // kolom teks rata kanan
    var lebar = story ? 640 : 470;
    var kol = kolom(story ? { right: M, width: lebar, top: ATAS, zIndex: 3, alignItems: "flex-end" }
      : { right: M, width: lebar, top: 56, bottom: 44, zIndex: 3, alignItems: "flex-end" });
    if (!story) masuk(kol, el("div", ""), { flex: "1" });
    masuk(kol, susun(barisJudul(), { lebar: lebar, tinggiMaks: story ? 430 : potret ? 500 : 410, rata: "kanan", warna: "putih", aksen: "arang", aksenArang: "putih", aksenLain: "putih", latarOranye: "arang" }));
    if (D.subjudul) {
      var s = masuk(kol, teks(el("div", "sub garis", "— " + esc(String(D.subjudul).replace(/^[\s—–-]+/, ""))), "Subjudul"), { marginTop: story ? "26px" : "20px", color: "#fff", textAlign: "right" });
      muatkan(s, story ? 38 : 32, 30, lebar, story ? 140 : 84, "Subjudul");
    }
    masuk(kol, teks(el("div", "ajak", ctaTeks() + PANAH), "CTA"), { marginTop: story ? "18px" : "12px", color: "var(--arang-gelap)" });
    var f = fiturEl(tinta);
    if (f) {
      masuk(kol, f, { marginTop: story ? "48px" : "38px" });
      // ikon harus muat di kolom: rapatkan, lalu tumpuk ikon di atas label
      if (f.scrollWidth > lebar + 1) f.className += " rapat";
      if (f.scrollWidth > lebar + 1) f.className += " tumpuk";
      if (f.scrollWidth > lebar + 1) MASALAH.push("Label ikon terlalu panjang untuk kolom; pendekkan (maks. dua kata pendek)");
    }
    var kaki = D.tagar === false && !D.situs ? null : teks(el("div", "kaki", esc(D.tagar === false ? D.situs : "#jembatankebaikan")), "Kaki");
    if (kaki) masuk(kol, kaki, { marginTop: story ? "22px" : "16px", color: tinta });

    // ruang untuk orang: kiri kolom teks (feed) atau di bawah kolom teks (story)
    var bk = k.getBoundingClientRect(), rk = kol.getBoundingClientRect();
    var kiriKolom = rk.left - bk.left, bawahKolom = rk.bottom - bk.top;
    var batasKanan = story ? Math.round(W * 0.92) : Math.round(kiriKolom - 24);
    var atas = story ? bawahKolom + 30 : Math.round(H * (potret ? 0.2 : 0.12));
    if (adaSubjek) {
      // orang dibuat besar (feed ±85% tinggi bidang); boleh terpotong tepi kiri sampai separuh lebarnya
      var tinggi = Math.min(H * 1.06 - atas, story ? batasKanan / 0.7 / SUBJ.a : Math.min(H * 0.85, batasKanan / 0.5 / SUBJ.a));
      var lebarS = tinggi * SUBJ.a;
      var kiri = story ? Math.min(batasKanan - lebarS, Math.max(-0.3 * lebarS, (W - lebarS) * 0.3)) : Math.min(batasKanan - lebarS, -0.04 * lebarS);
      var kotakS = { left: Math.round(kiri), top: Math.round(H + tinggi * 0.06 - tinggi), width: Math.round(lebarS), height: Math.round(tinggi), zIndex: 2 };
      var kt = SUBJ.kotak;
      if (kt) {
        // latar kabur sejajar persis di belakang orang (efek ruang tajam), menutupi latar pengisi
        var sk = tinggi / kt.h;
        var bidang = { left: Math.round(kiri - kt.x * sk), top: Math.round(kotakS.top - kt.y * sk), width: Math.round(kt.W * sk), height: Math.round(kt.H * sk) };
        var sejajar = foto(wajib("foto"), bidang, { fokus: "50% 50%", filter: filter(p, "blur(10px) brightness(1.04)") });
        var tepi = "linear-gradient(to right, transparent, #000 10%, #000 90%, transparent), linear-gradient(to bottom, transparent, #000 10%, #000 90%, transparent)";
        gaya(sejajar, { webkitMaskImage: tepi, webkitMaskComposite: "source-in", maskImage: tepi, maskComposite: "intersect" });
        k.insertBefore(sejajar, sapuan);
      }
      // seperti referensi: orangnya berwarna asli yang dihangatkan, hanya latarnya yang satu warna
      subjek(kotakS, "50% 100%", filter(perlakuan(D.warnaSubjek, "hangat"), "sepia(.4) saturate(1.05) contrast(1.06) drop-shadow(0 26px 44px rgba(90,30,0,.35))"), 0);
    }
    // oranye rata di belakang teks; memudar ke arah orang
    if (story) {
      pasang(el("div", ""), { left: 0, top: 0, width: W, height: Math.round(bawahKolom + 140), zIndex: 1,
        background: "linear-gradient(90deg, rgba(" + c + ",.55) 0%, rgba(" + c + ",.93) " + Math.round(((kiriKolom - 60) / W) * 100) + "%, rgba(" + c + ",.95) 100%)",
        webkitMaskImage: "linear-gradient(to bottom, #000 calc(100% - 140px), transparent)" });
    } else {
      var t0 = Math.round(((batasKanan - 140) / W) * 100), t1 = Math.round(((kiriKolom - 4) / W) * 100);
      pasang(el("div", "penuh"), { zIndex: 1, background: "linear-gradient(90deg, rgba(" + c + ",0) " + t0 + "%, rgba(" + c + ",.93) " + t1 + "%, rgba(" + c + ",.95) 100%)" });
    }
    butir();
    pasang(logoEl("hitam"), { left: M, top: story ? ATAS : 56, zIndex: 4 });
  }

  /* ---------------- pemeriksaan akhir ---------------- */
  function periksa() {
    var b = k.getBoundingClientRect();
    var daftar = Array.prototype.map.call(k.querySelectorAll("[data-teks]"), function (n) {
      var r = n.getBoundingClientRect();
      return { nama: n.getAttribute("data-teks"), x1: r.left - b.left, y1: r.top - b.top, x2: r.right - b.left, y2: r.bottom - b.top };
    }).filter(function (r) { return r.x2 > r.x1 && r.y2 > r.y1; });
    daftar.forEach(function (r) {
      if (r.x1 < -2 || r.y1 < -2 || r.x2 > W + 2 || r.y2 > H + 2) MASALAH.push(r.nama + " keluar dari kanvas");
      if (story && (r.y1 < ATAS - 2 || r.y2 > H - BAWAH + 2)) MASALAH.push(r.nama + " masuk zona aman story (250 px atas / 340 px bawah)");
    });
    for (var i = 0; i < daftar.length; i++) {
      for (var j = i + 1; j < daftar.length; j++) {
        var a = daftar[i], c = daftar[j];
        var lebar = Math.min(a.x2, c.x2) - Math.max(a.x1, c.x1), tinggi = Math.min(a.y2, c.y2) - Math.max(a.y1, c.y1);
        if ((a.nama + c.nama).indexOf("Aksen") >= 0 && (a.nama + c.nama).indexOf("Judul") >= 0) continue;
        if (lebar > 6 && tinggi > 6) MASALAH.push(a.nama + " bertumpuk dengan " + c.nama + "; pendekkan teks atau kurangi baris");
      }
    }
  }

  function tungguGambar() {
    return Promise.all(Array.prototype.map.call(k.querySelectorAll("img"), function (img) {
      return img.decode().catch(function () { MASALAH.push("Gambar gagal dimuat: " + img.getAttribute("src")); });
    }));
  }

  var POLA = { poster: polaPoster, oranye: polaOranye, editorial: polaEditorial, monokrom: polaMonokrom };
  var MUAT = ["500 40px Montserrat", "700 40px Montserrat", "800 40px Montserrat", "900 40px Montserrat", '400 40px "Source Sans 3"', '600 40px "Source Sans 3"', '700 40px "Source Sans 3"',
    '700 40px "Dancing Script"', "400 40px Anton", '400 40px "DM Serif Display"', '400 40px "Kaushan Script"'];
  /* letak potongan di foto (subjek-kotak.js dari potong.py) dan ukuran potongan; keduanya boleh tidak ada */
  var SUBJ = null;
  function muatSubjek() {
    if (!D.subjek) return Promise.resolve();
    var skrip = new Promise(function (ok) {
      var s = document.createElement("script");
      s.src = String(D.subjek).replace(/\.png$/i, "") + "-kotak.js";
      s.onload = s.onerror = function () { ok(); };
      document.head.appendChild(s);
    });
    var img = new Image();
    img.src = namaPangkas();
    return Promise.all([skrip, img.decode().catch(function () {})]).then(function () {
      var kt = window.KOTAK_SUBJEK;
      if (kt && !(kt.w > 0 && kt.h > 0 && kt.W > 0 && kt.H > 0)) kt = null;
      var a = kt ? kt.w / kt.h : img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 0;
      if (a > 0) SUBJ = { a: a, kotak: kt || null };
    });
  }
  Promise.all(MUAT.map(function (f) {
    return document.fonts.load(f).then(function (r) { if (!r.length) MASALAH.push("Huruf tidak termuat: " + f + "; periksa folder font/"); });
  }).concat([muatSubjek()])).then(function () {
    var nama = String(D.pola || "poster").toLowerCase();
    if (!POLA[nama]) { MASALAH.push('Pola "' + nama + '" tidak ada. Pilihan: ' + Object.keys(POLA).join(", ")); nama = "poster"; }
    POLA[nama]();
    return tungguGambar();
  }).then(function () {
    periksa();
    window.SIAP = true;
  }).catch(function (e) {
    MASALAH.push("Galat kanvas: " + (e && e.message));
    window.SIAP = true;
  });
})();
