
/* =========================================================================
   DATA PRIBADI DISAMARKAN UNTUK TAMU
   =========================================================================
   Selama belum login (mode tamu), laporan yang dipakai SELURUH tampilan -
   peta, daftar kerja, pencarian, detail, tabel, notifikasi - adalah salinan
   yang sudah disamarkan. Penyamaran dilakukan sekali di jalur data
   (fetchData -> allData), bukan di tiap tampilan, jadi tampilan baru yang
   kelak ditambahkan otomatis ikut aman.

     nama              "Suhaidi" -> "Su•••", "Cholid Hasan" -> "Ch••• H."
     jalan/dusun, RT/RW, tempat tinggal, status rumah      dihapus
     titik peta        digeser ±100–300 m, tetap (tidak melompat tiap muat)
     foto KTP/KK, pengkajian, personil, nomor surat       dihapus
     foto kerusakan & foto kegiatan                       tetap tampil
     tautan dokumen    diganti penanda (status penanganan tetap terhitung)
     kolom ber-nama nik/hp/telepon/ktp/kontak             dihapus
     nomor telepon (noHp)                                 dihapus

   Data asli disimpan di window.rkDataAsli dan dipakai lagi begitu petugas
   login; logout / kunci otomatis menyamarkannya kembali.

   BATASAN: ini penyamaran di TAMPILAN. Data lengkap masih dikirim server ke
   browser, jadi orang yang membuka alat pengembang masih bisa membacanya.
   Perlindungan penuh butuh server yang hanya mengirim data lengkap ke
   pengguna yang sudah login (rencana "login di server").
   ========================================================================= */
