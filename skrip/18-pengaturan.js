
(function () {
  const KUNCI = "rk-pengaturan";
  const KUNCI_AMBANG = "rk-ambang";
  const KUNCI_DUKUNG = "rk-ambang-dukung";
  const VERSI = "Ruang Kendali · 13 September 2026";

  const BAKU = {
    tema: "auto", kurangiGerak: false, ukuranTeks: "normal",
    petaDasar: "bawaan", batasKecamatan: true, panelDiam: true, jedaDiam: "30", redup: 58,
    iramaTarik: "otomatis", rentangBawaan: "all",
    suara: true, volume: 80, terbangOtomatis: true, notifPerangkat: false, notifLayar: true,
    hematData: false,
    kunciOtomatis: "0"
  };
  const AMBANG_BAKU = {
    risiko: {
      hujanHariIni: { waspada: 20, siaga: 50 }, hujanPerJam: { waspada: 5, siaga: 10 },
      hujan3Hari: { waspada: 50, siaga: 100 }, angin: { waspada: 25, siaga: 45 }, tanahJenuh: 0.35
    },
    stok: { kritis: 10, waspada: 25, penuh: 30 }
  };

  const $ = function (id) { return document.getElementById(id); };
  const salin = function (o) { return JSON.parse(JSON.stringify(o)); };
  const jam = function (ms) {
    if (!ms) return "belum pernah";
    const d = new Date(ms);
    const hari = new Date().toDateString() === d.toDateString();
    return (hari ? "" : d.toLocaleDateString("id-ID", { day: "numeric", month: "short" }) + " ") +
      d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  };
  const beriTahu = function (t) { if (typeof showNotification === "function") showNotification(t); };
  const admin = function () { return typeof isLoggedIn !== "undefined" && isLoggedIn === true; };

  /* ═══ penyimpanan ═══ */
  let setelan = Object.assign({}, BAKU);
  try { Object.assign(setelan, JSON.parse(localStorage.getItem(KUNCI) || "{}") || {}); } catch (e) {}
  function simpan() { try { localStorage.setItem(KUNCI, JSON.stringify(setelan)); } catch (e) {} }

  function atur(k, v) {
    setelan[k] = v;
    simpan();
    terapkan(k, true);
    segarkanKontrol();
  }

  /* ═══ penerapan ═══ */
  function klikLapisan(namaTeks, dasar) {
    const sel = dasar ? ".leaflet-control-layers-base label" : ".leaflet-control-layers-overlays label";
    const label = Array.prototype.find.call(document.querySelectorAll(sel), function (l) {
      return l.textContent.trim() === namaTeks;
    });
    if (!label) return null;
    return label.querySelector("input");
  }

  function terapkanRentang() {
    const judul = Array.prototype.find.call(document.querySelectorAll("#rk-filter .rk-tajuk"), function (h) {
      return h.textContent.trim() === "Rentang";
    });
    const grup = judul && judul.nextElementSibling;
    if (!grup) return false;
    const tombol = grup.querySelector('button[data-nilai="' + setelan.rentangBawaan + '"]');
    if (tombol && tombol.getAttribute("aria-pressed") !== "true") tombol.click();
    return true;
  }

  function terapkan(k, dariPengguna) {
    const akar = document.documentElement;
    switch (k) {
      case "tema": {
        const mau = setelan.tema === "auto"
          ? (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "gelap" : "terang")
          : setelan.tema;
        const b = document.querySelector('#rk-tema button[data-t="' + mau + '"]');
        if (b && (akar.classList.contains("dark") !== (mau === "gelap"))) b.click();
        break;
      }
      case "kurangiGerak": akar.classList.toggle("rk-tenang", !!setelan.kurangiGerak); break;
      case "ukuranTeks":
        akar.classList.toggle("rk-teks-besar", setelan.ukuranTeks === "besar");
        setTimeout(function () { try { if (window.rkPeta) window.rkPeta.invalidateSize(); } catch (e) {} }, 60);
        break;
      case "petaDasar": {
        let nama = setelan.petaDasar;
        if (nama === "bawaan") {
          if (!dariPengguna) break;   // saat dimuat, biarkan logika tema yang memilih
          nama = akar.classList.contains("dark") ? "Mode Gelap" : "Peta Jalan";
        }
        const input = klikLapisan(nama, true);
        if (input && !input.checked) input.click();
        break;
      }
      case "batasKecamatan": {
        const input = klikLapisan("Batas Kecamatan", false);
        if (input && input.checked !== !!setelan.batasKecamatan) input.click();
        break;
      }
      case "panelDiam": case "jedaDiam":
        window.rkJedaSepi = setelan.panelDiam ? Number(setelan.jedaDiam) * 1000 : 1e12;
        if (!setelan.panelDiam && window.rkSepi) window.rkSepi.bangun();
        break;
      case "redup": {
        const r = Math.max(0, Math.min(85, Number(setelan.redup))) / 100;
        akar.style.setProperty("--rk-redup-gelap", (1 - r).toFixed(3));
        akar.style.setProperty("--rk-redup-terang", (1 - r * 0.69).toFixed(3));
        break;
      }
      case "iramaTarik": {
        const peta = {
          "30": { aktif: 30000, sepi: 240000 },
          "120": { aktif: 120000, sepi: 600000 },
          "300": { aktif: 300000, sepi: 900000 },
          "manual": { aktif: 1e12, sepi: 1e12 }
        };
        window.rkJedaTarik = peta[setelan.iramaTarik];   // undefined = irama otomatis bawaan
        break;
      }
      case "rentangBawaan": if (dariPengguna) terapkanRentang(); break;
      case "notifPerangkat": {
        const kotak = document.getElementById("rkp-notif-info");
        const tulis = function (t) { if (kotak) kotak.textContent = t || ""; };
        if (!("Notification" in window)) {
          if (setelan.notifPerangkat) { setelan.notifPerangkat = false; simpan(); tulis("Browser ini tidak mendukung notifikasi perangkat."); }
          break;
        }
        if (!setelan.notifPerangkat) { tulis(""); break; }
        if (Notification.permission === "granted") { tulis("Aktif. Notifikasi muncul selama dasbor terbuka, termasuk di tab latar."); break; }
        if (Notification.permission === "denied") {
          setelan.notifPerangkat = false; simpan();
          tulis("Izin notifikasi diblokir untuk situs ini. Buka setelan situs di browser, izinkan Notifikasi, lalu nyalakan lagi.");
          break;
        }
        if (dariPengguna) {
          Notification.requestPermission().then(function (izin) {
            if (izin === "granted") { tulis("Aktif. Notifikasi muncul selama dasbor terbuka, termasuk di tab latar."); return; }
            setelan.notifPerangkat = false; simpan();
            try { terapkan("notifPerangkat"); } catch (e) {}
            const sak = document.querySelector('[data-kunci="notifPerangkat"]');
            if (sak) sak.checked = false;
            tulis("Izin notifikasi belum diberikan, jadi pilihannya dimatikan lagi.");
          });
        }
        break;
      }
      case "suara": case "volume": {
        const a = $("notification-sound");
        if (a) { a.muted = !setelan.suara; a.volume = Math.max(0, Math.min(1, Number(setelan.volume) / 100)); }
        break;
      }
      case "hematData": akar.classList.toggle("rk-hemat", !!setelan.hematData); break;
    }
  }

  /* ═══ ambang bersama ═══ */
  let sumberAmbang = "bawaan";      // bawaan | tersimpan | server
  let serverDukung = false;
  let memeriksaAmbang = false;
  let ambangDiubah = { diubah: "", oleh: "" };

  function bentukAmbangSah(p) {
    const a = function (n) { return typeof n === "number" && isFinite(n) && n > 0; };
    const ps = function (o) { return o && a(o.waspada) && a(o.siaga) && o.siaga > o.waspada; };
    return !!(p && p.risiko && p.stok && ps(p.risiko.hujanHariIni) && ps(p.risiko.hujanPerJam) &&
      ps(p.risiko.hujan3Hari) && ps(p.risiko.angin) && p.risiko.tanahJenuh > 0 && p.risiko.tanahJenuh < 1 &&
      a(p.stok.kritis) && a(p.stok.waspada) && a(p.stok.penuh) && p.stok.waspada > p.stok.kritis);
  }

  function pakaiAmbang(p, sumber) {
    if (!bentukAmbangSah(p)) return;
    window.rkAmbang = { risiko: p.risiko, stok: p.stok };
    sumberAmbang = sumber;
    ambangDiubah = { diubah: p.diubah || "", oleh: p.oleh || "" };
    try { if (typeof STM !== "undefined" && STM.aturAmbangStok) STM.aturAmbangStok(p.stok); } catch (e) {}
    try {
      const wv = $("weather-focus-view");
      if (wv && !wv.classList.contains("hidden") && window.weatherDataGlobal) renderBigWeather(window.weatherDataGlobal);
    } catch (e) {}
    try { localStorage.setItem(KUNCI_AMBANG, JSON.stringify(p)); } catch (e) {}
  }

  function alamatServer() {
    try { if (typeof DATA_URL === "string" && DATA_URL) return DATA_URL; } catch (e) {}
    return null;
  }

  async function tarikAmbang(paksa) {
    /* Juga dari file:// - GET dan POST ke Apps Script terbukti sampai dari
       halaman berkas, sama seperti tarikan data utama. */
    const u = alamatServer();
    if (!u) return;
    /* GAS lama tidak mengenal mode=pengaturan dan menjawab dengan seluruh
       data (518 KB). Kalau itu terjadi, tarikan otomatis saat halaman dimuat
       tidak mengulang selama 30 menit. Membuka lembar Pengaturan selalu
       memeriksa ulang (paksa), jadi hasil deploy baru langsung terbaca. */
    if (!paksa) {
      try {
        const catat = JSON.parse(localStorage.getItem(KUNCI_DUKUNG) || "null");
        if (catat && catat.dukung === false && Date.now() - catat.jam < 30 * 60000) return;
      } catch (e) {}
    }
    memeriksaAmbang = true;
    segarkanKontrol();
    try {
      const r = await fetch(u + (u.indexOf("?") === -1 ? "?" : "&") + "mode=pengaturan");
      const teks = await r.text();
      let isi = null;
      if (teks.length < 8192) { try { isi = JSON.parse(teks); } catch (e) {} }
      if (isi && isi.status === "sukses" && bentukAmbangSah(isi.pengaturan)) {
        serverDukung = true;
        try { localStorage.setItem(KUNCI_DUKUNG, JSON.stringify({ dukung: true, jam: Date.now() })); } catch (e) {}
        pakaiAmbang(isi.pengaturan, "server");
      } else {
        serverDukung = false;
        try { localStorage.setItem(KUNCI_DUKUNG, JSON.stringify({ dukung: false, jam: Date.now() })); } catch (e) {}
      }
    } catch (e) {
      /* jaringan - pakai simpanan lokal yang sudah dipasang */
    }
    memeriksaAmbang = false;
    segarkanKontrol();
  }

  async function simpanAmbang(kembalikan) {
    const u = alamatServer();
    if (!admin()) { beriTahu("Masuk sebagai admin untuk mengubah ambang."); return; }
    if (!serverDukung) {
      beriTahu("Server belum mengenal penyimpanan ambang - deploy ulang GAS GABUNGAN dulu.");
      return;
    }
    let paket;
    if (kembalikan) {
      const ok = typeof customConfirm === "function"
        ? await customConfirm("Kembalikan semua ambang ke angka bawaan untuk SEMUA pengguna?", "Kembalikan Ambang")
        : confirm("Kembalikan ambang ke bawaan?");
      if (!ok) return;
      paket = { mode: "simpanPengaturan", kembalikanBaku: true };
    } else {
      const p = bacaFormAmbang();
      if (!bentukAmbangSah(p)) {
        beriTahu("Periksa lagi: semua angka harus positif, siaga lebih besar dari waspada, dan waspada stok lebih besar dari kritis.");
        return;
      }
      paket = { mode: "simpanPengaturan", pengaturan: p, operator: "Admin BPBD" };
    }
    const tombol = $("rkp-simpan-ambang");
    if (tombol) { tombol.disabled = true; tombol.innerHTML = '<span class="material-symbols-outlined">progress_activity</span> Menyimpan'; }
    try {
      const r = await fetch(u, { method: "POST", redirect: "follow", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(paket) });
      const isi = JSON.parse(await r.text());
      if (isi.status !== "sukses") throw new Error(isi.message || "Server menolak");
      pakaiAmbang(isi.pengaturan, "server");
      beriTahu(kembalikan ? "Ambang dikembalikan ke bawaan untuk semua pengguna." : "Ambang tersimpan untuk semua pengguna.");
    } catch (e) {
      beriTahu("Gagal menyimpan ambang: " + e.message);
    } finally {
      if (tombol) { tombol.disabled = false; tombol.innerHTML = '<span class="material-symbols-outlined">save</span> Simpan ambang'; }
      segarkanKontrol();
    }
  }

  /* ═══ status koneksi (untuk bagian Tentang) ═══ */
  const koneksi = { berhasil: 0, gagal: 0, sebab: "" };
  (function amati() {
    const asli = window.fetch;
    if (typeof asli !== "function") return;
    window.fetch = function (masukan, pilihan) {
      const alamat = typeof masukan === "string" ? masukan : (masukan && masukan.url) || "";
      const p = asli.apply(this, arguments);
      if (alamat.indexOf("script.google") === -1) return p;
      return p.then(function (res) {
        const jenis = String(res.headers.get("content-type") || "");
        if (res.ok && (!jenis || jenis.indexOf("json") !== -1 || jenis.indexOf("text/plain") !== -1)) koneksi.berhasil = Date.now();
        else { koneksi.gagal = Date.now(); koneksi.sebab = "status " + res.status; }
        return res;
      }, function (e) { koneksi.gagal = Date.now(); koneksi.sebab = e && e.message ? e.message : "jaringan"; throw e; });
    };
  })();

  /* ═══ kunci otomatis sesi admin ═══ */
  let gerakTerakhir = Date.now();
  ["mousemove", "mousedown", "keydown", "touchstart", "wheel"].forEach(function (n) {
    window.addEventListener(n, function () { gerakTerakhir = Date.now(); }, { passive: true, capture: true });
  });
  setInterval(function () {
    const menit = Number(setelan.kunciOtomatis);
    if (!menit || !admin()) return;
    if (Date.now() - gerakTerakhir < menit * 60000) return;
    gerakTerakhir = Date.now();
    if (typeof handleGuestMode === "function") {
      handleGuestMode({ kunci: true });
      beriTahu("Sesi admin dikunci otomatis setelah " + menit + " menit tanpa aktivitas.");
    }
  }, 15000);

  /* ═══ markup ═══ */
  const seg = function (k, pilihan) {
    return '<div class="rkp-segmen" role="radiogroup" data-kunci="' + k + '">' + pilihan.map(function (p) {
      return '<button type="button" data-nilai="' + p[0] + '">' + p[1] + '</button>';
    }).join("") + "</div>";
  };
  const sakelar = function (k, label) {
    return '<label class="rkp-sakelar" title="' + label + '"><input type="checkbox" class="rkf-cek" data-kunci="' + k + '" aria-label="' + label + '"><i class="rkf-trek"></i></label>';
  };
  const pilih = function (k, pilihan) {
    return '<select class="rkp-pilih" data-kunci="' + k + '">' + pilihan.map(function (p) {
      return '<option value="' + p[0] + '">' + p[1] + '</option>';
    }).join("") + "</select>";
  };
  const baris = function (judul, ket, kontrol, kelas, id) {
    return '<div class="rkp-baris' + (kelas ? " " + kelas : "") + '"' + (id ? ' id="' + id + '"' : "") + '><div class="rkp-teks"><b>' + judul + "</b>" +
      (ket ? "<s>" + ket + "</s>" : "") + '</div><div class="rkp-kontrol">' + kontrol + "</div></div>";
  };
  const bagian = function (id, no, nama, judul, ket, isi) {
    return '<section class="rkf-bagian" id="' + id + '"><div class="rkf-kr"><span class="rkr-no">' + no + " &middot; " + nama +
      "</span><h3>" + judul + "</h3><p>" + ket + '</p></div><div class="rkp-daftar">' + isi + "</div></section>";
  };
  const barisAmbang = function (nama, sub, kunci, satuan) {
    return '<div class="nama">' + nama + "<s>" + sub + "</s></div>" +
      '<input type="number" min="0" step="any" class="rkp-angka waspada" data-ambang="' + kunci + '.waspada" aria-label="' + nama + ' waspada">' +
      '<input type="number" min="0" step="any" class="rkp-angka siaga" data-ambang="' + kunci + '.siaga" aria-label="' + nama + ' siaga">';
  };

  function bangunLembar() {
    const v = document.createElement("div");
    v.id = "pengaturan-view";
    v.className = "hidden opacity-0";
    v.setAttribute("role", "dialog");
    v.setAttribute("aria-label", "Pengaturan");
    v.innerHTML =
      '<header class="rkr-kep rkf-kep">' +
        "<h1>Pengaturan</h1>" +
        "<p>Pilihan di perangkat ini tersimpan otomatis. Ambang peringatan berlaku untuk semua pengguna.</p>" +
        '<nav class="rkf-loncat" aria-label="Loncat ke bagian">' +
          [["rkp-tampilan", "01", "Tampilan"], ["rkp-peta", "02", "Peta"], ["rkp-data", "03", "Data"], ["rkp-notif", "04", "Notifikasi"],
           ["rkp-lapangan", "05", "Lapangan"], ["rkp-ambang", "06", "Ambang"], ["rkp-akun", "07", "Akun"], ["rkp-tentang", "08", "Tentang"]]
            .map(function (x) { return '<button type="button" data-ke="' + x[0] + '"><b>' + x[1] + "</b>" + x[2] + "</button>"; }).join("") +
        "</nav>" +
      "</header>" +

      bagian("rkp-tampilan", "01", "Tampilan", "Tampilan", "Tersimpan di perangkat ini saja.",
        baris("Tema", "Tombol tema di pita atas tetap bisa dipakai, tapi hanya berlaku sampai halaman dimuat ulang.",
          seg("tema", [["auto", "Ikuti perangkat"], ["terang", "Terang"], ["gelap", "Gelap"]])) +
        baris("Kurangi gerakan", "Matikan animasi ikon cuaca, geser lembar, dan transisi lain. Membantu di perangkat yang berat.",
          sakelar("kurangiGerak", "Kurangi gerakan")) +
        baris("Ukuran teks", "Memperbesar isi lembar dan panel - untuk dibaca di lapangan atau di layar proyektor. Peta tidak ikut diperbesar.",
          seg("ukuranTeks", [["normal", "Normal"], ["besar", "Besar"]])) +
        baris("Mode TV", "Tampilan layar besar untuk ruang Pusdalops atau layar publik: titik panas kejadian, laporan terbaru dengan foto kerusakan, dan angka umum - diperbarui otomatis, tanpa nama korban maupun status bantuan. Untuk dipasang di TV, salin alamat khususnya lalu tempel di browser TV - Mode TV langsung terbuka tanpa perlu login.",
          '<div class="rkd-tombol-baris rapat"><button type="button" class="rkd-tombol-garis" id="rkp-tv"><span class="material-symbols-outlined">tv</span> Buka Mode TV</button><button type="button" class="rkd-tombol-garis" id="rkp-tv-salin"><span class="material-symbols-outlined">link</span> Salin alamat TV</button></div><div id="rkp-tv-alamat" class="rkp-catatan"></div>', "tumpuk")) +

      bagian("rkp-peta", "02", "Peta", "Peta", "Perilaku peta utama di perangkat ini.",
        baris("Peta dasar", "Dipasang tiap kali web dibuka. Selain Bawaan, peta dasar tidak lagi ikut berganti saat tema diganti.",
          pilih("petaDasar", [["bawaan", "Bawaan (ikut tema)"], ["Peta Jalan", "Peta Jalan"], ["Satelit", "Satelit"], ["Satelit + Label", "Satelit + Label"], ["Topografi", "Topografi"], ["Mode Gelap", "Mode Gelap"]])) +
        baris("Tampilkan batas kecamatan", "Garis batas 31 kecamatan di atas peta.", sakelar("batasKecamatan", "Batas kecamatan")) +
        baris("Panel menyingkir saat diam", "Panel saringan dan daftar kerja bergeser keluar setelah tidak ada aktivitas, menyisakan peta utuh.",
          sakelar("panelDiam", "Panel menyingkir saat diam")) +
        baris("Jeda sebelum menyingkir", "", seg("jedaDiam", [["15", "15 detik"], ["30", "30 detik"], ["60", "1 menit"], ["120", "2 menit"]]), "", "rkp-baris-jeda") +
        baris("Peredupan peta saat lembar terbuka", "Seberapa gelap peta di belakang Reports, Logistik, Cuaca, dan lembar lain.",
          '<div class="rkp-geser"><input type="range" min="0" max="85" step="1" data-kunci="redup" aria-label="Peredupan peta"><output id="rkp-redup-nilai"></output></div>')) +

      bagian("rkp-data", "03", "Data", "Data &amp; Pembaruan", "Seberapa sering dasbor bertanya ke Google Spreadsheet.",
        baris("Tarik data", "Apps Script punya jatah 90 menit per hari. Otomatis menyesuaikan diri (sekitar 45-60 detik) dan paling hemat jatah; 30 detik memakai jatah lebih cepat. Menoleh kembali ke tab ini selalu langsung menyegarkan.",
          seg("iramaTarik", [["otomatis", "Otomatis"], ["30", "30 detik"], ["120", "2 menit"], ["300", "5 menit"], ["manual", "Manual"]]), "tumpuk") +
        baris("Muat ulang sekarang", '<span id="rkp-tarik-info">&nbsp;</span>',
          '<button type="button" class="rkd-tombol-garis" id="rkp-tarik"><span class="material-symbols-outlined">refresh</span> Muat ulang</button>') +
        baris("Rentang saringan bawaan", "Rentang waktu yang langsung terpilih di panel saringan saat web dibuka.",
          seg("rentangBawaan", [["all", "Semua"], ["tahun", "Tahun ini"], ["90", "90 hari"], ["30", "30 hari"]])) +
        baris("Periksa laporan ganda", "Mencari pasangan laporan yang kemungkinan sama: nama KK sama atau sangat mirip, desa sama atau titiknya berdekatan (maks. 300 m), dan tanggal asesmen berdekatan (maks. 60 hari). Hasilnya hanya untuk dicek - tidak ada yang dihapus otomatis.",
          '<button type="button" class="rkd-tombol-garis" id="rkp-ganda"><span class="material-symbols-outlined">plagiarism</span> Periksa sekarang</button>' +
          '<div id="rkp-ganda-hasil" class="rkg-hasil" hidden></div>', "tumpuk")) +

      bagian("rkp-notif", "04", "Notifikasi", "Notifikasi", "Apa yang terjadi saat laporan baru masuk.",
        baris("Suara laporan baru", "", sakelar("suara", "Suara laporan baru")) +
        baris("Volume", "",
          '<div class="rkp-geser"><input type="range" min="0" max="100" step="5" data-kunci="volume" aria-label="Volume"><output id="rkp-volume-nilai"></output></div>' +
          '<button type="button" class="rkd-tombol-garis" id="rkp-tes-suara" style="margin-top:0"><span class="material-symbols-outlined">volume_up</span> Tes suara</button>', "", "rkp-baris-volume") +
        baris("Peta terbang ke laporan baru", "Matikan kalau sering terganggu saat sedang membaca titik lain di peta.",
          sakelar("terbangOtomatis", "Peta terbang ke laporan baru")) +
        baris("Notifikasi perangkat", "Pemberitahuan muncul di layar HP atau komputer saat ada laporan baru - juga ketika dasbor sedang di tab lain. Perlu izin dari browser, dan dasbor harus tetap terbuka (boleh di latar). Nama korban tidak ikut ditampilkan.",
          sakelar("notifPerangkat", "Notifikasi perangkat") +
          '<button type="button" class="rkd-tombol-garis" id="rkp-tes-notif"><span class="material-symbols-outlined">notifications_active</span> Coba notifikasi</button>' +
          '<div id="rkp-notif-info" class="rkp-catatan"></div>', "tumpuk")) +

      bagian("rkp-lapangan", "05", "Lapangan", "Mode Lapangan", "Laporan yang tersimpan saat tanpa sinyal, dan penghematan kuota.",
        baris("Antrean laporan offline", '<span id="rkp-antre-info">Menghitung…</span>',
          '<button type="button" class="rkd-tombol-garis" id="rkp-kirim-antre" style="margin-top:0"><span class="material-symbols-outlined">cloud_upload</span> Kirim sekarang</button>' +
          '<button type="button" class="rkd-tombol-hantu" id="rkp-kosong-antre">Kosongkan</button>') +
        baris("Hemat data", "Foto dokumentasi dan radar hujan tidak dimuat sampai diminta. Berguna saat kuota menipis.",
          sakelar("hematData", "Hemat data")) +
        baris("Bersihkan cache aplikasi", '<span id="rkp-cache-info">Menghapus salinan ubin peta dan berkas yang disimpan untuk offline.</span>',
          '<button type="button" class="rkd-tombol-hantu" id="rkp-cache">Bersihkan</button>')) +

      bagian("rkp-ambang", "06", "Ambang", "Ambang Peringatan", "Berlaku untuk semua pengguna. Hanya admin yang bisa mengubah.",
        '<div class="rkp-baris tumpuk"><div class="rkp-teks"><b>Status Risiko cuaca</b><s>Dipakai lembar Cuaca untuk menentukan Aman, Waspada, atau Siaga.</s></div>' +
          '<div class="rkp-ambang">' +
            '<span></span><span class="kep kanan">Waspada</span><span class="kep kanan">Siaga</span>' +
            barisAmbang("Hujan hari ini", "mm per hari · banjir", "risiko.hujanHariIni") +
            barisAmbang("Hujan per jam", "mm per jam · banjir", "risiko.hujanPerJam") +
            barisAmbang("Akumulasi 3 hari", "mm · tanah longsor", "risiko.hujan3Hari") +
            barisAmbang("Kecepatan angin", "km/jam · cuaca ekstrem", "risiko.angin") +
            '<i class="rkp-pisah"></i>' +
            '<div class="nama">Air tanah jenuh<s>% · menaikkan status satu tingkat</s></div><span></span>' +
            '<input type="number" min="1" max="99" step="1" class="rkp-angka" data-ambang="risiko.tanahJenuh" aria-label="Air tanah jenuh">' +
          "</div></div>" +
        '<div class="rkp-baris tumpuk"><div class="rkp-teks"><b>Papan Stok Logistik</b><s>Dihitung dalam “berapa rumah lagi yang bisa dilayani”.</s></div>' +
          '<div class="rkp-ambang">' +
            '<div class="nama">Kritis<s>rumah atau kurang</s></div><span></span><input type="number" min="1" step="1" class="rkp-angka siaga" data-ambang="stok.kritis" aria-label="Stok kritis">' +
            '<div class="nama">Waspada<s>rumah atau kurang</s></div><span></span><input type="number" min="1" step="1" class="rkp-angka waspada" data-ambang="stok.waspada" aria-label="Stok waspada">' +
            '<div class="nama">Batang penuh<s>rumah</s></div><span></span><input type="number" min="1" step="1" class="rkp-angka" data-ambang="stok.penuh" aria-label="Batang penuh">' +
          "</div></div>" +
        '<div class="rkp-baris"><div class="rkp-teks"><b>Sumber angka</b><s id="rkp-ambang-info">&nbsp;</s></div><div class="rkp-kontrol">' +
          '<button type="button" class="rkd-tombol-hantu" id="rkp-baku-ambang">Kembalikan bawaan</button>' +
          '<button type="button" class="rkd-tombol-utama" id="rkp-simpan-ambang"><span class="material-symbols-outlined">save</span> Simpan ambang</button>' +
        "</div></div>" +
        '<p class="rkp-catatan peringatan" id="rkp-ambang-catatan" hidden></p>') +

      bagian("rkp-akun", "07", "Akun", "Akun &amp; Keamanan", "Sesi admin dan login cepat di perangkat ini.",
        baris("Status", '<span id="rkp-akun-info">&nbsp;</span>', '<button type="button" class="rkd-tombol-garis" id="rkp-masuk-keluar" style="margin-top:0"></button>') +
        baris("Login cepat (sidik jari / PIN / wajah)", '<span id="rkp-sidik-info">&nbsp;</span>',
          '<button type="button" class="rkd-tombol-garis" id="rkp-sidik-daftar" style="margin-top:0"><span class="material-symbols-outlined">fingerprint</span> Daftarkan</button>' +
          '<button type="button" class="rkd-tombol-hantu" id="rkp-sidik-hapus">Hapus dari perangkat ini</button>') +
        baris("Kunci otomatis", "Sesi admin kembali ke mode tamu setelah tidak ada aktivitas. Berguna untuk perangkat bersama.",
          pilih("kunciOtomatis", [["0", "Mati"], ["5", "5 menit"], ["15", "15 menit"], ["30", "30 menit"], ["60", "1 jam"]]))) +

      bagian("rkp-tentang", "08", "Tentang", "Tentang", "Versi, sumber data, dan kesehatan koneksi.",
        baris("Versi", "", '<span class="rkp-nilai">' + VERSI + "</span>") +
        baris("Koneksi ke server", '<span id="rkp-koneksi-info">&nbsp;</span>', '<span class="rkp-nilai" id="rkp-koneksi-status">–</span>') +
        baris("Data laporan", '<span id="rkp-data-info">&nbsp;</span>', '<span class="rkp-nilai" id="rkp-data-jumlah">–</span>') +
        baris("Sumber data", "Laporan: Google Spreadsheet lewat Apps Script · Cuaca & kualitas udara: Open-Meteo · Radar: RainViewer · Peta: OpenStreetMap & Esri.", "") +
        baris("Kembalikan pengaturan perangkat", "Semua pilihan di bagian 01–05 dan kunci otomatis kembali ke bawaan. Ambang bersama tidak tersentuh.",
          '<button type="button" class="rkd-tombol-hantu" id="rkp-reset">Kembalikan</button>'));

    return v;
  }

  /* ═══ isi dinamis ═══ */
  function bacaFormAmbang() {
    const p = salin(window.rkAmbang || AMBANG_BAKU);
    document.querySelectorAll("#pengaturan-view [data-ambang]").forEach(function (el) {
      const jalur = el.dataset.ambang.split(".");
      let n = parseFloat(el.value);
      if (jalur[1] === "tanahJenuh") n = n / 100;
      let o = p;
      for (let i = 0; i < jalur.length - 1; i++) o = o[jalur[i]];
      o[jalur[jalur.length - 1]] = n;
    });
    return p;
  }

  function isiFormAmbang() {
    const p = window.rkAmbang || AMBANG_BAKU;
    document.querySelectorAll("#pengaturan-view [data-ambang]").forEach(function (el) {
      if (document.activeElement === el) return;
      const jalur = el.dataset.ambang.split(".");
      let o = p;
      jalur.forEach(function (k) { o = o == null ? undefined : o[k]; });
      el.value = jalur[1] === "tanahJenuh" ? Math.round(o * 100) : o;
      el.disabled = !admin();
    });
  }

  function segarkanKontrol() {
    const v = $("pengaturan-view");
    if (!v) return;
    v.querySelectorAll(".rkp-segmen").forEach(function (g) {
      const nilai = String(setelan[g.dataset.kunci]);
      g.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.nilai === nilai)); });
    });
    v.querySelectorAll("input[type=checkbox][data-kunci]").forEach(function (c) { c.checked = !!setelan[c.dataset.kunci]; });
    v.querySelectorAll("select[data-kunci], input[type=range][data-kunci]").forEach(function (s) { s.value = String(setelan[s.dataset.kunci]); });
    const out1 = $("rkp-redup-nilai"); if (out1) out1.textContent = setelan.redup + "%";
    const out2 = $("rkp-volume-nilai"); if (out2) out2.textContent = setelan.volume + "%";
    const bJeda = $("rkp-baris-jeda"); if (bJeda) bJeda.classList.toggle("mati", !setelan.panelDiam);
    const bVol = $("rkp-baris-volume"); if (bVol) bVol.classList.toggle("mati", !setelan.suara);

    /* data */
    const infoTarik = $("rkp-tarik-info");
    if (infoTarik) {
      const sidik = window.rkSidik ? window.rkSidik.keadaan() : "belum";
      infoTarik.textContent = "Terakhir terhubung " + jam(koneksi.berhasil) +
        (sidik === "ada" ? " · jalur hemat (sidik) aktif" : "");
    }

    /* ambang */
    isiFormAmbang();
    const infoA = $("rkp-ambang-info");
    if (infoA) {
      infoA.textContent = sumberAmbang === "server"
        ? "Dari server" + (ambangDiubah.diubah ? " · diubah " + jam(Date.parse(ambangDiubah.diubah)) + (ambangDiubah.oleh ? " oleh " + ambangDiubah.oleh : "") : " · masih angka bawaan")
        : sumberAmbang === "tersimpan" ? "Salinan tersimpan di perangkat ini (server belum terjangkau)"
        : "Angka bawaan";
    }
    const catatan = $("rkp-ambang-catatan");
    const bSimpan = $("rkp-simpan-ambang"), bBaku = $("rkp-baku-ambang");
    const bisa = admin() && serverDukung;
    if (bSimpan) bSimpan.disabled = !bisa;
    if (bBaku) bBaku.disabled = !bisa;
    if (catatan) {
      let pesan = "";
      if (!serverDukung) pesan = memeriksaAmbang
        ? "<b>Memeriksa server…</b>"
        : "<b>Server belum mendukung ambang bersama.</b> Deploy ulang GAS GABUNGAN (versi yang berisi bacaPengaturan_ dan simpanPengaturan_). Sampai itu, dasbor memakai angka bawaan. " +
          '<button type="button" class="rkd-taut" id="rkp-periksa-ambang">Periksa ulang</button>';
      else if (!admin()) pesan = "<b>Hanya-baca.</b> Masuk sebagai admin untuk mengubah ambang.";
      catatan.innerHTML = pesan;
      catatan.hidden = !pesan;
    }

    /* akun */
    const infoAkun = $("rkp-akun-info"), bAkun = $("rkp-masuk-keluar");
    if (infoAkun) infoAkun.textContent = admin() ? "Masuk sebagai Admin BPBD" : "Mode tamu - hanya melihat";
    if (bAkun) bAkun.innerHTML = admin()
      ? '<span class="material-symbols-outlined">logout</span> Keluar'
      : '<span class="material-symbols-outlined">login</span> Masuk admin';
    const didukung = !!window.PublicKeyCredential;
    let terdaftar = false;
    try { terdaftar = !!localStorage.getItem("biometric_cred_id"); } catch (e) {}
    const infoSidik = $("rkp-sidik-info");
    if (infoSidik) infoSidik.textContent = !didukung ? "Browser ini tidak mendukung login cepat."
      : terdaftar ? "Terdaftar di perangkat ini." : "Belum terdaftar di perangkat ini." + (admin() ? "" : " Masuk sebagai admin untuk mendaftarkan.");
    const bDaftar = $("rkp-sidik-daftar"), bHapus = $("rkp-sidik-hapus");
    if (bDaftar) { bDaftar.hidden = terdaftar; bDaftar.disabled = !didukung || !admin(); }
    if (bHapus) bHapus.hidden = !terdaftar;

    /* tentang */
    const kSt = $("rkp-koneksi-status"), kInfo = $("rkp-koneksi-info");
    if (kSt) {
      const gagalN = window.rkPutusData ? window.rkPutusData.gagalBeruntun() : 0;
      const sehat = koneksi.berhasil && koneksi.berhasil >= koneksi.gagal && !gagalN;
      kSt.textContent = !koneksi.berhasil && !koneksi.gagal ? "menunggu" : sehat ? "● terhubung" : "● terganggu";
      kSt.className = "rkp-nilai " + (!koneksi.berhasil && !koneksi.gagal ? "" : sehat ? "baik" : "buruk");
      if (kInfo) kInfo.textContent = "Berhasil " + jam(koneksi.berhasil) +
        (koneksi.gagal ? " · gagal " + jam(koneksi.gagal) + (koneksi.sebab ? " (" + koneksi.sebab + ")" : "") : "") +
        (navigator.onLine ? "" : " · perangkat sedang tanpa sinyal");
    }
    const dJ = $("rkp-data-jumlah"), dInfo = $("rkp-data-info");
    if (dJ) dJ.textContent = (typeof allData !== "undefined" && allData ? allData.length.toLocaleString("id-ID") : "0") + " laporan";
    if (dInfo) {
      let jamSimpan = 0;
      try { jamSimpan = Number(localStorage.getItem("rk-data-terakhir-jam")) || 0; } catch (e) {}
      dInfo.textContent = "Salinan cadangan di perangkat: " + (jamSimpan ? jam(jamSimpan) : "belum ada");
    }

    /* cache */
    const cInfo = $("rkp-cache-info"), cBtn = $("rkp-cache");
    if (cBtn && !("caches" in window)) {
      cBtn.disabled = true;
      if (cInfo) cInfo.textContent = "Tidak tersedia - halaman ini tidak dibuka lewat HTTPS.";
    }
  }

  async function segarkanAntrean() {
    const info = $("rkp-antre-info"), kirim = $("rkp-kirim-antre"), kosong = $("rkp-kosong-antre");
    if (!info) return;
    let n = 0, bisaBaca = true;
    try { n = window.OFFLINE ? await window.OFFLINE.jumlahAntre() : 0; } catch (e) { bisaBaca = false; }
    info.textContent = !bisaBaca ? "Penyimpanan offline diblokir browser ini."
      : n ? n + " laporan menunggu dikirim" + (navigator.onLine ? "" : " · tanpa sinyal") : "Kosong - semua laporan sudah terkirim.";
    if (kirim) kirim.disabled = !n || !navigator.onLine;
    if (kosong) kosong.disabled = !n;
  }

  /* ═══ buka & tutup ═══ */
  let jadwalTutup = 0, jadwalSegar = 0;
  function terbuka() { const v = $("pengaturan-view"); return !!(v && !v.classList.contains("hidden")); }

  function buka() {
    const v = $("pengaturan-view");
    if (!v) return;
    clearTimeout(jadwalTutup);
    if (typeof closeSidebar === "function") { try { closeSidebar(); } catch (e) {} }
    segarkanKontrol(); segarkanAntrean();
    // Selalu tanya ulang bila server belum terbukti mendukung - hasil deploy
    // baru harus langsung terbaca, tanpa menunggu ingatan lama kedaluwarsa.
    if (!serverDukung && !memeriksaAmbang) tarikAmbang(true);
    v.classList.remove("hidden");
    void v.offsetWidth;
    v.classList.remove("opacity-0"); v.classList.add("opacity-100");
    v.style.scrollBehavior = "auto"; v.scrollTop = 0; v.style.scrollBehavior = "";
    const b = $("rk-pengaturan-btn"); if (b) { b.classList.add("aktif"); b.setAttribute("aria-expanded", "true"); }
    clearInterval(jadwalSegar);
    jadwalSegar = setInterval(function () { if (terbuka()) { segarkanKontrol(); segarkanAntrean(); } }, 4000);
    tandaiLoncat();
  }

  function tutup() {
    const v = $("pengaturan-view");
    if (!v || v.classList.contains("hidden")) return;
    v.classList.remove("opacity-100"); v.classList.add("opacity-0");
    const b = $("rk-pengaturan-btn"); if (b) { b.classList.remove("aktif"); b.setAttribute("aria-expanded", "false"); }
    clearInterval(jadwalSegar);
    clearTimeout(jadwalTutup);
    jadwalTutup = setTimeout(function () { v.classList.add("hidden"); }, 270);
  }

  function tandaiLoncat() {
    const v = $("pengaturan-view");
    if (!v) return;
    const kep = v.querySelector(".rkf-kep");
    const tinggi = kep ? kep.offsetHeight : 118;
    v.style.setProperty("--rkf-kepala", tinggi + "px");
    const batas = v.getBoundingClientRect().top + tinggi + 48;
    const bagianList = Array.prototype.slice.call(v.querySelectorAll(".rkf-bagian"));
    if (!bagianList.length) return;
    let aktif = bagianList[0].id;
    bagianList.forEach(function (s) { if (s.getBoundingClientRect().top <= batas) aktif = s.id; });
    if (v.scrollTop + v.clientHeight >= v.scrollHeight - 4) aktif = bagianList[bagianList.length - 1].id;
    v.querySelectorAll(".rkf-loncat button").forEach(function (b) { b.setAttribute("aria-current", String(b.dataset.ke === aktif)); });
  }

  /* ═══ pemasangan ═══ */
  function pasang() {
    const rel = document.querySelector("#rk-rel");
    const scroller = $("main-scroller");
    if (!rel || !scroller) { setTimeout(pasang, 300); return; }
    if ($("pengaturan-view")) return;

    const v = bangunLembar();
    scroller.appendChild(v);

    // tombol roda gigi di atas layar penuh
    const btn = document.createElement("button");
    btn.id = "rk-pengaturan-btn";
    btn.type = "button";
    btn.title = "Pengaturan";
    btn.setAttribute("aria-label", "Pengaturan");
    btn.setAttribute("aria-expanded", "false");
    btn.innerHTML = '<span class="material-symbols-outlined">settings</span>';
    const layar = $("fullscreen-btn");
    const wadahBawah = layar ? layar.parentElement : rel.lastElementChild;
    wadahBawah.insertBefore(btn, layar || wadahBawah.firstChild);
    btn.addEventListener("click", function () { terbuka() ? tutup() : buka(); });

    // kontrol
    v.addEventListener("click", function (e) {
      const b = e.target.closest(".rkp-segmen button");
      if (b) { atur(b.closest(".rkp-segmen").dataset.kunci, b.dataset.nilai); return; }
      const loncat = e.target.closest(".rkf-loncat button");
      if (loncat) { const s = $(loncat.dataset.ke); if (s) s.scrollIntoView({ block: "start" }); }
    });
    v.addEventListener("change", function (e) {
      const el = e.target;
      if (!el.dataset || !el.dataset.kunci) return;
      if (el.type === "checkbox") atur(el.dataset.kunci, el.checked);
      else if (el.type === "range") atur(el.dataset.kunci, Number(el.value));
      else atur(el.dataset.kunci, el.value);
    });
    v.addEventListener("input", function (e) {
      const el = e.target;
      if (el.type !== "range" || !el.dataset.kunci) return;
      setelan[el.dataset.kunci] = Number(el.value);
      terapkan(el.dataset.kunci, true);
      const out = $("rkp-" + el.dataset.kunci + "-nilai"); if (out) out.textContent = el.value + "%";
    });
    let jadwal = 0;
    v.addEventListener("scroll", function () {
      if (jadwal) return;
      jadwal = requestAnimationFrame(function () { jadwal = 0; tandaiLoncat(); });
    }, { passive: true });

    /* ── periksa laporan ganda ─────────────────────────────────────────── */
    const KUNCI_BUKAN_GANDA = "rk-bukan-ganda";
    const bacaBukanGanda = function () { try { return JSON.parse(localStorage.getItem(KUNCI_BUKAN_GANDA) || "[]"); } catch (e) { return []; } };
    const rataTeks = function (v) { return String(v == null ? "" : v).toLowerCase().replace(/\s+/g, " ").trim(); };
    const normNama = function (v) {
      return rataTeks(v).replace(/\([^)]*\)/g, " ").replace(/\b(bapak|bpk|pak|ibu|bu|alm|almh|almarhum|almarhumah|hj|haji|hajah|h)\b\.?/g, " ")
        .replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim();
    };
    const miripNama = function (a, b) {
      if (!a || !b) return 0;
      if (a === b) return 1;
      const m = a.length, n = b.length; let prev = []; for (let j = 0; j <= n; j++) prev[j] = j;
      for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
      return 1 - prev[n] / Math.max(m, n);
    };
    const jarakMeter = function (a, b) {
      const la1 = parseFloat(a.lat), ln1 = parseFloat(a.lng), la2 = parseFloat(b.lat), ln2 = parseFloat(b.lng);
      if (![la1, ln1, la2, ln2].every(isFinite) || !la1 || !la2) return null;
      const r = Math.PI / 180, dLa = (la2 - la1) * r, dLn = (ln2 - ln1) * r;
      const h = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(dLn / 2) * Math.sin(dLn / 2);
      return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
    };
    function cariLaporanGanda() {
      const semua = (Array.isArray(window.rkDataAsli) ? window.rkDataAsli : (typeof allData !== "undefined" ? allData : []))
        .filter(function (it) { return it && it.dateObj && !isNaN(it.dateObj) && normNama(it.nama); });
      const abaikan = bacaBukanGanda(), hasil = [];
      for (let i = 0; i < semua.length; i++) for (let j = i + 1; j < semua.length; j++) {
        const a = semua[i], b = semua[j];
        const hari = Math.abs(a.dateObj - b.dateObj) / 864e5;
        if (hari > 60) continue;
        const na = normNama(a.nama), nb = normNama(b.nama), mirip = miripNama(na, nb);
        if (mirip < 0.85 || (mirip < 1 && Math.min(na.length, nb.length) < 5)) continue;
        const desaSama = !!rataTeks(a.desakelurahan) && rataTeks(a.desakelurahan) === rataTeks(b.desakelurahan) && rataTeks(a.kec) === rataTeks(b.kec);
        const jarak = jarakMeter(a, b);
        if (!desaSama && !(jarak !== null && jarak <= 300)) continue;
        const kunci = [a.timestamp, b.timestamp].map(String).sort().join("|");
        if (abaikan.indexOf(kunci) !== -1) continue;
        const jenisSama = rataTeks(a.bencana) === rataTeks(b.bencana);
        const kuat = mirip === 1 && jenisSama && hari <= 7;
        hasil.push({ a: a.dateObj <= b.dateObj ? a : b, b: a.dateObj <= b.dateObj ? b : a, mirip: mirip, hari: hari, desaSama: desaSama, jarak: jarak, jenisSama: jenisSama, kuat: kuat, kunci: kunci });
      }
      hasil.sort(function (x, y) { return (y.kuat - x.kuat) || (x.hari - y.hari); });
      return hasil;
    }
    const bukaLaporanDariPengaturan = async function (it) {
      if (document.documentElement.dataset.saku && window.rkSaku2) {
        try { await window.rkSaku2.pergi("peta"); } catch (e) {}
        try { window.rkSaku2.detail(it); } catch (e) { openSidebarWithData(it); }
        return;
      }
      tutup();
      setTimeout(function () {
        try { const la = parseFloat(it.lat), ln = parseFloat(it.lng); if (isFinite(la) && isFinite(ln) && la) map.flyTo([la, ln], 16); } catch (e) {}
        openSidebarWithData(it);
      }, 320);
    };
    function gambarGanda() {
      const wadah = $("rkp-ganda-hasil");
      const hasil = cariLaporanGanda();
      wadah.hidden = false;
      if (!hasil.length) { wadah.innerHTML = '<p class="rkg-kosong"><span class="material-symbols-outlined">task_alt</span>Tidak ditemukan laporan yang kemungkinan ganda.</p>'; return; }
      const e = function (v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
      const rpx = function (v) { const n = parseFloat(v); try { return isFinite(n) ? formatRupiah(n) : "-"; } catch (x) { return isFinite(n) ? "Rp " + n.toLocaleString("id-ID") : "-"; } };
      const kartu = function (it, sisi) {
        const foto = (it.photos || []).filter(Boolean).length;
        return '<div class="rkg-lap"><s>' + sisi + " · " + e(it.dateObj.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })) + " " +
          e(it.dateObj.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })) + "</s><b>" + e(it.nama) + "</b>" +
          "<em>" + e([it.desakelurahan, it.kec].filter(Boolean).join(", ")) + " · " + e(it.bencana || "-") + "</em>" +
          "<em>Kerusakan " + rpx(it.nilaiKerusakan) + " · " + foto + " foto</em>" +
          '<button type="button" class="rkd-tombol-garis kecil" data-buka="' + e(it.timestamp) + '"><span class="material-symbols-outlined">open_in_new</span> Buka</button></div>';
      };
      wadah.innerHTML = '<p class="rkg-ringkas">' + hasil.length + " pasangan perlu dicek" + (hasil.some(function (h) { return h.kuat; }) ? " · " + hasil.filter(function (h) { return h.kuat; }).length + " sangat mirip" : "") + ". Buka keduanya, lalu hapus baris yang salah di spreadsheet.</p>" +
        hasil.map(function (h) {
          const alasan = [h.mirip === 1 ? "nama sama" : "nama mirip " + Math.round(h.mirip * 100) + "%", h.desaSama ? "desa sama" : "",
            h.jarak !== null ? "jarak " + (h.jarak < 1000 ? Math.round(h.jarak) + " m" : (h.jarak / 1000).toFixed(1) + " km") : "",
            h.hari < 1 ? "hari yang sama" : "selisih " + Math.round(h.hari) + " hari", h.jenisSama ? "jenis bencana sama" : "jenis bencana beda"].filter(Boolean);
          return '<div class="rkg-pasang' + (h.kuat ? " kuat" : "") + '" data-kunci="' + e(h.kunci) + '"><div class="rkg-pasang-kep"><span class="rkg-tingkat">' + (h.kuat ? "Sangat mirip" : "Perlu dicek") + "</span>" +
            '<span class="rkg-alasan">' + alasan.map(e).join(" · ") + '</span><button type="button" class="rkg-abaikan" data-abaikan="' + e(h.kunci) + '">Bukan ganda</button></div>' +
            '<div class="rkg-dua">' + kartu(h.a, "Lebih dulu") + kartu(h.b, "Lebih baru") + "</div></div>";
        }).join("");
    }
    $("rkp-ganda").addEventListener("click", function () {
      if (!admin()) { beriTahu("Masuk sebagai petugas dulu untuk memeriksa laporan ganda."); return; }
      gambarGanda();
    });
    $("rkp-ganda-hasil").addEventListener("click", function (ev) {
      const buka = ev.target.closest("[data-buka]");
      if (buka) {
        const semua = Array.isArray(window.rkDataAsli) ? window.rkDataAsli : allData;
        const it = semua.find(function (x) { return String(x.timestamp) === buka.dataset.buka; });
        if (it) bukaLaporanDariPengaturan(it);
        return;
      }
      const ab = ev.target.closest("[data-abaikan]");
      if (ab) {
        const daftar = bacaBukanGanda(); daftar.push(ab.dataset.abaikan);
        try { localStorage.setItem(KUNCI_BUKAN_GANDA, JSON.stringify(daftar)); } catch (e) {}
        gambarGanda();
        beriTahu("Ditandai bukan ganda - tidak akan muncul lagi di perangkat ini.");
      }
    });

    $("rkp-tarik").addEventListener("click", function () {
      if (window.rkIrama && window.rkIrama.paksa) window.rkIrama.paksa();
      else if (typeof fetchData === "function") fetchData();
      beriTahu("Menarik data terbaru…");
    });
    $("rkp-tes-notif").addEventListener("click", function () {
      if (!window.rkNotifBaru) { beriTahu("Modul notifikasi belum siap."); return; }
      window.rkNotifBaru.coba().then(function (hasil) {
        const kotak = $("rkp-notif-info");
        if (kotak) kotak.textContent = hasil.pesan;
        if (!hasil.ok) beriTahu(hasil.pesan);
      });
    });
    $("rkp-tes-suara").addEventListener("click", function () {
      const a = $("notification-sound");
      if (!a) return;
      terapkan("volume");
      a.muted = false; a.currentTime = 0;
      a.play().catch(function () {}).finally(function () { terapkan("suara"); });
    });
    $("rkp-kirim-antre").addEventListener("click", async function () {
      if (window.OFFLINE) await window.OFFLINE.sinkron(true);
      segarkanAntrean();
    });
    $("rkp-kosong-antre").addEventListener("click", async function () {
      const n = window.OFFLINE ? await window.OFFLINE.jumlahAntre().catch(function () { return 0; }) : 0;
      if (!n) return;
      const ok = typeof customConfirm === "function"
        ? await customConfirm(n + " laporan di antrean BELUM sampai ke server dan akan hilang permanen. Tetap kosongkan?", "Kosongkan Antrean")
        : confirm("Kosongkan antrean?");
      if (!ok) return;
      try { await window.OFFLINE.kosongkan(); beriTahu("Antrean offline dikosongkan."); }
      catch (e) { beriTahu("Gagal mengosongkan antrean: " + e.message); }
      segarkanAntrean();
    });
    $("rkp-cache").addEventListener("click", async function () {
      if (!("caches" in window)) return;
      const ok = typeof customConfirm === "function"
        ? await customConfirm("Salinan ubin peta dan berkas offline akan dihapus, lalu halaman dimuat ulang. Laporan di antrean tidak ikut terhapus.", "Bersihkan Cache")
        : confirm("Bersihkan cache?");
      if (!ok) return;
      try {
        const kunci = await caches.keys();
        await Promise.all(kunci.map(function (k) { return caches.delete(k); }));
        location.reload();
      } catch (e) { beriTahu("Gagal membersihkan cache: " + e.message); }
    });
    v.addEventListener("click", function (e) {
      if (e.target.closest("#rkp-periksa-ambang")) tarikAmbang(true);
    });
    $("rkp-simpan-ambang").addEventListener("click", function () { simpanAmbang(false); });
    $("rkp-baku-ambang").addEventListener("click", function () { simpanAmbang(true); });
    $("rkp-masuk-keluar").addEventListener("click", function () {
      if (admin()) { if (typeof handleGuestMode === "function") handleGuestMode(); segarkanKontrol(); return; }
      tutup();
      const m = $("auth-modal");
      if (m) { m.classList.remove("hidden"); setTimeout(function () { const p = $("login-password"); if (p) p.focus(); }, 120); }
    });
    $("rkp-sidik-daftar").addEventListener("click", async function () {
      if (typeof registerBiometric === "function") await registerBiometric();
      segarkanKontrol();
    });
    $("rkp-sidik-hapus").addEventListener("click", async function () {
      const ok = typeof customConfirm === "function"
        ? await customConfirm("Login cepat di perangkat ini akan dihapus. Setelah itu masuk admin memakai kata sandi lagi.", "Hapus Login Cepat")
        : confirm("Hapus login cepat?");
      if (!ok) return;
      try { localStorage.removeItem("biometric_cred_id"); } catch (e) {}
      const b = $("btn-biometric-login"); if (b) b.classList.add("hidden");
      beriTahu("Login cepat dihapus dari perangkat ini.");
      segarkanKontrol();
    });
    $("rkp-reset").addEventListener("click", async function () {
      const ok = typeof customConfirm === "function"
        ? await customConfirm("Semua pengaturan perangkat ini kembali ke bawaan.", "Kembalikan Pengaturan")
        : confirm("Kembalikan pengaturan?");
      if (!ok) return;
      setelan = Object.assign({}, BAKU);
      simpan();
      Object.keys(BAKU).forEach(function (k) { terapkan(k, true); });
      segarkanKontrol();
      beriTahu("Pengaturan perangkat dikembalikan ke bawaan.");
    });

    // Esc menutup lembar ini dulu, sebelum pendengar lain menutup lembar di bawahnya
    window.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && terbuka()) { tutup(); e.stopImmediatePropagation(); }
    }, true);

    // Pindah ke laman lain lewat rel/tombol = tutup pengaturan
    setTimeout(function () {
      ["switchView", "toggleFormView", "toggleWeatherMode"].forEach(function (nama) {
        const asli = window[nama];
        if (typeof asli !== "function") return;
        window[nama] = function () { if (terbuka()) tutup(); return asli.apply(this, arguments); };
      });
      /* Hemat data: radar tidak dipasang sama sekali */
      const radarAsli = window.siapkanRadar;
      if (typeof radarAsli === "function") {
        window.siapkanRadar = function () { if (setelan.hematData) return; return radarAsli.apply(this, arguments); };
      }
    }, 700);

    // setelan yang perlu peta / panel saringan siap dulu
    let coba = 0;
    (function tungguPeta() {
      const siapPeta = document.querySelector(".leaflet-control-layers-base label");
      const siapFilter = document.querySelector("#rk-filter .rk-tajuk");
      if ((!siapPeta || !siapFilter) && coba++ < 60) { setTimeout(tungguPeta, 500); return; }
      if (siapPeta) { terapkan("petaDasar", false); terapkan("batasKecamatan"); }
      if (siapFilter && setelan.rentangBawaan !== "all") terapkanRentang();
    })();

    segarkanKontrol();
  }

  /* setelan yang tidak bergantung pada tata letak dipasang seketika */
  ["kurangiGerak", "ukuranTeks", "panelDiam", "redup", "iramaTarik", "suara", "hematData"].forEach(function (k) { terapkan(k); });
  if (setelan.tema !== "auto") setTimeout(function () { terapkan("tema"); }, 1500);

  // ambang: salinan lokal dulu, lalu tanya server
  try {
    const simpanan = JSON.parse(localStorage.getItem(KUNCI_AMBANG) || "null");
    if (bentukAmbangSah(simpanan)) pakaiAmbang(simpanan, "tersimpan");
  } catch (e) {}
  setTimeout(function () { tarikAmbang(false); }, 6000);

  window.rkPengaturan = {
    semua: function () { return Object.assign({}, setelan); },
    ambil: function (k) { return setelan[k]; },
    atur: atur,
    buka: buka, tutup: tutup,
    tarikAmbang: tarikAmbang
  };

  if (document.readyState === "complete") setTimeout(pasang, 400);
  else window.addEventListener("load", function () { setTimeout(pasang, 400); });
})();
