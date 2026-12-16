
/* =========================================================================
   TEMA MENGIKUTI PERANGKAT
   Dijalankan paling awal (sebelum CSS & isi halaman) supaya tema gelap
   sudah terpasang saat frame pertama digambar - tanpa kedipan putih.

   Bawaannya mengikuti perangkat. Tombol tema di pita atas tetap hanya
   berlaku selama halaman terbuka; yang DISIMPAN hanyalah pilihan di lembar
   Pengaturan (kunci "rk-pengaturan", medan "tema"). Dibaca di sini juga -
   bukan menunggu modul Pengaturan - supaya tidak ada kedipan tema salah.
   ========================================================================= */
(function () {
  var perangkatGelap = window.matchMedia
    && window.matchMedia("(prefers-color-scheme: dark)").matches;

  var pilihan = "auto", setelan = {};
  try { setelan = JSON.parse(localStorage.getItem("rk-pengaturan") || "{}") || {}; } catch (e) {}
  if (setelan.tema === "terang" || setelan.tema === "gelap") pilihan = setelan.tema;

  var gelap = pilihan === "auto" ? perangkatGelap : pilihan === "gelap";
  if (gelap) document.documentElement.classList.add("dark");
  if (setelan.kurangiGerak) document.documentElement.classList.add("rk-tenang");
  if (setelan.ukuranTeks === "besar") document.documentElement.classList.add("rk-teks-besar");

  // Bersihkan sisa simpanan dari versi sebelumnya supaya tidak mengganggu.
  // Dibungkus try/catch karena localStorage bisa diblokir browser (mode
  // penyamaran, setelan privasi, atau halaman dibuka langsung dari berkas).
  try { localStorage.removeItem("tema"); } catch (e) {}
})();

/* =========================================================================
   MODE SAKU - ponsel & tablet
   Ditentukan sepagi mungkin supaya frame pertama sudah bertata letak benar.
     hp         ponsel tegak (lebar < 768)
     hp-rebah   ponsel rebah (tinggi <= 520, melebar)
     tab        tablet tegak (768 - 1180, tegak)
     tab-rebah  tablet rebah (768 - 1180, melebar) - tata letak desktop
     (kosong)   desktop
   Perubahan diumumkan lewat peristiwa "rk-saku".
   ========================================================================= */
(function () {
  var akar = document.documentElement;
  function tentukan() {
    var w = window.innerWidth, h = window.innerHeight, rebah = w > h, m = "";
    if (rebah && h <= 520) m = "hp-rebah";
    else if (w < 768) m = "hp";
    else if (w <= 1180) m = rebah ? "tab-rebah" : "tab";
    if ((akar.getAttribute("data-saku") || "") === m) return;
    if (m) akar.setAttribute("data-saku", m); else akar.removeAttribute("data-saku");
    try { window.dispatchEvent(new CustomEvent("rk-saku", { detail: m })); } catch (e) {}
  }
  tentukan();
  window.addEventListener("resize", tentukan);
  window.addEventListener("orientationchange", function () { setTimeout(tentukan, 120); });
})();
