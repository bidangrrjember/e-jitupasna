
(function () {
  "use strict";
  const $ = function (id) { return document.getElementById(id); };
  const akar = document.documentElement;
  const mode = function () { return akar.getAttribute("data-saku") || ""; };
  const saku = function () { return !!mode(); };
  const rebah = function () { return mode() === "hp-rebah" || mode() === "tab-rebah"; };
  const tunggu = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  const esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  const fmt = function (n) { return Number(n || 0).toLocaleString("id-ID"); };
  const ik = function (n, gaya) { return '<svg class="sk-i"' + (gaya ? ' style="' + gaya + '"' : "") + '><use href="#sk-i-' + n + '"/><\/svg>'; };
  const BULAN_P = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

  const S = {
    tab: "peta", petaPenuh: false, sub: "", detail: null, lapor: false, langkah: 0,
    analisisTahun: false, analisisKec: "all", trenSkala: "bulan", trenGeser: 0, gudangSeg: "stok", desktop: null, lembarAtas: null,
    berandaUrut: "lama"   // "lama" = paling lama menunggu, "baru" = terbaru
  };

  /* ═══ data ═══════════════════════════════════════════════════════════ */
  function semua() { return (typeof allData !== "undefined" && Array.isArray(allData)) ? allData : []; }
  function tersaring() { try { return getFilteredData(true); } catch (e) { return semua(); } }
  function statusOf(it) {
    let d = false, t = false;
    try { d = checkIsDibantu(it); t = checkIsOnlyTerpal(it); } catch (e) {}
    if (d && !t && !it.linkMonitoring) return it.linkSerahTerima ? "monitor" : "salur";
    return "tuntas";
  }
  function admin() { return typeof isLoggedIn !== "undefined" && isLoggedIn === true; }
  function hariSejak(it) {
    const w = it.dateObj && !isNaN(it.dateObj) ? it.dateObj.getTime() : 0;
    return w ? Math.max(0, Math.floor((Date.now() - w) / 86400000)) : 0;
  }
  function ringkas(data) {
    const r = { salur: 0, monitor: 0, tuntas: 0, total: data.length, kec: 0 };
    const kec = new Set();
    data.forEach(function (it) { r[statusOf(it)]++; if (it.kec) kec.add(it.kec); });
    r.kec = kec.size;
    return r;
  }
  function antrean() {
    return semua().map(function (it) {
      const st = statusOf(it);
      if (st === "tuntas") return null;
      // monitoring dihitung sejak serah terima bila tanggalnya ada
      const tg = window.rkTunggakan ? window.rkTunggakan(it) : null;
      return { it: it, st: st, hari: tg && tg.st === st ? tg.hari : hariSejak(it), telat: !!(tg && tg.telat) };
    }).filter(Boolean).sort(function (a, b) {
      if (a.st !== b.st) return a.st === "salur" ? -1 : 1;
      return b.hari - a.hari;
    });
  }
  /* Sengaja memuat SEMUA status, termasuk yang sudah tuntas. Kalau yang
     tuntas dibuang seperti di antrean(), laporan yang masuk hari ini dan
     langsung ditangani tidak akan pernah muncul di beranda - persis
     keadaan yang dikeluhkan. */
  function terbaru() {
    return semua().filter(function (it) { return it.dateObj && !isNaN(it.dateObj); })
      .slice()
      .sort(function (a, b) { return b.dateObj - a.dateObj; })
      .map(function (it) {
        return { it: it, st: statusOf(it), hari: hariSejak(it), telat: false, baru: true };
      });
  }
  function statusAktif() { return (typeof currentStatusFilter !== "undefined") ? currentStatusFilter : "all"; }
  const CIP = { salur: ["merah", "Salurkan"], monitor: ["emas", "Monitor"], tuntas: ["laut", "Tuntas"] };

  /* ═══ peta mini (sama dengan pratinjau mock-up, penanda dari data asli) ═══ */
  const BATAS = { s: -8.62, n: -7.92, w: 113.2, e: 114.08 };
  function tinggi(x, y) {
    return Math.sin(x * 1.7 + .4) * Math.cos(y * 1.3 - .8) * .6 + Math.sin(x * 3.1 - 1.2) * Math.cos(y * 2.7 + .5) * .28 +
      Math.sin((x + y) * 4.6) * .12 + Math.sin(x * 6.2 - .3) * Math.cos(y * 5.4) * .05;
  }
  function baca(n) { return getComputedStyle(akar).getPropertyValue(n).trim(); }
  function gambarPetaMini(k, bernomor) {
    if (!k || !k.isConnected) return;
    const r = k.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    k.width = r.width * dpr; k.height = r.height * dpr;
    const c = k.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const w = r.width, h = r.height;
    const p = [baca("--sk-peta1"), baca("--sk-peta2"), baca("--sk-peta3"), baca("--sk-peta4")];
    c.fillStyle = p[0]; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) {
      const t = tinggi(x / 520 * 3.2 + 1.3, y / 520 * 3.2 + .9);
      let col = null; if (t > .52) col = p[3]; else if (t > .3) col = p[2]; else if (t > .06) col = p[1];
      if (col) { c.fillStyle = col; c.fillRect(x, y, 4, 4); }
    }
    c.lineCap = "round"; c.lineJoin = "round";
    c.strokeStyle = baca("--sk-sungai"); c.lineWidth = 2;
    [[[0, .66], [.2, .6], [.38, .68], [.55, .62], [.75, .7], [1, .64]], [[.24, 0], [.3, .25], [.26, .45], [.36, .66]]].forEach(function (g) {
      c.beginPath(); g.forEach(function (t, i) { i ? c.lineTo(t[0] * w, t[1] * h) : c.moveTo(t[0] * w, t[1] * h); }); c.stroke();
    });
    c.strokeStyle = baca("--sk-jalan"); c.lineWidth = 3;
    [[[0, .42], [.3, .48], [.5, .5], [.72, .44], [1, .5]], [[.5, 0], [.48, .5], [.56, 1]], [[.1, .9], [.4, .56], [.9, .2]]].forEach(function (g) {
      c.beginPath(); g.forEach(function (t, i) { i ? c.lineTo(t[0] * w, t[1] * h) : c.moveTo(t[0] * w, t[1] * h); }); c.stroke();
    });

    // penanda: laporan dikelompokkan per petak, warna menurut status terburuk
    const wadah = k.parentElement;
    wadah.querySelectorAll(".sk-pena").forEach(function (x) { x.remove(); });
    const kolom = bernomor ? 11 : 6, baris = Math.max(4, Math.round(kolom * h / w));
    const petak = {};
    // bingkai mengikuti sebaran laporan (persentil 4–96) supaya penanda tidak menumpuk di tengah
    const titik = tersaring().map(function (it) { return [parseFloat(it.lat), parseFloat(it.lng), it]; })
      .filter(function (p) { return isFinite(p[0]) && isFinite(p[1]) && p[0] >= BATAS.s && p[0] <= BATAS.n && p[1] >= BATAS.w && p[1] <= BATAS.e; });
    const bingkai = { s: BATAS.s, n: BATAS.n, w: BATAS.w, e: BATAS.e };
    if (titik.length > 3) {
      const persen = function (arr, q) { const a = arr.slice().sort(function (x, y) { return x - y; }); return a[Math.min(a.length - 1, Math.max(0, Math.round(q * (a.length - 1))))]; };
      const la = titik.map(function (p) { return p[0]; }), ln = titik.map(function (p) { return p[1]; });
      let s = persen(la, .04), n = persen(la, .96), wb = persen(ln, .04), eb = persen(ln, .96);
      const pl = Math.max(.02, (n - s) * .14), pw = Math.max(.02, (eb - wb) * .14);
      s -= pl; n += pl; wb -= pw; eb += pw;
      // samakan rasio bingkai dengan rasio kartu
      const rasio = w / h, lebarG = eb - wb, tinggiG = n - s;
      if (lebarG / tinggiG > rasio) { const t = lebarG / rasio, c = (s + n) / 2; s = c - t / 2; n = c + t / 2; }
      else { const l = tinggiG * rasio, c = (wb + eb) / 2; wb = c - l / 2; eb = c + l / 2; }
      bingkai.s = s; bingkai.n = n; bingkai.w = wb; bingkai.e = eb;
    }
    titik.forEach(function (p) {
      const lat = p[0], lng = p[1], it = p[2];
      const fx = .04 + .92 * (lng - bingkai.w) / (bingkai.e - bingkai.w), fy = .06 + .88 * (bingkai.n - lat) / (bingkai.n - bingkai.s);
      if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return;
      const cx = Math.min(kolom - 1, Math.floor(fx * kolom)), cy = Math.min(baris - 1, Math.floor(fy * baris));
      const kk = cx + ":" + cy;
      const g = petak[kk] || (petak[kk] = { n: 0, x: 0, y: 0, salur: 0, monitor: 0 });
      g.n++; g.x += fx; g.y += fy;
      const st = statusOf(it); if (st === "salur") g.salur++; else if (st === "monitor") g.monitor++;
    });
    Object.keys(petak).forEach(function (kk) {
      const g = petak[kk];
      const warna = g.salur ? "api" : (g.monitor ? "emas" : "laut");
      const ukuran = bernomor ? (g.n > 1 ? Math.min(38, 20 + Math.sqrt(g.n) * 3) : 12) : Math.min(17, 11 + Math.sqrt(g.n) * 1.2);
      const e = document.createElement("span");
      e.className = "sk-pena" + (g.salur ? " denyut" : "");
      e.style.cssText = "left:" + (g.x / g.n * 100).toFixed(2) + "%;top:" + (g.y / g.n * 100).toFixed(2) + "%;width:" + ukuran.toFixed(0) +
        "px;height:" + ukuran.toFixed(0) + "px;background:var(--sk-" + warna + ");font-size:" + (ukuran > 30 ? 13 : 11) + "px";
      e.textContent = (bernomor && g.n > 1) ? g.n : "";
      wadah.appendChild(e);
    });
  }

  /* ═══ halaman: Beranda ═══════════════════════════════════════════════ */
  function tanggalAlis() {
    return new Date().toLocaleDateString("id-ID", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "") + " · Jember";
  }
  function htmlAlur(r, tebal) {
    return '<div style="display:flex;gap:3px;height:' + (tebal || 8) + 'px;margin:16px 2px 10px">' +
      [["salur", "merah"], ["monitor", "emas"], ["tuntas", "laut"]].map(function (p) {
        const v = r[p[0]];
        return '<i style="flex:' + (v > 0 ? v + " 1 0" : "0 0 0") + ";min-width:" + (v > 0 ? "8px" : "0") + ';border-radius:99px;background:var(--sk-' + p[1] + ')"></i>';
      }).join("") + "</div>";
  }
  function htmlTigaAngka(r) {
    const aktif = statusAktif();
    return '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:left">' +
      [["salur", "terkaji", "merah", "menunggu<br>penyaluran"], ["monitor", "bantuan", "emas", "menunggu<br>monitoring"], ["tuntas", "tuntas", "laut", "penanganan<br>tuntas"]].map(function (p) {
        const on = aktif === p[1];
        return '<button type="button" data-status="' + p[1] + '" aria-pressed="' + on + '" style="border:0;background:' + (on ? "var(--sk-kartu2)" : "none") +
          ';border-radius:14px;padding:6px 6px 6px 4px;margin:-6px -2px -6px -4px;text-align:left;cursor:pointer;color:inherit">' +
          '<span class="sk-tebal" style="font-size:22px;color:var(--sk-' + p[2] + ')">' + fmt(r[p[0]]) + '</span>' +
          '<div style="font-size:10.5px;color:var(--sk-tipis);line-height:1.3;margin-top:4px">' + p[3] + "</div></button>";
      }).join("") + "</div>";
  }
  function htmlBarisKerja(a) {
    /* Merah = menunggu lewat 30 hari. Di daftar "Terbaru" angkanya umur
       laporan, bukan lama menunggu, jadi tidak boleh ikut merah - yang
       baru masuk justru ditandai warna aksen. */
    return '<button type="button" class="sk-baris" data-idx="' + a.it.idx + '"><span class="sk-jam"><b class="sk-tebal"' + (a.telat ? ' style="color:var(--sk-merah,#E5534B)" title="Menunggu lebih dari 30 hari"' : (a.baru || a.st === "salur") ? ' style="color:var(--sk-api)"' : "") + ">" + a.hari +
      '</b><s>hari</s></span><span class="sk-det"><b>' + esc(a.it.nama || "-") + "</b><s>" + esc([a.it.desakelurahan, a.it.kec].filter(Boolean).join(", ")) +
      '</s></span><span class="sk-cip ' + CIP[a.st][0] + '">' + CIP[a.st][1] + "</span></button>";
  }
  /* Dua tab di kartu yang sama, bukan kartu kedua: beranda HP itu layar
     sekilas, dan di atas kartu ini sudah ada kartu ringkasan yang besar.
     "Paling lama" tetap yang terbuka duluan - itu urutan kerjanya. */
  function kartuKerja(jumlahBaris, judulUkuran) {
    const modeBaru = S.berandaUrut === "baru";
    const q = modeBaru ? terbaru() : antrean();
    const baris = q.slice(0, jumlahBaris);
    const tab = function (nilai, teks) {
      const on = S.berandaUrut === nilai;
      return '<button type="button" class="sk-urut-tab' + (on ? " on" : "") + '" data-aksi="beranda-urut" data-nilai="' +
        nilai + '" aria-pressed="' + on + '">' + teks + "</button>";
    };
    const kosong = modeBaru ? "Belum ada laporan tercatat." : "Tidak ada laporan yang menunggu.";
    return '<div class="sk-kartu" style="padding:14px 16px 6px">' +
      '<div class="sk-urut" style="font-size:' + (judulUkuran || 14.5) + 'px" role="group" aria-label="Urutan daftar">' +
        tab("lama", "Menunggu") + tab("baru", "Terbaru") +
        '<span class="sk-mono sk-urut-jml">' + fmt(q.length) + "</span></div>" +
      '<div class="sk-daftar" style="margin-top:4px">' + (baris.length ? baris.map(htmlBarisKerja).join("") : '<div class="sk-kosong">' + kosong + "</div>") +
      (q.length > jumlahBaris ? '<button type="button" class="sk-baris" data-aksi="semua-antrean" style="justify-content:center;color:var(--sk-api);font-size:12.5px;font-weight:700">Lihat semua ' + fmt(q.length) + "</button>" : "") +
      "</div></div>";
  }

  function renderBeranda() {
    const hal = $("sk-hal-beranda"), isi = hal.querySelector(".sk-isi");
    const r = ringkas(tersaring());
    const persen = r.total ? Math.round(r.tuntas / r.total * 100) : 0;
    const titikLonceng = adaPemberitahuan();

    if (mode() === "hp-rebah") {
      isi.innerHTML = kartuKerja(12, 13.5);
    } else if (mode() === "tab-rebah") {
      isi.innerHTML =
        '<div class="sk-kartu" style="padding:14px">' +
          '<div style="display:flex;align-items:center"><span class="sk-alis">' + esc(tanggalAlis()) + '</span><span class="sk-cip laut sk-kanan">' + persen + '% tuntas</span></div>' +
          '<div style="display:flex;align-items:flex-end;gap:10px;margin-top:10px"><span class="sk-tebal" style="font-size:58px">' + fmt(r.total) + '</span><span style="font-size:12.5px;color:var(--sk-sedang);padding-bottom:4px">laporan tercatat<br>di ' + fmt(r.kec) + " kecamatan</span></div>" +
          htmlAlur(r) + htmlTigaAngka(r) +
        "</div>" + kartuKerja(8, 14);
    } else if (mode() === "tab") {
      const cu = dataCuaca();
      isi.style.maxWidth = "none";
      isi.innerHTML =
        '<div class="sk-bar-atas" style="gap:12px">' +
          '<div><span class="sk-alis">' + esc(tanggalAlis()) + '</span><h3 style="font-size:30px">Ruang Kendali</h3></div>' +
          '<div class="sk-cari sk-kanan" style="flex:0 1 300px"><label style="height:42px"><svg class="sk-i"><use href="#sk-i-cari"/><\/svg><input type="search" id="sk-cari-tab" placeholder="Cari desa, kecamatan…" autocomplete="off" aria-label="Cari laporan"></label><div class="sk-hasil" id="sk-hasil-tab"></div></div>' +
          '<button type="button" class="sk-bulat" data-aksi="pengaturan" style="width:42px;height:42px" aria-label="Pengaturan">' + ik("atur") + "</button>" +
          '<button type="button" class="sk-bulat" data-aksi="lonceng" style="width:42px;height:42px" aria-label="Pemberitahuan">' + ik("lonceng") + '<span class="sk-titik"' + (titikLonceng ? "" : " hidden") + "></span></button>" +
        "</div>" +
        '<div style="display:grid;grid-template-columns:1.25fr 1fr;gap:14px">' +
          '<div class="sk-kartu" style="padding:18px">' +
            '<span class="sk-tebal" style="font-size:72px">' + fmt(r.total) + "</span>" +
            '<div style="font-size:13px;color:var(--sk-sedang);margin-top:6px">laporan · <b style="color:var(--sk-laut)">' + persen + "% tuntas</b></div>" +
            htmlAlur(r, 9).replace("margin:16px 2px 10px", "margin:18px 0 12px") +
            '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="sk-cip merah" data-status="terkaji" style="border:0;cursor:pointer">' + fmt(r.salur) + ' salurkan</button><button type="button" class="sk-cip emas" data-status="bantuan" style="border:0;cursor:pointer">' + fmt(r.monitor) + ' monitor</button><button type="button" class="sk-cip laut" data-status="tuntas" style="border:0;cursor:pointer">' + fmt(r.tuntas) + " tuntas</button></div>" +
          "</div>" +
          '<button type="button" class="sk-kartu" data-aksi="ke-cuaca" style="padding:18px;display:flex;flex-direction:column;border:0;text-align:left;cursor:pointer;color:inherit">' +
            '<div style="display:flex;align-items:center;width:100%"><span class="sk-alis">Cuaca sekarang</span><svg class="sk-i sk-kanan" style="color:var(--sk-emas)"><use href="#sk-i-cuaca"/><\/svg></div>' +
            '<span class="sk-tebal" style="font-size:60px;margin-top:10px">' + (cu ? cu.suhu + "°" : "--°") + "</span>" +
            '<div style="font-size:13px;font-weight:700;margin-top:8px">' + esc(cu ? cu.desk : "Memuat…") + "</div>" +
            '<div style="margin-top:auto;padding-top:12px;display:flex;gap:6px;flex-wrap:wrap">' + (cu ? cu.risiko.slice(0, 2).map(function (x) { return '<span class="sk-cip ' + x.kelas + '">' + x.pendek + " " + x.label.toLowerCase() + "</span>"; }).join("") : "") + "</div>" +
          "</button>" +
        "</div>" +
        '<button type="button" class="sk-kartu sk-petamini" data-aksi="peta-penuh" style="height:300px;padding:0;border-radius:26px" aria-label="Buka peta penuh">' +
          '<canvas class="sk-peta"></canvas><span class="sk-pil" style="position:absolute;left:14px;top:14px;z-index:5">' + ik("peta", "width:15px;height:15px") + "Buka peta penuh</span></button>" +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">' + kartuKerja(4, 14) + kartuKecamatan() + "</div>";
    } else {
      isi.innerHTML =
        '<div class="sk-bar-atas">' +
          '<div><span class="sk-alis">' + esc(tanggalAlis()) + "</span><h3>Ruang Kendali</h3></div>" +
          '<button type="button" class="sk-bulat sk-kanan" data-aksi="pengaturan" aria-label="Pengaturan">' + ik("atur") + "</button>" +
          '<button type="button" class="sk-bulat" data-aksi="lonceng" aria-label="Pemberitahuan">' + ik("lonceng") + '<span class="sk-titik"' + (titikLonceng ? "" : " hidden") + "></span></button>" +
        "</div>" +
        '<div class="sk-kartu" style="padding:14px">' +
          '<div style="display:grid;grid-template-columns:1fr 150px;gap:12px;align-items:stretch">' +
            '<div style="display:flex;flex-direction:column;padding:4px 0 2px 4px">' +
              '<span class="sk-tebal" style="font-size:66px">' + fmt(r.total) + "</span>" +
              '<span style="font-size:12.5px;color:var(--sk-sedang);margin-top:6px">laporan tercatat</span>' +
              '<span style="margin-top:auto;font-size:12px;line-height:1.35"><b style="color:var(--sk-laut)">' + persen + '% tuntas</b><br><span style="color:var(--sk-tipis)">di ' + fmt(r.kec) + " kecamatan</span></span>" +
            "</div>" +
            '<button type="button" class="sk-petamini" data-aksi="peta-penuh" style="height:150px" aria-label="Buka peta penuh"><canvas class="sk-peta"></canvas></button>' +
          "</div>" +
          htmlAlur(r) + htmlTigaAngka(r) +
        "</div>" +
        kartuKerja(6);
    }
    const kanvas = isi.querySelector("canvas.sk-peta");
    if (kanvas) requestAnimationFrame(function () { gambarPetaMini(kanvas, mode() === "tab"); });
  }

  function kartuKecamatan() {
    const hit = {};
    tersaring().forEach(function (it) { if (it.kec) hit[it.kec] = (hit[it.kec] || 0) + 1; });
    const urut = Object.entries(hit).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 5);
    const maks = urut.length ? urut[0][1] : 1;
    return '<div class="sk-kartu" style="padding:14px 16px"><b style="font-size:14px">Kecamatan terbanyak</b><div class="sk-meter" style="margin-top:12px;gap:9px">' +
      urut.map(function (e) {
        return "<div><b>" + esc(e[0]) + '</b><span class="sk-mono">' + e[1] + '</span><span class="jalur"><i style="width:' + (e[1] / maks * 100).toFixed(1) + '%;background:var(--sk-api)"></i></span></div>';
      }).join("") + "</div></div>";
  }

  /* ═══ halaman: Analisis ══════════════════════════════════════════════ */
  const WARNA_J = ["--sk-j1", "--sk-j2", "--sk-j3", "--sk-j4", "--sk-j5"];
  function dataAnalisis() {
    let d = semua().filter(function (it) { return it.dateObj && !isNaN(it.dateObj); });
    if (S.analisisTahun) { const th = new Date().getFullYear(); d = d.filter(function (it) { return it.dateObj.getFullYear() === th; }); }
    if (S.analisisKec !== "all") d = d.filter(function (it) { return it.kec === S.analisisKec; });
    return d;
  }
  function rentangTeks(d) {
    if (!d.length) return "Belum ada data";
    let a = d[0].dateObj, b = d[0].dateObj;
    d.forEach(function (it) { if (it.dateObj < a) a = it.dateObj; if (it.dateObj > b) b = it.dateObj; });
    return BULAN_P[a.getMonth()] + " " + a.getFullYear() + " – " + BULAN_P[b.getMonth()] + " " + b.getFullYear();
  }
  function renderAnalisis() {
    const isi = $("sk-hal-analisis").querySelector(".sk-isi");
    const d = dataAnalisis();
    const per = {};
    d.forEach(function (it) {
      const j = String(it.bencana || "").trim() || "Lainnya";
      const g = per[j] || (per[j] = { n: 0, jiwa: 0 });
      g.n++;
      const jw = parseFloat(it.jumlahKeluarga); if (jw > 0) g.jiwa += jw;
    });
    const urut = Object.entries(per).sort(function (a, b) { return b[1].n - a[1].n; });
    const total = d.length;

    let cincin = "";
    const cx = 116, cy = 116;
    urut.slice(0, 5).forEach(function (e, i) {
      const r = 104 - i * 15, kel = 2 * Math.PI * r, porsi = total ? e[1].n / total : 0;
      cincin += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="var(--sk-kartu2)" stroke-width="10"/>';
      cincin += '<circle class="sk-busur" cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="var(' + WARNA_J[i] + ')" stroke-width="10" stroke-linecap="round" stroke-dasharray="' +
        Math.max(1, kel * porsi).toFixed(1) + " " + kel.toFixed(1) + '" transform="rotate(-90 ' + cx + " " + cy + ')" style="--kel:' + kel.toFixed(1) + '"/>';
      cincin += '<text x="' + (cx - 11) + '" y="' + (cy - r + 3.5) + '" text-anchor="end" fill="var(--sk-tipis)" style="font:500 9px \'DM Mono\',monospace">' + (i + 1) + "</text>";
    });
    cincin += '<text x="' + cx + '" y="' + (cy + 4) + '" text-anchor="middle" fill="var(--sk-tinta)" style="font:800 30px \'Bricolage Grotesque\',sans-serif;letter-spacing:-1px">' + fmt(total) + "</text>";
    cincin += '<text x="' + cx + '" y="' + (cy + 20) + '" text-anchor="middle" fill="var(--sk-tipis)" style="font:500 9.5px \'DM Mono\',monospace">LAPORAN</text>';

    isi.innerHTML =
      '<div class="sk-bar-atas"><h3>Analisis</h3><button type="button" class="sk-pil sk-kanan" data-aksi="pilih-kec">' + esc(S.analisisKec === "all" ? "Semua" : S.analisisKec) + " " + ik("bawah", "width:14px;height:14px") + "</button></div>" +
      '<div style="display:flex;align-items:center;gap:10px;padding:0 4px">' +
        '<div style="font-size:12px;line-height:1.35"><b>' + esc(rentangTeks(d)) + '</b><br><span style="color:var(--sk-tipis)">' + fmt(total) + " laporan · " + urut.length + " jenis</span></div>" +
        '<div class="sk-seg sk-kanan" style="width:150px"><button type="button" data-aksi="analisis-tahun" class="' + (S.analisisTahun ? "on" : "") + '">Tahun</button><button type="button" data-aksi="analisis-semua" class="' + (S.analisisTahun ? "" : "on") + '">Semua</button></div>' +
      "</div>" +
      '<div class="sk-kartu" style="padding:14px 16px 10px">' +
        (total ? '<div style="display:flex;justify-content:center"><svg width="232" height="232" viewBox="0 0 232 232" role="img" aria-label="Porsi laporan per jenis bencana">' + cincin + "<\/svg></div>" : '<div class="sk-kosong">Belum ada laporan pada pilihan ini.</div>') +
        '<table class="sk-tabel" style="margin-top:8px"><thead><tr><th>Jenis</th><th>Laporan</th><th>Jiwa</th><th>Porsi</th></tr></thead><tbody>' +
        urut.map(function (e, i) {
          return '<tr><td><span class="nm"><span class="sk-mono" style="color:var(--sk-tipis);font-weight:400;width:10px">' + (i + 1) + '</span><i style="background:var(' + (WARNA_J[i] || "--sk-tipis") + ')"></i>' + esc(e[0]) + "</span></td>" +
            '<td class="sk-mono">' + fmt(e[1].n) + '</td><td class="sk-mono">' + fmt(e[1].jiwa) + '</td><td class="pct">' + (total ? Math.round(e[1].n / total * 100) : 0) + "%</td></tr>";
        }).join("") + "</tbody></table>" +
      "</div>" +
      '<div class="sk-kartu" style="padding:4px 12px">' +
        '<button type="button" class="sk-tautan" data-aksi="ke-tren">' + ik("grafik") + '<span>Tren laporan<s>Per minggu, bulan, atau tahun</s></span>' + ik("kanan") + "</button>" +
        '<button type="button" class="sk-tautan" data-aksi="laporan-lengkap">' + ik("berkas") + '<span>Analisis lengkap<s>Kerusakan, bangunan, jiwa, kecamatan, bantuan</s></span>' + ik("kanan") + "</button>" +
      "</div>";
  }

  /* ═══ halaman: Tren ══════════════════════════════════════════════════ */
  function kelompokTren() {
    const d = semua().filter(function (it) { return it.dateObj && !isNaN(it.dateObj); });
    const skala = S.trenSkala;
    const kini = new Date();
    let ember = [];
    if (skala === "tahun") {
      const tahun = {};
      d.forEach(function (it) { const y = it.dateObj.getFullYear(); tahun[y] = (tahun[y] || 0) + 1; });
      const th = Object.keys(tahun).map(Number).sort();
      if (!th.length) th.push(kini.getFullYear());
      for (let y = th[0]; y <= kini.getFullYear(); y++) ember.push({ label: String(y), panjang: String(y), n: tahun[y] || 0, musim: 0 });
      d.forEach(function (it) { const m = it.dateObj.getMonth(); if (m === 11 || m <= 2) { const e = ember.find(function (x) { return x.label === String(it.dateObj.getFullYear()); }); if (e) e.musim++; } });
      return { ember: ember, satuan: "tahun" };
    }
    if (skala === "minggu") {
      const akhir = new Date(kini); akhir.setHours(0, 0, 0, 0);
      akhir.setDate(akhir.getDate() - ((akhir.getDay() + 6) % 7) - S.trenGeser * 12 * 7);
      for (let i = 11; i >= 0; i--) {
        const a = new Date(akhir); a.setDate(a.getDate() - i * 7);
        const b = new Date(a); b.setDate(b.getDate() + 7);
        const n = d.filter(function (it) { return it.dateObj >= a && it.dateObj < b; }).length;
        ember.push({ label: a.getDate() + "/" + (a.getMonth() + 1), panjang: "pekan " + a.getDate() + " " + BULAN_P[a.getMonth()] + " " + a.getFullYear(), n: n,
          musim: (a.getMonth() === 11 || a.getMonth() <= 2) ? n : 0, awal: a });
      }
      return { ember: ember, satuan: "minggu" };
    }
    const akhirB = new Date(kini.getFullYear(), kini.getMonth() - S.trenGeser * 12, 1);
    for (let i = 14; i >= 0; i--) {
      const a = new Date(akhirB.getFullYear(), akhirB.getMonth() - i, 1);
      const b = new Date(a.getFullYear(), a.getMonth() + 1, 1);
      const n = d.filter(function (it) { return it.dateObj >= a && it.dateObj < b; }).length;
      ember.push({ label: BULAN_P[a.getMonth()], panjang: BULAN[a.getMonth()] + " " + a.getFullYear(), n: n, musim: (a.getMonth() === 11 || a.getMonth() <= 2) ? n : 0, awal: a });
    }
    return { ember: ember, satuan: "bulan" };
  }
  function renderTren() {
    const isi = $("sk-hal-tren").querySelector(".sk-isi");
    const k = kelompokTren(), E = k.ember;
    const maksNyata = Math.max.apply(null, E.map(function (e) { return e.n; }).concat([0]));
    const iPuncak = E.findIndex(function (e) { return e.n === maksNyata && maksNyata > 0; });
    const maks = Math.max(3, Math.ceil(maksNyata / 3) * 3);
    const jumlah = E.reduce(function (s, e) { return s + e.n; }, 0);
    const rata = E.length ? jumlah / E.length : 0;
    const musim = E.reduce(function (s, e) { return s + e.musim; }, 0);
    let rentang = E.length ? (k.satuan === "minggu" ? E[0].panjang.replace("pekan ", "") + " – " + E[E.length - 1].panjang.replace("pekan ", "")
      : (k.satuan === "bulan" ? BULAN_P[E[0].awal.getMonth()] + " " + E[0].awal.getFullYear() + " – " + BULAN_P[E[E.length - 1].awal.getMonth()] + " " + E[E.length - 1].awal.getFullYear()
      : E[0].label + " – " + E[E.length - 1].label)) : "";

    const W = 296, kiri = 22, atas = 20, tinggiP = 130, dasar = atas + tinggiP;
    const langkah = (W - kiri) / Math.max(1, E.length), tebal = Math.max(4, langkah - 7);
    let g = "";
    [0, maks / 3, maks * 2 / 3, maks].forEach(function (v) {
      const y = dasar - v / maks * tinggiP;
      g += '<line x1="' + kiri + '" x2="' + W + '" y1="' + y + '" y2="' + y + '" stroke="var(--sk-garis)" stroke-width="1"' + (v ? ' stroke-dasharray="2 4"' : "") + "/>";
      g += '<text x="' + (kiri - 6) + '" y="' + (y + 3) + '" text-anchor="end" fill="var(--sk-tipis)" style="font:400 9px \'DM Mono\',monospace">' + Math.round(v) + "</text>";
    });
    const yRata = dasar - rata / maks * tinggiP;
    g += '<line x1="' + kiri + '" x2="' + W + '" y1="' + yRata + '" y2="' + yRata + '" stroke="var(--sk-api)" stroke-width="1.2" stroke-dasharray="4 3" opacity=".6"/>';
    E.forEach(function (e, i) {
      const t = e.n / maks * tinggiP, x = kiri + i * langkah + (langkah - tebal) / 2, puncak = i === iPuncak;
      const fill = puncak ? "var(--sk-api)" : (e.musim && k.satuan !== "tahun" ? "var(--sk-j1)" : "var(--sk-kartu2)");
      g += '<rect x="' + x.toFixed(1) + '" y="' + (dasar - Math.max(t, 3)).toFixed(1) + '" width="' + tebal.toFixed(1) + '" height="' + Math.max(t, 3).toFixed(1) +
        '" rx="' + Math.min(6, tebal / 2).toFixed(1) + '" fill="' + fill + '"' + (e.musim && !puncak && k.satuan !== "tahun" ? ' opacity=".45"' : "") + "><title>" + esc(e.panjang) + ": " + e.n + " laporan</title></rect>";
      if (puncak) g += '<text x="' + (x + tebal / 2) + '" y="' + (dasar - t - 5) + '" text-anchor="middle" fill="var(--sk-tinta)" style="font:500 10px \'DM Mono\',monospace">' + e.n + "</text>";
      const tiap = E.length > 12 ? 2 : (E.length > 8 ? 3 : 1);
      if (i % tiap === 0) g += '<text x="' + (x + tebal / 2) + '" y="' + (dasar + 16) + '" text-anchor="middle" fill="var(--sk-tipis)" style="font:400 8.5px \'DM Mono\',monospace">' + esc(e.label) + "</text>";
    });

    const satuanTeks = { bulan: "bulan", minggu: "minggu", tahun: "tahun" }[k.satuan];
    isi.innerHTML =
      '<div class="sk-bar-atas"><button type="button" class="sk-bulat tipis" data-aksi="ke-analisis" aria-label="Kembali">' + ik("kiri") + '</button><b style="font-size:16px">Tren laporan</b></div>' +
      '<div class="sk-seg">' + [["minggu", "Minggu"], ["bulan", "Bulan"], ["tahun", "Tahun"]].map(function (p) {
        return '<button type="button" data-aksi="tren-skala" data-nilai="' + p[0] + '" class="' + (S.trenSkala === p[0] ? "on" : "") + '">' + p[1] + "</button>";
      }).join("") + "</div>" +
      '<div style="display:flex;align-items:center;justify-content:space-between;padding:0 4px;font-size:12.5px;font-weight:700">' +
        '<button type="button" data-aksi="tren-geser" data-nilai="1" style="border:0;background:none;color:var(--sk-tipis);cursor:pointer;padding:4px;visibility:' + (k.satuan === "tahun" ? "hidden" : "visible") + '" aria-label="Sebelumnya">' + ik("kiri") + "</button>" +
        esc(rentang) +
        '<button type="button" data-aksi="tren-geser" data-nilai="-1" style="border:0;background:none;color:var(--sk-tipis);cursor:pointer;padding:4px;visibility:' + (k.satuan === "tahun" || S.trenGeser === 0 ? "hidden" : "visible") + '" aria-label="Berikutnya">' + ik("kanan") + "</button>" +
      "</div>" +
      '<div class="sk-kartu" style="padding:14px 14px 10px">' +
        '<span class="sk-alis">Laporan / ' + satuanTeks + "</span>" +
        '<div style="display:flex;align-items:baseline;gap:8px;margin:8px 0 4px"><span class="sk-tebal" style="font-size:44px">' + fmt(maksNyata) + '</span><span style="font-size:12px;color:var(--sk-sedang)">' +
          (iPuncak >= 0 ? "puncak · " + esc(E[iPuncak].panjang) : "belum ada laporan") + "</span></div>" +
        '<svg width="100%" viewBox="0 0 296 176" role="img" aria-label="Laporan per ' + satuanTeks + '">' + g + "<\/svg>" +
        '<div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--sk-tipis);margin-top:4px;padding-top:8px;border-top:1px solid var(--sk-garis)"><span>Rata-rata</span><b class="sk-mono" style="color:var(--sk-tinta);font-weight:500">' +
          rata.toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " / " + satuanTeks + "</b></div>" +
      "</div>" +
      '<div class="sk-kartu" style="background:var(--sk-fab);color:var(--sk-fab-isi);padding:15px 16px">' +
        '<div style="display:flex;align-items:center;gap:8px"><span style="font-size:12px;opacity:.7">Musim hujan Des – Mar</span><span class="sk-cip polos sk-kanan" style="background:var(--sk-api);color:#fff">' + (jumlah ? Math.round(musim / jumlah * 100) : 0) + "%</span></div>" +
        '<div style="display:flex;align-items:baseline;gap:8px;margin-top:6px"><span class="sk-tebal" style="font-size:34px">' + fmt(musim) + '</span><span style="font-size:12px;opacity:.7">dari ' + fmt(jumlah) + " laporan di rentang ini</span></div>" +
      "</div>";
  }

  /* ═══ halaman: Cuaca ═════════════════════════════════════════════════ */
  function dataCuaca() {
    const data = window.weatherDataGlobal;
    if (!data || !data.current || !data.daily) return null;
    const cur = data.current, daily = data.daily, hourly = data.hourly;
    const hariIni = new Date().toLocaleDateString("en-CA");
    let ti = daily.time.findIndex(function (t) { return t === hariIni; });
    if (ti === -1) ti = Math.max(0, daily.time.length - 1);
    const code = cur.weather_code !== undefined ? cur.weather_code : cur.weathercode;
    let info = ["clear", "Cerah"];
    try { info = getWeatherInfo(code); } catch (e) {}
    const A = (window.rkAmbang && window.rkAmbang.risiko) || { hujanHariIni: { waspada: 20, siaga: 50 }, hujanPerJam: { waspada: 5, siaga: 10 }, hujan3Hari: { waspada: 50, siaga: 100 }, angin: { waspada: 25, siaga: 45 }, tanahJenuh: .35 };
    const harian = function (i) { return Number((daily.precipitation_sum && daily.precipitation_sum[i]) || 0); };
    const hujanHari = harian(ti), hujanJam = Number(cur.precipitation || 0), angin = Number(cur.wind_speed_10m || 0), tanah = Number(cur.soil_moisture_0_to_1cm || 0);
    let tiga = 0; for (let i = Math.max(0, ti - 2); i <= ti; i++) tiga += harian(i);
    const tk = function (v, a) { return v >= a.siaga ? 2 : (v >= a.waspada ? 1 : 0); };
    const jenuh = function (l) { return (tanah >= A.tanahJenuh && l < 2) ? l + 1 : l; };
    const LBL = [["laut", "Aman"], ["emas", "Waspada"], ["merah", "Siaga"]];
    const mm = function (n) { return (Math.round(n * 10) / 10).toLocaleString("id-ID") + " mm"; };
    const risiko = [
      { ikon: "banjir", nama: "Banjir", pendek: "Banjir", lvl: jenuh(Math.max(tk(hujanHari, A.hujanHariIni), tk(hujanJam, A.hujanPerJam))), ket: "Hujan hari ini " + mm(hujanHari) },
      { ikon: "longsor", nama: "Tanah longsor", pendek: "Longsor", lvl: jenuh(tk(tiga, A.hujan3Hari)), ket: "Akumulasi 3 hari " + mm(tiga) },
      { ikon: "angin", nama: "Cuaca ekstrem", pendek: "Angin", lvl: tk(angin, A.angin), ket: "Angin " + angin.toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " km/jam" }
    ].map(function (x) { x.kelas = LBL[x.lvl][0]; x.label = LBL[x.lvl][1]; return x; });

    const hari = [];
    for (let i = 0; i < 7 && ti + i < daily.time.length; i++) {
      const dObj = new Date(daily.time[ti + i]);
      hari.push({ nama: dObj.toLocaleDateString("id-ID", { weekday: "short" }).replace(/\./g, ""), maks: Math.round(daily.temperature_2m_max[ti + i]) });
    }
    const jam = [];
    if (hourly && hourly.time) {
      const kunci = hariIni + "T" + String(new Date().getHours()).padStart(2, "0");
      let ni = hourly.time.findIndex(function (t) { return String(t).indexOf(kunci) === 0; });
      if (ni < 0) ni = 0;
      for (let i = 0; i < 24 && ni + i < hourly.time.length; i++) {
        jam.push({ jam: new Date(hourly.time[ni + i]).getHours(), suhu: Number(hourly.temperature_2m[ni + i]), hujan: Number((hourly.precipitation_probability || [])[ni + i] || 0) });
      }
    }
    const malam = cur.is_day === 0;
    return {
      tipe: info[0], desk: info[1], suhu: Math.round(cur.temperature_2m !== undefined ? cur.temperature_2m : cur.temperature),
      maks: Math.round(daily.temperature_2m_max[ti]), min: Math.round(daily.temperature_2m_min[ti]), terasa: Math.round(cur.apparent_temperature),
      risiko: risiko, hari: hari, jam: jam, malam: malam
    };
  }
  function renderCuaca() {
    const isi = $("sk-hal-cuaca").querySelector(".sk-isi");
    const cu = dataCuaca();
    if (!cu) {
      isi.innerHTML = '<div class="sk-bar-atas"><h3>Cuaca</h3></div><div class="sk-kartu"><div class="sk-kosong">Data cuaca sedang dimuat…</div></div>';
      return;
    }
    let ikon = "";
    try { ikon = getAnimatedSvg(cu.tipe, { malam: cu.malam }); } catch (e) { ikon = ""; }
    // grafik 24 jam
    const W = 296, H = 72, n = Math.max(1, cu.jam.length), lebar = W / n;
    let g = "";
    cu.jam.forEach(function (p, i) {
      const t = p.hujan / 100 * H;
      g += '<rect x="' + (i * lebar + 2).toFixed(1) + '" y="' + (H - Math.max(t, 2)).toFixed(1) + '" width="' + Math.max(2, lebar - 4).toFixed(1) + '" height="' + Math.max(t, 2).toFixed(1) + '" rx="2.5" fill="var(--sk-laut)" opacity=".55"/>';
    });
    if (cu.jam.length) {
      const suhuSemua = cu.jam.map(function (p) { return p.suhu; });
      const lo = Math.min.apply(null, suhuSemua) - 1, hi = Math.max.apply(null, suhuSemua) + 1;
      const y = function (s) { return 20 + (hi - s) / Math.max(1, hi - lo) * (H - 32); };
      let d = "";
      cu.jam.forEach(function (p, i) { d += (i ? "L" : "M") + (i * lebar + lebar / 2).toFixed(1) + " " + y(p.suhu).toFixed(1); });
      g += '<path d="' + d + '" fill="none" stroke="var(--sk-api)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>';
      [0, Math.round(n * .42), Math.round(n * .8)].filter(function (v, i, a) { return v < n && a.indexOf(v) === i; }).forEach(function (i) {
        const x = i * lebar + lebar / 2, p = cu.jam[i];
        g += '<circle cx="' + x.toFixed(1) + '" cy="' + y(p.suhu).toFixed(1) + '" r="3.5" fill="var(--sk-api)" stroke="var(--sk-kartu)" stroke-width="2"/>';
        g += '<text x="' + Math.min(W - 12, Math.max(12, x)).toFixed(1) + '" y="' + (y(p.suhu) - 8).toFixed(1) + '" text-anchor="middle" fill="var(--sk-tinta)" style="font:500 9.5px \'DM Mono\',monospace">' + Math.round(p.suhu) + "°</text>";
        g += '<text x="' + Math.min(W - 14, Math.max(14, x)).toFixed(1) + '" y="' + (H + 16) + '" text-anchor="middle" fill="var(--sk-tipis)" style="font:400 8.5px \'DM Mono\',monospace">' + (i === 0 ? "Kini" : String(p.jam).padStart(2, "0") + ".00") + "</text>";
      });
    }
    isi.innerHTML =
      '<div class="sk-bar-atas"><h3>Cuaca</h3><span class="sk-pil sk-kanan">' + ik("lokasi", "width:14px;height:14px;color:var(--sk-api)") + "Jember</span></div>" +
      '<div class="sk-kartu" style="padding:16px">' +
        '<div style="display:flex;align-items:center;gap:10px">' +
          '<div style="flex:1"><span class="sk-tebal" style="font-size:78px;letter-spacing:-.06em">' + cu.suhu + "°</span>" +
            '<div style="font-size:13px;font-weight:700;margin-top:8px">' + esc(cu.desk) + "</div>" +
            '<div class="sk-mono" style="font-size:11.5px;color:var(--sk-tipis);margin-top:2px">' + cu.maks + "° / " + cu.min + "° · terasa " + cu.terasa + "°</div></div>" +
          '<div style="width:92px;height:92px;flex:0 0 auto">' + ikon + "</div>" +
        "</div>" +
        '<div class="sk-hari7" style="margin-top:16px">' + cu.hari.map(function (h, i) { return '<div class="' + (i === 0 ? "on" : "") + '">' + esc(h.nama) + "<b>" + h.maks + "</b></div>"; }).join("") + "</div>" +
      "</div>" +
      '<div class="sk-kartu" style="padding:12px 16px 4px"><div class="sk-daftar">' + cu.risiko.map(function (x) {
        return '<div class="sk-baris" style="cursor:default">' + ik(x.ikon, "color:var(--sk-" + x.kelas + ")") + '<span class="sk-det"><b>' + x.nama + "</b><s>" + esc(x.ket) + '</s></span><span class="sk-cip ' + x.kelas + '">' + x.label + "</span></div>";
      }).join("") + "</div></div>" +
      '<div class="sk-kartu" style="padding:12px 14px 10px">' +
        '<div style="display:flex;align-items:baseline"><b style="font-size:13px">24 jam ke depan</b><span class="sk-kanan" style="font-size:11px;color:var(--sk-tipis)"><b style="color:var(--sk-api)">—</b> suhu · <b style="color:var(--sk-laut)">▮</b> hujan</span></div>' +
        '<svg width="100%" viewBox="0 0 296 92" role="img" aria-label="Suhu dan peluang hujan 24 jam">' + g + "<\/svg>" +
      "</div>" +
      '<div class="sk-kartu" style="padding:4px 12px"><button type="button" class="sk-tautan" data-aksi="cuaca-lengkap">' + ik("cuaca") + "<span>Radar & detail lengkap<s>Radar hujan, kualitas udara, atmosfer</s></span>" + ik("kanan") + "</button></div>";
  }

  /* ═══ halaman: Gudang ════════════════════════════════════════════════ */
  function isAktifBarang(v) { return v === true || v === "TRUE" || v === "true"; }
  function kunciMaterial(nama) {
    try { const s = (typeof legacySlot === "function") ? legacySlot(nama) : null; if (s) return s.nama; } catch (e) {}
    return String(nama == null ? "" : nama).trim();
  }
  function papanStok() {
    let inv = [];
    try { inv = (window.STM && STM.getInventory) ? STM.getInventory() : []; } catch (e) {}
    const jumlah = {}, sampel = {};
    semua().forEach(function (lap) {
      if (!lap || !lap.bantuan || typeof lap.bantuan !== "object") return;
      for (const nm in lap.bantuan) {
        const v = parseFloat(lap.bantuan[nm]); if (!(v > 0)) continue;
        const k = kunciMaterial(nm); jumlah[k] = (jumlah[k] || 0) + v; sampel[k] = (sampel[k] || 0) + 1;
      }
    });
    const amb = (window.STM && STM.ambangStok) ? STM.ambangStok() : { kritis: 10, waspada: 25, penuh: 30 };
    const baris = inv.filter(function (it) { return isAktifBarang(it.Aktif); }).map(function (it) {
      const k = kunciMaterial(it.Nama_Barang), stok = parseFloat(it.Stok_Akhir) || 0;
      const rata = jumlah[k] ? jumlah[k] / sampel[k] : 0;
      const kap = rata > 0 ? Math.floor(stok / rata) : null;
      return { nama: it.Nama_Barang, satuan: it.Satuan || "", stok: stok, sampel: sampel[k] || 0, kap: kap,
        st: kap === null ? "n" : (kap <= amb.kritis ? "k" : (kap <= amb.waspada ? "w" : "a")) };
    }).sort(function (a, b) {
      if (a.kap === null && b.kap === null) return 0; if (a.kap === null) return 1; if (b.kap === null) return -1; return a.kap - b.kap;
    });
    return { baris: baris, amb: amb, siap: inv.length > 0 };
  }
  const WARNA_ST = { k: "api", w: "emas", a: "laut", n: "tipis" };
  function renderGudang() {
    const isi = $("sk-hal-gudang").querySelector(".sk-isi");
    if (!admin()) {
      isi.innerHTML = '<div class="sk-bar-atas"><h3>Gudang</h3></div><div class="sk-kartu"><div class="sk-kosong">Gudang logistik hanya bisa dibuka admin.</div>' +
        '<button type="button" class="sk-tombol-gelap" data-aksi="masuk" style="width:100%;margin-top:6px">' + ik("masuk") + "Masuk sebagai admin</button></div>";
      return;
    }
    const P = papanStok();
    const andal = P.baris.filter(function (b) { return b.kap !== null && b.sampel > 2; });
    let judul = "Membaca stok gudang…";
    if (P.siap) judul = !P.baris.length ? "Belum ada item aktif." : (andal.length ? (andal[0].kap < 1 ? "Stok tidak cukup untuk satu rumah." : "Cukup untuk " + fmt(andal[0].kap) + " rumah lagi.") : "Kapasitas belum bisa dihitung.");
    const restok = P.baris.filter(function (b) { return b.st === "k"; }).length;
    /* Dulu dibaca dari elemen KPI laman Ringkasan. Elemen itu sudah tidak
       ada, dan membaca angka dari layar lain memang rapuh - sekarang
       diminta langsung ke modulnya. */
    let penerima = "–";
    try { if (window.STM && STM.jumlahPenerima) penerima = fmt(STM.jumlahPenerima()); } catch (e) {}
    let badan = "";
    if (S.gudangSeg === "stok") {
      badan = '<div class="sk-meter">' + (P.baris.length ? P.baris.map(function (b) {
        const lebar = b.kap === null ? 0 : Math.min(100, Math.max(3, b.kap / P.amb.penuh * 100));
        const warna = "var(--sk-" + WARNA_ST[b.st] + ")";
        return "<div><b>" + esc(b.nama) + '</b><span><span class="sk-tebal sisa" style="color:' + warna + '">' + (b.kap === null ? "–" : fmt(b.kap)) + "</span> <em>" + (b.kap === null ? "belum terpakai" : "rumah") + '</em></span><span class="jalur"><i style="width:' + lebar.toFixed(1) + "%;background:" + warna + '"></i></span></div>';
      }).join("") : '<div class="sk-kosong">' + (P.siap ? "Belum ada item logistik aktif." : "Memuat inventori…") + "</div>") + "</div>" +
      '<button type="button" class="sk-tombol-gelap" data-aksi="catat-pemasukan" style="margin-top:4px">' + ik("kotak") + "Catat pemasukan</button>";
    } else {
      badan = '<div class="sk-daftar" id="sk-gudang-daftar"><div class="sk-kosong">Memuat…</div></div>' +
        '<button type="button" class="sk-tombol-gelap" data-aksi="gudang-lengkap" style="margin-top:4px">' + ik("kotak") + "Buka " + { masuk: "pemasukan", keluar: "pengeluaran", log: "log aktivitas" }[S.gudangSeg] + " lengkap</button>";
    }
    isi.innerHTML =
      '<div style="display:flex;align-items:flex-start;gap:10px;padding:2px 4px"><div style="flex:1"><span class="sk-alis api">Gudang logistik</span>' +
        '<h3 class="sk-tebal" style="margin:6px 0 0;font-size:28px;line-height:1.02;text-wrap:balance">' + esc(judul) + "</h3></div></div>" +
      '<div class="sk-seg">' + [["stok", "Stok"], ["masuk", "Masuk"], ["keluar", "Keluar"], ["log", "Log"]].map(function (p) {
        return '<button type="button" data-aksi="gudang-seg" data-nilai="' + p[0] + '" class="' + (S.gudangSeg === p[0] ? "on" : "") + '">' + p[1] + "</button>";
      }).join("") + "</div>" +
      '<div class="sk-kartu" style="display:flex;flex-direction:column;gap:14px">' +
        '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">' +
          '<div style="background:var(--sk-kartu2);border-radius:18px;padding:12px"><span class="sk-tebal" style="font-size:28px;color:var(--sk-api)">' + fmt(restok) + '</span><div style="font-size:11px;color:var(--sk-tipis);margin-top:6px">perlu restok</div></div>' +
          '<div style="background:var(--sk-kartu2);border-radius:18px;padding:12px"><span class="sk-tebal" style="font-size:28px">' + fmt(P.baris.length) + '</span><div style="font-size:11px;color:var(--sk-tipis);margin-top:6px">material aktif</div></div>' +
          '<div style="background:var(--sk-kartu2);border-radius:18px;padding:12px"><span class="sk-tebal" style="font-size:28px">' + esc(penerima) + '</span><div style="font-size:11px;color:var(--sk-tipis);margin-top:6px">penerima</div></div>' +
        "</div>" + badan +
      "</div>";
    if (S.gudangSeg !== "stok") muatDaftarGudang(S.gudangSeg);
  }
  function muatDaftarGudang(seg) {
    const kelas = { masuk: "m", keluar: "b", log: "s" }[seg];
    if (!kelas || !window.STM || !STM.ambilMutasi) return;
    STM.ambilMutasi(kelas).then(function (rekam) {
      const wadah = $("sk-gudang-daftar");
      if (!wadah || S.gudangSeg !== seg) return;
      if (!rekam.length) {
        wadah.innerHTML = '<div class="sk-kosong">' +
          { masuk: "Belum ada pemasukan tercatat.", keluar: "Belum ada penyaluran tercatat.",
            log: "Belum ada aktivitas." }[seg] + "</div>";
        return;
      }
      wadah.innerHTML = rekam.slice(0, 12).map(function (r) {
        const t = new Date(r.tgl);
        const hari = isNaN(t.getTime()) ? "–" : String(t.getDate());
        const bln = isNaN(t.getTime()) ? "" : t.toLocaleDateString("id-ID", { month: "short", year: "2-digit" });
        const sub = seg === "log" ? r.ket
          : (r.jumlah ? (seg === "masuk" ? "+" : "\u2212") + r.jumlah.toLocaleString("id-ID") + " " +
              r.satuan + " " + r.barang + (r.lain ? " +" + r.lain : "") : r.ket);
        const cip = seg === "keluar" ? r.cap : "";
        return '<div class="sk-baris" style="cursor:default">' +
          '<span class="sk-jam"><b class="sk-tebal" style="font-size:19px">' + esc(hari) + "</b><s>" +
            esc(bln) + "</s></span>" +
          '<span class="sk-det"><b>' + esc(r.judul || "-") + "</b><s>" + esc(sub || "") + "</s></span>" +
          (cip ? '<span class="sk-cip ' + (r.auto ? "laut" : "emas") + '">' + esc(cip) + "</span>" : "") +
          "</div>";
      }).join("");
    }).catch(function () {
      const wadah = $("sk-gudang-daftar");
      if (wadah && S.gudangSeg === seg) wadah.innerHTML = '<div class="sk-kosong">Gagal memuat.</div>';
    });
  }

  /* ═══ lembar: detail laporan ═════════════════════════════════════════ */
  function cariItem(idx) { return semua().find(function (d) { return String(d.idx) === String(idx); }); }
  function bukaDetail(it) {
    if (!it) return;
    S.detail = it;
    const st = statusOf(it);
    let dibantu = false; try { dibantu = checkIsDibantu(it) && !checkIsOnlyTerpal(it); } catch (e) {}
    const tahap = [true, st !== "salur", st === "tuntas"];
    const selesai = tahap.filter(Boolean).length;
    const c = 59, r = 48, kel = 2 * Math.PI * r, ruas = kel / 3, sela = 9;
    const warna = ["var(--sk-merah)", "var(--sk-emas)", "var(--sk-laut)"];
    let ring = "";
    for (let i = 0; i < 3; i++) {
      ring += '<circle cx="' + c + '" cy="' + c + '" r="' + r + '" fill="none" stroke="' + (tahap[i] ? warna[i] : "var(--sk-kartu2)") + '" stroke-width="11" stroke-linecap="round" stroke-dasharray="' +
        (ruas - sela).toFixed(1) + " " + (kel - ruas + sela).toFixed(1) + '" stroke-dashoffset="' + (-(ruas * i) - sela / 2).toFixed(1) + '" transform="rotate(-90 ' + c + " " + c + ')"/>';
    }
    ring += '<text x="' + c + '" y="' + (c + 6) + '" text-anchor="middle" fill="var(--sk-tinta)" style="font:800 24px \'Bricolage Grotesque\',sans-serif">' + selesai + '/3</text>';
    ring += '<text x="' + c + '" y="' + (c + 20) + '" text-anchor="middle" fill="var(--sk-tipis)" style="font:400 8.5px \'DM Mono\',monospace">TAHAP</text>';
    const tgl = it.dateObj && !isNaN(it.dateObj) ? it.dateObj.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) : (it.tanggalWaktu || "-");
    const ket = "Terkaji " + tgl + " · " + (dibantu ? (tahap[1] ? "tersalurkan" : "belum disalurkan") + " · " + (tahap[2] ? "sudah dimonitor" : "belum dimonitor") : "tanpa bantuan material");
    const ker = String(it.kerusakan || "").toLowerCase();
    const warnaKer = ker.indexOf("berat") !== -1 ? "var(--sk-r3)" : (ker.indexOf("sedang") !== -1 ? "var(--sk-r2)" : (ker.indexOf("ringan") !== -1 ? "var(--sk-r1)" : "var(--sk-kartu2)"));
    const bagian = String(it.bagianRusak || "").split(",").map(function (s) { return s.trim(); }).filter(function (s) { return s && s !== "-"; });
    const bantuan = [];
    if (it.bantuan) for (const k in it.bantuan) if (parseFloat(it.bantuan[k]) > 0) bantuan.push([k, parseFloat(it.bantuan[k])]);
    bantuan.sort(function (a, b) { return b[1] - a[1]; });
    let rupiah = "Rp 0"; try { rupiah = formatRupiah(it.nilaiKerusakan); } catch (e) {}
    const punyaLaporan = it.linkLaporan && String(it.linkLaporan).trim() && it.linkLaporan !== "-";

    const l = $("sk-detail");
    l.innerHTML =
      '<button type="button" class="sk-pegangan" aria-label="Tutup"></button>' +
      '<div style="display:flex;align-items:flex-start;gap:10px"><div style="flex:1;min-width:0">' +
        '<span class="sk-alis api">' + esc([it.bencana, it.kec ? "Kec. " + it.kec : ""].filter(Boolean).join(" · ")) + "</span>" +
        '<h3 class="sk-tebal" style="margin:6px 0 0;font-size:27px;line-height:1.02;text-wrap:balance">Lebih dekat: ' + esc(String(it.nama || "laporan ini").replace(/\.+$/, "")) + "." + "</h3>" +
        (it.desakelurahan ? '<div style="font-size:12px;color:var(--sk-tipis);margin-top:6px">' + esc([it.jalandusun, it.desakelurahan].filter(function (x) { return x && x !== "-"; }).join(", ")) + "</div>" : "") +
      '</div><button type="button" class="sk-bulat tipis" data-aksi="tutup-lembar" style="width:34px;height:34px" aria-label="Tutup">' + ik("x", "width:16px;height:16px") + "</button></div>" +
      '<div style="display:flex;align-items:center;gap:14px"><svg width="118" height="118" viewBox="0 0 118 118" role="img" aria-label="' + selesai + ' dari 3 tahap penanganan">' + ring + "<\/svg>" +
        '<div style="flex:1;display:flex;flex-direction:column;gap:6px"><span class="sk-cip ' + CIP[st][0] + '" style="align-self:flex-start">' + (st === "tuntas" ? "Tuntas" : (st === "monitor" ? "Menunggu monitoring" : "Menunggu penyaluran")) + "</span>" +
        '<div style="font-size:12px;color:var(--sk-sedang);line-height:1.45">' + esc(ket) + "</div></div></div>" +
      "<div>" +
        '<div class="sk-baris-nilai"><span>Tingkat kerusakan</span><b><i style="display:inline-block;width:9px;height:9px;border-radius:3px;background:' + warnaKer + ';margin-right:6px"></i>' + esc(it.kerusakan || "-") + (bagian.length ? " · " + esc(bagian.join(", ")) : "") + "</b></div>" +
        '<div class="sk-baris-nilai"><span>Taksiran kerusakan</span><b class="sk-mono" style="font-weight:500">' + esc(rupiah) + "</b></div>" +
        '<div class="sk-baris-nilai"><span>Bantuan dikirim</span><b>' + (bantuan.length ? esc(bantuan.slice(0, 2).map(function (b) { return b[0] + " " + fmt(b[1]); }).join(" · ")) + (bantuan.length > 2 ? " +" + (bantuan.length - 2) : "") : "Belum ada") + "</b></div>" +
      "</div>" +
      '<div style="display:flex;gap:8px;margin-top:2px">' +
        '<a class="sk-bulat tipis" style="width:48px;height:48px;color:var(--sk-api)" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(it.lat + "," + it.lng) + '" aria-label="Rute ke lokasi">' + ik("rute") + "</a>" +
        '<button type="button" class="sk-tombol-gelap" data-aksi="cetak" style="flex:1">' + ik(punyaLaporan ? "berkas" : "cetak") + (punyaLaporan ? "Buka laporan" : "Cetak laporan") + "</button>" +
        '<button type="button" class="sk-bulat tipis" data-aksi="wa" style="width:48px;height:48px" aria-label="Susun teks laporan WhatsApp">' + ik("bagi") + "</button>" +
      "</div>" +
      '<button type="button" class="sk-teks-tombol" data-aksi="detail-lengkap">Detail lengkap, dokumen & foto</button>';
    bukaLembar("sk-detail");

    // peta: lokasi laporan diletakkan di atas lembar
    try {
      const peta = window.rkPeta, lat = parseFloat(it.lat), lng = parseFloat(it.lng);
      if (peta && isFinite(lat) && isFinite(lng)) {
        if (!rebah()) { S.petaPenuh = true; tampilkan(); }
        const z = Math.max(peta.getZoom(), 16);
        const titik = peta.project([lat, lng], z);
        const geser = rebah() ? [l.offsetWidth / 2, 0] : [0, Math.min(window.innerHeight * .28, l.offsetHeight / 2)];
        peta.flyTo(peta.unproject(titik.add(geser), z), z, { duration: .8 });
      }
    } catch (e) {}
  }

  /* ═══ lembar: pemberitahuan ══════════════════════════════════════════ */
  function adaPemberitahuan() {
    const lencana = $("offline-badge");
    if (lencana && !lencana.classList.contains("hidden")) return true;
    try { if (window.rkPusatNotif && rkPusatNotif.belum() > 0) return true; } catch (e) {}
    return semua().some(function (it) { return it.dateObj && Date.now() - it.dateObj.getTime() < 86400000; });
  }

  /* Warna lampu mengikuti golongan kabarnya: laporan baru memakai aksen,
     gangguan merah, sisanya tenang. Yang sudah dibaca lampunya diredupkan -
     satu tanda saja, tidak perlu tebal-tipis huruf ikut bicara. */
  const NOTIF_WARNA = { baru: "var(--sk-api)", galat: "var(--sk-merah)", sukses: "var(--sk-laut)", info: "var(--sk-tipis)" };
  function htmlRiwayatNotif() {
    let daftar = [];
    try { daftar = window.rkPusatNotif ? rkPusatNotif.riwayat() : []; } catch (e) {}
    if (!daftar.length) return '<div class="sk-kosong">Belum ada notifikasi. Kabar baru muncul di sini dan tersimpan 30 hari.</div>';
    return daftar.slice(0, 12).map(function (n) {
      let usia = "";
      try { usia = rkPusatNotif.usia(n.w); } catch (e) {}
      const isi =
        '<span style="flex:0 0 auto;width:8px;height:8px;border-radius:50%;background:' +
          (NOTIF_WARNA[n.j] || "var(--sk-tipis)") + (n.b ? ";opacity:.3" : "") + '"></span>' +
        '<span class="sk-det"><b>' + esc(n.t || "") + "</b>" +
          (n.s ? "<s" + (n.m ? ' class="sk-mono"' : "") + ">" + esc(n.s) + "</s>" : "") + "</span>" +
        '<span class="sk-mono" style="flex:0 0 auto;font-size:10.5px;color:var(--sk-tipis)">' + esc(usia) + "</span>";
      /* Kabar yang membawa penunjuk laporan jadi tombol sungguhan - papan
         tik ikut jalan tanpa penangan tambahan. Sisanya div biasa, bukan
         tombol mati yang menjanjikan sesuatu lalu diam saat ditekan. */
      return n.r
        ? '<button type="button" class="sk-baris" data-aksi="notif-lapor" data-nilai="' + esc(n.r) + '">' + isi + "</button>"
        : '<div class="sk-baris" style="cursor:default">' + isi + "</div>";
    }).join("");
  }
  async function bukaNotif() {
    const terbaru = semua().filter(function (it) { return it.dateObj && !isNaN(it.dateObj); })
      .sort(function (a, b) { return b.dateObj - a.dateObj; }).slice(0, 5);
    let antre = 0;
    try { antre = window.OFFLINE ? await OFFLINE.jumlahAntre() : 0; } catch (e) {}
    const l = $("sk-notif");
    l.innerHTML =
      '<button type="button" class="sk-pegangan" aria-label="Tutup"></button>' +
      '<div style="display:flex;align-items:flex-start;gap:10px"><div style="flex:1"><span class="sk-alis api">Pemberitahuan</span><h3 class="sk-tebal" style="margin:6px 0 0;font-size:27px;line-height:1.02">Kabar terbaru.</h3></div>' +
      '<button type="button" class="sk-bulat tipis" data-aksi="tutup-lembar" style="width:34px;height:34px" aria-label="Tutup">' + ik("x", "width:16px;height:16px") + "</button></div>" +
      '<span class="sk-alis">Laporan masuk</span>' +
      '<div class="sk-daftar" style="margin-top:-6px">' + (terbaru.length ? terbaru.map(function (it) {
        return htmlBarisKerja({ it: it, st: statusOf(it), hari: hariSejak(it) });
      }).join("") : '<div class="sk-kosong">Belum ada laporan.</div>') + "</div>" +
      '<span class="sk-alis">Riwayat notifikasi</span>' +
      '<div class="sk-daftar" style="margin-top:-6px">' + htmlRiwayatNotif() + "</div>" +
      '<div style="background:var(--sk-kartu2);border-radius:20px;padding:4px 14px">' +
        '<div class="sk-tautan" style="cursor:default">' + ik("awan") + "<span>Mode lapangan<s>" + (antre ? fmt(antre) + " laporan menunggu terkirim" : "Semua laporan sudah terkirim") + "</s></span>" +
          (antre ? '<button type="button" class="sk-cip api polos" data-aksi="kirim-antrean" style="border:0;cursor:pointer">Kirim</button>' : "") + "</div>" +
        '<button type="button" class="sk-tautan" data-aksi="pengaturan">' + ik("atur") + "<span>Pengaturan<s>Tema, peta, data, ambang peringatan</s></span>" + ik("kanan") + "</button>" +
        '<button type="button" class="sk-tautan" data-aksi="' + (admin() ? "keluar" : "masuk") + '">' + ik("masuk") + "<span>" + (admin() ? "Keluar dari admin" : "Masuk sebagai admin") + "<s>" + (admin() ? "Kembali ke mode tamu" : "Untuk mencatat, mengubah, dan membuka gudang") + "</s></span>" + ik("kanan") + "</button>" +
      "</div>";
    bukaLembar("sk-notif");
    /* Ditandai dibaca setelah tergambar: matanya masih menangkap mana yang
       baru (lampunya penuh), tapi titik di loncengnya langsung padam. */
    try { if (window.rkPusatNotif) rkPusatNotif.tandaiSemua(); } catch (e) {}
    try { segarkanNav(); } catch (e) {}
  }

  /* ═══ lembar: pilihan (kecamatan, jenis lain) ═══ */
  function bukaPilih(judul, opsi, pilih) {
    const l = $("sk-pilih");
    l.innerHTML =
      '<button type="button" class="sk-pegangan" aria-label="Tutup"></button>' +
      '<div style="display:flex;align-items:center;gap:10px"><h3 class="sk-tebal" style="margin:0;font-size:24px;flex:1">' + esc(judul) + "</h3>" +
      '<button type="button" class="sk-bulat tipis" data-aksi="tutup-lembar" style="width:34px;height:34px" aria-label="Tutup">' + ik("x", "width:16px;height:16px") + "</button></div>" +
      '<div class="sk-daftar">' + opsi.map(function (o, i) {
        return '<button type="button" class="sk-baris" data-pilih="' + i + '"><span class="sk-det"><b' + (o.on ? ' style="color:var(--sk-api)"' : "") + ">" + esc(o.label) + "</b>" + (o.sub ? "<s>" + esc(o.sub) + "</s>" : "") + "</span>" +
          (o.on ? ik("kanan", "color:var(--sk-api)") : "") + "</button>";
      }).join("") + "</div>";
    l.onclick = function (e) {
      const b = e.target.closest("[data-pilih]");
      if (!b) return;
      tutupLembar();
      pilih(opsi[+b.dataset.pilih]);
    };
    bukaLembar("sk-pilih");
  }

  /* ═══ pengelola lembar ═══ */
  function bukaLembar(id) {
    ["sk-detail", "sk-notif", "sk-pilih"].forEach(function (x) { if (x !== id) $(x).classList.remove("on"); });
    $(id).classList.add("on");
    $(id).scrollTop = 0;
    S.lembarAtas = id;
    $("sk-tirai").classList.add("on");
    segarkanNav();
  }
  function tutupLembar() {
    if (S.lembarAtas === "sk-pilih" && S.lapor) { $("sk-pilih").classList.remove("on"); S.lembarAtas = "sk-lapor"; return; }
    ["sk-detail", "sk-notif", "sk-pilih"].forEach(function (x) { $(x).classList.remove("on"); });
    S.lembarAtas = S.lapor ? "sk-lapor" : null;
    if (!S.lapor) $("sk-tirai").classList.remove("on");
    S.detail = null;
    segarkanNav();
  }

  /* ═══ Laporan Baru ═══════════════════════════════════════════════════ */
  const JENIS_UTAMA = [["Cuaca Ekstrem", "Cuaca ekstrem", "angin"], ["Banjir", "Banjir", "banjir"], ["Kebakaran", "Kebakaran", "api"], ["Tanah Longsor", "Tanah longsor", "longsor"], ["Gempa Bumi", "Gempa bumi", "gempa"]];
  const SEKTOR_PENDEK = { "Perumahan dan Permukiman": "Permukiman", "Infrastruktur Pembangunan": "Infrastruktur", "Ekonomi": "Ekonomi", "Sosial dan Kemanusiaan": "Sosial", "Lintas Sektor": "Lintas sektor" };
  let asalForm = null;
  function formEl() { return $("assessmentForm"); }
  function bagianForm() { const f = formEl(); return f ? Array.prototype.slice.call(f.querySelectorAll(".rkf-bagian")) : []; }
  function namaLangkah(i) {
    if (i === 0) return "Bencana";
    const b = bagianForm()[i];
    const no = b && b.querySelector(".rkr-no");
    return no ? (no.textContent.split("·")[1] || no.textContent).trim() : "Langkah " + (i + 1);
  }
  function tempatkanForm() {
    const f = formEl(); if (!f) return;
    if (!asalForm) asalForm = { induk: f.parentElement, sesudah: f.nextSibling };
    const wadah = $("sk-form-wadah");
    if (saku()) { if (f.parentElement !== wadah) wadah.appendChild(f); }
    else if (f.parentElement === wadah) {
      if (asalForm.sesudah && asalForm.sesudah.parentElement === asalForm.induk) asalForm.induk.insertBefore(f, asalForm.sesudah);
      else asalForm.induk.appendChild(f);
    }
  }
  function renderLangkahSatu() {
    const jb = $("jenisBencana"), sk = $("sektor"), ss = $("subSektor");
    const nilai = jb ? jb.value : "";
    const utama = JENIS_UTAMA.map(function (j) { return j[0]; });
    const lain = nilai && utama.indexOf(nilai) === -1;
    const sektorNilai = sk ? sk.value : "";
    const subOpsi = ss && !ss.disabled ? Array.prototype.filter.call(ss.options, function (o) { return o.value; }) : [];
    $("sk-langkah-satu").innerHTML =
      '<span class="sk-alis" style="margin-top:4px">Jenis bencana</span>' +
      '<div class="sk-ubin">' + JENIS_UTAMA.map(function (j) {
        return '<button type="button" data-jenis="' + esc(j[0]) + '" class="' + (nilai === j[0] ? "on" : "") + '" aria-pressed="' + (nilai === j[0]) + '"><i>' + ik(j[2]) + "</i>" + j[1] + "</button>";
      }).join("") +
        '<button type="button" data-jenis="__lain" class="' + (lain ? "on" : "") + '" aria-pressed="' + lain + '"><i>' + ik("tambah") + "</i>" + (lain ? esc(nilai) : "Lainnya") + "</button>" +
      "</div>" +
      '<span class="sk-alis" style="margin-top:2px">Sektor E-JITUPASNA</span>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap">' + (sk ? Array.prototype.filter.call(sk.options, function (o) { return o.value; }).map(function (o) {
        return '<button type="button" class="sk-cip-pilih' + (sektorNilai === o.value ? " on" : "") + '" data-sektor="' + esc(o.value) + '">' + esc(SEKTOR_PENDEK[o.value] || o.value) + "</button>";
      }).join("") : "") + "</div>" +
      (subOpsi.length ? '<span class="sk-alis" style="margin-top:2px">Sub sektor</span><div style="display:flex;gap:6px;flex-wrap:wrap">' + subOpsi.map(function (o) {
        return '<button type="button" class="sk-cip-pilih' + (ss.value === o.value ? " on" : "") + '" data-sub="' + esc(o.value) + '">' + esc(o.text) + "</button>";
      }).join("") + "</div>" : "") +
      '<div class="sk-alat" style="border-top:1px solid var(--sk-garis);padding-top:6px;margin-top:4px">' +
        '<button type="button" data-alat="lokasi">' + ik("lokasi") + "Deteksi lokasi</button>" +
        '<button type="button" data-alat="foto">' + ik("kamera") + "Foto lapangan</button>" +
        '<button type="button" data-alat="personil">' + ik("orang") + "Personil</button>" +
        '<button type="button" data-alat="disposisi">' + ik("berkas") + "Laporan Kejadian</button>" +
      "</div>";
  }
  function setSelect(el, v) {
    if (!el) return;
    el.value = v;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function tampilLangkah(i, tanpaAnimasi) {
    const bag = bagianForm();
    const total = bag.length || 8;
    i = Math.max(0, Math.min(total - 1, i));
    const kiri = i < S.langkah;
    S.langkah = i;
    const satu = $("sk-langkah-satu");
    satu.classList.remove("sk-aktif", "dari-kiri");
    bag.forEach(function (b) { b.classList.remove("sk-aktif", "dari-kiri"); });
    if (!tanpaAnimasi) void satu.offsetWidth;
    if (i === 0) { renderLangkahSatu(); satu.classList.add("sk-aktif"); if (kiri) satu.classList.add("dari-kiri"); }
    else if (bag[i]) { bag[i].classList.add("sk-aktif"); if (kiri) bag[i].classList.add("dari-kiri"); }
    $("sk-lapor-no").textContent = (i + 1) + " / " + total + " · " + namaLangkah(i);
    $("sk-lapor-langkah").innerHTML = Array.from({ length: total }, function (_, j) {
      return '<button type="button" data-langkah="' + j + '" class="' + (j === i ? "on" : (j < i ? "sudah" : "")) + '" aria-label="Langkah ' + (j + 1) + ": " + esc(namaLangkah(j)) + '"></button>';
    }).join("");
    const akhir = i === total - 1;
    const kb = $("sk-lapor-kembali"); kb.style.display = i === 0 ? "none" : "";
    $("sk-lapor-lanjut").querySelector("span").textContent = akhir ? "Kirim laporan" : "Lanjut ke " + namaLangkah(i + 1).toLowerCase();
    $("sk-lapor-lanjut").querySelector("use").setAttribute("href", akhir ? "#sk-i-kanan" : "#sk-i-kanan");
    $("sk-lapor").scrollTop = 0;
  }
  const KUNCI_DRAF = "rk-draf-laporan";
  function bacaDraf() { try { return JSON.parse(localStorage.getItem(KUNCI_DRAF) || "null"); } catch (e) { return null; } }
  function simpanDraf() {
    const f = formEl(); if (!f) return;
    const isi = {};
    f.querySelectorAll("input, select, textarea").forEach(function (el) {
      if (!el.id || el.type === "file" || el.type === "button" || el.type === "submit") return;
      isi[el.id] = el.type === "checkbox" ? el.checked : el.value;
    });
    ["personil", "unsur", "bagianKerusakan"].forEach(function (p) {
      const wadah = $(p + "ListContainer");
      isi["__daftar_" + p] = wadah ? Array.prototype.map.call(wadah.querySelectorAll("li"), function (li) { return li.dataset.value; }) : [];
    });
    isi.__langkah = S.langkah; isi.__waktu = Date.now();
    try { localStorage.setItem(KUNCI_DRAF, JSON.stringify(isi)); } catch (e) {}
    if (typeof showNotification === "function") showNotification("Draf laporan tersimpan di perangkat ini.");
  }
  function pulihkanDraf(d) {
    const urutan = ["sektor", "subSektor", "alamatKecamatan", "alamatDesa"];
    const set = function (id) {
      const el = $(id); if (!el || !(id in d)) return;
      if (el.type === "checkbox") { el.checked = !!d[id]; el.dispatchEvent(new Event("change", { bubbles: true })); }
      else if (el.tagName === "SELECT") setSelect(el, d[id]);
      else el.value = d[id];
    };
    urutan.forEach(set);
    Object.keys(d).forEach(function (id) { if (id.indexOf("__") !== 0 && urutan.indexOf(id) === -1) set(id); });
    ["personil", "unsur", "bagianKerusakan"].forEach(function (p) {
      const wadah = $(p + "ListContainer"), daftar = d["__daftar_" + p] || [];
      if (!wadah) return;
      wadah.innerHTML = "";
      daftar.forEach(function (val) {
        const li = document.createElement("li");
        li.dataset.value = val;
        li.innerHTML = '<span class="truncate">' + esc(val) + '</span> <span class="remove-item material-symbols-outlined" onclick="this.parentElement.remove(); updateHiddenInputs(\'' + p + "')\">close</span>";
        wadah.appendChild(li);
      });
      try { updateHiddenInputs(p); } catch (e) {}
    });
  }
  function formKosong() {
    const f = formEl(); if (!f) return true;
    return !Array.prototype.some.call(f.querySelectorAll('input[type="text"], input[type="number"], input[type="tel"], textarea'), function (el) { return el.value.trim(); }) &&
      !($("jenisBencana") && $("jenisBencana").value);
  }
  async function bukaLapor() {
    tempatkanForm();
    tutupLembar();
    S.lapor = true;
    if (!rebah()) { S.petaPenuh = true; }
    tampilkan();
    tampilLangkah(0, true);
    $("sk-lapor").classList.add("on");
    $("sk-tirai").classList.add("on");
    S.lembarAtas = "sk-lapor";
    segarkanNav();
    const d = bacaDraf();
    if (d && formKosong()) {
      const ya = typeof customConfirm === "function" ? await customConfirm("Ada draf laporan yang tersimpan. Lanjutkan mengisinya?", "Draf tersimpan") : true;
      if (ya) { pulihkanDraf(d); tampilLangkah(d.__langkah || 0, true); }
    }
  }
  function tutupLapor() {
    if (S.lembarAtas === "sk-pilih") { $("sk-pilih").classList.remove("on"); S.lembarAtas = "sk-lapor"; }
    S.lapor = false;
    $("sk-lapor").classList.remove("on");
    if (!S.lembarAtas || S.lembarAtas === "sk-lapor") { S.lembarAtas = null; $("sk-tirai").classList.remove("on"); }
    if (S.tab === "peta" && !rebah()) S.petaPenuh = false;
    tampilkan();
    segarkanNav();
  }

  /* ═══ tampilan desktop dari mode saku ═══ */
  function desktopTerbuka() {
    const lihat = function (id) { const e = $(id); return !!(e && !e.classList.contains("hidden")); };
    if (lihat("pengaturan-view")) return "pengaturan";
    if (lihat("weather-focus-view")) return "cuaca";
    if (lihat("logistik-view")) return "logistik";
    if (lihat("reports-view")) return "reports";
    const sb = $("sidebar");
    if (sb && sb.classList.contains("translate-x-0")) return "sidebar";
    return null;
  }
  async function tutupDesktop() {
    const d = desktopTerbuka();
    if (!d) return;
    if (d === "sidebar") { try { closeSidebar(); } catch (e) {} return; }
    if (d === "pengaturan") { const b = $("rk-pengaturan-btn"); if (b) b.click(); await tunggu(300); return; }
    if (d === "cuaca") { try { toggleWeatherMode(); } catch (e) {} await tunggu(750); }
    if (desktopTerbuka() === "reports" || desktopTerbuka() === "logistik") { try { switchView("dashboard"); } catch (e) {} await tunggu(450); }
  }
  let lewatkanDetail = false;
  async function bukaDesktop(apa, halaman) {
    tutupLembar();
    if (S.lapor) tutupLapor();
    if (apa === "reports") { try { switchView("reports"); } catch (e) {} }
    else if (apa === "cuaca") { try { if (!(typeof isWeatherMode !== "undefined" && isWeatherMode)) toggleWeatherMode(); } catch (e) {} }
    else if (apa === "logistik") {
      try { switchView("logistik"); } catch (e) {}
      if (halaman) { await tunggu(500); try { STM.go(halaman); } catch (e) {} }
    }
    else if (apa === "pengaturan") { const b = $("rk-pengaturan-btn"); if (b) b.click(); }
    setTimeout(segarkanDesktop, 400);
  }
  /* tombol kembali di kepala Pengaturan (hanya tampil di mode saku) */
  function pasangKembaliPengaturan() {
    const v = $("pengaturan-view");
    if (!v || v.querySelector(".sk-pg-kembali")) return;
    const kep = v.querySelector(".rkf-kep");
    if (!kep) return;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "sk-bulat sk-pg-kembali";
    b.setAttribute("aria-label", "Tutup pengaturan");
    b.innerHTML = ik("kiri");
    b.addEventListener("click", function () { const t = $("rk-pengaturan-btn"); if (t) t.click(); });
    kep.insertBefore(b, kep.firstChild);
  }

  /* tombol kembali di kepala Cuaca lengkap; tombol kembali Logistik diarahkan
     ke tampilan saku (versi lamanya bisa membuka Reports) */
  function pasangKembaliLembar() {
    const kep = document.querySelector("#weather-focus-view .rkw-kep");
    if (kep && !kep.querySelector(".sk-lb-kembali")) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "sk-bulat sk-lb-kembali";
      b.setAttribute("aria-label", "Tutup cuaca");
      b.innerHTML = ik("kiri");
      b.addEventListener("click", function () { tutupDesktop().then(segarkanDesktop); });
      kep.insertBefore(b, kep.firstChild);
    }
    const kembali = $("stm-kembali");
    if (kembali && !kembali.__sk) {
      kembali.__sk = true;
      kembali.addEventListener("click", function (e) {
        if (!saku()) return;
        e.preventDefault(); e.stopImmediatePropagation();
        tutupDesktop().then(segarkanDesktop);
      }, true);
    }
  }

  function segarkanDesktop() {
    pasangKembaliPengaturan();
    pasangKembaliLembar();
    const d = desktopTerbuka();
    $("saku").classList.toggle("desktop-terbuka", !!d && d !== "sidebar");
    // detail lengkap terbuka: peta di belakangnya diredupkan seperti lembar saku
    const tirai = $("sk-tirai");
    if (d === "sidebar") tirai.classList.add("on");
    else if (!S.lembarAtas && !S.lapor) tirai.classList.remove("on");
    segarkanNav();
  }

  /* ═══ login versi saku ═══════════════════════════════════════════════
     Elemen login asli (#login-password, tombol biometrik, #login-error)
     DIPINDAHKAN ke dalam kartu, tidak dibuat ulang, supaya penangannya
     tetap hidup. Di desktop kartunya display:contents dan sapaannya
     disembunyikan, jadi tata letak lama tidak berubah. */
  function siapkanMasuk() {
    const kotak = $("rk-masuk");
    if (!kotak || kotak.querySelector(".sk-masuk-hero")) return !!kotak;
    const kep = kotak.querySelector(".rk-kep");
    const pisah = kotak.querySelector(".rk-pisah");
    const hero = document.createElement("section");
    hero.className = "sk-masuk-hero";
    hero.innerHTML =
      '<div class="sk-masuk-peta"><canvas class="sk-peta"></canvas><span class="sk-pil" id="sk-masuk-alur"></span></div>' +
      '<div class="sk-masuk-teks"><span class="sk-alis api" id="sk-masuk-tanggal"></span>' +
      "<h1>Masuk ke Ruang Kendali.</h1>" +
      "<p>Admin mencatat dan mengubah laporan. Tamu bisa melihat peta, analisis, dan cuaca.</p></div>";
    if (kep && kep.nextSibling) kotak.insertBefore(hero, kep.nextSibling); else kotak.insertBefore(hero, kotak.firstChild);
    const kartu = document.createElement("div");
    kartu.className = "sk-masuk-kartu";
    ["rk-lab", "rk-isian"].forEach(function (k) { const e = kotak.querySelector("." + k); if (e) kartu.appendChild(e); });
    ["btn-biometric-login", "login-error"].forEach(function (id) { const e = $(id); if (e && kotak.contains(e)) kartu.appendChild(e); });
    kotak.insertBefore(kartu, pisah || null);
    return true;
  }
  function masukTerlihat() {
    const m = $("auth-modal");
    return !!(m && !m.classList.contains("hidden"));
  }
  function segarkanMasuk() {
    if (!saku() || !masukTerlihat() || !siapkanMasuk()) return;
    const tgl = $("sk-masuk-tanggal");
    if (tgl) tgl.textContent = tanggalAlis();
    const alur = $("sk-masuk-alur");
    const data = semua();
    if (alur) {
      if (data.length) {
        const r = ringkas(data);
        alur.innerHTML = [["salur", "merah"], ["monitor", "emas"], ["tuntas", "laut"]].map(function (p) {
          return '<i style="background:var(--sk-' + p[1] + ')"></i><b>' + fmt(r[p[0]]) + "</b>";
        }).join("");
        alur.hidden = false;
      } else alur.hidden = true;
    }
    const k = document.querySelector("#rk-masuk canvas.sk-peta");
    if (k) requestAnimationFrame(function () { gambarPetaMini(k, false); });
  }

  /* kartu "tahap penanganan" di puncak detail lengkap */
  function sisipTahap(it) {
    const isi = $("sidebar-content");
    if (!isi || !it) return;
    const lama = isi.querySelector(".sk-rkd-tahap");
    if (lama) lama.remove();
    const st = statusOf(it);
    let dibantu = false; try { dibantu = checkIsDibantu(it) && !checkIsOnlyTerpal(it); } catch (e) {}
    const tahap = [true, st !== "salur", st === "tuntas"];
    const selesai = tahap.filter(Boolean).length;
    const c = 48, r = 39, kel = 2 * Math.PI * r, ruas = kel / 3, sela = 8;
    const warna = ["var(--sk-merah)", "var(--sk-emas)", "var(--sk-laut)"];
    let ring = "";
    for (let i = 0; i < 3; i++) {
      ring += '<circle cx="' + c + '" cy="' + c + '" r="' + r + '" fill="none" stroke="' + (tahap[i] ? warna[i] : "var(--sk-kartu2)") + '" stroke-width="9" stroke-linecap="round" stroke-dasharray="' +
        (ruas - sela).toFixed(1) + " " + (kel - ruas + sela).toFixed(1) + '" stroke-dashoffset="' + (-(ruas * i) - sela / 2).toFixed(1) + '" transform="rotate(-90 ' + c + " " + c + ')"/>';
    }
    ring += '<text x="' + c + '" y="' + (c + 5) + '" text-anchor="middle" fill="var(--sk-tinta)" style="font:800 21px \'Bricolage Grotesque\',sans-serif">' + selesai + "/3</text>" +
      '<text x="' + c + '" y="' + (c + 18) + '" text-anchor="middle" fill="var(--sk-tipis)" style="font:400 7.5px \'DM Mono\',monospace">TAHAP</text>';
    const tgl = function (v) {
      if (v instanceof Date && !isNaN(v)) return v.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
      const s = String(v || "").trim();
      if (!s || s === "-") return "";
      const d = new Date(s);
      return isNaN(d) ? s : d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
    };
    const centang = '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/><\/svg>';
    const baris = [
      ["Terkaji", tgl(it.dateObj) || tgl(it.tanggalWaktu)],
      ["Tersalurkan", dibantu ? (tahap[1] ? tgl(it.tglSerahTerima) : "belum") : "tanpa material"],
      ["Dimonitor", dibantu ? (tahap[2] ? tgl(it.tglMonitoring) : "belum") : "tanpa material"]
    ];
    const kartu = document.createElement("section");
    kartu.className = "sk-rkd-tahap";
    kartu.innerHTML = '<svg width="96" height="96" viewBox="0 0 96 96" role="img" aria-label="' + selesai + ' dari 3 tahap penanganan">' + ring + "<\/svg>" +
      "<ol>" + baris.map(function (b, i) {
        return '<li class="' + (tahap[i] ? "on" : "") + '" style="--w:' + warna[i] + '"><i>' + centang + "</i><b>" + b[0] + "</b><s>" + esc(b[1] || "") + "</s></li>";
      }).join("") + "</ol>";
    isi.insertBefore(kartu, isi.firstChild);
  }

  /* ═══ navigasi ═══════════════════════════════════════════════════════ */
  let sibuk = false;
  async function mintaMasuk() {
    const ya = typeof customConfirm === "function" ? await customConfirm("Gudang logistik hanya bisa dibuka admin. Masuk sekarang?", "Perlu masuk") : true;
    if (!ya) return false;
    const m = $("auth-modal");
    if (m) { m.classList.remove("hidden"); setTimeout(function () { const p = $("login-password"); if (p) p.focus(); }, 120); }
    return false;
  }
  async function pergi(tujuan) {
    if (sibuk) return;
    sibuk = true;
    try {
      if (tujuan === "lapor") {
        if (S.lapor) { tutupLapor(); return; }
        await tutupDesktop();
        bukaLapor();
        return;
      }
      if (tujuan === "atur") {
        // roda gigi = sakelar: terbuka ditutup, tertutup dibuka
        const sudah = desktopTerbuka() === "pengaturan";
        tutupLembar();
        if (S.lapor) tutupLapor();
        tutupSaring();
        await tutupDesktop();
        if (!sudah) bukaDesktop("pengaturan");
        return;
      }
      tutupLembar();
      if (S.lapor) tutupLapor();
      await tutupDesktop();
      tutupSaring();
      if (tujuan === "gudang" && !admin()) { S.tab = "gudang"; tampilkan(); await mintaMasuk(); return; }
      if (tujuan === S.tab && tujuan === "peta") { S.petaPenuh = false; }
      if (tujuan === "analisis" && S.tab === "analisis" && S.sub === "tren") S.sub = "";
      if (tujuan !== S.tab) { S.sub = ""; S.petaPenuh = false; }
      S.tab = tujuan;
      if (tujuan === "gudang" && window.STM) { try { STM.pramuat(); } catch (e) {} }
      tampilkan();
    } catch (e) {
      console.error("[saku] pergi:", e);
    } finally {
      setTimeout(function () { sibuk = false; segarkanNav(); segarkanDesktop(); }, 300);
    }
  }
  function segarkanNav() {
    const nav = $("sk-nav");
    nav.querySelectorAll(".sk-kapsul button").forEach(function (b) { b.classList.toggle("on", b.dataset.ke === S.tab); });
    const g = nav.querySelector(".sk-gembok"); if (g) g.hidden = admin();
    const atur = nav.querySelector(".sk-rel-atur");
    if (atur) { const buka = desktopTerbuka() === "pengaturan"; atur.classList.toggle("on", buka); atur.setAttribute("aria-pressed", String(buka)); }
    const fab = nav.querySelector(".sk-fab");
    fab.classList.toggle("tutup", S.lapor);
    fab.querySelector(".sk-lbl").textContent = S.lapor ? "Tutup" : "Lapor";
    fab.setAttribute("aria-label", S.lapor ? "Tutup laporan baru" : "Laporan baru");
    const titik = adaPemberitahuan();
    document.querySelectorAll('#saku [data-aksi="lonceng"] .sk-titik, #sk-peta-lonceng .sk-titik, #saku [data-klik="sk-peta-lonceng"] .sk-titik').forEach(function (t) { t.hidden = !titik; });
  }

  function halamanAktif() {
    if (S.tab === "peta") return (!rebah() && S.petaPenuh) ? null : "beranda";
    if (S.tab === "analisis") return S.sub === "tren" ? "tren" : "analisis";
    return S.tab;
  }
  const RENDER = { beranda: renderBeranda, analisis: renderAnalisis, tren: renderTren, cuaca: renderCuaca, gudang: renderGudang };
  let halamanTerakhir = null;
  function tampilkan() {
    if (!saku()) return;
    const h = halamanAktif();
    ["beranda", "analisis", "tren", "cuaca", "gudang"].forEach(function (x) {
      const el = $("sk-hal-" + x);
      const on = x === h;
      if (on && !el.classList.contains("on")) { el.scrollTop = 0; }
      el.classList.toggle("on", on);
    });
    if (h) RENDER[h]();
    halamanTerakhir = h;
    const petaAtas = $("sk-peta-atas");
    const petaTerlihat = rebah() || (!h);
    petaAtas.classList.toggle("on", petaTerlihat);
    $("sk-peta-kembali").style.display = rebah() ? "none" : "";
    $("sk-pil-alur").style.display = rebah() ? "" : "none";
    renderPilAlur();
    segarkanNav();
    if (petaTerlihat) setTimeout(function () { try { if (window.rkPeta) window.rkPeta.invalidateSize(); } catch (e) {} }, 60);
  }
  function renderPilAlur() {
    const r = ringkas(tersaring()), aktif = statusAktif();
    $("sk-pil-alur").innerHTML = [["salur", "terkaji", "merah"], ["monitor", "bantuan", "emas"], ["tuntas", "tuntas", "laut"]].map(function (p) {
      return '<button type="button" data-status="' + p[1] + '" data-warna="' + p[2] + '" class="' + (aktif === p[1] ? "on" : "") + '" aria-pressed="' + (aktif === p[1]) + '"><i style="background:var(--sk-' + p[2] + ')"></i>' + fmt(r[p[0]]) + "</button>";
    }).join("");
  }

  /* ═══ pencarian ═══ */
  function pasangCari(input, hasil) {
    if (!input || input.__skCari) return;
    input.__skCari = true;
    const gambar = function () {
      const q = input.value.trim().toLowerCase();
      if (!q) { hasil.classList.remove("on"); hasil.innerHTML = ""; return; }
      const cocok = semua().filter(function (it) {
        return [it.nama, it.desakelurahan, it.kec, it.jalandusun].some(function (v) { return String(v || "").toLowerCase().indexOf(q) !== -1; });
      }).slice(0, 30);
      hasil.innerHTML = '<div class="sk-daftar">' + (cocok.length ? cocok.map(function (it) {
        return htmlBarisKerja({ it: it, st: statusOf(it), hari: hariSejak(it) });
      }).join("") : '<div class="sk-kosong">Tidak ada yang cocok dengan “' + esc(input.value.trim()) + "”.</div>") + "</div>";
      hasil.classList.add("on");
    };
    input.addEventListener("input", gambar);
    input.addEventListener("focus", function () { if (input.value.trim()) gambar(); $("sk-nav").classList.add("sembunyi"); });
    input.addEventListener("blur", function () { setTimeout(function () { hasil.classList.remove("on"); $("sk-nav").classList.remove("sembunyi"); }, 180); });
    hasil.addEventListener("pointerdown", function (e) { e.preventDefault(); });
    hasil.addEventListener("click", function (e) {
      const b = e.target.closest("[data-idx]"); if (!b) return;
      input.value = ""; hasil.classList.remove("on"); input.blur();
      bukaDetail(cariItem(b.dataset.idx));
    });
  }

  function tutupSaring() { const f = $("rk-filter"); if (f) f.classList.remove("rk-buka"); }

  /* ═══ aksi (delegasi) ═══════════════════════════════════════════════ */
  function aksi(e) {
    const t = e.target.closest("[data-aksi],[data-status],[data-idx],[data-jenis],[data-sektor],[data-sub],[data-alat],[data-langkah]");
    if (!t || !$("saku").contains(t)) return;
    if (t.dataset.idx && !t.dataset.aksi) { bukaDetail(cariItem(t.dataset.idx)); return; }
    if (t.dataset.status) {
      try { filterByStatus(t.dataset.status); } catch (er) {}
      setTimeout(function () { tampilkan(); }, 80);
      return;
    }
    if (t.dataset.jenis) {
      if (t.dataset.jenis === "__lain") {
        const jb = $("jenisBencana"); if (!jb) return;
        const utama = JENIS_UTAMA.map(function (j) { return j[0]; });
        const opsi = Array.prototype.filter.call(jb.options, function (o) { return o.value && utama.indexOf(o.value) === -1; })
          .map(function (o) { return { label: o.text, nilai: o.value, on: jb.value === o.value }; });
        bukaPilih("Jenis bencana lain", opsi, function (o) { setSelect(jb, o.nilai); renderLangkahSatu(); });
        return;
      }
      setSelect($("jenisBencana"), t.dataset.jenis); renderLangkahSatu(); return;
    }
    if (t.dataset.sektor) { setSelect($("sektor"), t.dataset.sektor); setTimeout(renderLangkahSatu, 30); return; }
    if (t.dataset.sub) { setSelect($("subSektor"), t.dataset.sub); renderLangkahSatu(); return; }
    if (t.dataset.langkah) { tampilLangkah(+t.dataset.langkah); return; }
    if (t.dataset.alat) {
      const a = t.dataset.alat;
      if (a === "lokasi") { tampilLangkah(2); setTimeout(function () { const b = $("getLocationBtn"); if (b) b.click(); }, 350); }
      else if (a === "foto") { tampilLangkah(7); setTimeout(function () { const f = $("filesDokumentasi"); if (f) f.click(); }, 350); }
      else if (a === "personil") { tampilLangkah(4); }
      else if (a === "disposisi") { tampilLangkah(7); setTimeout(function () { const f = $("fileDisposisi"); if (f) f.click(); }, 350); }
      return;
    }
    const a = t.dataset.aksi, n = t.dataset.nilai;
    switch (a) {
      case "lonceng": bukaNotif(); break;
      case "notif-lapor": {
        const it = semua().filter(function (x) { return String(x.timestamp || "") === String(n); })[0];
        tutupLembar();
        if (it) bukaDetail(it);
        else try {
          if (window.rkNotif) rkNotif.tampil({ jenis: "info", judul: "Laporan tidak ditemukan", sub: "Mungkin sudah dihapus dari daftar." });
        } catch (er) {}
        break;
      }
      case "peta-penuh": S.petaPenuh = true; tampilkan(); break;
      case "ke-cuaca": pergi("cuaca"); break;
      case "beranda-urut":
        if (n && n !== S.berandaUrut) { S.berandaUrut = n; renderBeranda(); }
        break;
      case "semua-antrean":
        /* Lembarnya mengikuti tab yang sedang terbuka - kalau tidak,
           "Lihat semua 243" justru membuka daftar antrean yang 30. */
        if (S.berandaUrut === "baru") {
          bukaPilih("Laporan terbaru", terbaru().slice(0, 80).map(function (x) {
            return { label: x.it.nama || "-", sub: x.hari + " hari lalu · " + [x.it.desakelurahan, x.it.kec].filter(Boolean).join(", ") + " · " + CIP[x.st][1], it: x.it };
          }), function (o) { bukaDetail(o.it); });
        } else {
          bukaPilih("Menunggu penanganan", antrean().slice(0, 80).map(function (x) {
            return { label: x.it.nama || "-", sub: x.hari + " hari" + (x.telat ? " (lewat 30 hari)" : "") + " · " + [x.it.desakelurahan, x.it.kec].filter(Boolean).join(", ") + " · " + CIP[x.st][1], it: x.it };
          }), function (o) { bukaDetail(o.it); });
        }
        break;
      case "pilih-kec": {
        const hit = {};
        semua().forEach(function (it) { if (it.kec) hit[it.kec] = (hit[it.kec] || 0) + 1; });
        const opsi = [{ label: "Semua kecamatan", nilai: "all", sub: fmt(semua().length) + " laporan", on: S.analisisKec === "all" }].concat(
          Object.keys(hit).sort().map(function (k) { return { label: k, nilai: k, sub: fmt(hit[k]) + " laporan", on: S.analisisKec === k }; }));
        bukaPilih("Kecamatan", opsi, function (o) { S.analisisKec = o.nilai; renderAnalisis(); });
        break;
      }
      case "analisis-tahun": S.analisisTahun = true; renderAnalisis(); break;
      case "analisis-semua": S.analisisTahun = false; renderAnalisis(); break;
      case "ke-tren": S.sub = "tren"; tampilkan(); break;
      case "ke-analisis": S.sub = ""; tampilkan(); break;
      case "laporan-lengkap": bukaDesktop("reports"); break;
      case "tren-skala": S.trenSkala = n; S.trenGeser = 0; renderTren(); break;
      case "tren-geser": S.trenGeser = Math.max(0, S.trenGeser + Number(n)); renderTren(); break;
      case "cuaca-lengkap": bukaDesktop("cuaca"); break;
      case "gudang-seg": S.gudangSeg = n; renderGudang(); break;
      case "catat-pemasukan": bukaDesktop("logistik", "pemasukan").then(function () { setTimeout(function () { try { STM.openAddPemasukan(); } catch (er) {} }, 700); }); break;
      case "gudang-lengkap": bukaDesktop("logistik", { masuk: "pemasukan", keluar: "bantuan", log: "log" }[S.gudangSeg] || "inventory"); break;
      case "masuk": tutupLembar(); { const m = $("auth-modal"); if (m) m.classList.remove("hidden"); } break;
      case "keluar": tutupLembar(); try { handleGuestMode(); } catch (er) {} setTimeout(tampilkan, 200); break;
      case "pengaturan": bukaDesktop("pengaturan"); break;
      case "kirim-antrean": try { OFFLINE.sinkron(true); } catch (er) {} tutupLembar(); break;
      case "tutup-lembar": tutupLembar(); break;
      case "cetak": {
        const it = S.detail; if (!it) break;
        if (it.linkLaporan && String(it.linkLaporan).trim() && it.linkLaporan !== "-") window.open(it.linkLaporan, "_blank");
        else { try { cetakLaporanPDF(it.idx, "laporan", false); } catch (er) { console.error(er); } }
        break;
      }
      case "wa": {
        const it = S.detail; if (!it) break;
        try { rkWaLaporan.kirim(it.idx); }
        catch (er) { console.error("[saku] wa", er); }
        break;
      }
      case "detail-lengkap": {
        const it = S.detail; if (!it) break;
        tutupLembar();
        lewatkanDetail = true;
        try { openSidebarWithData(it); } finally { lewatkanDetail = false; }
        setTimeout(segarkanDesktop, 100);
        break;
      }
    }
  }

  /* seret pegangan lembar ke bawah untuk menutup */
  function pasangSeret(lembar, tutup) {
    let y0 = null;
    lembar.addEventListener("pointerdown", function (e) { if (e.target.closest(".sk-pegangan")) y0 = e.clientY; });
    lembar.addEventListener("pointerup", function (e) {
      if (y0 === null) return;
      const dy = e.clientY - y0; y0 = null;
      if (dy > 50 || Math.abs(dy) < 6) tutup();
    });
    lembar.addEventListener("pointercancel", function () { y0 = null; });
  }

  /* ═══ pemasangan ═════════════════════════════════════════════════════ */
  function pasang() {
    if (typeof switchView !== "function" || typeof toggleFormView !== "function" || !document.body.classList.contains("rk") || !formEl()) return false;
    if (window.rkSaku2) return true;

    document.body.addEventListener("click", aksi);
    $("sk-nav").addEventListener("click", function (e) { const b = e.target.closest("[data-ke]"); if (b) pergi(b.dataset.ke); });
    $("sk-tirai").addEventListener("click", function () {
      if (desktopTerbuka() === "sidebar") { try { closeSidebar(); } catch (e) {} return; }
      if (S.lembarAtas && S.lembarAtas !== "sk-lapor") tutupLembar(); else if (S.lapor) tutupLapor(); });
    $("sk-peta-kembali").addEventListener("click", function () { tutupLembar(); S.petaPenuh = false; tampilkan(); });
    $("sk-peta-saring").addEventListener("click", function () { const f = $("rk-filter"); if (f) f.classList.toggle("rk-buka"); });
    $("sk-peta-lonceng").addEventListener("click", bukaNotif);
    document.querySelectorAll("#saku [data-klik]").forEach(function (b) {
      b.addEventListener("click", function (e) { e.preventDefault(); const t = $(b.dataset.klik); if (t) t.click(); });
    });
    ["sk-detail", "sk-notif", "sk-pilih"].forEach(function (id) { pasangSeret($(id), tutupLembar); });
    pasangSeret($("sk-lapor"), tutupLapor);
    pasangCari($("sk-cari-peta"), $("sk-hasil-peta"));
    new MutationObserver(function () { pasangCari($("sk-cari-tab"), $("sk-hasil-tab")); }).observe($("sk-hal-beranda"), { childList: true, subtree: true });

    $("sk-lapor-lanjut").addEventListener("click", function () {
      const total = bagianForm().length || 8;
      if (S.langkah >= total - 1) { const b = $("submitButton"); if (b) b.click(); return; }
      tampilLangkah(S.langkah + 1);
    });
    $("sk-lapor-kembali").addEventListener("click", function () { tampilLangkah(S.langkah - 1); });
    $("sk-lapor-draf").addEventListener("click", simpanDraf);
    formEl().addEventListener("reset", function () {
      try { localStorage.removeItem(KUNCI_DRAF); } catch (e) {}
      setTimeout(function () { if (S.lapor) tampilLangkah(0, true); }, 0);
    });
    // Tombol kirim asli sedang bekerja: CTA ikut menunjukkannya
    const kirim = $("submitButton");
    if (kirim) new MutationObserver(function () {
      const lanjut = $("sk-lapor-lanjut");
      const total = bagianForm().length || 8;
      if (S.langkah !== total - 1) return;
      lanjut.disabled = kirim.disabled;
      lanjut.querySelector("span").textContent = kirim.disabled ? "Mengirim…" : "Kirim laporan";
    }).observe(kirim, { attributes: true, attributeFilter: ["disabled"], childList: true, subtree: true });

    // fungsi lama yang di mode saku harus mengarah ke lembar saku
    const _form = window.toggleFormView;
    window.toggleFormView = function () {
      if (saku()) { if (S.lapor) tutupLapor(); else bukaLapor(); return; }
      return _form.apply(this, arguments);
    };
    const _detail = window.openSidebarWithData;
    window.openSidebarWithData = function (data) {
      const sb = $("sidebar");
      const lengkapTerbuka = sb && sb.classList.contains("translate-x-0");
      if (saku() && !lewatkanDetail && !lengkapTerbuka) { bukaDetail(data); return; }
      const hasil = _detail.apply(this, arguments);
      if (saku()) { try { sisipTahap(data); } catch (e) { console.error("[saku] tahap:", e); } }
      return hasil;
    };
    const _proses = window.applyFiltersAndProcess;
    if (typeof _proses === "function") {
      let jadwal = 0;
      window.applyFiltersAndProcess = function () {
        const r = _proses.apply(this, arguments);
        clearTimeout(jadwal);
        jadwal = setTimeout(function () { if (saku() && !$("saku").classList.contains("desktop-terbuka")) { const h = halamanAktif(); if (h && h !== "tren") RENDER[h](); renderPilAlur(); segarkanNav(); } }, 120);
        return r;
      };
    }
    const _auth = window.updateAuthUI;
    if (typeof _auth === "function") {
      window.updateAuthUI = function () { const r = _auth.apply(this, arguments); setTimeout(function () { segarkanNav(); if (saku()) tampilkan(); }, 60); return r; };
    }
    // lembar desktop dibuka/ditutup dari mana pun
    const utama = document.querySelector("body.rk main");
    if (utama) new MutationObserver(function () { clearTimeout(pasang.__d); pasang.__d = setTimeout(segarkanDesktop, 80); }).observe(utama, { subtree: true, attributes: true, attributeFilter: ["class"] });
    const sb = $("sidebar");
    if (sb) new MutationObserver(function () { setTimeout(segarkanDesktop, 60); }).observe(sb, { attributes: true, attributeFilter: ["class"] });
    // data STM & cuaca datang belakangan
    let cuacaTerakhir = null;
    setInterval(function () {
      if (!saku()) return;
      if (window.weatherDataGlobal !== cuacaTerakhir) {
        cuacaTerakhir = window.weatherDataGlobal;
        const h = halamanAktif();
        if (h === "cuaca" || (h === "beranda" && mode() === "tab")) RENDER[h]();
      }
    }, 2000);
    /* Dulu mengawasi elemen KPI laman Ringkasan untuk tahu kapan stok
       berubah. Elemen itu sudah tidak ada; laman gudang mode saku kini
       menarik datanya sendiri tiap kali dibuka. */
    // tema berganti: gambar ulang peta mini
    new MutationObserver(function () { const k = document.querySelector("#saku .sk-halaman.on canvas.sk-peta"); if (k) setTimeout(function () { gambarPetaMini(k, mode() === "tab"); }, 60); })
      .observe(akar, { attributes: true, attributeFilter: ["class"] });
    let jadwalUkur = 0;
    window.addEventListener("resize", function () {
      clearTimeout(jadwalUkur);
      jadwalUkur = setTimeout(function () { const k = document.querySelector("#saku .sk-halaman.on canvas.sk-peta"); if (k) gambarPetaMini(k, mode() === "tab"); }, 200);
    });

    /* Laporan Baru yang sedang terbuka ikut pindah saat mode berganti
       (jendela menyempit/melebar, tablet diputar). Tanpa ini lembar form
       desktop tertinggal terbuka tapi KOSONG - formulirnya sudah pindah ke
       lembar saku - dan menutupi peta sebagai kotak gelap. Isian tidak
       hilang: elemen formulirnya sama, hanya wadahnya yang berganti. */
    const formDesktopTerbuka = function () {
      const fv = $("form-view");
      return !!(fv && !fv.classList.contains("hidden"));
    };
    const gantiMode = function () {
      tempatkanForm();
      if (!saku()) {
        const laporTerbuka = S.lapor;
        tutupLembar(); if (S.lapor) tutupLapor();
        document.querySelectorAll("#saku .sk-halaman").forEach(function (h) { h.classList.remove("on"); });
        const f = formEl(); if (f) f.querySelectorAll(".rkf-bagian").forEach(function (b) { b.classList.remove("sk-aktif", "dari-kiri"); });
        if (laporTerbuka && !formDesktopTerbuka()) setTimeout(function () { try { _form(); } catch (e) {} }, 380);
        return;
      }
      if (formDesktopTerbuka()) {
        try { _form(); } catch (e) {}
        setTimeout(function () { if (saku() && !S.lapor) bukaLapor(); }, 420);
      }
      if (rebah()) S.petaPenuh = false;
      tampilkan();
      if (S.lapor) tampilLangkah(S.langkah, true);
    };
    window.addEventListener("rk-saku", gantiMode);
    gantiMode();
    // Jaring pengaman: jalur lain yang membuka form desktop saat mode saku aktif
    const fvJaga = $("form-view");
    if (fvJaga) new MutationObserver(function () {
      if (!saku() || !formDesktopTerbuka()) return;
      clearTimeout(pasang.__fv);
      pasang.__fv = setTimeout(function () {
        if (!saku() || !formDesktopTerbuka()) return;
        try { _form(); } catch (e) {}
        setTimeout(function () { if (saku() && !S.lapor) bukaLapor(); }, 420);
      }, 60);
    }).observe(fvJaga, { attributes: true, attributeFilter: ["class"] });
    setTimeout(function () { if (saku()) tampilkan(); }, 1500);

    // login versi saku: disiapkan sekarang, digambar ulang tiap kali tampil
    siapkanMasuk();
    const modalMasuk = $("auth-modal");
    if (modalMasuk) new MutationObserver(function () { if (masukTerlihat()) segarkanMasuk(); })
      .observe(modalMasuk, { attributes: true, attributeFilter: ["class"] });
    window.addEventListener("rk-saku", function () { setTimeout(segarkanMasuk, 60); });
    window.addEventListener("resize", function () { clearTimeout(pasang.__m); pasang.__m = setTimeout(segarkanMasuk, 220); });
    segarkanMasuk();
    // data laporan tiba sesudah login tampil: angka & penanda ikut diperbarui
    let dataMasuk = semua().length;
    const jamMasuk = setInterval(function () {
      if (!masukTerlihat()) return;
      if (semua().length !== dataMasuk) { dataMasuk = semua().length; segarkanMasuk(); }
    }, 800);
    setTimeout(function () { clearInterval(jamMasuk); }, 120000);

    window.rkSaku2 = { S: S, pergi: pergi, tampilkan: tampilkan, detail: bukaDetail, langkah: tampilLangkah };
    return true;
  }

  if (!pasang()) {
    let sisa = 160;
    const jam = setInterval(function () { if (pasang() || --sisa <= 0) clearInterval(jam); }, 250);
  }
})();
