
/* ══════════════════════════════════════════════════════════════════════
   DOKUMEN JITUPASNA - KEJADIAN MASIF
   ══════════════════════════════════════════════════════════════════════
   Satu dokumen untuk satu kejadian yang merusak banyak rumah, bukan satu
   dokumen per rumah. Isinya dihimpun dari baris-baris laporan yang sudah
   masuk, dikelompokkan menurut:

       jenis bencana + desa/kelurahan + kecamatan + rentang tanggal
       ASESMEN (formulir belum punya isian tanggal kejadian)

   Kecamatan ikut dibandingkan walau yang diminta "desa": nama desa tidak
   unik se-kabupaten, dan tanpa kecamatan dua kejadian di desa senama bisa
   tergabung jadi satu laporan.

   Rentang tanggalnya RENTANG, bukan tanggal persis: pengkajian ratusan
   rumah tidak selesai dalam sehari, dan tanggal yang direkam adalah
   tanggal asesmen tiap rumah. Jendelanya +- RENTANG_HARI dari baris yang
   dipilih, lalu dilebarkan mengikuti baris yang ikut terjaring, sehingga
   satu kejadian yang pengkajiannya berlangsung seminggu tetap utuh.

   Kop, gaya kop, dan seluruh pemecah data diambil dari rkDokJitupasna -
   tidak ada yang ditulis ulang di sini. Kalau ditulis ulang, satu
   laporan bisa tampil berbeda antara dokumen per rumah dan dokumen masif,
   dan selisih seperti itu paling sulit ketahuan.
   ══════════════════════════════════════════════════════════════════════ */
