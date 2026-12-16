
/* =========================================================================
   SESI LOGIN DI SERVER
   =========================================================================
   Kata sandi diperiksa GAS (aksi "login") dan dibalas token sesi 30 hari
   yang disimpan di perangkat ini. Token disisipkan otomatis ke SETIAP
   permintaan ke Apps Script: GET mendapat ?token=, POST ber-isi JSON
   mendapat "token" - jadi kode lama yang memanggil fetch(DATA_URL) tidak
   perlu diubah satu per satu. Tanpa token yang sah, server hanya mengirim
   data yang sudah disamarkan dan menolak semua aksi tulis.
   ========================================================================= */
(function () {
  "use strict";
  var KUNCI = "rk-sesi-v1", GAS = "https://script.google.com/macros/";
  var sesi = null;
  try { var v = JSON.parse(localStorage.getItem(KUNCI) || "null"); if (v && v.token && v.kedaluwarsa > Date.now()) sesi = v; } catch (e) {}
  var rkSesi = {
    aktif: function () { if (sesi && sesi.kedaluwarsa <= Date.now()) sesi = null; return !!sesi; },
    token: function () { return rkSesi.aktif() ? sesi.token : ""; },
    simpan: function (token, kedaluwarsa) {
      sesi = { token: token, kedaluwarsa: kedaluwarsa || Date.now() + 30 * 864e5 };
      try { localStorage.setItem(KUNCI, JSON.stringify(sesi)); } catch (e) {}
    },
    hapus: function () {
      sesi = null;
      try { localStorage.removeItem(KUNCI); } catch (e) {}
      /* Keluar penuh / sesi dicabut: salinan data LENGKAP (rk-data-terakhir,
         modul DATA TERAKHIR YANG BERHASIL) ikut dibuang - tanpa ini data
         pribadi penerima tertinggal di perangkat sesudah petugas keluar.
         Salinan tamu (_samar dari server) aman dan dibiarkan. Kunci layar
         tidak lewat sini, jadi buka-kunci tanpa sinyal tetap punya datanya. */
      try {
        var salinan = localStorage.getItem("rk-data-terakhir");
        if (salinan && salinan.indexOf('"_samar":true') === -1) {
          localStorage.removeItem("rk-data-terakhir");
          localStorage.removeItem("rk-data-terakhir-jam");
        }
      } catch (e) {}
    },
    habis: null   // diisi modul login: dipanggil saat server menjawab kode "SESI"
  };
  window.rkSesi = rkSesi;

  var asli = window.fetch.bind(window);
  window.fetch = function (input, init) {
    if (typeof input !== "string" || input.indexOf(GAS) !== 0) return asli(input, init);
    var tok = rkSesi.token();
    var metode = String((init && init.method) || "GET").toUpperCase();
    if (tok && metode === "GET" && !/[?&]token=/.test(input)) {
      input += (input.indexOf("?") >= 0 ? "&" : "?") + "token=" + encodeURIComponent(tok);
    }
    /* Tiap GET diberi penanda unik (_rk), termasuk percobaan ulang: GET ke alamat
       yang persis sama kadang dijawab Google dengan tautan echo lama yang sudah
       kedaluwarsa (404). Apps Script mengabaikan parameter ini. */
    if (metode === "GET") {
      input += (input.indexOf("?") >= 0 ? "&" : "?") + "_rk=" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    }
    if (tok && metode === "POST" && init && typeof init.body === "string" && /^\s*\{/.test(init.body)) {
      var kosong = /^\s*\{\s*\}\s*$/.test(init.body);
      init = Object.assign({}, init, { body: init.body.replace(/^\s*\{/, '{"token":' + JSON.stringify(tok) + (kosong ? "" : ",")) });
    }
    var janji = asli(input, init);
    if (metode === "POST" && !(init && init.mode === "no-cors")) {
      janji.then(function (res) {
        if (!res || !res.ok) return;
        res.clone().text().then(function (t) {
          if (t.length > 4000 || t.indexOf('"SESI"') < 0) return;
          // hanya jika permintaan ini dikirim DENGAN token yang masih dipakai sekarang -
          // jawaban untuk permintaan tamu yang tiba setelah login bukan tanda sesi habis
          if (!tok || tok !== rkSesi.token()) return;
          try { if (JSON.parse(t).kode === "SESI" && typeof rkSesi.habis === "function") rkSesi.habis(); } catch (e) {}
        }).catch(function () {});
      }).catch(function () {});
    }
    return janji;
  };
})();
