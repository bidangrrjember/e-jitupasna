
/* Catatan di puncak panel detail: kiriman untuk laporan ini yang masih
   tersimpan di perangkat (unggah/edit tanpa sinyal). Hilang sendiri begitu
   antreannya terkirim. */
(function () {
  let terakhir = null;
  const esc = function (t) { return String(t == null ? "" : t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  async function gambar() {
    const isi = document.getElementById("sidebar-content");
    if (!isi || !terakhir || !window.OFFLINE || !window.OFFLINE.antreUntuk) return;
    const lama = isi.querySelector(".rkd-antre-lokal");
    const daftar = await window.OFFLINE.antreUntuk(terakhir.timestamp);
    if (!daftar.length) { if (lama) lama.remove(); return; }
    const kotak = lama || document.createElement("div");
    kotak.className = "rkd-antre-lokal";
    kotak.setAttribute("role", "status");
    kotak.innerHTML = '<span class="material-symbols-outlined">cloud_upload</span><div><b>' + daftar.length +
      ' kiriman menunggu sinyal</b>Tersimpan di perangkat ini dan terkirim otomatis. Jangan kosongkan antrean offline.<ul>' +
      daftar.map(function (r) {
        return "<li>" + esc(String(r.label || r.payload.columnName || "Kiriman").split(" · ")[0]) +
          (r.galat ? ' <span class="galat">- ' + esc(r.galat) + "</span>" : "") + "</li>";
      }).join("") + "</ul></div>";
    if (!lama) isi.insertBefore(kotak, isi.firstChild);
  }
  function pasang() {
    if (typeof window.openSidebarWithData !== "function") return false;
    const asli = window.openSidebarWithData;
    window.openSidebarWithData = function (data) {
      const hasil = asli.apply(this, arguments);
      terakhir = data || null;
      setTimeout(gambar, 0);
      return hasil;
    };
    return true;
  }
  if (!pasang()) window.addEventListener("load", pasang);
  document.addEventListener("rk-antrean-berubah", function () { setTimeout(gambar, 0); });
  window.rkAntreLokal = { gambar: gambar };
})();