window.rkDokMasif = (function () {
  "use strict";

  const J = window.rkDokJitupasna;
  const A = J.alat;
  const esc = A.esc, ada = A.ada, rp = A.rp;

  const RENTANG_HARI = 3;
  const HARI_MS = 86400000;

  /* ── pengelompokan ─────────────────────────────────────────────── */
  function kunci(it) {
    return [String(it.bencana || "").toLowerCase().trim(),
      String(it.desakelurahan || "").toLowerCase().trim(),
      String(it.kec || "").toLowerCase().trim()].join("|");
  }
  function tgl(it) {
    return (it.dateObj && !isNaN(it.dateObj)) ? it.dateObj.getTime() : null;
  }

  /* Mengembalikan seluruh baris yang sekejadian dengan "it". */
  function kelompok(it, semua) {
    const k = kunci(it);
    const sekunci = (semua || []).filter(function (d) { return kunci(d) === k; });
    const t0 = tgl(it);
    if (t0 === null) return sekunci;      /* tanpa tanggal: pakai sekuncinya saja */
    /* Jendela dilebarkan berulang selama masih ada baris baru yang
       tersentuh - satu kejadian yang pengkajiannya berhari-hari tetap
       utuh, tapi kejadian lain yang terpisah berminggu-minggu tidak
       ikut tertarik. */
    let bawah = t0 - RENTANG_HARI * HARI_MS, atas = t0 + RENTANG_HARI * HARI_MS;
    for (let putar = 0; putar < 20; putar++) {
      let ubah = false;
      sekunci.forEach(function (d) {
        const t = tgl(d);
        if (t === null || t < bawah || t > atas) return;
        if (t - RENTANG_HARI * HARI_MS < bawah) { bawah = t - RENTANG_HARI * HARI_MS; ubah = true; }
        if (t + RENTANG_HARI * HARI_MS > atas) { atas = t + RENTANG_HARI * HARI_MS; ubah = true; }
      });
      if (!ubah) break;
    }
    return sekunci.filter(function (d) {
      const t = tgl(d);
      return t === null ? false : (t >= bawah && t <= atas);
    });
  }

  function jumlah(it) {
    const semua = (typeof allData !== "undefined" && Array.isArray(allData)) ? allData : [];
    return kelompok(it, semua).length;
  }

  /* ── penghimpunan ──────────────────────────────────────────────── */
  const TINGKAT = [["Rusak Ringan", "ringan"], ["Rusak Sedang", "sedang"],
    ["Rusak Berat", "berat"]];
  function tingkatDari(v) {
    const t = String(v || "").toLowerCase();
    if (t.indexOf("berat") >= 0) return "Rusak Berat";
    if (t.indexOf("sedang") >= 0) return "Rusak Sedang";
    if (t.indexOf("ringan") >= 0) return "Rusak Ringan";
    return "Belum dinilai";
  }
  function angka(v) {
    const n = Number(String(v == null ? "" : v).replace(/[^\d.-]/g, ""));
    return isNaN(n) ? 0 : n;
  }

  function himpun(baris) {
    const h = {
      n: baris.length, jiwa: 0, kerusakan: 0, kerugian: 0,
      tingkat: {}, nilaiTingkat: {}, dusun: {}, bagian: {}, material: {},
      tglMin: null, tglMaks: null, titik: [], belumDinilai: 0
    };
    TINGKAT.forEach(function (t) { h.tingkat[t[0]] = 0; h.nilaiTingkat[t[0]] = 0; });
    baris.forEach(function (d) {
      const t = tingkatDari(d.kerusakan);
      if (t === "Belum dinilai") h.belumDinilai++;
      else { h.tingkat[t]++; h.nilaiTingkat[t] += angka(d.nilaiKerusakan); }
      h.jiwa += angka(d.jumlahKeluarga);
      h.kerusakan += angka(d.nilaiKerusakan);
      h.kerugian += angka(d.nilaiKerugian);
      const du = ada(d.jalandusun) ? String(d.jalandusun).trim() : "Tidak dicatat";
      if (!h.dusun[du]) { h.dusun[du] = { n: 0 }; TINGKAT.forEach(function (x) { h.dusun[du][x[0]] = 0; }); }
      h.dusun[du].n++;
      if (t !== "Belum dinilai") h.dusun[du][t]++;
      String(d.bagianRusak || "").split(",").forEach(function (b) {
        const x = b.trim();
        if (x && x !== "-") h.bagian[x] = (h.bagian[x] || 0) + 1;
      });
      if (d.bantuan && typeof d.bantuan === "object") {
        Object.keys(d.bantuan).forEach(function (m) {
          const v = angka(d.bantuan[m]);
          if (v > 0) h.material[m] = (h.material[m] || 0) + v;
        });
      }
      const w = (d.dateObj && !isNaN(d.dateObj)) ? d.dateObj.getTime() : null;
      if (w !== null) {
        if (h.tglMin === null || w < h.tglMin) h.tglMin = w;
        if (h.tglMaks === null || w > h.tglMaks) h.tglMaks = w;
      }
      const la = Number(d.lat), lo = Number(d.lng);
      if (!isNaN(la) && !isNaN(lo) && la && lo) {
        h.titik.push({ lat: la, lng: lo, tingkat: t });
      }
    });
    return h;
  }

  function tanggalPendek(ms) {
    return ms === null ? "-" : new Date(ms).toLocaleDateString("id-ID",
      { day: "numeric", month: "long", year: "numeric" });
  }
  function rentangTanggal(h) {
    if (h.tglMin === null) return "-";
    const a = tanggalPendek(h.tglMin), b = tanggalPendek(h.tglMaks);
    return a === b ? a : a + " \u2013 " + b;
  }

  /* ── peta sebaran ──────────────────────────────────────────────── */
  const WARNA_T = { "Rusak Ringan": "#EFCCC5", "Rusak Sedang": "#CE7462",
    "Rusak Berat": "#A8321C", "Belum dinilai": "#C7D0CC" };

  /* ── peta sebaran di atas citra satelit ──────────────────────────
     Percobaan pertama memakai batas kecamatan: 11 titik di dalam wilayah
     20 km menghasilkan bidang kosong, dan sisipannya cuma titik di atas
     putih. Tidak ada jalan, tidak ada permukiman, tidak ada yang bisa
     dikenali petugas yang pernah ke sana.

     Sekarang citra satelit, memakai mesin ubin yang SAMA dengan peta
     lokasi di dokumen JITUPASNA (A.mozaik / A.duniaPx / A.batangSkala) -
     bukan mesin baru, jadi alamat ubin dan proyeksinya cuma ada satu.

     Zoom dipilih sendiri: diambil yang paling rapat yang masih memuat
     seluruh titik. Dengan begitu kejadian yang terkumpul di satu dusun
     tampil rinci, dan kejadian yang menyebar sepanjang beberapa
     kilometer tetap muat utuh. */
  function peta(h, it, W, H) {
    if (!h.titik.length) return "";
    let minLa = 90, maksLa = -90, minLo = 180, maksLo = -180;
    h.titik.forEach(function (p) {
      if (p.lat < minLa) minLa = p.lat; if (p.lat > maksLa) maksLa = p.lat;
      if (p.lng < minLo) minLo = p.lng; if (p.lng > maksLo) maksLo = p.lng;
    });
    const cLa = (minLa + maksLa) / 2, cLo = (minLo + maksLo) / 2;

    /* Lebar bidang peta sebaran - BUKAN W. 150 px di kanan dipakai peta
       kunci, jadi bidangnya W - WK - 8. Nilai ini dipakai bersama oleh
       pemilihan zoom, mozaik, dan letak titik; dulu ketiganya memakai
       acuan yang berbeda, dan titiknya tergeser 79 px dari citranya. */
    const WK = 150, WM = W - WK - 8;

    /* Zoom terapat yang masih memuat seluruh titik. Tepi 8% sudah cukup
       karena penandanya hanya 9 px. Dibatasi 18 ke atas: lebih dekat
       dari itu citra Esri sering belum tersedia di wilayah pedesaan. */
    let z = 10;
    for (let uji = 18; uji >= 10; uji--) {
      const a = A.duniaPx(maksLa, minLo, uji), b = A.duniaPx(minLa, maksLo, uji);
      if ((b.x - a.x) <= WM * 0.92 && (b.y - a.y) <= H * 0.92) { z = uji; break; }
    }
    const pusat = A.duniaPx(cLa, cLo, z);
    const WARNA = { "Rusak Ringan": "#F2C9C2", "Rusak Sedang": "#E06A52",
      "Rusak Berat": "#B81F0A", "Belum dinilai": "#C7D0CC" };
    let noda = "";
    h.titik.forEach(function (p) {
      const q = A.duniaPx(p.lat, p.lng, z);
      noda += '<span class="ttk" style="left:' + (q.x - pusat.x + WM / 2).toFixed(1) +
        "px;top:" + (q.y - pusat.y + H / 2).toFixed(1) + "px;background:" +
        WARNA[p.tingkat] + '"></span>';
    });

    /* peta kunci: letak kejadian di dalam kabupaten */
    const HK = H;
    const pk = A.duniaPx(cLa, cLo, A.Z_KUNCI);
    const nama = [A.wilayahPendek(it), ada(it.kec) ? "Kec. " + it.kec : ""]
      .filter(Boolean).join(", ");

    return '<div class="peta-blok">' +
      '<div class="peta" style="width:' + WM + "px;height:" + H + 'px">' +
      A.mozaik(cLa, cLo, z, WM, H) + noda +
      A.UTARA + A.batangSkala(cLa, z) +
      (nama ? '<div class="nama bayang">' + esc(nama) + "</div>" : "") + "</div>" +
      '<div class="peta" style="width:' + WK + "px;height:" + HK + 'px">' +
      A.mozaik(cLa, cLo, A.Z_KUNCI, WK, HK) +
      '<span class="tanda kunci"><i></i><b></b></span>' +
      '<div class="nama tgh bayang">Kab. Jember</div></div></div>' +
      '<div class="peta-kaki"><span>' +
      '<i style="background:' + WARNA["Rusak Ringan"] + '"></i>Ringan' +
      '<i style="background:' + WARNA["Rusak Sedang"] + '"></i>Sedang' +
      '<i style="background:' + WARNA["Rusak Berat"] + '"></i>Berat</span>' +
      "<span>" + A.ATRIBUSI_PETA + "</span></div>";
  }

  /* ── gaya ──────────────────────────────────────────────────────── */
  const GAYA = [
    "*{box-sizing:border-box}",
    "html,body{margin:0;padding:0;background:#fff}",
    "body{font-family:Arial,Helvetica,sans-serif;font-size:12pt;line-height:1.45;color:#111;",
    "  -webkit-print-color-adjust:exact;print-color-adjust:exact}",
    "@page{size:A4;margin:25.4mm}",
    ".kertas{width:602px;margin:0 auto}",
    ".kertas + .kertas{break-before:page;page-break-before:always}",
    A.GAYA_KOP,
    /* Lampiran BNBA dicetak REBAH: sembilan kolom tidak muat tegak.
       @page bernama didukung Chrome; kalau peramban lain mengabaikannya,
       tabelnya tetap tercetak - cuma lebih rapat. */
    "@page rebah{size:A4 landscape;margin:18mm}",
    ".kertas.rebah{width:948px;page:rebah}",
    "h1.judul{font-size:12pt;font-weight:700;text-align:center;text-decoration:underline;",
    "  margin:10px 0 2px;line-height:1.35}",
    ".sub{font-size:10.5pt;text-align:center;color:#4A5A55;margin-bottom:4px}",
    "p.buka{margin:9px 0 2px;text-align:justify}",
    "h2{font-size:12pt;font-weight:700;margin:10px 0 5px;text-transform:uppercase}",
    ".isi{padding-left:22px}",
    "table.kv{border-collapse:collapse;font-size:11pt;width:100%}",
    "table.kv td{padding:1px 0;vertical-align:top;line-height:1.38}",
    "table.kv td.l{width:206px}",
    "table.kv td.t{width:12px}",
    "table.d{border-collapse:collapse;font-size:10pt;width:100%}",
    "table.d th{background:#F4F7F5;border:1px solid #D8E0DD;padding:5px 6px;font-size:8.5pt;",
    "  font-weight:700;text-transform:uppercase;letter-spacing:.04em;text-align:left}",
    "table.d td{border:1px solid #D8E0DD;padding:3px 6px;vertical-align:top;line-height:1.35}",
    "table.d td.n,table.d th.n{text-align:right}",
    "table.d td.c,table.d th.c{text-align:center}",
    "table.d tr.jml td{background:#F4F7F5;font-weight:700}",
    "table.d tr{break-inside:avoid;page-break-inside:avoid}",
    /* Kepala tabel diulang di tiap halaman. Daftar BNBA bisa belasan
       halaman; tanpa ini hanya halaman pertama yang punya nama kolom. */
    "table.d thead{display:table-header-group}",
    "table.d thead th{border-top:1px solid #D8E0DD}",
    ".angka3{display:flex;border-top:1px solid #D8E0DD;border-bottom:1px solid #D8E0DD;",
    "  margin:4px 0 7px}",
    ".angka3 > div{flex:1;padding:7px 0 7px 14px;border-left:1px solid #D8E0DD}",
    ".angka3 > div:first-child{border-left:0;padding-left:0}",
    ".angka3 s{display:block;text-decoration:none;font-size:8.5pt;letter-spacing:.09em;",
    "  text-transform:uppercase;color:#7F8C88}",
    ".angka3 b{display:block;margin-top:2px;font-size:17pt;font-weight:700;letter-spacing:-.02em}",
    ".angka3 u{font-size:10pt;text-decoration:none;font-weight:400;color:#4A5A55;margin-left:3px}",
    ".leg{display:flex;flex-wrap:wrap;gap:4px 16px;margin-top:6px;font-size:9pt;color:#4A5A55}",
    ".leg span{display:flex;align-items:center;gap:5px}",
    ".leg i{width:9px;height:9px;flex:none}",
    ".bil{height:7px;background:#F4F7F5;overflow:hidden;display:flex}",
    ".bil i{height:100%}",
    ".pt{width:100%;height:auto;display:block}",
    /* Gaya peta ditulis di sini, bukan diambil dari dokumen JITUPASNA:
       peta di sana satu penanda di tengah, peta di sini sebaran titik.
       Yang dipakai bersama adalah MESIN-nya (ubin, proyeksi, skala). */
    ".peta-blok{display:flex;gap:8px;break-inside:avoid;page-break-inside:avoid}",
    ".peta{position:relative;overflow:hidden;border:1px solid #111;background:#2b2b2b}",
    ".peta img.ubin{position:absolute;width:256px;height:256px;max-width:none;display:block}",
    ".peta .bayang{text-shadow:0 0 4px rgba(0,0,0,.95),0 0 2px rgba(0,0,0,.95)}",
    ".peta .ttk{position:absolute;width:9px;height:9px;margin:-4.5px 0 0 -4.5px;",
    "  border-radius:50%;border:1px solid rgba(0,0,0,.55);box-sizing:border-box}",
    ".peta .tanda{position:absolute;left:50%;top:50%;width:0;height:0}",
    ".peta .tanda.kunci i{position:absolute;left:-13px;top:-13px;width:26px;height:26px;",
    "  border-radius:50%;border:2px solid #fff;box-sizing:border-box}",
    ".peta .tanda.kunci b{position:absolute;left:-2.6px;top:-2.6px;width:5.2px;",
    "  height:5.2px;border-radius:50%;background:#D8443A}",
    ".peta .skala{position:absolute;left:10px;bottom:9px;color:#fff;font-size:8pt}",
    ".peta .skala i{position:relative;display:block;height:8px;border:1px solid #fff;",
    "  border-top:0;margin-bottom:1px}",
    ".peta .skala s{display:none}",
    ".peta .utara{position:absolute;right:9px;top:7px;color:#fff;font-size:8pt;",
    "  text-align:center;line-height:1}",
    ".peta .utara svg{width:9px;height:12px;display:block;margin:0 auto 1px}",
    ".peta .nama{position:absolute;left:10px;top:7px;color:#fff;font-size:8.5pt;",
    "  font-weight:700}",
    ".peta .nama.tgh{left:0;right:0;text-align:center}",
    ".peta-kaki{display:flex;justify-content:space-between;margin-top:3px;",
    "  font-size:8.5pt;color:#7F8C88}",
    ".peta-kaki i{display:inline-block;width:8px;height:8px;border-radius:50%;",
    "  margin:0 4px 0 10px;vertical-align:0}",
    ".peta-kaki span:first-child i:first-child{margin-left:0}",
    /* Koordinat harus muat satu baris: "-8.1701, 113.8824" perlu ~130px,
       dan di kolom 120px ia patah jadi dua baris di SETIAP baris tabel. */
    "table.d td.koor{white-space:nowrap;font-size:9pt}",
    ".nota{font-size:9pt;color:#7F8C88;line-height:1.4;margin-top:3px}",
    /* Jarak tanda tangan sedikit lebih rapat daripada dokumen per rumah:
       susunan barisnya tetap sama persis, yang berubah hanya selanya,
       dan itulah yang menentukan muat atau tidaknya di halaman yang
       sama dengan Penutup. */
    ".ttd{margin-top:12px;text-align:right;break-inside:avoid;page-break-inside:avoid}",
    ".ttd .sela{height:14px}",
    ".ttd .sela.lebar{height:42px}",
    /* "section{break-inside:avoid}" sengaja TIDAK dipakai: begitu sisa
       halaman kurang sedikit, satu bagian utuh dilempar ke halaman
       berikutnya dan sisa halaman sebelumnya terbuang. Yang dijaga
       cukup judulnya saja supaya tidak tertinggal sendirian. */
    "h2{break-after:avoid;page-break-after:avoid}",
    "table.d{break-inside:auto}"
  ].join("\n");

  /* ── penyusun ──────────────────────────────────────────────────── */
  function barisKV(pasang) {
    return '<table class="kv">' + pasang.map(function (q) {
      return "<tr><td class='l'>" + esc(q[0]) + "</td><td class='t'>:</td><td>" +
        (q[1] == null ? "-" : q[1]) + "</td></tr>";
    }).join("") + "</table>";
  }

  function html(it, narasi) {
    const semua = (typeof allData !== "undefined" && Array.isArray(allData)) ? allData : [];
    const baris = kelompok(it, semua);
    const h = himpun(baris);
    const w = A.waktuLaporan(it);
    const N = h.n;
    const dinilai = N - h.belumDinilai;
    const persen = function (x) {
      return N ? (x / N * 100).toFixed(1).replace(".", ",") + "%" : "0%";
    };

    /* I. identitas */
    const ident = barisKV([
      ["Jenis Bencana", esc(it.bencana || "-")],
      /* Tanggal ASESMEN, bukan tanggal bencananya: formulir belum
         punya isian tanggal kejadian, dan yang direkam dateObj adalah
         waktu pengkajian tiap rumah. */
      ["Tanggal Asesmen", esc(rentangTanggal(h))],
      ["Desa / Kelurahan", esc(A.wilayah(it))],
      ["Kecamatan", esc(it.kec || "-")],
      ["Jumlah Dusun Terdampak", Object.keys(h.dusun).length + " dusun"],
      ["Sektor / Sub Sektor", esc((it.sektor || "-") + " / " + (it.subsektor || "-"))]
    ]);

    /* II. ringkasan */
    const susun = (function () {
      const W = 580, t = 16, sela = 3;
      const urut = TINGKAT.map(function (q) { return [q[0], h.tingkat[q[0]]]; });
      if (h.belumDinilai) urut.push(["Belum dinilai", h.belumDinilai]);
      const isi = urut.filter(function (q) { return q[1]; });
      const pakai = W - sela * Math.max(0, isi.length - 1);
      let x = 0, svg = '<svg class="pt" viewBox="0 0 ' + W + " " + t + '">';
      isi.forEach(function (q) {
        const lw = q[1] / N * pakai;
        svg += '<rect x="' + x.toFixed(1) + '" y="0" width="' + lw.toFixed(1) +
          '" height="' + t + '" fill="' + WARNA_T[q[0]] + '"/>';
        x += lw + sela;
      });
      return svg + "</svg>" +
        '<div class="leg">' + isi.map(function (q) {
          return '<span><i style="background:' + WARNA_T[q[0]] + '"></i>' + esc(q[0]) +
            " \u2014 " + q[1] + " unit (" + persen(q[1]) + ")</span>";
        }).join("") + "</div>";
    })();

    /* III. nilai */
    const nilai = '<table class="d">' +
      "<tr><th class='c'>No</th><th>Tingkat Kerusakan</th><th class='n'>Jumlah Unit</th>" +
      "<th class='n'>Nilai Kerusakan</th></tr>" +
      TINGKAT.slice().reverse().map(function (q, i) {
        return "<tr><td class='c'>" + (i + 1) + "</td><td>" + q[0] + "</td><td class='n'>" +
          h.tingkat[q[0]] + "</td><td class='n'>" + rp(h.nilaiTingkat[q[0]]) + "</td></tr>";
      }).join("") +
      "<tr class='jml'><td class='c'></td><td>Jumlah Kerusakan</td><td class='n'>" + dinilai +
      "</td><td class='n'>" + rp(h.kerusakan) + "</td></tr>" +
      "<tr><td class='c'></td><td>Nilai Kerugian</td><td class='n'></td><td class='n'>" +
      rp(h.kerugian) + "</td></tr>" +
      "<tr class='jml'><td class='c'></td><td>Total Kerusakan dan Kerugian</td>" +
      "<td class='n'></td><td class='n'>" + rp(h.kerusakan + h.kerugian) + "</td></tr></table>";

    /* IV. dusun */
    const dusunUrut = Object.keys(h.dusun).sort(function (a, b) {
      return h.dusun[b].n - h.dusun[a].n;
    });
    const maksDusun = dusunUrut.length ? h.dusun[dusunUrut[0]].n : 1;
    const tblDusun = '<table class="d">' +
      "<tr><th class='c'>No</th><th>Dusun / Jalan</th>" +
      TINGKAT.map(function (q) { return "<th class='n'>" + q[0] + "</th>"; }).join("") +
      "<th class='n'>Jumlah</th><th style='width:140px'>Proporsi</th></tr>" +
      dusunUrut.map(function (d, i) {
        const q = h.dusun[d];
        return "<tr><td class='c'>" + (i + 1) + "</td><td>" + esc(d) + "</td>" +
          TINGKAT.map(function (x) { return "<td class='n'>" + q[x[0]] + "</td>"; }).join("") +
          "<td class='n'>" + q.n + "</td><td><div class='bil' style='width:" +
          (q.n / maksDusun * 100).toFixed(1) + "%'>" +
          TINGKAT.map(function (x) {
            return q[x[0]] ? "<i style='flex:" + q[x[0]] + ";background:" +
              WARNA_T[x[0]] + "'></i>" : "";
          }).join("") + "</div></td></tr>";
      }).join("") +
      "<tr class='jml'><td class='c'></td><td>Jumlah</td>" +
      TINGKAT.map(function (x) { return "<td class='n'>" + h.tingkat[x[0]] + "</td>"; }).join("") +
      "<td class='n'>" + N + "</td><td></td></tr></table>";

    /* VI. anatomi */
    const anat = Object.keys(h.bagian).sort(function (a, b) { return h.bagian[b] - h.bagian[a]; });
    const maksAnat = anat.length ? h.bagian[anat[0]] : 1;
    const tblAnat = anat.length ? '<table class="d">' +
      "<tr><th>Bagian Rumah</th><th class='n'>Jumlah Rumah</th><th style='width:210px'></th></tr>" +
      anat.map(function (b) {
        return "<tr><td>" + esc(b) + "</td><td class='n'>" + h.bagian[b] + "</td>" +
          "<td><div class='bil'><i style='width:" + (h.bagian[b] / maksAnat * 100).toFixed(1) +
          "%;background:#4A5A55'></i></div></td></tr>";
      }).join("") + "</table>" : "";

    /* VII. material */
    const mat = Object.keys(h.material).sort(function (a, b) { return h.material[b] - h.material[a]; });
    const tblMat = mat.length ? '<table class="d">' +
      "<tr><th class='c'>No</th><th>Jenis Material</th><th class='n'>Volume</th></tr>" +
      mat.map(function (m, i) {
        return "<tr><td class='c'>" + (i + 1) + "</td><td>" + esc(m) + "</td><td class='n'>" +
          Number(h.material[m]).toLocaleString("id-ID") + "</td></tr>";
      }).join("") + "</table>" : "";

    /* lampiran BNBA */
    const lamp = baris.slice().sort(function (a, b) {
      const x = String(a.jalandusun || ""), y = String(b.jalandusun || "");
      return x === y ? String(a.nama || "").localeCompare(String(b.nama || "")) : x.localeCompare(y);
    });
    const tblBnba = '<table class="d"><thead>' +
      "<tr><th class='c' style='width:34px'>No</th><th style='width:180px'>Nama Kepala Keluarga</th>" +
      "<th style='width:150px'>Dusun / Jalan</th><th class='c' style='width:56px'>RT/RW</th>" +
      "<th style='width:96px'>Tingkat Kerusakan</th><th>Bagian yang Rusak</th>" +
      "<th class='n' style='width:104px'>Nilai Kerusakan</th>" +
      "<th class='c koor' style='width:138px'>Koordinat</th></tr></thead><tbody>" +
      lamp.map(function (d, i) {
        const la = Number(d.lat), lo = Number(d.lng);
        const koor = (!isNaN(la) && !isNaN(lo) && la && lo)
          ? la.toFixed(4) + ", " + lo.toFixed(4) : "-";
        return "<tr><td class='c'>" + (i + 1) + "</td><td>" + esc(d.nama || "-") + "</td>" +
          "<td>" + esc(ada(d.jalandusun) ? d.jalandusun : "-") + "</td>" +
          "<td class='c'>" + esc((d.rt || "-") + "/" + (d.rw || "-")) + "</td>" +
          "<td>" + esc(tingkatDari(d.kerusakan)) + "</td>" +
          "<td>" + esc(ada(d.bagianRusak) ? d.bagianRusak : "-") + "</td>" +
          "<td class='n'>" + rp(d.nilaiKerusakan) + "</td>" +
          "<td class='c koor'>" + koor + "</td></tr>";
      }).join("") +
      "<tr class='jml'><td class='c'></td><td colspan='5'>Jumlah seluruh rumah terdampak</td>" +
      "<td class='n'>" + rp(h.kerusakan) + "</td><td class='c'>" + h.titik.length +
      " titik</td></tr></tbody></table>";

    const bagian = [];
    bagian.push(["Identitas Kejadian", '<div class="isi">' + ident + "</div>"]);
    bagian.push(["Ringkasan Dampak", '<div class="isi">' +
      '<div class="angka3">' +
      "<div><s>Rumah terdampak</s><b>" + N + "<u>unit</u></b></div>" +
      "<div><s>Kepala keluarga</s><b>" + N + "<u>KK</u></b></div>" +
      "<div><s>Jiwa terdampak</s><b>" + h.jiwa + "<u>jiwa</u></b></div></div>" +
      susun +
      (h.belumDinilai ? '<p class="nota">' + h.belumDinilai + " rumah belum dinilai tingkat " +
        "kerusakannya, sehingga belum masuk hitungan nilai kerusakan.</p>" : "") +
      "</div>"]);
    bagian.push(["Nilai Kerusakan dan Kerugian", '<div class="isi">' + nilai +
      '<p class="nota">Nilai tiap tingkat adalah jumlah nilai kerusakan rumah-rumah ' +
      "pada tingkat itu; rincian per rumah ada di Lampiran I.</p></div>"]);
    bagian.push(["Sebaran Dampak Menurut Dusun", '<div class="isi">' + tblDusun + "</div>"]);
    const gbrPeta = peta(h, it, 580, 196);
    if (gbrPeta) {
      bagian.push(["Peta Sebaran Kerusakan", '<div class="isi">' + gbrPeta +
        '<p class="nota">Satu titik mewakili satu rumah terdampak; warnanya mengikuti ' +
        "tingkat kerusakan. Titik diambil dari koordinat yang direkam petugas saat " +
        "pengkajian \u2014 " + h.titik.length + " dari " + N + " rumah punya koordinat. " +
        "Perbesaran citra dipilih otomatis: serapat mungkin selama seluruh titik " +
        "masih muat.</p></div>"]);
    }
    if (tblAnat) {
      bagian.push(["Bagian Rumah yang Mengalami Kerusakan", '<div class="isi">' + tblAnat +
        '<p class="nota">Satu rumah dapat mengalami kerusakan pada beberapa bagian ' +
        "sekaligus, sehingga jumlahnya dapat melebihi " + N + ".</p></div>"]);
    }
    if (tblMat) {
      bagian.push(["Kebutuhan Bantuan Stimulan", '<div class="isi">' + tblMat + "</div>"]);
    }
    /* Pengkajian Dampak ditaruh SESUDAH seluruh angka dan SEBELUM
       penutup - urutan yang sama dengan dokumen JITUPASNA per rumah,
       supaya pembaca sudah melihat datanya sebelum membaca simpulannya. */
    if (narasi && String(narasi).trim()) {
      const alinea = String(narasi).split(/\r?\n+/)
        .map(function (p) { return p.trim(); }).filter(Boolean);
      bagian.push(["Pengkajian Dampak", '<div class="isi">' +
        alinea.map(function (p, i) {
          return '<p class="buka" style="margin:' + (i ? "6px" : "0") + ' 0 0">' +
            esc(p) + "</p>";
        }).join("") + "</div>"]);
    }
    bagian.push(["Penutup", '<div class="isi"><p class="buka" style="margin-top:0">' +
      "Demikian laporan ini disusun berdasarkan hasil pengkajian di lapangan untuk " +
      "menjadikan periksa dan mohon petunjuk lebih lanjut.</p></div>" +
      '<div class="ttd"><div>Jember, ' + esc(w.tanggal) + "</div>" +
      '<div class="sela"></div><div>Dilaporkan oleh,</div>' +
      "<div>Bidang Rehabilitasi dan Rekonstruksi BPBD Kabupaten Jember</div>" +
      '<div class="sela lebar"></div><div>Ttd.</div></div>']);

    const ROMAWI = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
    const badan = bagian.map(function (b, i) {
      return "<section><h2>" + ROMAWI[i] + ". &nbsp;" + esc(b[0]) + "</h2>" + b[1] + "</section>";
    }).join("");

    return "<!doctype html><html lang=id><head><meta charset=utf-8><title>" +
      esc(namaBerkas(it)) + "</title><style>" + GAYA + "</style></head><body>" +
      '<div class="kertas">' + A.KOP +
      '<h1 class="judul">LAPORAN HASIL PENGKAJIAN KEBUTUHAN PASCA BENCANA<br>' +
      "KEJADIAN MASIF</h1>" +
      '<p class="buka">Mohon izin dengan hormat, dilaporkan hasil kegiatan Pengkajian ' +
      "Kebutuhan Pasca Bencana (JITUPASNA) atas kejadian bencana yang berdampak pada " +
      "banyak rumah dalam satu wilayah, sebagai berikut:</p>" + badan + "</div>" +
      '<div class="kertas rebah">' +
      '<h1 class="judul" style="margin-top:0">LAMPIRAN I<br>' +
      "DAFTAR RUMAH TERDAMPAK <i>BY NAME BY ADDRESS</i></h1>" +
      '<div class="sub">' + esc(it.bencana || "-") + " \u00b7 " + esc(A.wilayah(it)) +
      ", Kecamatan " + esc(it.kec || "-") + " \u00b7 asesmen " +
      esc(rentangTanggal(h)) + "</div>" +
      '<p class="nota" style="margin:0 0 7px">Daftar ini dihimpun otomatis dari ' +
      "laporan pengkajian yang sudah masuk pada kejadian yang sama \u2014 disaring " +
      "menurut jenis bencana, desa, kecamatan, dan rentang tanggal asesmen.</p>" +
      tblBnba + "</div></body></html>";
  }

  /* ── bahan untuk ringkasan AI ────────────────────────────────────
     Hanya angka gabungan. Tidak ada nama, NIK, alamat rumah, maupun
     koordinat: untuk menyusun alinea dampak semua itu tidak diperlukan,
     dan identitas warga tidak perlu keluar dari aplikasi. */
  function bahanRingkas(h, it) {
    const dusun = Object.keys(h.dusun).sort(function (a, b) {
      return h.dusun[b].n - h.dusun[a].n;
    }).slice(0, 8).map(function (d) { return { nama: d, jumlah: h.dusun[d].n }; });
    const bagian = Object.keys(h.bagian).sort(function (a, b) {
      return h.bagian[b] - h.bagian[a];
    }).slice(0, 8).map(function (b) { return { nama: b, jumlah: h.bagian[b] }; });
    const material = Object.keys(h.material).sort(function (a, b) {
      return h.material[b] - h.material[a];
    }).slice(0, 8).map(function (m) { return { nama: m, jumlah: h.material[m] }; });
    return {
      bencana: it.bencana || "", desa: A.wilayah(it), kecamatan: it.kec || "",
      tanggal: rentangTanggal(h), jumlahRumah: h.n, jiwa: h.jiwa,
      belumDinilai: h.belumDinilai,
      nilaiKerusakan: h.kerusakan, nilaiKerugian: h.kerugian,
      tingkat: TINGKAT.map(function (t) {
        return { nama: t[0], jumlah: h.tingkat[t[0]], nilai: h.nilaiTingkat[t[0]] };
      }),
      dusun: dusun, bagian: bagian, material: material
    };
  }

  function alamatGas() {
    if (typeof window.DATA_URL === "string" && window.DATA_URL) return window.DATA_URL;
    try { if (typeof DATA_URL === "string" && DATA_URL) return DATA_URL; } catch (e) {}
    return "";
  }

  /* Galat peramban berbahasa Inggris tidak boleh tampil apa adanya di
     jendela yang dibaca petugas. Dipastikan juga berakhir dengan titik,
     supaya tidak menyatu dengan kalimat ajakan sesudahnya. */
  function pesanGagal(e) {
    let t;
    if (e && e.name === "AbortError") t = "Penyusunan terlalu lama";
    else if (e && /failed to fetch|network|load failed/i.test(e.message || "")) {
      t = "Tidak bisa menghubungi server";
    } else t = (e && e.message) ? String(e.message) : "Ringkasan gagal disusun";
    t = t.trim();
    return /[.!?]$/.test(t) ? t : t + ".";
  }

  /* saatHenti (opsional) menerima AbortController-nya, supaya tombol
     Batal di layar tunggu bisa menghentikan permintaan yang sedang
     berjalan - bukan sekadar menyembunyikan layarnya. */
  async function mintaNarasi(h, it, saatHenti) {
    const url = alamatGas();
    if (!url) throw new Error("Alamat server tidak ditemukan.");
    const henti = new AbortController();
    if (typeof saatHenti === "function") saatHenti(henti);
    const jam = setTimeout(function () { henti.abort(); }, 90000);
    let jawab;
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "ringkasDampak", ringkas: bahanRingkas(h, it) }),
        signal: henti.signal
      });
      jawab = await res.json();
    } finally { clearTimeout(jam); }
    if (!jawab || jawab.status !== "success" || !jawab.data || !jawab.data.teks) {
      const pesan = (jawab && jawab.message) || "Tidak ada jawaban dari server.";
      /* Pesan ini sering muncul kalau GAS belum di-deploy ulang - lebih
         berguna daripada "aksi tidak dikenal". */
      throw new Error(/tidak dikenal|unknown/i.test(pesan)
        ? "Server belum mengenal aksi ringkasan dampak. Deploy ulang GAS GABUNGAN versi terbaru."
        : pesan);
    }
    return String(jawab.data.teks);
  }

  /* ── layar tunggu ────────────────────────────────────────────────
     Satu-satunya hal di layar selama penyusunan berjalan. Menahan
     setiap klik (tirainya menutup seluruh jendela) dan setiap tombol
     papan ketik, supaya tidak ada yang terpencet tanpa sengaja. */
  function tungguLayar(jumlahRumah) {
    const bungkus = document.createElement("div");
    bungkus.id = "rkmd-tunggu";
    bungkus.innerHTML =
      '<div class="rkmd-tirai"></div>' +
      '<div class="rkmd-kotak" role="alertdialog" aria-busy="true" ' +
        'aria-label="Menyusun pengkajian dampak">' +
        "<b>Menyusun Pengkajian Dampak</b>" +
        '<div class="rkmd-bilah"></div>' +
        '<div class="rkmd-tahap" aria-live="polite"></div>' +
        '<button type="button">Batal</button>' +
      "</div>";
    document.body.appendChild(bungkus);

    const tahap = bungkus.querySelector(".rkmd-tahap");
    const tbBatal = bungkus.querySelector("button");
    let henti = null, dibatalkan = false;

    /* Kalimatnya hanya menyebut waktu yang memang sudah lewat. Tidak
       ada tebakan tentang apa yang sedang dikerjakan server - yang
       tidak bisa kita ketahui dari sini. */
    function kalimat(d) {
      if (d < 6) {
        return "Mengirim angka gabungan dari " + jumlahRumah +
          " rumah terdampak\u2026";
      }
      if (d < 20) return "Menunggu jawaban layanan AI\u2026";
      if (d < 50) return "Masih diproses \u2014 penyusunan bisa memakan hampir satu menit.";
      return "Sudah " + d + " detik. Batas tunggunya 90 detik.";
    }
    const mulai = Date.now();
    tahap.textContent = kalimat(0);
    const detak = setInterval(function () {
      tahap.textContent = kalimat(Math.round((Date.now() - mulai) / 1000));
    }, 1000);

    function batalkan() {
      if (dibatalkan) return;
      dibatalkan = true;
      tbBatal.disabled = true;
      tbBatal.textContent = "Membatalkan\u2026";
      if (henti) { try { henti.abort(); } catch (x) {} }
    }
    tbBatal.addEventListener("click", batalkan);

    /* Tab dan Enter yang lolos bisa menekan tombol di balik tirai,
       jadi semuanya ditelan. Escape satu-satunya yang berlaku, dan
       artinya sama dengan menekan Batal. */
    const kunciPapan = function (e) {
      if (e.type === "keydown" && e.key === "Escape") batalkan();
      e.preventDefault();
      e.stopPropagation();
    };
    const jenisTombol = ["keydown", "keypress", "keyup"];
    jenisTombol.forEach(function (n) {
      document.addEventListener(n, kunciPapan, true);
    });

    return {
      /* Dipasang belakangan oleh mintaNarasi; kalau Batal sudah
         ditekan sebelum permintaannya berangkat, langsung dihentikan. */
      pakaiHenti: function (c) {
        henti = c;
        if (dibatalkan) { try { c.abort(); } catch (x) {} }
      },
      dibatalkan: function () { return dibatalkan; },
      tutup: function () {
        clearInterval(detak);
        jenisTombol.forEach(function (n) {
          document.removeEventListener(n, kunciPapan, true);
        });
        bungkus.remove();
      }
    };
  }

  /* ── jendela tinjauan ────────────────────────────────────────────
     Alinea buatan mesin tidak boleh langsung masuk dokumen yang
     ditandatangani. Petugas membacanya dulu, boleh menyunting, boleh
     meminta susunan baru, boleh mencetak tanpa bagian ini. */
  function tinjau(teksAwal, saatUlang, pesan) {
    return new Promise(function (selesai) {
      /* true selagi "Susun ulang" berjalan - selama itu jendelanya
         tidak boleh ditutup dan tidak ada tombol yang boleh menekan. */
      let kerja = false;
      const lama = document.getElementById("rkmd-tinjau");
      if (lama) lama.remove();
      const bungkus = document.createElement("div");
      bungkus.id = "rkmd-tinjau";
      bungkus.innerHTML =
        '<div class="rkmd-tirai"></div>' +
        '<div class="rkmd-kotak" role="dialog" aria-modal="true" aria-label="Tinjau pengkajian dampak">' +
          '<div class="rkmd-kep"><b>Pengkajian Dampak</b>' +
          "<s>" + (pesan ? esc(pesan)
            : "Draf susunan AI dari angka laporan \u2014 periksa dan sunting sebelum dipakai") +
          "</s></div>" +
          '<textarea class="rkmd-isi" spellcheck="false"></textarea>' +
          '<div class="rkmd-nota">Hanya angka gabungan yang dikirim ke layanan AI. ' +
          "Nama, NIK, alamat, dan koordinat warga tidak ikut.</div>" +
          '<div class="rkmd-tombol">' +
            '<button type="button" data-aksi="tanpa" class="rkmd-samar">Cetak tanpa bagian ini</button>' +
            '<button type="button" data-aksi="ulang" class="rkmd-samar">Susun ulang</button>' +
            '<button type="button" data-aksi="pakai" class="rkmd-utama">Pakai &amp; cetak</button>' +
          "</div>" +
        "</div>";
      document.body.appendChild(bungkus);
      const ta = bungkus.querySelector(".rkmd-isi");
      ta.value = teksAwal || "";
      if (pesan) {
        ta.placeholder = "Tulis alinea Pengkajian Dampak di sini, atau tekan " +
          "Susun ulang untuk mencoba lagi.";
        bungkus.querySelector(".rkmd-kep s").style.color = "var(--rk-merah)";
      }
      setTimeout(function () { ta.focus(); }, 30);

      const tutup = function (hasil) {
        document.removeEventListener("keydown", tombol, true);
        bungkus.remove();
        selesai(hasil);
      };
      const tombol = function (e) { if (e.key === "Escape" && !kerja) tutup({ aksi: "batal" }); };
      document.addEventListener("keydown", tombol, true);
      bungkus.querySelector(".rkmd-tirai").addEventListener("click", function () {
        if (!kerja) tutup({ aksi: "batal" });
      });
      bungkus.querySelectorAll("button").forEach(function (b) {
        b.addEventListener("click", async function () {
          const aksi = b.getAttribute("data-aksi");
          if (kerja) return;
          if (aksi === "ulang") {
            /* Bukan cuma tombol ini yang dimatikan. Kalau "Pakai &
               cetak" lolos di tengah jalan, dokumen tercetak dengan
               alinea LAMA sementara yang baru masih dalam perjalanan. */
            kerja = true;
            const semuaTb = bungkus.querySelectorAll("button");
            semuaTb.forEach(function (x) { x.disabled = true; });
            ta.readOnly = true;
            b.textContent = "Menyusun\u2026";
            const ket = bungkus.querySelector(".rkmd-kep s");
            const bilah = document.createElement("div");
            bilah.className = "rkmd-bilah";
            ket.parentNode.appendChild(bilah);
            try {
              ta.value = await saatUlang();
              ket.textContent = "Draf susunan AI dari angka laporan \u2014 " +
                "periksa dan sunting sebelum dipakai";
              ket.style.color = "";
            } catch (e) {
              ket.textContent = pesanGagal(e) +
                " Anda bisa menulis sendiri atau mencoba lagi.";
              ket.style.color = "var(--rk-merah)";
            }
            bilah.remove();
            ta.readOnly = false;
            semuaTb.forEach(function (x) { x.disabled = false; });
            b.textContent = "Susun ulang";
            kerja = false;
            return;
          }
          tutup({ aksi: aksi, teks: ta.value });
        });
      });
    });
  }

  function namaBerkas(it) {
    const bagian = ["JITUPASNA MASIF", String(it.bencana || "").toUpperCase(),
      String(it.desakelurahan || "").toUpperCase(), String(it.kec || "").toUpperCase()];
    return bagian.filter(Boolean).join(" - ").replace(/[\\/:*?"<>|]/g, "");
  }

  function susunDanCetak(it, narasi) {
    let dok;
    try {
      dok = html(it, narasi);
    } catch (e) {
      console.error("[dok masif] gagal menyusun:", e);
      try { customAlert("Dokumen gagal disusun: " + (e && e.message ? e.message : e), "warning"); } catch (x) {}
      return;
    }
    J.cetakHtml(dok, namaBerkas(it));
  }

  /* Penjaga: satu penyusunan pada satu waktu. Tanpa ini, klik kedua
     pada Cetak Laporan mengirim permintaan kedua dan membuang jendela
     tinjauan yang pertama - janjinya menggantung selamanya. */
  let sibuk = false;

  async function cetak(idx) {
    if (sibuk) return;
    sibuk = true;
    try { return await cetakInti(idx); }
    finally { sibuk = false; }
  }

  async function cetakInti(idx) {
    const semua = (typeof allData !== "undefined" && Array.isArray(allData)) ? allData : [];
    const it = semua.find(function (d) { return String(d.idx) === String(idx); });
    if (!it) return;

    /* Tanpa koneksi dokumen tetap dicetak - hanya tanpa Pengkajian
       Dampak, aturan yang sama dengan bagian lain yang datanya kosong. */
    if (!navigator.onLine) {
      try {
        customAlert("Sedang offline \u2014 dokumen dicetak tanpa bagian Pengkajian Dampak.",
          "info", "Laporan kejadian masif");
      } catch (x) {}
      susunDanCetak(it, "");
      return;
    }

    const anggota = kelompok(it, semua);
    const h = himpun(anggota);
    const layar = tungguLayar(anggota.length);
    let teks = "", pesan = "";
    try {
      teks = await mintaNarasi(h, it, layar.pakaiHenti);
    } catch (e) {
      /* Gagal BUKAN berarti langsung cetak tanpa bagian ini: 503 dari
         Gemini itu sesaat, dan petugas yang ke lapangan juga berhak
         menulis alineanya sendiri. Jendelanya tetap dibuka. */
      pesan = (layar.dibatalkan() ? "Penyusunan dibatalkan." : pesanGagal(e)) +
        " Anda bisa menulis sendiri, mencoba lagi, atau mencetak tanpa bagian ini.";
    } finally {
      /* Layar tunggu dibuang SEBELUM jendela tinjauan muncul - kalau
         tidak, tirainya yang menadah klik masih menutupi tombolnya. */
      layar.tutup();
    }

    const hasil = await tinjau(teks, function () { return mintaNarasi(h, it); }, pesan);
    if (!hasil || hasil.aksi === "batal") return;
    susunDanCetak(it, hasil.aksi === "pakai" ? hasil.teks : "");
  }

  return { cetak: cetak, html: html, namaBerkas: namaBerkas,
    kelompok: kelompok, jumlah: jumlah, himpun: himpun,
    bahanRingkas: bahanRingkas, mintaNarasi: mintaNarasi };
})();
