
/* ══════════════════════════════════════════════════════════════════════
   SARINGAN TAHUN DI LEMBAR REPORTS
   ══════════════════════════════════════════════════════════════════════
   Pertanyaannya: tahun itu ada berapa kejadian, dan berapa bantuan
   stimulan yang keluar. Dua-duanya sudah dijawab lembar Reports - yang
   belum ada cuma cara memilih tahunnya.

   Karena itu modul ini TIDAK membuat saringan baru. Ia mengemudikan
   kedua kotak tanggal yang sudah dipakai seluruh aplikasi, lalu
   memanggil applyFiltersAndProcess() yang sama. Akibatnya peta, daftar,
   tile status, dan lembar ini selalu memandang kumpulan laporan yang
   sama - tidak mungkin lembarnya bilang 2025 sementara petanya bilang
   semua.

   Keadaan lencananya pun bukan keadaan tersendiri: tahun yang aktif
   DIBACA ULANG dari kedua kotak tanggal setiap kali lembar digambar.
   Jadi kalau tanggalnya diubah dari panel saringan atau dari kalender,
   lencana di sini ikut benar tanpa perlu diberi tahu.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";

  const AWAL = "-01-01", AKHIR = "-12-31";

  function kotak() {
    return {
      a: document.getElementById("filter-start-date"),
      b: document.getElementById("filter-end-date")
    };
  }

  /* Tahun yang benar-benar ada datanya, terbaru dulu, berikut cacahnya. */
  function daftarTahun() {
    const data = (typeof allData !== "undefined" && Array.isArray(allData)) ? allData : [];
    const h = {};
    data.forEach(function (it) {
      const d = it && it.dateObj;
      if (!d || isNaN(d)) return;
      const t = d.getFullYear();
      h[t] = (h[t] || 0) + 1;
    });
    return Object.keys(h).map(Number).sort(function (x, y) { return y - x; })
      .map(function (t) { return { tahun: t, n: h[t] }; });
  }

  /* "all" kalau kedua kotak kosong, "2025" kalau rentangnya tepat satu
     tahun penuh, dan null kalau tidak sejajar tahun mana pun. Yang
     terakhir harus terbaca: kalau tidak, lencana "Semua tahun" akan
     menyala padahal datanya sedang dipotong rentang lain. */
  function tahunAktif() {
    const k = kotak();
    const a = k.a ? String(k.a.value || "").trim() : "";
    const b = k.b ? String(k.b.value || "").trim() : "";
    if (!a && !b) return "all";
    if (a.length === 10 && b.length === 10 && a.slice(0, 4) === b.slice(0, 4) &&
        a.slice(4) === AWAL && b.slice(4) === AKHIR) return a.slice(0, 4);
    return null;
  }

  /* flatpickr yang memegang tampilan kotaknya; menulis .value saja
     membuat teks yang dilihat pengguna tertinggal di tanggal lama. */
  function isi(el, nilai) {
    if (!el) return;
    const fp = el._flatpickr;
    if (fp) { if (nilai) fp.setDate(nilai, false); else fp.clear(false); }
    else el.value = nilai || "";
  }

  function pilih(nilai) {
    const k = kotak();
    if (nilai === "all") { isi(k.a, ""); isi(k.b, ""); }
    else { isi(k.a, nilai + AWAL); isi(k.b, nilai + AKHIR); }
    selaraskanPanel(nilai);
    if (typeof currentPage !== "undefined") currentPage = 1;
    if (typeof applyFiltersAndProcess === "function") applyFiltersAndProcess(true);
  }

  /* Panel saringan punya kelompok "Rentang" sendiri yang menandai
     pilihannya sendiri saat diklik. Kalau tahun dipilih dari sini,
     lencana di sana akan terus mengaku "Semua" - jadi tandanya dicabut.
     Dicari lewat DOM dan dibungkus try: kalau panelnya belum terpasang
     atau berubah bentuk, saringan tahunnya tetap jalan. */
  function selaraskanPanel(nilai) {
    try {
      const acuan = document.querySelector('#rk-filter .rk-opsi > button[data-nilai="tahun"]');
      if (!acuan || !acuan.parentNode) return;
      Array.prototype.forEach.call(acuan.parentNode.children, function (b) {
        b.setAttribute("aria-pressed",
          String(nilai === "all" && b.dataset.nilai === "all"));
      });
    } catch (e) {}
  }

  function tombol(wadah, nilai, label, n) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.tahun = nilai;
    b.innerHTML = "<span></span><em></em>";
    b.firstChild.textContent = label;
    b.lastChild.textContent = n.toLocaleString("id-ID");
    b.setAttribute("aria-label", (nilai === "all" ? "Semua tahun" : "Tahun " + label) +
      ", " + n.toLocaleString("id-ID") + " laporan");
    b.addEventListener("click", function () { pilih(nilai); });
    wadah.appendChild(b);
  }

  function gambar() {
    const wadah = document.getElementById("rkr-tahun");
    if (!wadah) return;
    const tahun = daftarTahun();
    if (!tahun.length) { wadah.hidden = true; return; }
    wadah.hidden = false;

    /* Digambar ulang hanya kalau susunan tahunnya memang berubah -
       kalau tidak, tombol yang sedang disentuh pengguna ikut terhapus
       setiap kali lembar menggambar dirinya. */
    const kunci = tahun.map(function (t) { return t.tahun + ":" + t.n; }).join(",");
    if (wadah.dataset.kunci !== kunci) {
      wadah.dataset.kunci = kunci;
      wadah.innerHTML = "";
      const label = document.createElement("b");
      label.textContent = "Tahun kejadian";
      wadah.appendChild(label);
      tombol(wadah, "all", "Semua tahun",
        tahun.reduce(function (a, t) { return a + t.n; }, 0));
      tahun.forEach(function (t) { tombol(wadah, String(t.tahun), String(t.tahun), t.n); });
      const catat = document.createElement("s");
      catat.id = "rkr-tahun-catat";
      wadah.appendChild(catat);
    }

    const aktif = tahunAktif();
    Array.prototype.forEach.call(wadah.querySelectorAll("button"), function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.tahun === aktif));
    });
    /* Memilih tahun di sini ikut menyaring peta dan daftar. Itu memang
       disengaja, tapi tidak boleh jadi kejutan - jadi dikatakan. */
    const catat = document.getElementById("rkr-tahun-catat");
    if (catat) {
      catat.textContent = aktif === null
        ? "rentang tanggal khusus sedang aktif"
        : (aktif === "all" ? "" : "peta dan daftar ikut tersaring");
    }
  }

  window.rkTahun = {
    gambar: gambar, pilih: pilih, aktif: tahunAktif, daftar: daftarTahun
  };
})();
