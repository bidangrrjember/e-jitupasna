
/* ══════════════════════════════════════════════════════════════════════
   BERKAS TENGAH TIGA KOLOM
   ══════════════════════════════════════════════════════════════════════
   Penataan ulang dilakukan SESUDAH panel digambar: bagian-bagian yang
   sudah jadi hanya dipindahkan ke dalam tiga pembungkus kolom, jadi tidak
   ada markup yang ditulis ulang dan semua pengait tetap hidup.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
  /* 0 = kolom kiri, 1 = tengah, 2 = kanan; dikenali dari ikon kepala bagian */
  const KOLOM = { badge: 1, lightbulb: 1, local_shipping: 2, tag: 2, group: 2, folder_open: 2 };
  const WARNA = { salur: "#EF4444", monitor: "#F5B82E", tuntas: "#22C55E" };

  let peta = null, dataTerakhir = null, pengamatRusak = null;

  const lebar = function () { return !document.documentElement.hasAttribute("data-saku"); };
  const sidebar = function () { return document.getElementById("sidebar"); };
  const isi = function () { return document.getElementById("sidebar-content"); };
  const esc = function (t) { return String(t == null ? "" : t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  const bersih = function (v) { v = String(v == null ? "" : v).trim(); return v && v !== "-" ? v : ""; };
  function warnaStatus(it) {
    try { const t = window.rkTunggakan && window.rkTunggakan(it); return WARNA[(t && t.st) || "tuntas"]; }
    catch (e) { return WARNA.tuntas; }
  }

  /* ── latar gelap ── */
  function latar() {
    let el = document.getElementById("rkd-latar");
    if (el) return el;
    el = document.createElement("div");
    el.id = "rkd-latar";
    el.addEventListener("click", function () {
      if (typeof window.closeSidebar === "function") window.closeSidebar();
    });
    const sb = sidebar();
    if (sb && sb.parentNode) sb.parentNode.insertBefore(el, sb);
    else document.body.appendChild(el);
    return el;
  }

  /* ── blok peta lokasi ── */
  function blokPeta(data) {
    const sec = document.createElement("section");
    sec.className = "rkd-petak";
    const la = parseFloat(data.lat), ln = parseFloat(data.lng);
    const alamat = [];
    if (bersih(data.jalandusun)) alamat.push(["Jalan/Dusun", bersih(data.jalandusun)]);
    alamat.push(["Desa / Kecamatan", (bersih(data.desakelurahan) || "-") + " · " + (bersih(data.kec) || "-")]);
    sec.innerHTML =
      (isFinite(la) && isFinite(ln)
        ? '<div class="rkd-petak-kotak"><div class="rkd-petak-peta" data-rkd-peta></div>' +
          '<div class="rkd-petak-koor">' + la.toFixed(6) + ", " + ln.toFixed(6) + "</div>" +
          '<button type="button" class="rkd-petak-tbl" data-rkd-kepeta>Lihat di peta</button></div>'
        : '<p class="rkd-kosong">Titik koordinat belum tercatat.</p>') +
      '<div class="rkd-petak-alamat">' +
        alamat.map(function (a) { return "<div><s>" + esc(a[0]) + "</s><b>" + esc(a[1]) + "</b></div>"; }).join("") +
      "</div>";
    const tbl = sec.querySelector("[data-rkd-kepeta]");
    if (tbl) tbl.addEventListener("click", function () { kePeta(la, ln, data); });
    return sec;
  }
  function pasangPeta(data) {
    buangPeta();
    const el = document.querySelector("#sidebar-content [data-rkd-peta]");
    if (!el || typeof L === "undefined") return;
    const la = parseFloat(data.lat), ln = parseFloat(data.lng);
    if (!isFinite(la) || !isFinite(ln)) return;
    try {
      const p = L.map(el, { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false,
        doubleClickZoom: false, boxZoom: false, keyboard: false, touchZoom: false, zoomSnap: 0.1 });
      peta = p;
      p.setView([la, ln], 16, { animate: false });
      L.tileLayer(ESRI, { maxZoom: 18 }).addTo(p);
      const w = warnaStatus(data);
      L.circleMarker([la, ln], { radius: 26, color: w, weight: 1.4, fillColor: w, fillOpacity: .12, interactive: false }).addTo(p);
      L.circleMarker([la, ln], { radius: 10, color: "#0B1214", weight: 3, fillColor: w, fillOpacity: 1, interactive: false }).addTo(p);
      setTimeout(function () {
        if (!document.body.contains(el)) return;
        try { p.invalidateSize(); } catch (e) {}
      }, 90);
    } catch (e) { console.error("[berkas] peta:", e); }
  }
  function buangPeta() {
    if (!peta) return;
    try { peta.remove(); } catch (e) {}
    peta = null;
  }
  function kePeta(la, ln, data) {
    if (!isFinite(la) || !isFinite(ln)) return;
    if (typeof window.closeSidebar === "function") window.closeSidebar();
    try { if (typeof switchView === "function") switchView("dashboard"); } catch (e) {}
    setTimeout(function () {
      try {
        if (typeof map === "undefined" || !map) return;
        try { map.invalidateSize(); } catch (e) {}
        map.flyTo([la, ln], 17, { duration: 1.1 });
        if (typeof showNotification === "function") {
          showNotification("Peta diarahkan ke lokasi " + (bersih(data.nama) || "laporan") + ".");
        }
      } catch (e) { console.error("[berkas] ke peta:", e); }
    }, 420);
  }

  /* ── katalog material ──
     Daftar material hanya terisi setelah laman Logistik pernah dibuka.
     Tanpa itu daftar Bantuan di mode edit cuma berisi material yang sudah
     terlanjur dikirim, sehingga petugas tidak bisa menambah material lain.
     Ditarik sekali, lalu panelnya digambar ulang supaya daftarnya lengkap.
     Tidak digambar ulang saat sedang menyunting - isian yang sudah diketik
     tidak boleh hilang. */
  const JEDA_MATERIAL = 20000;
  let tarikJalan = false, tarikTerakhir = 0;
  function lengkapiMaterial(data) {
    if (tarikJalan || Date.now() - tarikTerakhir < JEDA_MATERIAL) return;
    try {
      if (typeof isLoggedIn === "undefined" || !isLoggedIn) return;
      if (typeof STM === "undefined" || !STM.ensureInventory || !STM.getInventory) return;
      if (STM.getInventory().length) return;
    } catch (e) { return; }
    tarikJalan = true;
    tarikTerakhir = Date.now();
    const selesai = function (daftar) {
      tarikJalan = false;
      if (!daftar || !daftar.length) return;
      const sb = sidebar();
      if (!sb || sb.classList.contains("translate-x-full")) return;
      if (sb.classList.contains("rkd-menyunting")) return;   // isian yang sedang diketik tidak boleh hilang
      if (typeof rkGambarUlangPanel === "function") rkGambarUlangPanel(data);
    };
    try {
      STM.ensureInventory().then(selesai, function () { tarikJalan = false; });
    } catch (e) { tarikJalan = false; }
  }

  /* ── ubin lambang jenis bencana ── */
  const IKON_BENCANA = [
    [/kebakaran|terbakar/, "local_fire_department"],
    [/banjir|genangan|\brob\b/, "flood"],
    [/longsor/, "landslide"],
    [/gempa/, "earthquake"],
    [/angin|puting|beliung|cuaca|badai|petir/, "storm"],
    [/kekeringan|kemarau/, "water_drop"],
    [/abrasi|gelombang|tsunami/, "waves"],
    [/teknologi|industri|pabrik/, "engineering"]
  ];
  function ikonBencana(nama) {
    const n = String(nama == null ? "" : nama).toLowerCase();
    for (let i = 0; i < IKON_BENCANA.length; i++) {
      if (IKON_BENCANA[i][0].test(n)) return IKON_BENCANA[i][1];
    }
    return "warning";
  }
  function pasangLambang(data) {
    const kep = document.getElementById("sidebar-header");
    if (!kep) return;
    let el = kep.querySelector(".rkd-lambang");
    if (!lebar()) { if (el) el.remove(); return; }
    if (!el) {
      el = document.createElement("div");
      el.className = "rkd-lambang";
      el.setAttribute("aria-hidden", "true");
      kep.insertBefore(el, kep.firstChild);
    }
    el.innerHTML = '<span class="material-symbols-outlined">' + ikonBencana(data && data.bencana) + "</span>";
    el.title = bersih(data && data.bencana) || "Jenis bencana";
  }
  function buangLambang() {
    const kep = document.getElementById("sidebar-header");
    const el = kep ? kep.querySelector(".rkd-lambang") : null;
    if (el) el.remove();
  }

  /* Hanya bagian rusak pertama yang ditulis; sisanya jadi satu cip
     hitungan, supaya lebar kepala tidak ikut bertambah. Dijalankan ulang
     setiap kali cermin disalin, karena salinannya selalu utuh lagi. */
  function ringkasBagian(cermin) {
    const kotak = cermin.querySelector(".rkd-rusak-bagian");
    if (!kotak) return;
    const cip = Array.prototype.slice.call(kotak.querySelectorAll("span"));
    if (cip.length < 2) return;
    const sisa = cip.slice(1).map(function (x) { return x.textContent.trim(); }).filter(Boolean);
    cip.slice(1).forEach(function (x) { x.remove(); });
    if (!sisa.length) return;
    const lagi = document.createElement("span");
    lagi.className = "rkd-bagian-lagi";
    lagi.textContent = "+" + sisa.length;
    lagi.title = "Bagian rusak lain: " + sisa.join(", ");
    lagi.setAttribute("aria-label", sisa.length + " bagian rusak lain: " + sisa.join(", "));
    kotak.appendChild(lagi);
  }

  /* ── cermin blok kerusakan di kepala ──
     Blok aslinya tidak dipindah: perbaruiBlokKerusakan() menulis ulang
     isinya lewat "#sidebar-content .rkd-rusak" saat angka disunting, jadi
     yang dipindah cuma salinannya, dan salinan itu disegarkan setiap kali
     blok asli berubah. */
  function cerminkan() {
    const kep = document.getElementById("sidebar-header");
    const c = isi();
    const asal = c ? c.querySelector(":scope > .rkd-rusak") : null;
    if (pengamatRusak) { try { pengamatRusak.disconnect(); } catch (e) {} pengamatRusak = null; }
    if (!kep || !asal) return;
    let cermin = kep.querySelector(".rkd-rusak-cermin");
    if (!cermin) {
      cermin = document.createElement("div");
      cermin.className = "rkd-rusak rkd-rusak-cermin";
      const tutup = kep.querySelector(".rkd-tutup");
      if (tutup) kep.insertBefore(cermin, tutup); else kep.appendChild(cermin);
    }
    let pisah = kep.querySelector(".rkd-pisah-tutup");
    if (!pisah) {
      pisah = document.createElement("div");
      pisah.className = "rkd-pisah-tutup";
      pisah.setAttribute("aria-hidden", "true");
      const tbl = kep.querySelector(".rkd-tutup");
      if (tbl) kep.insertBefore(pisah, tbl);
    }
    const salin = function () {
      cermin.innerHTML = asal.innerHTML;
      try { ringkasBagian(cermin); } catch (e) {}
    };
    salin();
    pengamatRusak = new MutationObserver(salin);
    pengamatRusak.observe(asal, { childList: true, subtree: true, characterData: true });
  }
  function buangCermin() {
    if (pengamatRusak) { try { pengamatRusak.disconnect(); } catch (e) {} pengamatRusak = null; }
    const kep = document.getElementById("sidebar-header");
    const cermin = kep ? kep.querySelector(".rkd-rusak-cermin") : null;
    if (cermin) cermin.remove();
    const pisah = kep ? kep.querySelector(".rkd-pisah-tutup") : null;
    if (pisah) pisah.remove();
  }

  /* ── penataan ── */
  function ikonBagian(el) {
    const i = el.querySelector(".rkd-bagian-kep > .material-symbols-outlined");
    return i ? i.textContent.trim() : "";
  }
  function tata(data) {
    const c = isi();
    if (!c || !lebar()) return;
    if (c.querySelector(":scope > .rkd-kolom")) return;   // sudah tertata
    const bungkus = document.createElement("div");
    bungkus.className = "rkd-kolom";
    const kol = [0, 1, 2].map(function () {
      const d = document.createElement("div");
      d.className = "rkd-kol";
      bungkus.appendChild(d);
      return d;
    });
    if (data) kol[0].appendChild(blokPeta(data));
    Array.prototype.slice.call(c.children).forEach(function (el, i) {
      /* pita kerusakan tetap selebar berkas */
      if (el.classList.contains("rkd-rusak")) return;
      el.setAttribute("data-rkd-urut", i);
      if (el.hasAttribute("data-galeri")) { kol[0].appendChild(el); return; }
      const k = KOLOM[ikonBagian(el)];
      kol[k === undefined ? 1 : k].appendChild(el);
    });
    /* Kartu asisten foto tidak punya kepala bagian, jadi tadi kebagian
       kolom bawaan (tengah). Subjeknya foto kerusakan - tempatnya di
       kolom kiri, tepat di bawah tile Foto. */
    const asisten = bungkus.querySelector(".rka-kartu-laporan");
    if (asisten) {
      const galeri = kol[0].querySelector("[data-galeri]");
      if (galeri) kol[0].insertBefore(asisten, galeri.nextSibling);
      else kol[0].appendChild(asisten);
    }
    c.appendChild(bungkus);
    pasangLambang(data);
    cerminkan();
    if (data) pasangPeta(data);
  }
  /* Kembali ke susunan semula - dipakai saat layar mengecil ke mode saku. */
  function bongkar() {
    const c = isi();
    if (!c) return;
    const bungkus = c.querySelector(":scope > .rkd-kolom");
    buangCermin();
    buangLambang();
    if (!bungkus) return;
    buangPeta();
    const petak = bungkus.querySelector(".rkd-petak");
    if (petak) petak.remove();
    const anak = Array.prototype.slice.call(bungkus.querySelectorAll(".rkd-kol > *"));
    anak.sort(function (a, b) {
      return (+a.getAttribute("data-rkd-urut") || 0) - (+b.getAttribute("data-rkd-urut") || 0);
    });
    anak.forEach(function (el) { el.removeAttribute("data-rkd-urut"); c.appendChild(el); });
    bungkus.remove();
  }

  /* ── pengait ── */
  function pasang() {
    if (typeof window.openSidebarWithData !== "function") return false;
    if (window.openSidebarWithData.__berkas) return true;
    const asli = window.openSidebarWithData;
    const baru = function (d) {
      const hasil = asli.apply(this, arguments);
      dataTerakhir = d || dataTerakhir;
      try { tata(d); } catch (e) { console.error("[berkas] tata:", e); }
      try { lengkapiMaterial(d); } catch (e) { console.error("[berkas] material:", e); }
      return hasil;
    };
    baru.__berkas = true;
    window.openSidebarWithData = baru;
    return true;
  }
  if (!pasang()) window.addEventListener("load", pasang);

  /* Latar gelap mengikuti keadaan panel, apa pun yang membuka-menutupnya. */
  function amati() {
    const sb = sidebar();
    if (!sb) return false;
    latar();
    const perbarui = function () {
      const buka = sb.classList.contains("translate-x-0");
      document.body.classList.toggle("rkd-berkas-buka", buka && lebar());
      if (!buka) buangPeta();
    };
    new MutationObserver(perbarui).observe(sb, { attributes: true, attributeFilter: ["class"] });
    perbarui();
    return true;
  }
  if (!amati()) window.addEventListener("load", amati);

  /* Berpindah antara layar lebar dan mode saku saat panel sedang terbuka. */
  window.addEventListener("rk-saku", function () {
    const sb = sidebar();
    if (!sb || !sb.classList.contains("translate-x-0")) { if (!lebar()) bongkar(); return; }
    if (lebar()) tata(dataTerakhir); else bongkar();
    document.body.classList.toggle("rkd-berkas-buka", lebar());
  });

  window.rkBerkas = { tata: tata, bongkar: bongkar };
})();
