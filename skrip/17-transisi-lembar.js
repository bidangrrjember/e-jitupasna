
/* ══════════════════════════════════════════════════════════════════════
   TRANSISI LEMBAR
   ══════════════════════════════════════════════════════════════════════
   Dua hal yang tidak bisa dikerjakan CSS saja:

   1. NIAT LEBIH DULU DARI HASIL. Kode lama baru menampilkan lembar 300 ms
      setelah tombol ditekan, jadi kalau peredupan menunggu lembarnya
      tampil, ada jeda kosong. Maka tujuan perpindahan dibaca langsung dari
      pemanggilan switchView / toggleFormView / toggleWeatherMode, dan
      .rk-fokus dipasang saat itu juga. Setelah semua animasi selesai,
      kelasnya dicocokkan lagi dengan keadaan DOM yang sebenarnya - jadi
      pemanggilan yang ternyata ditolak (tamu membuka Logistik, misalnya)
      tidak meninggalkan peta redup.

   2. LOGISTIK TIDAK PUNYA ANIMASI KELUAR. STM.exitView/enterView langsung
      menyembunyikan lembar lain. Jadi sebelum memanggilnya, lembar yang
      sedang tampil diberi keadaan keluar dulu, lalu kode aslinya dipanggil
      sesudah animasinya selesai. Kode aslinya sendiri tidak diubah.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const $ = function (id) { return document.getElementById(id); };
  const LEMBAR = ["reports-view", "logistik-view", "form-view", "weather-focus-view", "pengaturan-view", "rks"];
  const JEDA_KELUAR = 240;
  const kurangiGerak = function () {
    return document.documentElement.classList.contains("rk-tenang") ||
      (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  };
  const utama = function () { return document.querySelector("body.rk main") || document.querySelector("main"); };

  function tampil(el) { return !!(el && !el.hidden && !el.classList.contains("hidden") && !el.classList.contains("opacity-0")); }
  function adaLembarTampil() { return LEMBAR.some(function (id) { return tampil($(id)); }); }
  function sudahMasuk() { return typeof isLoggedIn !== "undefined" && isLoggedIn === true; }

  /* ── niat & pencocokan ── */
  let tahanSampai = 0, jadwalCocok = 0;
  function pasangFokus(f) { const m = utama(); if (m) m.classList.toggle("rk-fokus", !!f); }
  /* Panel detail korban milik peta. Begitu pengguna berangkat ke lembar
     lain, panel itu ikut ditutup - kalau tidak, ia tertinggal mengambang di
     atas lembar. Hanya dilakukan saat BERPINDAH, bukan saat mencocokkan:
     detail yang sengaja dibuka dari kotak cari selagi lembar terbuka tidak
     boleh langsung tertutup sendiri. */
  function tutupDetail() {
    const sb = $("sidebar");
    if (sb && sb.classList.contains("translate-x-0") && typeof closeSidebar === "function") {
      try { closeSidebar(); } catch (e) { console.error("[transisi] tutup detail:", e); }
    }
  }
  function niat(f) {
    if (f) tutupDetail();
    pasangFokus(f);
    tahanSampai = Date.now() + 950;
    clearTimeout(jadwalCocok);
    jadwalCocok = setTimeout(cocokkan, 980);
  }
  function cocokkan() {
    if (Date.now() < tahanSampai) return;
    pasangFokus(adaLembarTampil());
  }
  /* Lembar yang dibuka bukan lewat switchView - Kesehatan Data - menyatakan
     niatnya lewat sini, supaya peredupan petanya mulai bersamaan dengan
     lembar-lembar lain, bukan tidak sama sekali. */
  window.rkLembarNiat = function (buka) { niat(!!buka); };

  function keluarkan(el) {
    el.classList.remove("opacity-100", "scale-100");
    el.classList.add("opacity-0", "scale-95");
  }

  function pasang() {
    if (typeof window.switchView !== "function" || !utama()) { setTimeout(pasang, 250); return; }
    if (window.__rkTransisiTerpasang) return;
    window.__rkTransisiTerpasang = true;

    /* switchView: tujuan menentukan fokus; Logistik yang sedang tampil
       dimundurkan dulu sebelum kode lama menyembunyikannya seketika. */
    const _switch = window.switchView;
    window.switchView = function (tujuan) {
      const self = this, args = arguments;
      if (!(tujuan === "logistik" && !sudahMasuk())) niat(tujuan !== "dashboard");
      const lv = $("logistik-view");
      if (tujuan !== "logistik" && tampil(lv) && !kurangiGerak()) {
        keluarkan(lv);
        setTimeout(function () { _switch.apply(self, args); }, JEDA_KELUAR);
        return;
      }
      if (tujuan === "logistik" && sudahMasuk() && !kurangiGerak()) {
        const lain = [$("reports-view"), $("weather-focus-view")].filter(tampil)[0];
        if (lain) {
          keluarkan(lain);
          setTimeout(function () { _switch.apply(self, args); }, JEDA_KELUAR);
          return;
        }
      }
      return _switch.apply(self, args);
    };

    /* Laporan Baru: membuka selalu fokus; menutup kembali ke laman yang
       dipulihkan kode lama (Reports atau Dashboard). */
    const _form = window.toggleFormView;
    if (typeof _form === "function") {
      window.toggleFormView = function () {
        const fv = $("form-view");
        const membuka = !!(fv && fv.classList.contains("hidden"));
        const kembali = (typeof lastActiveView !== "undefined" && lastActiveView === "reports");
        niat(membuka ? true : kembali);
        return _form.apply(this, arguments);
      };
    }

    /* Cuaca: sama; dari Logistik, Logistik dimundurkan dulu. */
    const _cuaca = window.toggleWeatherMode;
    if (typeof _cuaca === "function") {
      window.toggleWeatherMode = function () {
        const self = this, args = arguments;
        const membuka = !(typeof isWeatherMode !== "undefined" && isWeatherMode);
        const kembali = (typeof lastActiveView !== "undefined" && lastActiveView === "reports");
        niat(membuka ? true : kembali);
        const lv = $("logistik-view");
        if (membuka && tampil(lv) && !kurangiGerak()) {
          keluarkan(lv);
          setTimeout(function () { _cuaca.apply(self, args); }, JEDA_KELUAR);
          return;
        }
        return _cuaca.apply(self, args);
      };
    }

    /* Peta di dalam <main> ikut mengubah kelas terus-menerus (penanda,
       ubin). Karena itu pengamatnya dijatah - sekali jadwal per giliran,
       tidak diulur tiap kali ada perubahan, supaya tidak pernah tertunda
       tanpa ujung. */
    let terjadwal = false;
    new MutationObserver(function () {
      if (terjadwal) return;
      terjadwal = true;
      setTimeout(function () { terjadwal = false; cocokkan(); }, 60);
    }).observe(utama(), { subtree: true, attributes: true, attributeFilter: ["class"] });
    cocokkan();
  }

  if (document.readyState === "complete") setTimeout(pasang, 300);
  else window.addEventListener("load", function () { setTimeout(pasang, 300); });
})();