(function () {
  var akar = document.documentElement;
  var HAPUS = ["jalandusun", "rt", "rw", "tempatTinggal", "statusRumah", "pengkajian", "personil",
               "noSuratPengiriman", "noBAPenyerahan", "noBATerpal", "noHp"];
  var TAUTAN = ["linkDisposisi", "linkSerahTerima", "linkMonitoring", "linkLaporan", "linkDokumen", "linkFotoIdentitas", "linkDokSerahTerima", "linkDokMonitoring", "fotoSerahTerima", "fotoMonitoring"];
  var CURIGA = /(^|_)(nik|ktp|kk|hp|telp|telepon|phone|wa|whatsapp|kontak|email)($|_)|nomor ?hp|no ?hp|no ?telp/i;
  var PENANDA = "tersembunyi";

  function aktif() {
    try { return !(typeof isLoggedIn !== "undefined" && isLoggedIn === true); } catch (e) { return true; }
  }
  /* angka semu 0..1 yang tetap untuk teks yang sama */
  function acak(teks) {
    var h = 2166136261, s = String(teks);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0) / 4294967295;
  }
  function nama(n) {
    var t = String(n == null ? "" : n).replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
    if (!t || t === "-") return String(n == null ? "" : n);
    return t.split(" ").map(function (k, i) {
      var huruf = k.replace(/[^A-Za-zÀ-ÿ']/g, "");
      if (!huruf) return "";
      if (i === 0) return huruf.length <= 2 ? huruf.charAt(0) + "•" : huruf.slice(0, 2) + "•••";
      return huruf.charAt(0).toUpperCase() + ".";
    }).filter(Boolean).join(" ");
  }
  function salin(it) {
    if (!it || typeof it !== "object") return it;
    // sudah disamarkan server (tanpa token sah) - jangan disamarkan dua kali
    if (it._samar) { var s0 = Object.assign({}, it); s0.__samar = true; s0.fotoIdentitas = []; return s0; }
    var c = {};
    Object.keys(it).forEach(function (k) {
      if (HAPUS.indexOf(k) >= 0 || CURIGA.test(k)) return;
      c[k] = it[k];
    });
    c.nama = nama(it.nama);
    TAUTAN.forEach(function (k) {
      if (k in it) c[k] = (it[k] && String(it[k]).trim() && it[k] !== "-") ? PENANDA : "";
    });
    // foto kerusakan & foto kegiatan boleh dilihat tamu; foto KTP/KK tidak
    c.fotoIdentitas = [];
    var lat = parseFloat(it.lat), lng = parseFloat(it.lng);
    if (isFinite(lat) && isFinite(lng)) {
      var kunci = String(it.timestamp || it.idx) + "|" + it.nama;
      var sudut = acak(kunci + "a") * Math.PI * 2;
      var jarak = 0.0009 + acak(kunci + "b") * 0.0018;   // ±100–300 m
      c.lat = lat + Math.sin(sudut) * jarak;
      c.lng = lng + Math.cos(sudut) * jarak / Math.cos(lat * Math.PI / 180);
    }
    c.__samar = true;
    return c;
  }
  function terapkan(daftar) {
    if (!Array.isArray(daftar)) return daftar;
    return aktif() ? daftar.map(salin) : daftar;
  }

  /* ── pergantian status login ── */
  var terakhir = null;
  function tutupDetail() {
    try {
      var sb = document.getElementById("sidebar");
      if (sb && sb.classList.contains("translate-x-0") && typeof closeSidebar === "function") closeSidebar();
    } catch (e) {}
    var tutup = document.querySelector('#sk-detail.on [data-aksi="tutup-lembar"]');
    if (tutup) tutup.click();
  }
  function sinkron() {
    var tamu = aktif();
    akar.classList.toggle("rk-tamu", tamu);
    if (tamu === terakhir) return;
    var awal = terakhir === null;
    terakhir = tamu;
    if (Array.isArray(window.rkDataAsli)) {
      try { allData = terapkan(window.rkDataAsli); } catch (e) {}
    }
    if (!awal) {
      tutupDetail();
      // laman Logistik yang sedang terbuka ikut digambar ulang: nama
      // penerima disamarkan saat dirakit, jadi perubahan mode tamu baru
      // terlihat setelah catatannya dirakit ulang
      try { if (window.STM && STM.isActive && STM.isActive()) STM.refresh(); } catch (e) {}
    }
  }

  /* ── catatan kecil di detail ── */
  var CATATAN = '<span class="material-symbols-outlined" aria-hidden="true">visibility_off</span>' +
    "<span>Nama, alamat rinci, foto KTP/KK, dan dokumen disamarkan untuk tamu. " +
    '<button type="button" data-samar-masuk>Masuk sebagai petugas</button></span>';
  function catatanDi(wadah, sebelum) {
    if (!wadah || !aktif() || wadah.querySelector(".rk-samar-catatan")) return;
    var el = document.createElement("div");
    el.className = "rk-samar-catatan";
    el.innerHTML = CATATAN;
    wadah.insertBefore(el, sebelum === undefined ? wadah.firstChild : sebelum);
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-samar-masuk]");
    if (!b) return;
    tutupDetail();
    var m = document.getElementById("auth-modal");
    if (m) { m.classList.remove("hidden"); setTimeout(function () { var p = document.getElementById("login-password"); if (p) p.focus(); }, 120); }
  });

  /* ── penerima di tabel Logistik (datanya dari lembar logistik, bukan allData) ── */
  function pasang() {
    if (typeof window.updateAuthUI === "function" && !window.updateAuthUI.__samar) {
      var lama = window.updateAuthUI;
      window.updateAuthUI = function () { var r = lama.apply(this, arguments); sinkron(); return r; };
      window.updateAuthUI.__samar = true;
    }
    if (typeof window.openSidebarWithData === "function" && !window.openSidebarWithData.__samar) {
      var bukaLama = window.openSidebarWithData;
      window.openSidebarWithData = function () {
        var r = bukaLama.apply(this, arguments);
        catatanDi(document.getElementById("sidebar-content"));
        return r;
      };
      window.openSidebarWithData.__samar = true;
    }
    var detailSaku = document.getElementById("sk-detail");
    if (detailSaku && !detailSaku.__samar) {
      detailSaku.__samar = true;
      new MutationObserver(function () {
        var tombol = detailSaku.querySelector('[data-aksi="detail-lengkap"]');
        if (tombol) catatanDi(detailSaku, tombol);
      }).observe(detailSaku, { childList: true });
    }
    sinkron();
  }
  document.addEventListener("DOMContentLoaded", pasang);
  window.addEventListener("load", function () { setTimeout(pasang, 0); setTimeout(pasang, 2500); });

  window.rkSamar = { aktif: aktif, nama: nama, salin: salin, terapkan: terapkan, sinkron: sinkron };
})();
