
/* ══════════════════════════════════════════════════════════════════════
   LEMBAR REPORTS: PENGGAMBAR
   ══════════════════════════════════════════════════════════════════════
   renderReportCharts() tetap yang menghitung; hasilnya diserahkan ke sini
   lewat window.rkLukisReports(). Semua warna ditulis sebagai var(--rk-*),
   jadi pergantian tema tidak memerlukan penggambaran ulang.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const $ = function (id) { return document.getElementById(id); };
  const fmt = function (n) { return Number(n || 0).toLocaleString("id-ID"); };
  const esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  const persen = function (n, total) { return total ? Math.round(n / total * 100) + "%" : "0%"; };
  const kosong = function (teks) { return '<p class="rkr-kosong">' + teks + "</p>"; };

  const WARNA_JENIS = {
    "Cuaca Ekstrem": "var(--rk-j1)", "Angin Kencang": "var(--rk-j1)",
    "Kebakaran": "var(--rk-j2)", "Tanah Longsor": "var(--rk-j3)",
    "Banjir": "var(--rk-j4)", "Gempa Bumi": "var(--rk-j5)"
  };
  /* Dulu dimulai dari --rk-j6 lalu --rk-r2. Setelah tangga kerusakan
     jadi merah, keduanya sewarna dengan tangga itu - jadi jenis bencana
     ketujuh akan tampak seperti tingkat kerusakan. Diganti j7 & j8. */
  const CADANGAN = ["var(--rk-j7)", "var(--rk-j8)", "var(--rk-tipis)", "var(--rk-sedang)"];

  const TINGKAT = [
    ["Rusak Ringan", "Ringan", "var(--rk-r1)"],
    ["Rusak Sedang", "Sedang", "var(--rk-r2)"],
    ["Rusak Berat", "Berat", "var(--rk-r3)"]
  ];

  /* Status penanganan. Teal = selesai, amber = sedang berjalan, batu =
     belum mulai. Sengaja BUKAN merah: merah sudah dipakai tangga tingkat
     kerusakan di ubin sebelahnya, dan satu warna tidak boleh berarti dua
     hal dalam satu layar. */
  const STATUS = [
    ["Tuntas", "var(--rk-laut)"],
    ["Menunggu Monitoring", "var(--rk-emas)"],
    ["Menunggu Penyaluran", "var(--rk-sedang)"]
  ];

  /* Ikonnya sama dengan yang dipakai penanda peta, supaya satu jenis
     bencana punya satu rupa di seluruh aplikasi. */
  const IKON_JENIS = {
    "Cuaca Ekstrem": "storm", "Angin Kencang": "storm",
    "Kebakaran": "local_fire_department", "Banjir": "flood",
    "Tanah Longsor": "landslide", "Gempa Bumi": "earthquake",
    "Gunung Meletus": "volcano", "Tsunami": "tsunami",
    "Kegagalan Teknologi": "engineering"
  };
  const ikonJenis = function (n) {
    return IKON_JENIS[String(n == null ? "" : n).trim()] || "crisis_alert";
  };

  function legenda(item) {
    return '<div class="rkr-leg">' + item.map(function (x) {
      return '<span><i style="background:' + x.warna + '"></i>' + esc(x.nama) +
        (x.nilai != null ? " <b>" + fmt(x.nilai) + "</b>" : "") +
        (x.catatan ? " <s>" + x.catatan + "</s>" : "") + "</span>";
    }).join("") + "</div>";
  }

  /* Satu baris batang. potongan = [{n, warna}] - satu potongan untuk batang
     tunggal, beberapa untuk batang bertumpuk. */
  function batang(label, total, maks, potongan, ket, tebal) {
    const lebar = maks ? Math.max(total ? 1.5 : 0, total / maks * 100) : 0;
    const isi = potongan.filter(function (p) { return p.n > 0; }).map(function (p) {
      return '<i style="flex:' + p.n + " 1 0;background:" + p.warna + '"></i>';
    }).join("");
    return '<div class="rkr-bar' + (tebal ? " tebal" : "") + '" data-ket="' + esc(ket) + '">' +
      '<span class="l">' + esc(label) + "</span>" +
      '<span class="t"><b style="width:' + lebar.toFixed(2) + '%">' + isi + "</b></span>" +
      '<span class="v">' + fmt(total) + "</span></div>";
  }

  function lukis(d) {
    if (!d) return;

    /* Urutan & warna jenis bencana, dari yang paling sering. Dihitung dari
       sebaran kecamatan karena di sana setiap laporan terhitung sekali. */
    const totJenis = {};
    Object.keys(d.kecamatanMap || {}).forEach(function (k) {
      const j = d.kecamatanMap[k].jenis;
      for (const nama in j) totJenis[nama] = (totJenis[nama] || 0) + j[nama];
    });
    const jenis = Object.keys(totJenis).sort(function (a, b) { return totJenis[b] - totJenis[a]; });
    const warna = {};
    let cad = 0;
    jenis.forEach(function (j) { warna[j] = WARNA_JENIS[j] || CADANGAN[cad++ % CADANGAN.length]; });
    const warnaJ = function (j) { return warna[j] || "var(--rk-tipis)"; };

    const total = d.total || 0;
    const nilaiT = TINGKAT.map(function (t) { return (d.kerusakanMap || {})[t[0]] || 0; });
    const dinilai = nilaiT[0] + nilaiT[1] + nilaiT[2];

    /* Satu baris berbilah, seukuran kolom sempit. potongan = [{n,warna}] */
    function bilah(nama, nilai, maks, potongan, ket, lbl) {
      const isi = potongan.filter(function (p) { return p.n > 0; }).map(function (p) {
        return '<i style="flex:' + p.n + ";background:" + p.warna + '"></i>';
      }).join("");
      const lebar = maks ? Math.max(nilai ? 2 : 0, nilai / maks * 100) : 0;
      return '<div class="rkt-br"' + (lbl ? ' style="--lbl:' + lbl + 'px"' : "") +
        (ket ? ' data-ket="' + esc(ket) + '"' : "") + ">" +
        '<span class="l">' + esc(nama) + "</span>" +
        '<span class="t"><b style="width:' + lebar.toFixed(1) + '%">' + isi + "</b></span>" +
        '<span class="v">' + fmt(nilai) + "</span></div>";
    }
    function legen(daftar) {
      return '<div class="rkt-leg">' + daftar.map(function (x) {
        return '<span><i style="background:' + x.warna + '"></i>' + esc(x.nama) + "</span>";
      }).join("") + "</div>";
    }

    /* ── kepala ── */
    const judul = $("rkr-judul");
    if (judul) {
      judul.textContent = total
        ? "Yang terbaca dari " + fmt(total) + " laporan."
        : "Belum ada laporan yang cocok dengan saringan.";
    }

    /* Saringan tahun. Keadaannya dibaca ulang dari kotak tanggal tiap
       kali lembar digambar, jadi lencananya tidak bisa menyimpang dari
       data yang benar-benar sedang ditampilkan. */
    try { if (window.rkTahun) rkTahun.gambar(); }
    catch (e) { console.error("[reports] saringan tahun:", e); }

    /* Tombol daftar monitoring. Angkanya dihitung dari SELURUH data,
       bukan dari yang lolos saringan: lembarnya memang untuk satu
       kabupaten. Disembunyikan selama belum login - isinya memuat nama,
       alamat, dan nomor telepon warga. */
    (function () {
      const tb = $("rkr-cetak-monitoring"), ket = $("rkr-cetak-ket");
      if (!tb) return;
      let masuk = false;
      try { masuk = (typeof isLoggedIn !== "undefined" && isLoggedIn === true); } catch (e) {}
      const siap = masuk && !!(window.rkDokMonitoring);
      tb.hidden = !siap;
      if (!siap) return;
      let n = 0;
      try {
        const semua = (typeof allData !== "undefined" && Array.isArray(allData)) ? allData : [];
        n = rkDokMonitoring.jumlah(semua);
      } catch (e) { console.error("[reports] hitung monitoring:", e); }
      if (ket) ket.textContent = fmt(n);
      tb.disabled = n === 0;
      /* Kepingnya hanya memuat angka. Seluruh keterangannya - cakupan
         sekabupaten dan bahwa ia di luar saringan - masuk ke title dan
         aria-label, supaya pembaca layar tidak cuma mendengar "Daftar 23". */
      const sebut = n
        ? "Cetak daftar " + fmt(n) + " rumah yang belum dimonitor, seluruh kabupaten, "
          + "tidak mengikuti saringan peta"
        : "Tidak ada rumah yang menunggu monitoring";
      tb.title = sebut;
      tb.setAttribute("aria-label", sebut);
      if (!tb.dataset.pasang) {
        tb.dataset.pasang = "1";
        tb.addEventListener("click", function () {
          try { rkDokMonitoring.cetak(); }
          catch (e) { console.error("[reports] cetak monitoring:", e); }
        });
      }
    })();

    /* ── blok 1: angka pokok ── */
    (function () {
      const eT = $("rkp-total");
      if (eT) eT.textContent = fmt(total);
      const eD = $("rkp-dinilai");
      if (eD) eD.innerHTML = fmt(dinilai) + "<u>/" + fmt(total) + "</u>";
      const jiwaTotal = Object.keys(d.jiwaMap || {}).reduce(function (s, k) {
        return s + d.jiwaMap[k];
      }, 0);
      const eJ = $("rkp-jiwa");
      if (eJ) eJ.textContent = fmt(jiwaTotal);
      const r = $("rkp-rentang");
      if (!r) return;
      const T = d.tren || [];
      const rentang = T.length
        ? (T.length > 1 ? esc(T[0].label) + " &ndash; " + esc(T[T.length - 1].label)
                        : esc(T[0].label))
        : "Semua laporan yang cocok dengan saringan";
      r.innerHTML = rentang + " &middot; sektor Perumahan dan Permukiman, subsektor Perumahan.";
    })();

    /* ── blok 2: status penanganan ── */
    (function () {
      const wadah = $("rkp-cincin"), daftar = $("rkp-status"), ket = $("rkp-cincin-ket");
      if (!wadah) return;
      const sm = d.statusMap || {};
      const jml = STATUS.reduce(function (s, t) { return s + (sm[t[0]] || 0); }, 0);
      if (!jml) {
        wadah.innerHTML = "";
        if (ket) ket.textContent = "Belum ada laporan.";
        if (daftar) daftar.innerHTML = kosong("Belum ada laporan.");
        return;
      }
      const tuntas = sm["Tuntas"] || 0;
      if (ket) {
        ket.textContent = fmt(tuntas) + " dari " + fmt(jml) + " laporan selesai sampai monitoring.";
      }
      const D = 96, tebal = 12, r = (D - tebal) / 2, kel = 2 * Math.PI * r;
      let mulai = 0, busur = "";
      STATUS.forEach(function (t) {
        const n = sm[t[0]] || 0;
        if (!n) return;
        const panjang = n / jml * kel;
        /* dikurangi 4 supaya ada sela antarbusur, tapi tidak sampai hilang
           untuk potongan yang cuma satu-dua laporan */
        const pakai = Math.max(panjang - 4, 1.5);
        busur += '<circle cx="' + D / 2 + '" cy="' + D / 2 + '" r="' + r.toFixed(1) +
          '" fill="none" stroke="' + t[1] + '" stroke-width="' + tebal +
          '" stroke-linecap="round" stroke-dasharray="' + pakai.toFixed(1) + " " +
          (kel - pakai).toFixed(1) + '" stroke-dashoffset="' + (-mulai).toFixed(1) +
          '" transform="rotate(-90 ' + D / 2 + " " + D / 2 + ')"></circle>';
        mulai += panjang;
      });
      wadah.innerHTML = '<svg viewBox="0 0 ' + D + " " + D + '" aria-hidden="true">' +
        '<circle cx="' + D / 2 + '" cy="' + D / 2 + '" r="' + r.toFixed(1) +
        '" fill="none" stroke="var(--rk-muka)" stroke-width="' + tebal + '"></circle>' +
        busur + "</svg>";
      if (daftar) {
        daftar.innerHTML = STATUS.map(function (t) {
          const n = sm[t[0]] || 0;
          return '<div class="rkt-sbar" data-ket="' + esc(t[0] + " — " + fmt(n) + " laporan (" +
            persen(n, jml) + ")") + '"><i style="background:' + t[1] + '"></i><span>' +
            esc(t[0]) + "</span><b>" + fmt(n) + "</b></div>";
        }).join("");
      }
    })();

    /* ── blok 3: beban per kecamatan ── */
    (function () {
      const wadah = $("rkr-kecamatan");
      if (!wadah) return;
      const urut = Object.keys(d.kecamatanMap || {})
        .map(function (k) { return [k, d.kecamatanMap[k]]; })
        .sort(function (a, b) { return b[1].total - a[1].total; }).slice(0, 10);
      if (!urut.length) { wadah.innerHTML = kosong("Belum ada laporan."); return; }
      const maks = urut[0][1].total;
      const dipakai = jenis.filter(function (j) {
        return urut.some(function (e) { return e[1].jenis[j]; });
      });
      wadah.innerHTML = urut.map(function (e) {
        const js = dipakai.filter(function (j) { return e[1].jenis[j]; });
        return bilah(e[0], e[1].total, maks,
          js.map(function (j) { return { n: e[1].jenis[j], warna: warnaJ(j) }; }),
          e[0] + " — " + fmt(e[1].total) + " laporan" +
            js.map(function (j) { return "\n" + j + ": " + fmt(e[1].jenis[j]); }).join(""));
      }).join("") +
        legen(dipakai.map(function (j) { return { nama: j, warna: warnaJ(j) }; }));
    })();

    /* ── blok 4: tren ── */
    (function () {
      const wadah = $("rkr-tren");
      if (!wadah) return;
      const T = d.tren || [];
      if (!T.length) {
        wadah.innerHTML = kosong("Belum ada laporan bertanggal pada saringan ini.");
        return;
      }
      const n = T.length;
      const maks = Math.max.apply(null, T.map(function (t) { return t.count; }));
      let iPuncak = 0;
      T.forEach(function (t, i) { if (t.count === maks && !iPuncak) iPuncak = i; });

      /* Label bulanan membawa tahun ("Feb 2025"). Kalau seluruh deret masih
         di tahun yang sama, tahunnya dibuang - di kolom selebar ini
         tulisannya pasti terpotong di tengah kata. */
      const tahun = (String(T[0].label).match(/\s(\d{4})$/) || [])[1];
      const seTahun = tahun && T.every(function (t) {
        return String(t.label).slice(-5) === " " + tahun;
      });
      const lbl = function (t) {
        return seTahun ? String(t.label).slice(0, -5) : String(t.label);
      };

      const W = 360, H = 132, ATAS = 18, KANAN = 34;
      const px = function (i) { return (i + 0.5) * (W / n); };
      const py = function (v) { return maks ? H - v / maks * (H - ATAS) : H; };
      const P = T.map(function (t, i) { return [px(i), py(t.count)]; });

      let garis;
      if (n === 1) {
        garis = "M0 " + P[0][1].toFixed(1) + "L" + W + " " + P[0][1].toFixed(1);
      } else {
        garis = "M" + P[0][0].toFixed(1) + " " + P[0][1].toFixed(1);
        for (let i = 0; i < n - 1; i++) {
          const a = P[i === 0 ? 0 : i - 1], b = P[i], c = P[i + 1], e = P[Math.min(i + 2, n - 1)];
          garis += "C" + (b[0] + (c[0] - a[0]) / 6).toFixed(1) + " " +
            (b[1] + (c[1] - a[1]) / 6).toFixed(1) + "," +
            (c[0] - (e[0] - b[0]) / 6).toFixed(1) + " " +
            (c[1] - (e[1] - b[1]) / 6).toFixed(1) + "," +
            c[0].toFixed(1) + " " + c[1].toFixed(1);
        }
      }
      /* Isiannya dipotong clipPath: kurva mulus bisa melenting sedikit di
         luar bidang kalau datanya tajam, dan isian yang menembus garis nol
         akan terbaca seperti angka minus. */
      const isi = "M0 " + P[0][1].toFixed(1) + "L" + garis.slice(1) +
        "L" + W + " " + P[n - 1][1].toFixed(1) + "L" + W + " " + H + "L0 " + H + "Z";

      const svg =
        '<svg class="rkt-kurva" viewBox="0 -6 ' + (W + KANAN) + " " + (H + 12) +
          '" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' +
          "<defs>" +
            '<linearGradient id="rktGrad" x1="0" y1="0" x2="0" y2="1">' +
              '<stop offset="0" stop-color="var(--rk-sedang)" stop-opacity=".28"></stop>' +
              '<stop offset="1" stop-color="var(--rk-sedang)" stop-opacity="0"></stop>' +
            "</linearGradient>" +
            '<clipPath id="rktPotong"><rect x="0" y="-6" width="' + W + '" height="' + (H + 6) +
              '"></rect></clipPath>' +
          "</defs>" +
          '<line x1="0" y1="' + ATAS + '" x2="' + W + '" y2="' + ATAS +
            '" stroke="var(--rk-sekat)" stroke-width="1.5" stroke-dasharray="2 5"></line>' +
          '<text x="' + (W + 7) + '" y="' + (ATAS + 4) +
            '" fill="var(--rk-tipis)" font-family="DM Mono,monospace" font-size="11">' +
            fmt(maks) + "</text>" +
          '<line x1="0" y1="' + H + '" x2="' + W + '" y2="' + H +
            '" stroke="var(--rk-sekat)" stroke-width="1.5"></line>' +
          '<text x="' + (W + 7) + '" y="' + (H + 4) +
            '" fill="var(--rk-tipis)" font-family="DM Mono,monospace" font-size="11">0</text>' +
          '<path d="' + isi + '" fill="url(#rktGrad)" clip-path="url(#rktPotong)"></path>' +
          '<path d="' + garis + '" fill="none" stroke="var(--rk-sedang)" stroke-width="3" ' +
            'stroke-linecap="round" stroke-linejoin="round" clip-path="url(#rktPotong)"></path>' +
          '<circle cx="' + P[iPuncak][0].toFixed(1) + '" cy="' + P[iPuncak][1].toFixed(1) +
            '" r="5.5" fill="var(--rk-sedang)" stroke="var(--rk-kaca2)" stroke-width="2.5"></circle>' +
        "</svg>";

      /* Pita komposisi: satu kolom per periode, dipecah menurut jenis.
         Inilah yang menggantikan batang bertumpuk yang lama, termasuk
         balon keterangannya. */
      const pita = T.map(function (t) {
        const ada = jenis.filter(function (j) { return t.jenis[j]; });
        const lain = Object.keys(t.jenis).filter(function (j) { return jenis.indexOf(j) === -1; });
        const urut = ada.concat(lain);
        const potong = urut.map(function (j) {
          return '<u style="flex:' + t.jenis[j] + ";background:" + warnaJ(j) + '"></u>';
        }).join("");
        const ket = t.label + " — " + fmt(t.count) + " laporan" +
          urut.map(function (j) { return "\n" + j + ": " + fmt(t.jenis[j]); }).join("");
        return '<i data-ket="' + esc(ket) + '">' + potong + "</i>";
      }).join("");

      const langkah = n <= 11 ? 1 : Math.ceil(n / 8);
      const sumbu = T.map(function (t, i) {
        const tampil = i % langkah === 0 || i === iPuncak || i === n - 1;
        return '<span class="' + (!tampil ? "sepi" : (i === iPuncak ? "puncak" : "")) + '">' +
          esc(lbl(t)) + "</span>";
      }).join("");

      wadah.innerHTML = svg +
        '<div class="rkt-pita">' + pita + "</div>" +
        '<div class="rkt-sbx">' + sumbu + "</div>";
    })();

    /* ── blok 5: tingkat kerusakan ── */
    (function () {
      const wadah = $("rkr-rusak");
      if (!wadah) return;
      if (!dinilai) {
        wadah.innerHTML = kosong("Belum ada lokasi yang dinilai tingkat kerusakannya.");
        return;
      }
      const belum = Math.max(0, total - dinilai);
      const potongan = TINGKAT.map(function (t, i) { return [t[1], nilaiT[i], t[2]]; });
      if (belum) potongan.push(["Belum dinilai", belum, "var(--rk-sekat)"]);
      const jml = dinilai + belum;
      wadah.innerHTML =
        '<div class="rkr-susun">' + potongan.filter(function (p) { return p[1]; })
          .map(function (p) {
            return '<i style="flex:' + p[1] + ";background:" + p[2] + '" data-ket="' +
              esc(p[0] + " — " + fmt(p[1]) + " lokasi (" + persen(p[1], jml) + ")") + '"></i>';
          }).join("") + "</div>" +
        potongan.map(function (p) {
          return '<div class="rkt-sbar"><i style="background:' + p[2] + '"></i><span>' +
            esc(p[0]) + "</span><b>" + fmt(p[1]) + "</b></div>";
        }).join("") +
        (belum
          ? '<p class="rkt-catat">' + fmt(belum) + " laporan belum dinilai, jadi tidak masuk " +
            "ke salah satu dari tiga tingkat di atas.</p>"
          : "");
    })();

    /* ── blok 6: kerentanan bangunan ── */
    (function () {
      const wadah = $("rkr-konstruksi");
      if (!wadah) return;
      const map = d.konstruksiMap || {};
      const kons = ["Permanen", "Semi Permanen", "Non Permanen"].filter(function (k) {
        return map[k];
      });
      const baris = kons.map(function (k) {
        const n = TINGKAT.map(function (t) { return map[k][t[0]] || 0; });
        return { nama: k, n: n, total: n[0] + n[1] + n[2] };
      });
      const maks = Math.max.apply(null, [0].concat(baris.map(function (b) { return b.total; })));
      if (!maks) { wadah.innerHTML = kosong("Belum ada data jenis konstruksi."); return; }
      const jumlahT = TINGKAT.map(function (_, i) {
        return baris.reduce(function (s, b) { return s + b.n[i]; }, 0);
      });
      wadah.innerHTML = baris.map(function (b) {
        return bilah(b.nama, b.total, maks,
          TINGKAT.map(function (t, i) { return { n: b.n[i], warna: t[2] }; }),
          b.nama + " — " + fmt(b.total) + " lokasi\n" +
            TINGKAT.map(function (t, i) { return t[1] + " " + fmt(b.n[i]); }).join(" · "),
          116);
      }).join("") +
        legen(TINGKAT.map(function (t, i) {
          return { nama: t[1] + " " + fmt(jumlahT[i]), warna: t[2] };
        }));
    })();

    /* ── blok 7: jiwa terdampak ── */
    (function () {
      const wadah = $("rkr-jiwa"), sub = $("jiwa-subjudul");
      const urut = Object.keys(d.jiwaMap || {})
        .map(function (k) { return [k, d.jiwaMap[k]]; })
        .sort(function (a, b) { return b[1] - a[1]; });
      const jml = urut.reduce(function (s, e) { return s + e[1]; }, 0);
      if (sub) {
        sub.textContent = jml
          ? "Dirinci per jenis bencana, dari " + fmt(d.jiwaLaporanTerisi || 0) +
            " laporan yang mengisi kolom jumlah jiwa."
          : "Belum ada laporan yang mengisi jumlah jiwa.";
      }
      if (!wadah) return;
      if (!urut.length) {
        wadah.innerHTML = kosong("Belum ada laporan yang mengisi jumlah jiwa.");
        return;
      }
      const maks = urut[0][1];
      wadah.innerHTML = urut.map(function (e) {
        return bilah(e[0], e[1], maks, [{ n: e[1], warna: warnaJ(e[0]) }],
          e[0] + " — " + fmt(e[1]) + " jiwa (" + persen(e[1], jml) + ")", 116);
      }).join("");
    })();

    /* ── blok 8: penyebabnya ── */
    (function () {
      const wadah = $("rkr-jenis");
      if (!wadah) return;
      if (!jenis.length) { wadah.innerHTML = kosong("Belum ada laporan."); return; }
      wadah.innerHTML = jenis.slice(0, 7).map(function (j) {
        const w = warnaJ(j), n = totJenis[j];
        return '<div class="rkt-jb" data-ket="' + esc(j + " — " + fmt(n) + " laporan (" +
          persen(n, total) + ")") + '">' +
          '<span class="ik" style="background:color-mix(in srgb,' + w + ' 15%,var(--rk-kaca2))">' +
            '<span class="material-symbols-outlined" style="color:' + w + '">' +
            esc(ikonJenis(j)) + "</span></span>" +
          '<span class="nm">' + esc(j) + "</span>" +
          '<span class="ag" style="color:' + w + '">' + fmt(n) + "</span>" +
          '<span class="ps">' + persen(n, total) + "</span></div>";
      }).join("");
    })();

    /* ── blok 9: anatomi kerusakan ── */
    (function () {
      const wadah = $("rkr-bagian");
      if (!wadah) return;
      const urut = Object.keys(d.bagianMap || {})
        .map(function (k) { return [k, d.bagianMap[k]]; })
        .sort(function (a, b) { return b[1] - a[1]; });
      if (!urut.length) {
        wadah.innerHTML = kosong("Belum ada laporan yang menyebut bagian rusak.");
        return;
      }
      const maks = urut[0][1];
      /* Satu nada tinta: ini besaran tanpa kategori, panjang bilahnya yang
         berbicara. Jingga di sini akan sewarna dengan Cuaca Ekstrem. */
      wadah.innerHTML = urut.map(function (e) {
        return bilah(e[0], e[1], maks, [{ n: e[1], warna: "var(--rk-sedang)" }],
          e[0] + " — disebut di " + fmt(e[1]) + " laporan", 116);
      }).join("");
    })();

    /* ── blok 10: bantuan stimulan ── */
    (function () {
      const wadah = $("rkr-material");
      if (!wadah) return;
      const urut = Object.keys(d.materialStats || {})
        .map(function (k) { return [k, d.materialStats[k]]; })
        .sort(function (a, b) { return b[1] - a[1]; });
      if (!urut.length) { wadah.innerHTML = kosong("Belum ada data logistik keluar."); return; }
      const maks = urut[0][1];
      wadah.innerHTML = urut.map(function (e) {
        return bilah(e[0], e[1], maks, [{ n: e[1], warna: "var(--rk-sedang)" }],
          e[0] + " — " + fmt(e[1]), 116);
      }).join("");
    })();
  }

  window.rkLukisReports = lukis;
  if (window.__rkReportsData) {
    try { lukis(window.__rkReportsData); } catch (e) { console.error("[reports] gagal menggambar:", e); }
  }

  /* ── keterangan apung untuk [data-ket] di kedua lembar ── */
  let balon = null;
  function pastikanBalon() {
    if (!balon) {
      balon = document.createElement("div");
      balon.id = "rk-balon";
      balon.setAttribute("role", "status");
      document.body.appendChild(balon);
    }
    return balon;
  }
  function sasaran(el) {
    const t = el && el.closest ? el.closest("[data-ket]") : null;
    return t && t.closest("#reports-view, #logistik-view, #weather-focus-view") ? t : null;
  }
  document.addEventListener("mouseover", function (e) {
    const t = sasaran(e.target);
    if (!t) return;
    const b = pastikanBalon();
    b.textContent = t.getAttribute("data-ket");
    b.classList.add("on");
  });
  document.addEventListener("mousemove", function (e) {
    if (!balon || !balon.classList.contains("on")) return;
    if (!sasaran(e.target)) { balon.classList.remove("on"); return; }
    const x = Math.min(e.clientX + 14, window.innerWidth - balon.offsetWidth - 10);
    const y = e.clientY - balon.offsetHeight - 12;
    balon.style.left = Math.max(10, x) + "px";
    balon.style.top = (y < 8 ? e.clientY + 18 : y) + "px";
  });
  document.addEventListener("mouseout", function (e) {
    if (balon && !sasaran(e.relatedTarget)) balon.classList.remove("on");
  });
})();
