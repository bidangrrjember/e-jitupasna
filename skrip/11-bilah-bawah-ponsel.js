
/* =========================================================================
   Di ponsel ada dua bilah bertingkat di dasar layar: navigasi utama paling
   bawah, dan sub-tab Logistik tepat di atasnya. Tinggi keduanya TIDAK
   dipatok angka tetap - ikut ukuran font, panjang label, dan safe-area
   ponsel masing-masing, jadi tebakan manual pasti meleset di sebagian alat.

   Skrip ini mengukurnya langsung lalu menaruh hasilnya di variabel CSS,
   sehingga posisi sub-tab dan ruang bawah halaman selalu pas.
   ========================================================================= */
(function () {
  const akar = document.documentElement;

  function ukur() {
    const sempit = window.matchMedia("(max-width: 767px)").matches;
    const nav = document.getElementById("main-nav");
    /* Bilah Logistik yang mengambang sudah dibuang - sub-navigasinya
       pindah ke kepala laman. Jadi sekarang hanya ada SATU bilah di dasar
       layar, dan itu navigasi utama aplikasi. */
    akar.style.setProperty("--bilah-sub", "0px");

    if (!sempit) {
      // Di layar lebar navigasi utama kembali ke header, jadi tidak
      // memakan ruang di dasar layar.
      akar.style.setProperty("--bilah-bawah", "0px");
      return;
    }

    // Hanya satu bilah yang tampil pada satu waktu: bilah Logistik saat
    // tampilan Logistik terbuka, selain itu navigasi utama.
    /* Satu bilah saja sekarang: navigasi utama, yang tetap tampil juga
       saat Logistik terbuka. */
    if (nav) {
      const t = Math.round(nav.getBoundingClientRect().height);
      if (t > 0) akar.style.setProperty("--bilah-bawah", t + "px");
    }
  }

  window.addEventListener("resize", ukur);
  window.addEventListener("orientationchange", function () { setTimeout(ukur, 250); });

  // Diukur ulang setiap berpindah tampilan: bilah sub-tab baru punya
  // ukuran setelah tampilan Logistik benar-benar terlihat.
  const _switch = window.switchView;
  if (typeof _switch === "function") {
    window.switchView = function () {
      const h = _switch.apply(this, arguments);
      setTimeout(ukur, 60);
      setTimeout(ukur, 450);   // setelah animasi tampilan selesai
      return h;
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { setTimeout(ukur, 60); });
  } else {
    setTimeout(ukur, 60);
  }
  window.addEventListener("load", ukur);
})();
