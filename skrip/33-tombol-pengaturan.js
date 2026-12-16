
(function () {
  function pasang() {
    const nav = document.getElementById("main-nav");
    const roda = document.getElementById("rk-pengaturan-btn");
    if (!nav || !roda) return false;
    if (document.body.classList.contains("rk-nyala-siap")) return true;

    /* Pergantian halaman memudarkan halaman lama dulu (~300 ms) sebelum kelas
       aktif berpindah. Tombol yang diklik langsung menyala; kalau pergantiannya
       batal (mis. perlu login), batas waktu mengembalikan nyalanya. */
    let tertuju = null, jamTertuju = 0, jadwal = 0;
    function lepasTertuju() { tertuju = null; clearTimeout(jamTertuju); }
    nav.addEventListener("click", function (e) {
      const b = e.target.closest("button");
      if (!b || b.parentElement !== nav) return;
      lepasTertuju();
      tertuju = b;
      jamTertuju = setTimeout(function () { lepasTertuju(); jadwalkan(); }, 1500);
      nyalakan();
    }, true);

    function nyalakan() {
      jadwal = 0;
      const aktifNav = nav.querySelector(":scope > button.text-primary");
      if (tertuju && aktifNav === tertuju && !roda.classList.contains("aktif")) lepasTertuju();
      const tujuan = tertuju || (roda.classList.contains("aktif") ? roda : aktifNav);
      [roda].concat(Array.prototype.slice.call(nav.children)).forEach(function (b) {
        if (b.tagName === "BUTTON") b.classList.toggle("rk-nyala", b === tujuan);
      });
    }
    function jadwalkan() { if (!jadwal) jadwal = requestAnimationFrame(nyalakan); }

    nyalakan();
    document.body.classList.add("rk-nyala-siap");
    const amati = new MutationObserver(jadwalkan);
    Array.prototype.forEach.call(nav.children, function (b) { amati.observe(b, { attributes: true, attributeFilter: ["class"] }); });
    amati.observe(roda, { attributes: true, attributeFilter: ["class"] });
    return true;
  }
  if (!pasang()) {
    let sisa = 80;
    const jam = setInterval(function () { if (pasang() || --sisa <= 0) clearInterval(jam); }, 250);
  }
})();
