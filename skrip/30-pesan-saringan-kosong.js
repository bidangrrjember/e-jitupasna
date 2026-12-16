
(function () {
  "use strict";
  const el = document.createElement("div");
  el.id = "rk-kosong";
  el.setAttribute("role", "status");
  el.innerHTML = '<div><b>Tidak ada laporan yang cocok dengan saringan.</b><span></span></div><button type="button">Tampilkan semua</button>';
  document.body.appendChild(el);
  const ket = el.querySelector("span");

  // saringan aktif di panel kiri: [{judul, pilihan, tombolSemua}]
  function saringanAktif() {
    const hasil = [];
    document.querySelectorAll("#rk-filter .rk-tajuk").forEach(function (h) {
      const grup = h.nextElementSibling;
      if (!grup || !grup.querySelector) return;
      const semua = grup.querySelector('button[data-nilai="all"]');
      const aktif = grup.querySelector('button[aria-pressed="true"]');
      if (!semua || !aktif || aktif === semua) return;
      const lbl = aktif.querySelector(".rk-l");
      hasil.push({ judul: h.textContent.trim(), pilihan: (lbl ? lbl.textContent : aktif.textContent).trim(), nilai: aktif.dataset.nilai, semua: semua });
    });
    // saringan status dari pita atas (klik tile yang sama = lepas saringan)
    let st = "all";
    try { st = currentStatusFilter; } catch (e) {}
    if (st && st !== "all") {
      const t = document.getElementById("tile-" + st);
      hasil.push({ judul: "Status", pilihan: t ? t.textContent.replace(/[0-9.]+/g, "").replace(/\s+/g, " ").trim() : st, tombol: t });
    }
    return hasil;
  }

  function periksa() {
    const semuaData = typeof allData !== "undefined" && Array.isArray(allData) ? allData : [];
    let tampil = semuaData.length;
    try { if (typeof getFilteredData === "function") tampil = getFilteredData(false).length; } catch (e) {}
    const cari = document.getElementById("search-input");
    const aktif = saringanAktif();
    const kosong = semuaData.length > 0 && tampil === 0 && aktif.length > 0 && !(cari && cari.value.trim());
    if (kosong) {
      const th = new Date().getFullYear();
      const tahun = aktif.find(function (a) { return a.judul === "Rentang" && a.nilai === "tahun"; }) &&
        !semuaData.some(function (it) { return it.dateObj && it.dateObj.getFullYear() === th; });
      ket.textContent = (tahun ? "Belum ada laporan tahun " + th + ". " : "") +
        "Saringan aktif: " + aktif.map(function (a) { return a.judul + " – " + a.pilihan; }).join(", ") + ".";
    }
    el.classList.toggle("on", kosong);
  }

  el.querySelector("button").addEventListener("click", function () {
    saringanAktif().forEach(function (a) { if (a.semua) a.semua.click(); else if (a.tombol) a.tombol.click(); });
    setTimeout(periksa, 80);
  });

  let jadwal = 0;
  const pasang = function () {
    const asli = window.applyFiltersAndProcess;
    if (typeof asli !== "function" || asli.__rkKosong) return false;
    const bungkus = function () {
      const r = asli.apply(this, arguments);
      clearTimeout(jadwal); jadwal = setTimeout(periksa, 120);
      return r;
    };
    bungkus.__rkKosong = true;
    window.applyFiltersAndProcess = bungkus;
    return true;
  };
  if (!pasang()) document.addEventListener("DOMContentLoaded", pasang);
  // modul lain bisa membungkus ulang belakangan; pastikan pemeriksaan tetap terpasang
  setTimeout(pasang, 3000);
  setInterval(function () { if (!(window.applyFiltersAndProcess && window.applyFiltersAndProcess.__rkKosong)) pasang(); }, 5000);
})();
