
/* ══════════════════════════════════════════════════════════════════════
   PUSAT NOTIFIKASI
   ══════════════════════════════════════════════════════════════════════
   Membungkus rkNotif.tampil supaya setiap kabar tercatat, lalu memberi
   satu lonceng di pita atas dan satu popover berisi riwayatnya.

   Riwayat disimpan di peramban (localStorage): tanpa itu lamannya kosong
   setiap kali halaman dimuat ulang, dan justru kabar yang terlewat -
   alasan utama laman ini ada - yang paling mungkin hilang.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const KUNCI = "rk-notif-riwayat";
  const MAKS = 200;              // catatan yang disimpan
  const UMUR = 30 * 864e5;       // dan hanya 30 hari terakhir
  const IKON = { baru: "campaign", sukses: "check_circle", info: "info", galat: "warning" };
  const KEPALA = { baru: "Laporan baru", sukses: "Berhasil", info: "Keterangan", galat: "Peringatan" };
  const GOLONG = { baru: "laporan", galat: "gangguan", sukses: "sistem", info: "sistem" };

  let riwayat = [], pusat = null, lonceng = null, saring = "semua", sorot = {};
  const episode = {};            /* kunci -> id catatan, supaya gangguan
                                    berulang memperbarui satu catatan saja */

  const esc = function (t) {
    return String(t == null ? "" : t).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  };

  /* ── simpanan ── */
  function muat() {
    try {
      const m = JSON.parse(localStorage.getItem(KUNCI) || "[]");
      riwayat = Array.isArray(m) ? m : [];
    } catch (e) { riwayat = []; }
    const batas = Date.now() - UMUR;
    riwayat = riwayat.filter(function (n) { return n && n.w > batas; }).slice(0, MAKS);
  }
  function simpan() {
    try { localStorage.setItem(KUNCI, JSON.stringify(riwayat.slice(0, MAKS))); } catch (e) {}
  }
  function belum() { return riwayat.filter(function (n) { return !n.b; }).length; }

  function catat(o) {
    const n = {
      i: "n" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      j: IKON[o.jenis] ? o.jenis : "info",
      k: o.kepala || KEPALA[IKON[o.jenis] ? o.jenis : "info"],
      t: o.judul || "", s: o.sub || "", m: o.mono ? 1 : 0,
      /* penunjuk laporan, kalau kabarnya memang tentang satu laporan */
      r: o.lapor ? String(o.lapor) : "",
      w: Date.now(), b: 0
    };
    riwayat.unshift(n);
    if (riwayat.length > MAKS) riwayat.length = MAKS;
    simpan();
    return n;
  }

  /* ── waktu ── */
  function jarak(w) {
    const d = Math.max(0, Date.now() - w), m = Math.round(d / 60000);
    if (m < 1) return "baru saja";
    if (m < 60) return m + " mnt";
    const j = Math.round(m / 60);
    if (j < 24 && harian(w) === "hari") return j + " jam";
    if (harian(w) === "kemarin") return "kemarin";
    return Math.max(1, Math.round(d / 864e5)) + " hari";
  }
  function harian(w) {
    const a = new Date(w), b = new Date();
    const sama = function (x, y) {
      return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
    };
    if (sama(a, b)) return "hari";
    const k = new Date(b.getTime() - 864e5);
    if (sama(a, k)) return "kemarin";
    return "lama";
  }
  const NAMA_HARI = { hari: "Hari ini", kemarin: "Kemarin", lama: "Lebih lama" };

  /* ── sakelar tampil di layar ── */
  function bolehTampil() {
    try {
      if (window.rkPengaturan && window.rkPengaturan.ambil) {
        const v = window.rkPengaturan.ambil("notifLayar");
        if (v !== undefined) return v !== false;
      }
      return localStorage.getItem("rk-notif-layar") !== "0";
    } catch (e) { return true; }
  }
  function aturTampil(v) {
    try {
      if (window.rkPengaturan && window.rkPengaturan.atur) window.rkPengaturan.atur("notifLayar", !!v);
      localStorage.setItem("rk-notif-layar", v ? "1" : "0");
    } catch (e) {}
  }

  /* ── lonceng ── */
  function pasangLonceng() {
    if (document.getElementById("rk-lonceng")) return true;
    const kanan = document.getElementById("rk-atas-kanan");
    if (!kanan) return false;
    const b = document.createElement("button");
    b.id = "rk-lonceng";
    b.type = "button";
    b.setAttribute("aria-label", "Notifikasi");
    b.setAttribute("aria-expanded", "false");
    b.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">notifications</span>' +
      '<span class="rkl-bulat" hidden>0</span>';
    b.addEventListener("click", function (e) { e.stopPropagation(); buka(!pusat || pusat.hidden); });
    kanan.insertBefore(b, kanan.firstChild);
    lonceng = b;
    segarkanLencana();
    return true;
  }
  function segarkanLencana() {
    if (!lonceng) return;
    const n = belum(), t = lonceng.querySelector(".rkl-bulat");
    if (!t) return;
    t.textContent = n > 99 ? "99+" : String(n);
    t.hidden = n === 0;
    lonceng.setAttribute("aria-label", n ? n + " notifikasi belum dibaca" : "Notifikasi");
  }

  /* ── popover ── */
  function rangka() {
    if (pusat && document.body.contains(pusat)) return pusat;
    pusat = document.createElement("div");
    pusat.id = "rk-pusat";
    pusat.hidden = true;
    pusat.setAttribute("role", "dialog");
    pusat.setAttribute("aria-label", "Pusat notifikasi");
    pusat.innerHTML =
      '<div class="rkp-kep"><h2>Notifikasi</h2>' +
        '<button type="button" class="rkp-taut" data-p="baca">Tandai semua dibaca</button></div>' +
      '<div class="rkp-saring" data-p="saring"></div>' +
      '<div class="rkp-isi" data-p="isi"></div>' +
      '<div class="rkp-kaki"><span class="material-symbols-outlined" aria-hidden="true">notifications_active</span>' +
        "Tampilkan notifikasi di layar" +
        '<button type="button" class="rkp-sw" data-p="sw" role="switch"></button>' +
        '<button type="button" class="rkp-bersih" data-p="bersih">Bersihkan</button></div>';
    document.body.appendChild(pusat);

    pusat.addEventListener("click", function (e) {
      e.stopPropagation();
      const cip = e.target.closest(".rkp-cip");
      if (cip) { saring = cip.dataset.g; gambar(); return; }
      if (e.target.closest('[data-p="baca"]')) {
        riwayat.forEach(function (n) { n.b = 1; });
        simpan(); segarkanLencana(); gambar(); return;
      }
      if (e.target.closest('[data-p="sw"]')) {
        aturTampil(!bolehTampil()); gambarSakelar(); return;
      }
      if (e.target.closest('[data-p="bersih"]')) {
        riwayat = []; simpan(); segarkanLencana(); gambar(); return;
      }
      const brs = e.target.closest(".rkp-brs[data-lapor]");
      if (brs) { bukaLaporan(brs.getAttribute("data-lapor")); return; }
    });
    pusat.addEventListener("keydown", function (e) {
      if (e.key !== "Enter" && e.key !== " ") return;
      const brs = e.target.closest && e.target.closest(".rkp-brs[data-lapor]");
      if (!brs) return;
      e.preventDefault();
      bukaLaporan(brs.getAttribute("data-lapor"));
    });
    return pusat;
  }
  function gambarSakelar() {
    const sw = pusat.querySelector('[data-p="sw"]');
    if (!sw) return;
    const hidup = bolehTampil();
    sw.classList.toggle("mati", !hidup);
    sw.setAttribute("aria-checked", hidup ? "true" : "false");
  }
  function gambar() {
    if (!pusat) return;
    const hitung = { semua: riwayat.length, laporan: 0, gangguan: 0, sistem: 0 };
    riwayat.forEach(function (n) { hitung[GOLONG[n.j] || "sistem"]++; });
    pusat.querySelector('[data-p="saring"]').innerHTML =
      [["semua", "Semua"], ["laporan", "Laporan"], ["gangguan", "Gangguan"], ["sistem", "Sistem"]]
        .map(function (g) {
          return '<button type="button" class="rkp-cip' + (saring === g[0] ? " on" : "") + '" data-g="' + g[0] + '">' +
            g[1] + "<i>" + hitung[g[0]] + "</i></button>";
        }).join("");

    const daftar = riwayat.filter(function (n) { return saring === "semua" || GOLONG[n.j] === saring; });
    const isi = pusat.querySelector('[data-p="isi"]');
    if (!daftar.length) {
      isi.innerHTML = '<p class="rkp-kosong">' +
        (riwayat.length ? "Tidak ada notifikasi pada saringan ini."
                        : "Belum ada notifikasi.<br>Kabar baru akan muncul di sini dan tersimpan 30 hari.") + "</p>";
    } else {
      let html = "", hariAktif = "";
      daftar.forEach(function (n) {
        const h = harian(n.w);
        if (h !== hariAktif) { hariAktif = h; html += '<div class="rkp-hari">' + NAMA_HARI[h] + "</div>"; }
        const kelas = "rkp-brs rkp-j" + n.j + (sorot[n.i] ? " belum" : "") + (n.r ? " rkp-buka" : "");
        const atr = n.r ? ' role="button" tabindex="0" data-lapor="' + esc(n.r) + '"' : "";
        html += '<div class="' + kelas + '"' + atr + ">" +
          '<span class="rkp-lmb"><span class="material-symbols-outlined" aria-hidden="true">' + IKON[n.j] + "</span></span>" +
          "<span><b>" + esc(n.t) + "</b>" + (n.s ? '<s class="' + (n.m ? "mono" : "") + '">' + esc(n.s) + "</s>" : "") + "</span>" +
          '<span class="rkp-wkt">' + esc(jarak(n.w)) + "</span>" +
          (sorot[n.i] ? '<span class="rkp-tandai"></span>' : "<span></span>") + "</div>";
      });
      isi.innerHTML = html;
    }
    const taut = pusat.querySelector('[data-p="baca"]');
    if (taut) taut.disabled = belum() === 0;
    gambarSakelar();
  }

  function buka(ya) {
    rangka();
    if (ya) {
      /* Yang belum dibaca disorot selama popover terbuka, lalu ditandai
         sudah dibaca - lencananya nol begitu dilihat, tapi matanya masih
         sempat menangkap mana yang baru. */
      sorot = {};
      riwayat.forEach(function (n) { if (!n.b) { sorot[n.i] = 1; n.b = 1; } });
      simpan(); segarkanLencana();
      pusat.hidden = false;
      gambar();
    } else {
      pusat.hidden = true;
      sorot = {};
    }
    if (lonceng) lonceng.setAttribute("aria-expanded", ya ? "true" : "false");
  }
  document.addEventListener("click", function (e) {
    if (!pusat || pusat.hidden) return;
    if (e.target.closest("#rk-pusat") || e.target.closest("#rk-lonceng")) return;
    buka(false);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && pusat && !pusat.hidden) buka(false);
  });

  /* ── setiap kabar dicatat; nilai baliknya menentukan boleh tampil ── */
  /* Tenggang setelah pulih: kambuh di dalamnya dianggap gangguan yang sama. */
  const TENGGANG_KAMBUH = 600000;
  const pulihPada = {};

  window.rkNotifCatat = function (opsi) {
    opsi = opsi || {};
    try {
      if (opsi.kunci && episode[opsi.kunci] &&
          (!pulihPada[opsi.kunci] || Date.now() - pulihPada[opsi.kunci] < TENGGANG_KAMBUH)) {
        delete pulihPada[opsi.kunci];
        /* gangguan yang sama berulang: catatannya diperbarui, tidak ditumpuk */
        const n = riwayat.find(function (x) { return x.i === episode[opsi.kunci]; });
        if (n) { n.s = opsi.sub || n.s; n.w = Date.now(); simpan(); }
        else episode[opsi.kunci] = catat(opsi).i;
      } else {
        const n = catat(opsi);
        if (opsi.kunci) { episode[opsi.kunci] = n.i; delete pulihPada[opsi.kunci]; }
      }
      segarkanLencana();
      if (pusat && !pusat.hidden) gambar();
    } catch (e) { console.error("[pusat] catat:", e); }
    return bolehTampil();
  };

  /* Kunci yang sudah pulih TIDAK langsung dilupakan: hanya dicatat kapan
     pulihnya. Kambuh dalam sepuluh menit memperbarui catatan yang sama;
     lewat dari itu baru dianggap gangguan baru. */
  function pasangTutup() {
    if (!window.rkNotif || typeof window.rkNotif.tutupKunci !== "function") return false;
    if (window.rkNotif.tutupKunci.__rkp) return true;
    const asli = window.rkNotif.tutupKunci;
    const baru = function (kunci) { pulihPada[kunci] = Date.now(); return asli.apply(this, arguments); };
    baru.__rkp = true;
    window.rkNotif.tutupKunci = baru;
    return true;
  }

  function siap() {
    muat();
    const a = pasangLonceng(), b = pasangTutup();
    return a && b;
  }
  if (!siap()) {
    let sisa = 60;
    const jam = setInterval(function () { if (siap() || --sisa <= 0) clearInterval(jam); }, 250);
  }

  /* Laporan dicari lewat timestamp - satu-satunya penanda yang tidak
     berubah saat daftarnya disaring atau diurut ulang. */
  function bukaLaporan(tanda) {
    if (!tanda) return false;
    let daftar = [];
    try { if (typeof allData !== "undefined" && Array.isArray(allData)) daftar = allData; } catch (e) {}
    const it = daftar.filter(function (x) { return String(x.timestamp || "") === String(tanda); })[0];
    if (!it) {
      /* Laporannya bisa saja sudah dihapus, atau sedang tersaring keluar.
         Lebih baik mengatakannya daripada diam saat ditekan. */
      try {
        if (window.rkNotif) window.rkNotif.tampil({
          jenis: "info", judul: "Laporan tidak ditemukan",
          sub: "Mungkin sudah dihapus, atau sedang tersaring keluar di peta."
        });
      } catch (e) {}
      return false;
    }
    buka(false);
    try { openSidebarWithData(it); }
    catch (e) { console.error("[pusat] buka laporan:", e); return false; }
    return true;
  }

  window.rkPusatNotif = {
    buka: function () { buka(true); },
    tutup: function () { buka(false); },
    riwayat: function () { return riwayat.slice(); },
    belum: belum,
    usia: jarak,
    bukaLaporan: bukaLaporan,
    tandaiSemua: function () { riwayat.forEach(function (n) { n.b = 1; }); simpan(); segarkanLencana(); if (pusat) gambar(); },
    bersihkan: function () { riwayat = []; simpan(); segarkanLencana(); if (pusat) gambar(); }
  };
})();
