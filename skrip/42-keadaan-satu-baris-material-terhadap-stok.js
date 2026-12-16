
/* =========================================================================
   KEADAAN SATU BARIS MATERIAL TERHADAP STOK
   =========================================================================
   Dipakai dua kali: saat baris digambar (di dalam openSidebarWithData) dan
   tiap kali angkanya diketik ulang. Ditulis sekali di sini supaya keduanya
   tidak bisa berbeda pendapat soal ambang dan pembulatan.
   ========================================================================= */
(function () {
  "use strict";
  var MEPET = 0.75;          /* 3/4 stok terpakai -> kuning */

  function ang(v) { return Number(v).toLocaleString("id-ID"); }

  window.rkStokBaris = function (jumlah, info) {
    var n = parseFloat(jumlah);
    if (!isFinite(n) || n < 0) n = 0;
    if (!info || !info.ada) {
      return { kelas: "", lebar: 0, bar: false, teks: "belum ada di Inventori" };
    }
    var stok = Number(info.stok) || 0;
    var awalan = info.satuan ? info.satuan + " \u00b7 " : "";
    if (n <= 0) return { kelas: "", lebar: 0, bar: true, teks: awalan + "stok " + ang(stok) };

    var teks = awalan + ang(n) + " dari " + ang(stok);
    if (n > stok) return { kelas: "rkb-kurang", lebar: 100, bar: true, teks: teks };
    var pakai = stok > 0 ? n / stok : 1;
    return {
      kelas: pakai >= MEPET ? "rkb-mepet" : "",
      /* sedikit pun tetap terlihat: bar 0 px tidak mengatakan apa-apa */
      lebar: Math.max(3, Math.round(pakai * 100)),
      bar: true, teks: teks
    };
  };

  /* Diketik -> baris itu saja yang dihitung ulang. Fase tangkap dipakai
     supaya tetap jalan walau ada penangan lain yang menghentikan perambatan. */
  function segarkan(label) {
    var inp = label.querySelector("input");
    var teks = label.querySelector(".rkd-isi-nama s");
    if (!inp || !teks) return;
    var bs = window.rkStokBaris(inp.value, {
      ada: label.getAttribute("data-ada") === "1",
      stok: Number(label.getAttribute("data-stok")) || 0,
      satuan: label.getAttribute("data-satuan") || ""
    });
    label.classList.remove("rkb-mepet", "rkb-kurang");
    if (bs.kelas) label.classList.add(bs.kelas);
    teks.textContent = bs.teks;
    var isi = label.querySelector(".rkb-bar > b");
    if (isi) isi.style.width = bs.lebar + "%";
  }

  document.addEventListener("input", function (e) {
    var l = e.target && e.target.closest ? e.target.closest(".rkd-isi-bantuan[data-ada]") : null;
    if (l) segarkan(l);
  }, true);
})();
