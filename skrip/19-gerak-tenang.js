
(function () {
  function tenang() {
    return document.documentElement.classList.contains("rk-tenang") ||
      !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  /* Memasang kelas animasi lalu mencabutnya sesudah lama tertentu. Dicabut
     lewat pewaktu, bukan animationend: baris-baris hasil pencarian punya
     animasi sendiri yang selesai belakangan, dan animationend dari wadahnya
     akan memotong animasi baris yang masih berjalan. Token mencegah pewaktu
     lama mencabut kelas milik animasi yang lebih baru. */
  function mainkan(el, kelas, ms, sesudah) {
    const token = (el.__rkToken = (el.__rkToken || 0) + 1);
    el.classList.remove(kelas);
    void el.offsetWidth;               // mulai ulang animasi yang sama
    el.classList.add(kelas);
    setTimeout(function () {
      if (el.__rkToken !== token) return;
      el.classList.remove(kelas);
      if (sesudah) sesudah();
    }, ms);
  }
  function hentikan(el, kelas) {
    el.__rkToken = (el.__rkToken || 0) + 1;
    el.classList.remove(kelas);
  }

  /* ── tombol Laporan Baru ── */
  function pasangFab() {
    const fab = document.getElementById("open-form-btn");
    if (!fab || !document.body.classList.contains("rk")) return false;
    if (fab.__rkAnim) return true;
    fab.__rkAnim = true;

    /* Jalur lama menyembunyikannya dengan dua cara: .hidden (seketika) atau
       opacity-0 lebih dulu lalu .hidden 300 ms kemudian. Keduanya dianggap
       "hilang" sejak tanda pertamanya, supaya animasinya mulai saat tombol
       lain ditekan - bukan 300 ms sesudahnya. */
    const tampak = function () {
      return !fab.classList.contains("hidden") && !fab.classList.contains("opacity-0");
    };
    const ukur = function () {
      const w = fab.offsetWidth;
      if (w > 40) fab.style.setProperty("--rk-fab-lebar", w + "px");
    };

    let terakhir = tampak();
    if (terakhir) ukur(); else fab.classList.add("rk-fab-mati");

    new MutationObserver(function () {
      const kini = tampak();
      if (kini === terakhir) return;       // termasuk perubahan kelas milik modul ini
      terakhir = kini;

      if (kini) {
        hentikan(fab, "rk-fab-keluar");
        fab.classList.remove("rk-fab-mati");
        ukur();                             // lebar alami, sebelum animasi dipasang
        if (!tenang()) mainkan(fab, "rk-fab-masuk", 460);
      } else {
        hentikan(fab, "rk-fab-masuk");
        fab.classList.add("rk-fab-mati");
        if (!tenang()) mainkan(fab, "rk-fab-keluar", 360);
      }
    }).observe(fab, { attributes: true, attributeFilter: ["class"] });
    return true;
  }

  /* ── hasil pencarian ── */
  function pasangCari() {
    const hasil = document.getElementById("search-results");
    if (!hasil || !document.body.classList.contains("rk")) return false;
    if (hasil.__rkAnim) return true;
    hasil.__rkAnim = true;

    let terakhir = !hasil.classList.contains("hidden");

    new MutationObserver(function () {
      const kini = !hasil.classList.contains("hidden");
      if (kini === terakhir) return;
      terakhir = kini;
      if (tenang()) { hentikan(hasil, "rk-cari-masuk"); hentikan(hasil, "rk-cari-keluar"); return; }

      if (kini) {
        hentikan(hasil, "rk-cari-keluar");
        mainkan(hasil, "rk-cari-masuk", 560);
      } else {
        hentikan(hasil, "rk-cari-masuk");
        mainkan(hasil, "rk-cari-keluar", 220);
      }
    }).observe(hasil, { attributes: true, attributeFilter: ["class"] });
    return true;
  }

  function pasang() { return pasangFab() & pasangCari(); }
  if (!pasang()) {
    let sisa = 80;
    const jam = setInterval(function () {
      if (pasang() || --sisa <= 0) clearInterval(jam);
    }, 250);
  }
})();
