
/* ══════════════════════════════════════════════════════════════════════
   PENYUSUN KERANGKA
   Berjalan setelah seluruh skrip lain termuat. Tidak membuat elemen
   pengganti - hanya MEMINDAHKAN yang sudah ada, supaya setiap id, kelas,
   dan penanganan tetap melekat pada elemen yang sama.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  function susun() {
    /* Palang: kerangka hanya boleh disusun sekali. Tanpa ini, satu peristiwa
       load tambahan sudah cukup untuk membentuk rel dan pita kedua, dan
       elemen yang sudah dipindah akan ditarik lagi ke wadah yang baru. */
    if (document.getElementById("rk-rel")) return;

    /* Kerangka dicari lewat <main>, lalu naik ke induknya.
       JANGAN pakai pemilih kelas seperti "body > .flex.fixed": #loader pun
       berkelas flex fixed inset-0 dan berdiri lebih dulu di body, jadi yang
       tertangkap justru layar pembuka - bukan kerangkanya. */
    const utama = document.querySelector("main");
    const shell = utama && utama.parentElement;
    if (!shell || !utama) { console.error("[kulit] kerangka tidak ditemukan"); return; }

    document.body.classList.add("rk");
    shell.classList.add("rk-shell");

    /* ── 1. rel ikon ── */
    const rel = document.createElement("nav");
    rel.id = "rk-rel";
    rel.setAttribute("aria-label", "Navigasi utama");

    const merek = document.createElement("div");
    merek.id = "rk-merek";
    const logoLama = document.querySelector("#filter-sidebar img");
    merek.innerHTML = '<img src="' + (logoLama ? logoLama.src : "") + '" alt="BPBD Jember">';
    rel.appendChild(merek);

    const nav = document.getElementById("main-nav");
    if (nav) rel.appendChild(nav);

    const garis = document.createElement("div");
    garis.className = "rk-garis";
    rel.appendChild(garis);

    const alat = document.createElement("div");
    alat.className = "rk-alat";
    const offBtn = document.getElementById("offline-btn");
    if (offBtn && offBtn.parentElement) alat.appendChild(offBtn.parentElement);
    const hb = document.getElementById("hamburger-btn");
    if (hb) alat.appendChild(hb);
    rel.appendChild(alat);

    const sela = document.createElement("div");
    sela.className = "rk-sela";
    rel.appendChild(sela);

    const bawahRel = document.createElement("div");
    bawahRel.className = "rk-alat";
    ["fullscreen-btn", "auth-toggle-btn"].forEach(function (id) {
      const el = document.getElementById(id);
      if (el) bawahRel.appendChild(el);
    });
    rel.appendChild(bawahRel);
    shell.insertBefore(rel, shell.firstChild);

    /* ── 2. pita atas: cari + lencana status + tema + laporan baru ── */
    const atas = document.createElement("div");
    atas.id = "rk-atas";

    // pembungkus kotak cari beserta #search-results di dalamnya
    const cariWrap = document.querySelector("#map-card .absolute");
    if (cariWrap) { cariWrap.classList.add("rk-cari"); atas.appendChild(cariWrap); }

    const sb = document.getElementById("summary-box");
    if (sb) atas.appendChild(sb);

    const kanan = document.createElement("div");
    kanan.id = "rk-atas-kanan";
    const tema = document.getElementById("theme-toggle");
    if (tema) kanan.appendChild(tema);
    const fab = document.getElementById("open-form-btn");
    if (fab) {
      if (!document.getElementById("rk-label-form")) {
        const lbl = document.createElement("span");
        lbl.id = "rk-label-form";
        lbl.textContent = "Laporan Baru";
        fab.appendChild(lbl);
      }
      kanan.appendChild(fab);
    }
    atas.appendChild(kanan);
    utama.appendChild(atas);

    /* ── 3. rel kanan: tabel Laporan Terbaru ──
       Ditandai kelas, BUKAN :last-child - pita alur di bawah juga anak
       #dashboard-grid, dan akan merebut posisi terakhir itu. */
    const petak = document.getElementById("dashboard-grid");
    const kartuTabel = document.getElementById("table-card");
    if (kartuTabel && kartuTabel.parentElement) kartuTabel.parentElement.classList.add("rk-rail");

    /* ── 4. pita bawah: alur + cuaca ── */
    const bawah = document.createElement("div");
    bawah.id = "rk-bawah";

    const alur = document.createElement("div");
    alur.id = "rk-alur";
    alur.className = "rk-kaca";
    alur.innerHTML =
      '<span class="rk-tl">Alur <b id="rk-alur-total">0</b></span>' +
      '<span class="rk-bt">' +
        '<i id="rk-alur-1" style="flex:1;background:#EF4444"></i>' +
        '<i id="rk-alur-2" style="flex:1;background:#FACC15"></i>' +
        '<i id="rk-alur-3" style="flex:1;background:#22C55E"></i>' +
      '</span>' +
      '<span class="rk-tl">Tuntas <b id="rk-alur-persen">0%</b></span>';
    bawah.appendChild(alur);

    const cuaca = document.getElementById("weather-forecast-container");
    if (cuaca) bawah.appendChild(cuaca);
    utama.appendChild(bawah);

    function segarkanAlur() {
      try {
        /* Angkanya sudah diformat toLocaleString("id-ID"), jadi 1.234 harus
           dibersihkan dulu - parseInt("1.234") membaca 1, dan persentasenya
           akan melenceng diam-diam begitu jumlah laporan lewat 999.
           textContent, bukan innerText: sama hasilnya di peramban, tapi
           selalu ada. */
        const baca = function (id) {
          const e = document.getElementById(id);
          if (!e) return 0;
          return parseInt(String(e.textContent || "").replace(/[^0-9]/g, ""), 10) || 0;
        };
        const a = baca("stat-terkaji");
        const b = baca("stat-bantuan");
        const c = baca("stat-monitoring");
        const t = a + b + c;
        const s = function (id, v) {
          const e = document.getElementById(id);
          if (!e) return;
          // ruas yang ada tetap terlihat walau angkanya kecil sekali
          e.style.flex = v > 0 ? String(v) : "0 0 0";
          e.style.minWidth = v > 0 ? "6px" : "0";
        };
        s("rk-alur-1", a); s("rk-alur-2", b); s("rk-alur-3", c);
        const tot = document.getElementById("rk-alur-total");
        const per = document.getElementById("rk-alur-persen");
        if (tot) tot.textContent = t.toLocaleString("id-ID");
        if (per) per.textContent = t ? Math.round(c / t * 100) + "%" : "0%";
      } catch (e) { console.error("[kulit] alur:", e); }
    }

    // menumpang pada fungsi yang sudah ada, tidak menggantikannya
    const _stat = window.updateSummaryStats;
    if (typeof _stat === "function") {
      window.updateSummaryStats = function () {
        const r = _stat.apply(this, arguments);
        segarkanAlur();
        return r;
      };
    }
    segarkanAlur();

    /* ── 5. penanda lembar terbuka ──
       Tombol tutup sengaja tidak dibuat: rel ikon di kiri sudah jadi
       navigasinya, dan tombol kedua untuk tujuan yang sama hanya
       menambah tempat yang harus dilihat. */
    function segarkanLembar() {
      const adaLembar = ["reports-view", "logistik-view", "form-view", "weather-focus-view", "pengaturan-view", "rks"]
        .some(function (id) {
          const el = document.getElementById(id);
          /* "rks" memakai atribut hidden selain kelasnya - dua-duanya diperiksa */
          return el && !el.hidden && !el.classList.contains("hidden");
        });
      utama.classList.toggle("rk-lembar", adaLembar);
      kunciPeta(adaLembar);
      /* Peta kini tetap terlihat di belakang lembar. Karena ia sempat
         disembunyikan oleh enterNewView(), Leaflet kehilangan ukurannya
         dan menggambar separuh bila tidak diukur ulang. Dipanggil lewat
         window.rkPeta - window.map adalah <div id="map">, bukan petanya. */
      setTimeout(function () {
        try { if (window.rkPeta) window.rkPeta.invalidateSize(); } catch (e) {}
      }, 90);
    }
    /* Selama lembar terbuka peta hanya latar: tidak bisa digeser, di-zoom,
       atau digerakkan dengan papan ketik. CSS sudah memutus tetikusnya
       (pointer-events), ini menutup jalur papan ketik dan sentuh. Keadaan
       awal tiap penangan dicatat sekali, supaya yang memang sengaja
       dimatikan sejak awal tidak ikut dinyalakan saat lembar ditutup. */
    const PENANGAN_PETA = ["dragging", "scrollWheelZoom", "doubleClickZoom", "boxZoom", "keyboard", "touchZoom", "tap"];
    let petaTerkunci = false, keadaanAwalPeta = null;
    function kunciPeta(kunci) {
      const peta = window.rkPeta;
      if (!peta || kunci === petaTerkunci) return;
      try {
        if (kunci) {
          keadaanAwalPeta = {};
          PENANGAN_PETA.forEach(function (h) {
            if (!peta[h]) return;
            keadaanAwalPeta[h] = peta[h].enabled();
            peta[h].disable();
          });
          const fokus = document.activeElement;
          if (fokus && peta.getContainer().contains(fokus)) fokus.blur();
        } else if (keadaanAwalPeta) {
          PENANGAN_PETA.forEach(function (h) {
            if (peta[h] && keadaanAwalPeta[h]) peta[h].enable();
          });
        }
        petaTerkunci = kunci;
      } catch (e) { console.error("[kulit] kunci peta:", e); }
    }
    new MutationObserver(segarkanLembar).observe(utama, {
      subtree: true, attributes: true, attributeFilter: ["class"]
    });
    segarkanLembar();
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && utama.classList.contains("rk-lembar") &&
          typeof switchView === "function") {
        switchView("dashboard");
      }
    });

    /* ── 6. panel saringan di layar sempit ── */
    if (hb) {
      hb.addEventListener("click", function () {
        const fs = document.getElementById("filter-sidebar");
        if (fs) fs.classList.toggle("rk-buka");
      });
    }
    const tutupFilter = document.getElementById("close-filter-btn");
    if (tutupFilter) {
      tutupFilter.addEventListener("click", function () {
        const fs = document.getElementById("filter-sidebar");
        if (fs) fs.classList.remove("rk-buka");
      });
    }

    /* ── 7. peta perlu diukur ulang setelah kerangka berubah ── */
    setTimeout(function () { try { if (window.map) window.map.invalidateSize(); } catch (e) {} }, 120);
    setTimeout(function () { try { if (window.map) window.map.invalidateSize(); } catch (e) {} }, 600);
  }

  if (document.readyState === "complete") setTimeout(susun, 0);
  else window.addEventListener("load", function () { setTimeout(susun, 0); });
})();

/* ══════════════════════════════════════════════════════════════════════
   PANEL BERGAYA MOCKUP
   ══════════════════════════════════════════════════════════════════════
   Panel saringan, daftar kerja, sakelar tema, dan pita cuaca digambar
   ulang mengikuti rancangan. Semuanya MENGEMUDIKAN kendali yang sudah
   ada - input tersembunyi #filter-bencana, #filter-kecamatan, dan kedua
   kotak tanggal - lalu memanggil applyFiltersAndProcess() yang sama.
   Kendali lamanya tetap di DOM, hanya disembunyikan, supaya tidak ada
   kode lain yang kehilangan pegangan.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  function siap() {
    if (!document.getElementById("rk-rel")) { setTimeout(siap, 120); return; }
    if (document.getElementById("rk-filter")) return;

    const utama = document.querySelector("main");
    const atas = document.getElementById("rk-atas");
    const bawah = document.getElementById("rk-bawah");
    if (!utama || !atas || !bawah) return;

    /* ── Sektor: sembilan ejaan untuk lima sektor, disatukan di sini ── */
    function bakuSektor(s) {
      const t = String(s == null ? "" : s).toLowerCase();
      if (!t.trim() || t.trim() === "-") return "kosong";
      if (t.indexOf("permukiman") !== -1 || t.indexOf("perumahan") !== -1) return "permukiman";
      if (t.indexOf("infrastruktur") !== -1) return "infrastruktur";
      if (t.indexOf("sosial") !== -1) return "sosial";
      if (t.indexOf("ekonomi") !== -1) return "ekonomi";
      if (t.indexOf("lintas") !== -1) return "lintas";
      return "lain";
    }
    const NAMA_SEKTOR = {
      permukiman: "Permukiman", infrastruktur: "Infrastruktur", sosial: "Sosial",
      ekonomi: "Ekonomi", lintas: "Lintas Sektor", lain: "Lainnya", kosong: "Belum diisi"
    };

    let rkSektor = "all";

    /* Saringan sektor belum ada di aplikasi, jadi ditumpangkan pada
       getFilteredData - bukan menggantikannya. */
    const _gfd = window.getFilteredData;
    if (typeof _gfd === "function") {
      window.getFilteredData = function () {
        const r = _gfd.apply(this, arguments);
        if (rkSektor === "all" || !Array.isArray(r)) return r;
        return r.filter(function (it) { return bakuSektor(it.sektor) === rkSektor; });
      };
    }

    /* ── kerangka panel saringan ── */
    const fs = document.getElementById("filter-sidebar");
    if (fs) fs.classList.add("rk-sembunyi");

    const pf = document.createElement("aside");
    pf.id = "rk-filter";
    pf.className = "rk-kaca";
    pf.innerHTML = '<div class="rk-gulir"></div>';
    utama.appendChild(pf);
    const isiPf = pf.firstChild;

    function judul(t) {
      const h = document.createElement("div");
      h.className = "rk-tajuk";
      h.textContent = t;
      isiPf.appendChild(h);
      return h;
    }
    function grup() {
      const g = document.createElement("div");
      g.className = "rk-opsi";
      isiPf.appendChild(g);
      return g;
    }
    function opsi(g, label, nilai, pilih) {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.nilai = nilai;
      b.innerHTML = '<i class="rk-p"></i><span class="rk-l"></span><em></em>';
      b.querySelector(".rk-l").textContent = label;
      b.addEventListener("click", function () {
        Array.prototype.forEach.call(g.children, function (x) { x.setAttribute("aria-pressed", "false"); });
        b.setAttribute("aria-pressed", "true");
        pilih(nilai);
      });
      g.appendChild(b);
      return b;
    }
    function hitungkan(g, hitung) {
      Array.prototype.forEach.call(g.children, function (b) {
        const n = hitung[b.dataset.nilai];
        b.querySelector("em").textContent = (n === undefined ? "" : n.toLocaleString("id-ID"));
      });
    }

    function terapkan() {
      if (typeof applyFiltersAndProcess === "function") applyFiltersAndProcess(true);
      gambarKerja();
    }

    /* ── SEKTOR ── */
    judul("Sektor");
    const gSek = grup();
    opsi(gSek, "Semua sektor", "all", function (v) { rkSektor = v; terapkan(); })
      .setAttribute("aria-pressed", "true");
    ["permukiman", "infrastruktur", "sosial", "ekonomi", "lintas"].forEach(function (k) {
      opsi(gSek, NAMA_SEKTOR[k], k, function (v) { rkSektor = v; terapkan(); });
    });

    /* ── JENIS BENCANA ── */
    judul("Jenis bencana");
    const gBen = grup();
    const inBen = document.getElementById("filter-bencana");
    opsi(gBen, "Semua", "all", function (v) { if (inBen) inBen.value = v; terapkan(); })
      .setAttribute("aria-pressed", "true");

    /* ── RENTANG ── */
    judul("Rentang");
    const gRen = grup();
    const inA = document.getElementById("filter-start-date");
    const inB = document.getElementById("filter-end-date");
    function setRentang(hari) {
      if (!inA || !inB) return;
      if (hari === null) { inA.value = ""; inB.value = ""; }
      else if (hari === "tahun") {
        const kini = new Date();
        inA.value = kini.getFullYear() + "-01-01";
        inB.value = "";
      } else {
        const kini = new Date();
        const awal = new Date(kini.getTime() - hari * 86400000);
        inA.value = awal.toISOString().slice(0, 10);
        inB.value = "";
      }
      terapkan();
    }
    opsi(gRen, "30 hari", "30", function () { setRentang(30); });
    opsi(gRen, "90 hari", "90", function () { setRentang(90); });
    opsi(gRen, "Tahun ini", "tahun", function () { setRentang("tahun"); });
    opsi(gRen, "Semua", "all", function () { setRentang(null); })
      .setAttribute("aria-pressed", "true");

    /* ── KECAMATAN ──
       Tidak ada di rancangan, tapi ada di aplikasi. Dihapus berarti
       menghilangkan saringan yang dipakai - jadi tetap disediakan. */
    judul("Kecamatan");
    const gKec = grup();
    const inKec = document.getElementById("filter-kecamatan");

    /* ── CAKUPAN BANTUAN ──
       Dua lencana "Menerima / Tidak Menerima" dipindah ke sini supaya
       pita atas hanya memuat tiga tahap seperti rancangan, tanpa
       kehilangan kedua saringan itu. */
    judul("Cakupan bantuan");
    const kotakCakup = document.createElement("div");
    kotakCakup.id = "rk-cakupan";
    isiPf.appendChild(kotakCakup);
    ["tile-dibantu", "tile-tidak-dibantu"].forEach(function (id) {
      const el = document.getElementById(id);
      if (el) kotakCakup.appendChild(el);
    });

    /* ── isi daftar bencana, kecamatan, dan seluruh hitungannya ── */
    function segarkanPilihan() {
      const data = (typeof allData !== "undefined" && Array.isArray(allData)) ? allData : [];
      if (!data.length) return;

      const hSek = { all: data.length };
      const hBen = { all: data.length };
      const hKec = { all: data.length };
      const kini = Date.now();
      const h30 = { "30": 0, "90": 0, tahun: 0, all: data.length };
      const thn = new Date().getFullYear();

      data.forEach(function (it) {
        const s = bakuSektor(it.sektor);
        hSek[s] = (hSek[s] || 0) + 1;
        const b = String(it.bencana || "-").trim() || "-";
        hBen[b] = (hBen[b] || 0) + 1;
        const k = String(it.kec || "-").trim() || "-";
        hKec[k] = (hKec[k] || 0) + 1;
        if (it.dateObj && !isNaN(it.dateObj.getTime())) {
          const umur = (kini - it.dateObj.getTime()) / 86400000;
          if (umur <= 30) h30["30"]++;
          if (umur <= 90) h30["90"]++;
          if (it.dateObj.getFullYear() === thn) h30.tahun++;
        }
      });

      hitungkan(gSek, hSek);
      hitungkan(gRen, h30);

      // daftar bencana menyusul data, bukan daftar tetap
      Object.keys(hBen).sort(function (a, b) { return hBen[b] - hBen[a]; }).forEach(function (nama) {
        if (gBen.querySelector('[data-nilai="' + CSS.escape(nama) + '"]')) return;
        opsi(gBen, nama, nama, function (v) { if (inBen) inBen.value = v; terapkan(); });
      });
      hitungkan(gBen, hBen);

      if (!gKec.children.length) {
        opsi(gKec, "Semua kecamatan", "all", function (v) { if (inKec) inKec.value = v; terapkan(); })
          .setAttribute("aria-pressed", "true");
      }
      Object.keys(hKec).sort(function (a, b) { return hKec[b] - hKec[a]; }).forEach(function (nama) {
        if (nama === "-" || gKec.querySelector('[data-nilai="' + CSS.escape(nama) + '"]')) return;
        opsi(gKec, nama, nama, function (v) { if (inKec) inKec.value = v; terapkan(); });
      });
      hitungkan(gKec, hKec);
    }

    /* ── DAFTAR KERJA: paling lama menunggu ── */
    const kartuTabel = document.getElementById("table-card");
    if (kartuTabel && kartuTabel.parentElement) kartuTabel.parentElement.classList.add("rk-sembunyi");

    const pk = document.createElement("aside");
    pk.id = "rk-kerja";
    pk.className = "rk-kaca";
    pk.innerHTML =
      '<div class="rk-kep"><h2 id="rk-kerja-judul">Paling lama menunggu</h2>' +
      '<s id="rk-kerja-jml">0</s></div>' +
      '<div class="rk-gulir"><ul id="rk-kerja-isi"></ul></div>' +
      '<div class="rk-kaki"><button type="button" id="rk-kerja-lain" class="rk-taut">' +
      'Lihat semua <svg viewBox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6"/><\/svg></button></div>';
    utama.appendChild(pk);

    /* Dua keadaan panel. Dipegang satu penanda supaya penggambar dan
       tombolnya tidak pernah berbeda pendapat soal sedang menampilkan apa. */
    let modeKerja = "menunggu";   /* "menunggu" | "semua" */

    document.getElementById("rk-kerja-lain").addEventListener("click", function () {
      // sedang disaring status: tautan ini melepas saringan (peta & tabel ikut kembali)
      if (typeof currentStatusFilter !== "undefined" && currentStatusFilter !== "all" && typeof filterByStatus === "function") {
        filterByStatus(currentStatusFilter);
        return;
      }
      modeKerja = (modeKerja === "menunggu") ? "semua" : "menunggu";
      gambarKerja();
    });

    function esc(s) {
      return String(s == null ? "" : s)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    function gambarKerja() {
      const ul = document.getElementById("rk-kerja-isi");
      if (!ul) return;
      const data = (typeof allData !== "undefined" && Array.isArray(allData)) ? allData : [];
      const kini = Date.now();

      /* Tombol status di pita atas (Menunggu penyaluran / monitoring /
         tuntas) menentukan isi panel ini selama salah satunya dipilih. */
      const PETA_STATUS = { terkaji: "salur", bantuan: "monitor", tuntas: "tuntas" };
      const filterStatus = (typeof currentStatusFilter !== "undefined") ? PETA_STATUS[currentStatusFilter] || null : null;
      const semua = modeKerja === "semua" || filterStatus === "tuntas";

      const antre = data.map(function (it) {
        // memakai penilai status yang sama dengan dasbor, bukan tiruannya
        const dibantu = (typeof checkIsDibantu === "function") ? checkIsDibantu(it) : false;
        const terpal = (typeof checkIsOnlyTerpal === "function") ? checkIsOnlyTerpal(it) : false;
        let st = null;
        if (dibantu && !it.linkSerahTerima && !it.linkMonitoring && !terpal) st = "salur";
        else if (dibantu && it.linkSerahTerima && !it.linkMonitoring && !terpal) st = "monitor";
        /* Keadaan "tuntas" hanya ada di daftar semua-laporan. Di daftar
           menunggu ia memang tidak pernah muncul - itu yang membedakan
           kedua daftar, bukan gaya barisnya. */
        const tg = window.rkTunggakan ? window.rkTunggakan(it) : null;
        if (!st) { if (!semua) return null; st = "tuntas"; }
        if (filterStatus && st !== filterStatus) return null;
        const waktu = (it.dateObj && !isNaN(it.dateObj.getTime())) ? it.dateObj.getTime() : 0;
        let hari = waktu ? Math.max(0, Math.floor((kini - waktu) / 86400000)) : 0;
        // menunggu monitoring: dihitung sejak serah terima (bila tanggalnya ada), bukan sejak asesmen
        if (tg && tg.st === st) hari = tg.hari;
        return { it: it, st: st, hari: hari, waktu: waktu, tg: tg };
      }).filter(Boolean).sort(function (a, b) {
        /* Semua laporan: terbaru lebih dulu - jadi menurut waktu kejadian,
           bukan menurut lamanya menunggu. Butir tanpa tanggal (waktu 0)
           turun sendirinya ke dasar, dan itu memang tempatnya. */
        if (semua && !(filterStatus && filterStatus !== "tuntas")) return b.waktu - a.waktu;
        // Menunggu: yang belum disalurkan selalu di puncak, sisanya menurut lamanya
        if (a.st !== b.st) return a.st === "salur" ? -1 : 1;
        return b.hari - a.hari;
      });

      const judul = document.getElementById("rk-kerja-judul");
      const JUDUL_STATUS = { salur: "Menunggu penyaluran", monitor: "Menunggu monitoring", tuntas: "Penanganan tuntas" };
      if (judul) judul.textContent = filterStatus ? JUDUL_STATUS[filterStatus] : (semua ? "Semua laporan" : "Paling lama menunggu");
      const taut = document.getElementById("rk-kerja-lain");
      if (taut) {
        /* Panahnya dibiarkan apa adanya - hanya teksnya yang ditukar,
           jadi gerak dan bentuk tautannya tetap sama. */
        const simpul = taut.firstChild;
        if (simpul && simpul.nodeType === 3) {
          simpul.nodeValue = filterStatus ? "Tampilkan semua status " : (semua ? "Yang menunggu " : "Lihat semua ");
        }
      }

      const jml = document.getElementById("rk-kerja-jml");
      if (jml) jml.textContent = antre.length.toLocaleString("id-ID");

      if (!antre.length) {
        ul.innerHTML = '<li class="rk-kosong-kerja">' + (filterStatus ? "Tidak ada laporan dengan status ini." : "Tidak ada laporan yang menunggu.") + "</li>";
        return;
      }
      ul.innerHTML = antre.slice(0, filterStatus ? 200 : 40).map(function (r, i) {
        const it = r.it;
        const tempat = [it.desakelurahan, it.kec].filter(Boolean).join(", ");
        const sek = NAMA_SEKTOR[bakuSektor(it.sektor)] || "";
        const baris2 = [tempat, sek].filter(Boolean).join(" · ");
        const cip = r.st === "salur"
          ? '<span class="rk-cip u">Belum disalurkan</span>'
          : (r.st === "tuntas"
            ? '<span class="rk-cip">Penanganan tuntas</span>'
            : '<span class="rk-cip">Menunggu monitoring</span>');
        let bahan = "";
        if (r.st === "salur" && it.bantuan && typeof it.bantuan === "object") {
          const p = Object.keys(it.bantuan).filter(function (k) { return parseFloat(it.bantuan[k]) > 0; });
          if (p.length) bahan = '<span class="rk-cip m">' + esc(p[0]) + " " +
            Number(it.bantuan[p[0]]).toLocaleString("id-ID") + "</span>";
        }
        return '<li data-i="' + i + '">' +
          '<span class="rk-jam' + (r.tg && r.tg.telat ? ' telat" title="Menunggu lebih dari ' + window.rkTunggakan.BATAS + ' hari sejak ' + r.tg.sejak : '') + '"><b' + (r.st === "salur" ? ' class="u"' : "") + ">" + r.hari +
          "</b><s>hari</s></span>" +
          '<div class="rk-det"><div class="rk-a">' + esc(it.nama || "-") + "</div>" +
          '<div class="rk-b">' + esc(baris2 || "-") + "</div>" +
          '<div class="rk-c">' + cip + bahan + "</div></div></li>";
      }).join("");

      Array.prototype.forEach.call(ul.children, function (li) {
        li.addEventListener("click", function () {
          const r = antre[parseInt(li.dataset.i, 10)];
          if (r && typeof openSidebarWithData === "function") openSidebarWithData(r.it);
        });
      });
    }

    // menumpang pada penggambar tabel yang sudah ada
    const _tabel = window.updateDataTable;
    if (typeof _tabel === "function") {
      window.updateDataTable = function () {
        const r = _tabel.apply(this, arguments);
        try { gambarKerja(); segarkanPilihan(); } catch (e) { console.error("[kulit] kerja:", e); }
        return r;
      };
    }
    gambarKerja(); segarkanPilihan();
    let jagaData = setInterval(function () {
      if (typeof allData !== "undefined" && allData.length) {
        segarkanPilihan(); gambarKerja(); clearInterval(jagaData);
      }
    }, 700);
    setTimeout(function () { clearInterval(jagaData); }, 30000);

    /* ── SAKELAR TEMA: tiga keadaan, tanpa disimpan ──
       Tanpa penyimpanan, sesuai aturan yang sudah disepakati: tiap muat
       ulang kembali mengikuti perangkat. Tombolnya hanya menimpa untuk
       sesi yang sedang berjalan. */
    const temaLama = document.getElementById("theme-toggle");
    if (temaLama) temaLama.classList.add("rk-sembunyi");

    const grupTema = document.createElement("div");
    grupTema.id = "rk-tema";
    grupTema.className = "rk-kaca";
    grupTema.setAttribute("role", "group");
    grupTema.setAttribute("aria-label", "Tema tampilan");
    grupTema.innerHTML =
      '<button type="button" data-t="terang" title="Terang" aria-label="Terang">' +
        '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2m0 15v2M4.6 4.6 6 6m12 12 1.4 1.4M2.5 12h2m15 0h2M4.6 19.4 6 18M18 6l1.4-1.4"/><\/svg></button>' +
      '<button type="button" data-t="gelap" title="Gelap" aria-label="Gelap">' +
        '<svg viewBox="0 0 24 24"><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/><\/svg></button>' +
      '';
    const kanan = document.getElementById("rk-atas-kanan");
    if (kanan) kanan.insertBefore(grupTema, kanan.firstChild);

    /* Dipalang: peramban tanpa matchMedia akan melempar di sini, dan karena
       seluruh penyusun berjalan dalam satu fungsi, semua yang menyusul -
       termasuk pita cuaca - ikut batal terpasang. */
    const mq = (typeof window.matchMedia === "function")
      ? window.matchMedia("(prefers-color-scheme: dark)")
      : { matches: false };
    function pasangTema(mode) {
      const akar = document.documentElement;
      const inginGelap = mode === "gelap";
      const sedangGelap = akar.classList.contains("dark");
      /* Sakelar aslinya yang ditekan, bukan kelas html yang diubah sendiri.
         Penangan bawaan tidak cuma menyalakan .dark - ia juga menukar
         lapisan peta Leaflet (terang <-> gelap) dan mewarnai ulang seluruh
         grafik Chart.js. Mengubah kelasnya langsung melewatkan keduanya,
         dan petanya tertinggal gelap di mode terang. */
      if (inginGelap !== sedangGelap && temaLama) temaLama.click();
      Array.prototype.forEach.call(grupTema.children, function (b) {
        b.setAttribute("aria-pressed", String(b.dataset.t === mode));
      });
      grupTema.dataset.mode = mode;
    }
    Array.prototype.forEach.call(grupTema.children, function (b) {
      b.addEventListener("click", function () { pasangTema(b.dataset.t); });
    });
    /* Keadaan awal mengikuti tema yang sedang berlaku - yang pada muat
       ulang berarti mengikuti perangkat, karena tidak ada yang disimpan. */
    pasangTema(document.documentElement.classList.contains("dark") ? "gelap" : "terang");

    /* ── PITA CUACA: satu baris, dibaca dari kartu cuaca yang sudah ada ── */
    const kartuCuaca = document.getElementById("weather-forecast-container");
    if (kartuCuaca) kartuCuaca.classList.add("rk-sembunyi");

    const pitaCuaca = document.createElement("div");
    pitaCuaca.id = "rk-cuaca";
    pitaCuaca.className = "rk-kaca";
    pitaCuaca.innerHTML =
      '<span class="rk-suhu"><b id="rk-c-suhu">--°</b><span id="rk-c-desc">memuat…</span></span>' +
      '<i class="rk-g"></i><span class="rk-mono" id="rk-c-range">--° / --°</span>' +
      '<i class="rk-g"></i><span class="rk-mono" id="rk-c-tgl"></span>';
    if (kartuCuaca) pitaCuaca.addEventListener("click", function () {
      if (typeof toggleWeatherMode === "function") toggleWeatherMode();
    });
    bawah.appendChild(pitaCuaca);

    const BULAN = ["JAN", "FEB", "MAR", "APR", "MEI", "JUN", "JUL", "AGS", "SEP", "OKT", "NOV", "DES"];
    const HARI = ["MIN", "SEN", "SEL", "RAB", "KAM", "JUM", "SAB"];
    (function () {
      const k = new Date();
      const el = document.getElementById("rk-c-tgl");
      if (el) el.textContent = "Jember · " + HARI[k.getDay()] + " " + k.getDate() + " " +
        BULAN[k.getMonth()] + " " + k.getFullYear();
    })();

    function segarkanCuaca() {
      const ambil = function (id) {
        const e = document.getElementById(id);
        return e ? String(e.textContent || "").trim() : "";
      };
      const suhu = ambil("weather-temp"), desc = ambil("weather-desc"), rng = ambil("weather-range");
      const a = document.getElementById("rk-c-suhu");
      const b = document.getElementById("rk-c-desc");
      const c = document.getElementById("rk-c-range");
      if (a && suhu) {
        // #weather-temp hanya memuat angkanya - satuan ditambahkan di sini,
        // dan diperiksa dulu supaya tidak jadi "33°°C" kalau kelak berubah.
        const angka = suhu.replace(/[^0-9.,-]/g, "");
        a.textContent = angka ? angka + "\u00B0C" : suhu;
      }
      if (b && desc) b.textContent = desc;
      if (c && rng) c.textContent = rng;
    }
    segarkanCuaca();
    if (kartuCuaca) {
      new MutationObserver(segarkanCuaca).observe(kartuCuaca, { subtree: true, childList: true, characterData: true });
    }

    /* ── pita atas & bawah ikut disembunyikan saat lembar terbuka ── */
    // (ditangani kelas .rk-lembar yang sudah dipasang penyusun kerangka)
  }

  if (document.readyState === "complete") setTimeout(siap, 60);
  else window.addEventListener("load", function () { setTimeout(siap, 60); });
})();

/* ══════════════════════════════════════════════════════════════════════
   NARASI PANJANG DIRINGKAS
   ══════════════════════════════════════════════════════════════════════
   "Hasil Pengkajian Dampak" sering beberapa paragraf dan mendorong seluruh
   isi panel ke bawah - kerusakan, rekomendasi, bantuan, personil jadi
   tidak terlihat tanpa menggulung jauh. Di sini ia diringkas dulu, dengan
   tombol untuk membentangkannya.

   Menumpang pada openSidebarWithData yang sudah ada, tidak menggantikannya.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  function pasang() {
    if (typeof window.openSidebarWithData !== "function") { setTimeout(pasang, 200); return; }
    if (window.__rkRingkasTerpasang) return;
    window.__rkRingkasTerpasang = true;

    function ringkas() {
      const isi = document.getElementById("sidebar-content");
      if (!isi) return;
      const kotak = isi.querySelector('[id^="view-field-pengkajian-"]');
      if (!kotak || kotak.querySelector(".rk-lagi")) return;
      const teks = kotak.querySelector("p");
      if (!teks) return;

      // hanya diringkas kalau memang panjang; narasi pendek dibiarkan utuh
      if (teks.scrollHeight <= 200) return;

      teks.classList.add("rk-ringkas");
      const tombol = document.createElement("button");
      tombol.type = "button";
      tombol.className = "rk-lagi";
      tombol.innerHTML = '<span>Selengkapnya</span>' +
        '<svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/><\/svg>';
      tombol.addEventListener("click", function () {
        const buka = teks.classList.toggle("rk-bentang");
        tombol.classList.toggle("rk-naik", buka);
        tombol.querySelector("span").textContent = buka ? "Ringkas lagi" : "Selengkapnya";
      });
      kotak.appendChild(tombol);
    }

    const _buka = window.openSidebarWithData;
    window.openSidebarWithData = function () {
      const r = _buka.apply(this, arguments);
      try { ringkas(); } catch (e) { console.error("[kulit] ringkas:", e); }
      return r;
    };
    ringkas();
  }

  if (document.readyState === "complete") setTimeout(pasang, 200);
  else window.addEventListener("load", function () { setTimeout(pasang, 200); });
})();

/* ══════════════════════════════════════════════════════════════════════
   WARNA & RANGKA GRAFIK
   ══════════════════════════════════════════════════════════════════════
   Dua hal berbeda dikerjakan di sini.

   WARNA - ditulis langsung di beberapa tempat dalam kode lama (hijau,
   kuning, merah, biru bawaan Chart.js). Menambalnya satu per satu berarti
   menyentuh logika yang sudah berjalan, jadi grafiknya diwarnai ULANG
   setelah digambar. Dua aturan yang dipegang:
     - Tingkat kerusakan itu berurutan (ringan -> sedang -> berat), jadi
       memakai satu rona yang menguat, bukan tiga warna yang tak berkaitan.
     - Jenis bencana itu kategori, jadi tiap jenis punya rona sendiri yang
       tetap - supaya jenis yang sama selalu berwarna sama di grafik mana pun.

   RANGKA - huruf, garis kisi, sumbu, legenda, dan tooltip. Semuanya masih
   bawaan Chart.js: huruf sistem, kisi abu pekat, tooltip kotak hitam.
   Dikerjakan dari dua sisi, karena satu sisi saja tidak cukup:

     1. Chart.defaults - menangani apa pun yang TIDAK disebut kode lama:
        keluarga huruf, tooltip, gaya titik legenda, ketebalan garis.
     2. Penataan ulang setelah digambar - untuk yang DISEBUT kode lama
        (warna tik, warna kisi, warna legenda); nilai eksplisit selalu
        mengalahkan bawaan, jadi harus ditimpa belakangan.

   Perbedaan lingkup yang disengaja: warna hanya untuk grafik di halaman
   Reports (di situlah palet lama ditulis), rangka untuk semua grafik -
   huruf dan tooltip yang senada tidak pernah merugikan di mana pun.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const UI = '"Plus Jakarta Sans", system-ui, sans-serif';
  const MONO = '"DM Mono", ui-monospace, monospace';
  const TAJUK = '"Bricolage Grotesque", "Plus Jakarta Sans", sans-serif';

  function warna(n, cadangan) {
    try {
      const v = getComputedStyle(document.documentElement).getPropertyValue(n).trim();
      return v || cadangan;
    } catch (e) { return cadangan; }
  }

  /* Kanvas tidak mengerti var(--rk-*) maupun color-mix; semuanya harus
     sudah jadi warna nyata sebelum sampai ke Chart.js. Nilai yang tidak
     terbaca dikembalikan sebagai abu netral, bukan string cacat - warna
     cacat membuat kisi hilang diam-diam tanpa galat apa pun. */
  function rgba(hex, a) {
    let h = String(hex == null ? "" : hex).trim().replace(/^#/, "");
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return "rgba(128,128,128," + a + ")";
    const n = parseInt(h, 16);
    return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")";
  }

  function palet() {
    return {
      ringan: warna("--rk-r1", "#F2CFC7"),
      sedang: warna("--rk-r2", "#D07A67"),
      berat: warna("--rk-r3", "#B4321F"),
      utama: warna("--rk-api", "#D9540B"),
      tinta: warna("--rk-tinta", "#0C1417"),
      sedangTeks: warna("--rk-sedang", "#4A5A5F"),
      tipis: warna("--rk-tipis", "#7B8B90"),
      sekat: warna("--rk-sekat", "#D3DDE0"),
      muka: warna("--rk-muka", "#F2F6F7"),
      kategori: [
        warna("--rk-api", "#D9540B"),
        warna("--rk-emas", "#B07A05"),
        warna("--rk-laut", "#0C6E6A"),
        warna("--rk-merah", "#B4321F"),
        warna("--rk-sedang", "#4A5A5F")
      ]
    };
  }

  /* ── 1. Bawaan Chart.js ──────────────────────────────────────────── */
  function pasangBawaan() {
    if (typeof Chart === "undefined" || !Chart.defaults) return;
    const p = palet();
    const D = Chart.defaults;

    D.font.family = UI;
    D.font.size = 11;
    D.font.weight = 600;
    D.color = p.tipis;
    D.borderColor = rgba(p.sekat, .5);

    const L = D.plugins && D.plugins.legend;
    if (L && L.labels) {
      L.labels.usePointStyle = true;
      L.labels.pointStyle = "circle";
      L.labels.boxWidth = 7;
      L.labels.boxHeight = 7;
      L.labels.padding = 16;
      L.labels.color = p.sedangTeks;
      L.labels.font = { family: UI, size: 11, weight: 600 };
    }

    const T = D.plugins && D.plugins.tooltip;
    if (T) {
      T.backgroundColor = p.muka;
      T.borderColor = p.sekat;
      T.borderWidth = 1;
      T.titleColor = p.tinta;
      T.bodyColor = p.sedangTeks;
      T.titleFont = { family: TAJUK, size: 12.5, weight: 700 };
      T.bodyFont = { family: UI, size: 11.5, weight: 600 };
      T.padding = 11;
      T.cornerRadius = 12;
      T.boxPadding = 6;
      T.caretSize = 5;
      T.usePointStyle = true;
      T.displayColors = true;
    }

    const E = D.elements;
    if (E) {
      if (E.bar) { E.bar.borderWidth = 0; E.bar.borderRadius = 6; }
      if (E.line) { E.line.tension = .38; E.line.borderWidth = 2; }
      if (E.point) { E.point.radius = 0; E.point.hoverRadius = 4; E.point.hitRadius = 10; }
      if (E.arc) { E.arc.borderWidth = 0; }
    }
  }

  /* Isian tegak untuk grafik tren. Ditulis sebagai fungsi, bukan gradien
     jadi: gradien yang disimpan memakai koordinat saat dibuat, jadi salah
     letak begitu jendela diubah ukurannya. Bentuk fungsi dihitung ulang
     tiap kali digambar. */
  function isianTegak(hex) {
    return function (konteks) {
      const c = konteks.chart;
      const area = c && c.chartArea;
      if (!area || !c.ctx || !(area.bottom > area.top)) return rgba(hex, .16);
      const g = c.ctx.createLinearGradient(0, area.top, 0, area.bottom);
      g.addColorStop(0, rgba(hex, .30));
      g.addColorStop(1, rgba(hex, .02));
      return g;
    };
  }

  /* ── 2. Penataan ulang sesudah digambar ──────────────────────────── */
  function tataRangka(c, p) {
    /* c.config.options adalah objek mentah yang dioper kode lama;
       c.options sudah berupa hasil olahan. Yang dibaca ulang saat update
       adalah yang mentah, jadi itu yang ditulisi. */
    const o = c.config && c.config.options;
    if (!o) return;
    const kisi = rgba(p.sekat, .48);

    o.plugins = o.plugins || {};
    const lg = o.plugins.legend;
    if (lg && lg.display !== false) {
      const lb = lg.labels = lg.labels || {};
      lb.color = p.sedangTeks;
      lb.usePointStyle = true;
      lb.pointStyle = "circle";
      lb.boxWidth = 7;
      lb.boxHeight = 7;
      lb.padding = 16;
      lb.font = { family: UI, size: 11, weight: 600 };
    }

    const sumbuIndeks = (o.indexAxis === "y") ? "y" : "x";
    const sk = o.scales || {};
    Object.keys(sk).forEach(function (nama) {
      const s = sk[nama];
      if (!s || typeof s !== "object") return;
      s.grid = s.grid || {};
      s.ticks = s.ticks || {};
      s.border = s.border || {};

      /* Kisi yang memang sengaja dimatikan kode lama dibiarkan mati -
         sumbu kategori tidak perlu garis. */
      if (s.grid.display !== false) { s.grid.color = kisi; s.grid.lineWidth = 1; }
      s.grid.drawTicks = false;
      s.grid.tickLength = 0;
      s.grid.drawBorder = false;   /* Chart.js 3 */
      s.border.display = false;    /* Chart.js 4 */

      s.ticks.color = p.tipis;
      s.ticks.padding = 8;
      /* Sumbu nilai memakai huruf mono supaya angkanya sejajar; sumbu
         kategori tetap huruf antarmuka. */
      const angka = (nama.charAt(0) !== sumbuIndeks);
      s.ticks.font = angka
        ? { family: MONO, size: 10.5, weight: 400 }
        : { family: UI, size: 11, weight: 600 };
    });

    const jenis = (c.config && c.config.type) || "";
    const bertumpuk = !!(sk.x && sk.x.stacked) || !!(sk.y && sk.y.stacked);

    (c.data.datasets || []).forEach(function (ds) {
      const j = ds.type || jenis;
      if (j === "bar") {
        /* Segmen bertumpuk dibulatkan tipis saja - radius besar pada tiap
           potongan membuat tumpukannya terbaca sebagai manik terpisah. */
        ds.borderRadius = bertumpuk ? 4 : 8;
        ds.borderSkipped = false;
        ds.borderWidth = 0;
        ds.maxBarThickness = 34;
      } else if (j === "line") {
        ds.tension = .38;
        ds.borderWidth = 2;
        ds.pointRadius = 0;
        ds.pointHoverRadius = 4;
        ds.pointHoverBorderWidth = 2;
        if (typeof ds.borderColor === "string") {
          ds.pointHoverBackgroundColor = ds.borderColor;
          ds.pointHoverBorderColor = p.muka;
          if (ds.fill) ds.backgroundColor = isianTegak(ds.borderColor);
        }
      }
    });
  }

  /* ── 3. Warna, seperti sebelumnya ────────────────────────────────── */
  function ronaTingkat(label, p) {
    const t = String(label || "").toLowerCase();
    if (t.indexOf("ringan") !== -1) return p.ringan;
    if (t.indexOf("sedang") !== -1) return p.sedang;
    if (t.indexOf("berat") !== -1) return p.berat;
    return null;
  }

  function warnaiSatu(c, p) {
    const labelSumbu = (c.data.labels || []).map(function (x) { return String(x); });
    // apakah sumbunya berisi tingkat kerusakan?
    const sumbuTingkat = labelSumbu.length > 0 &&
      labelSumbu.every(function (l) { return ronaTingkat(l, p) !== null; });

    (c.data.datasets || []).forEach(function (ds, i) {
      const rona = ronaTingkat(ds.label, p);

      if (rona) {
        // satu seri = satu tingkat kerusakan
        ds.backgroundColor = rona;
        if (ds.borderColor !== undefined) ds.borderColor = rona;
      } else if (sumbuTingkat) {
        // sumbunya yang berisi tingkatnya
        ds.backgroundColor = labelSumbu.map(function (l) { return ronaTingkat(l, p); });
        if (ds.borderColor !== undefined) ds.borderColor = ds.backgroundColor;
      } else if (Array.isArray(ds.backgroundColor)) {
        // deretan kategori - dirona bergiliran, tetap sama di tiap grafik
        ds.backgroundColor = ds.backgroundColor.map(function (_, j) {
          return p.kategori[j % p.kategori.length];
        });
      } else if (c.config && c.config.type === "line") {
        const dasar = p.kategori[i % p.kategori.length];
        ds.borderColor = dasar;
        ds.pointBackgroundColor = dasar;
        if (ds.fill) ds.backgroundColor = rgba(dasar, .2);
      } else {
        ds.backgroundColor = p.kategori[i % p.kategori.length];
      }
    });
  }

  function warnaiUlang() {
    if (typeof Chart === "undefined" || !Chart.getChart) return;
    const p = palet();
    const lapReports = document.getElementById("reports-view");

    document.querySelectorAll("canvas").forEach(function (kanvas) {
      let c;
      try { c = Chart.getChart(kanvas); } catch (e) { return; }
      if (!c || !c.data) return;

      // warna hanya untuk grafik Reports; rangka untuk semuanya
      if (lapReports && lapReports.contains(kanvas)) warnaiSatu(c, p);
      tataRangka(c, p);

      try { c.update("none"); } catch (e) {}
    });
  }

  function pasang() {
    if (typeof window.renderReportCharts !== "function") { setTimeout(pasang, 250); return; }
    if (window.__rkWarnaTerpasang) return;
    window.__rkWarnaTerpasang = true;

    // menumpang, bukan menggantikan
    const _gambar = window.renderReportCharts;
    window.renderReportCharts = function () {
      const r = _gambar.apply(this, arguments);
      // Chart.js menganimasikan pembuatannya; ditata setelah itu tenang.
      setTimeout(function () {
        try { warnaiUlang(); } catch (e) { console.error("[kulit] grafik:", e); }
      }, 60);
      return r;
    };

    /* Penangan tema bawaan juga menyentuh warna grafik. Pendengar yang
       ditambahkan belakangan berjalan sesudahnya, jadi rona kita yang
       menang - dan ikut berganti saat tema berganti. Bawaan ikut disetel
       ulang karena warna tooltip dan huruf juga bergantung pada tema. */
    const tema = document.getElementById("theme-toggle");
    if (tema) {
      tema.addEventListener("click", function () {
        setTimeout(function () {
          try { pasangBawaan(); warnaiUlang(); } catch (e) { console.error("[kulit] grafik:", e); }
        }, 80);
      });
    }

    window.rkWarnaiGrafik = warnaiUlang;
    setTimeout(warnaiUlang, 400);
  }

  /* Bawaan dipasang saat berkas dibaca, bukan saat load: grafik pertama
     bisa saja sudah dibuat sebelum load selesai, dan bawaan hanya
     berpengaruh pada grafik yang dibuat sesudahnya. */
  try { pasangBawaan(); } catch (e) { console.error("[kulit] bawaan grafik:", e); }

  if (document.readyState === "complete") setTimeout(pasang, 250);
  else window.addEventListener("load", function () { setTimeout(pasang, 250); });
})();

/* ══════════════════════════════════════════════════════════════════════
   SPLASH & LOGIN
   ══════════════════════════════════════════════════════════════════════
   Dijalankan saat berkas dibaca, BUKAN saat load: splash tampil selama
   memuat, jadi menunggu load berarti menyusunnya setelah tidak diperlukan.

   Beda perlakuan antara keduanya, dan bedanya penting:

     #loader isinya semata hiasan - gambar, judul, bilah. Tidak ada id
     yang dipegang kode lain (yang dipegang hanya #loader sendiri, untuk
     dipudarkan), jadi isinya aman ditulis ulang.

     #auth-modal isinya kendali yang hidup. #login-password dipegang
     penangan Enter dan handleLogin(); #btn-biometric-login punya onclick;
     #login-error dibuka-tutup handleLogin() dan handleGuestMode(). Maka
     keempatnya DIPINDAHKAN, bukan dibuat ulang - persis seperti waktu
     menyusun kerangka Ruang Kendali. Membuat ulang berarti id-nya tetap
     ada tapi penangannya hilang: rusak yang tidak kelihatan sampai
     seseorang mencoba masuk.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const LOGO = "https://bidangrrjember.github.io/peta-bencana-jember/logo-bpbd.png";

  /* Garis kontur - satu berkas SVG dipakai kedua layar. */
  function latar() {
    const d = document.createElement("div");
    d.className = "rk-latar";
    d.innerHTML =
      '<svg viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
      '<g fill="none" stroke="var(--rk-sekat)" stroke-width="1.2" opacity=".55">' +
      '<path d="M-50 420 C 180 360, 320 470, 520 430 S 900 330, 1250 400"/>' +
      '<path d="M-50 470 C 190 405, 330 520, 530 478 S 905 375, 1250 448"/>' +
      '<path d="M-50 520 C 200 450, 340 570, 540 526 S 910 420, 1250 496"/>' +
      '<path d="M-50 572 C 210 496, 350 622, 550 574 S 915 466, 1250 545"/>' +
      '<path d="M-50 626 C 220 543, 360 676, 560 623 S 920 513, 1250 595"/>' +
      '<path d="M-50 682 C 230 592, 370 732, 570 673 S 925 561, 1250 646"/>' +
      '<path d="M-50 740 C 240 642, 380 790, 580 724 S 930 610, 1250 698"/>' +
      '<path d="M-50 250 C 160 205, 300 300, 500 262 S 880 175, 1250 238"/>' +
      '<path d="M-50 196 C 150 155, 290 248, 490 212 S 875 128, 1250 188"/>' +
      '<path d="M-50 142 C 140 105, 280 196, 480 162 S 870 80, 1250 138"/>' +
      '<path d="M-50 88 C 130 55, 270 144, 470 112 S 865 32, 1250 88"/>' +
      "</g><\/svg>" +
      '<div class="rk-sinar"></div><div class="rk-sinar2"></div>';
    return d;
  }

  /* ── Splash ───────────────────────────────────────────────────────── */
  function susunSplash() {
    const l = document.getElementById("loader");
    if (!l || document.getElementById("rk-splash")) return;

    l.innerHTML = "";
    l.appendChild(latar());

    const s = document.createElement("div");
    s.id = "rk-splash";
    s.innerHTML =
      '<div class="rk-cincin rk-naik"><div class="rk-lencana">' +
        '<img src="' + LOGO + '" alt="Logo BPBD"></div></div>' +
      '<h1 class="rk-naik" style="animation-delay:.12s">E-JITU<span>PASNA</span></h1>' +
      '<p class="rk-instansi rk-naik" style="animation-delay:.24s">BPBD <i></i> Kabupaten Jember</p>' +
      '<div class="rk-jalur rk-naik" style="animation-delay:.36s"><b></b></div>' +
      '<div class="rk-tahap rk-naik" id="rk-tahap" style="animation-delay:.44s"></div>';
    s.className = "rk-huruf-tunggu";
    l.appendChild(s);

    const siap = function () { s.classList.remove("rk-huruf-tunggu"); };
    try {
      if (document.fonts && document.fonts.load) {
        Promise.race([
          Promise.all([
            document.fonts.load('800 46px "Bricolage Grotesque"'),
            document.fonts.load('400 11px "DM Mono"')
          ]),
          new Promise(function (ok) { setTimeout(ok, 1500); })
        ]).then(siap, siap);
      } else siap();
    } catch (e) { siap(); }

    lacakTahap();
  }

  /* Baris tahap membaca keadaan yang BENAR-BENAR terjadi, bukan tulisan
     hiasan yang berjalan sendiri. Kalau sesuatu tersendat, barisnya ikut
     berhenti di situ - dan justru itu yang berguna dilihat. */
  function lacakTahap() {
    const el = document.getElementById("rk-tahap");
    if (!el) return;
    let selesai = false;
    let jam = null;

    function tulis() {
      if (selesai) return;
      const l = document.getElementById("loader");
      /* Splash sudah dipudarkan - tidak ada gunanya menulis lagi. */
      if (!l || l.style.display === "none" || l.style.opacity === "0") {
        selesai = true;
        if (jam) clearInterval(jam);
        return;
      }
      const data = (typeof window.allData !== "undefined" && Array.isArray(window.allData))
        ? window.allData : null;

      let teks;
      if (data && data.length) {
        teks = "menyusun ringkasan · " + data.length.toLocaleString("id-ID") + " laporan";
      /* BUKAN sekadar window.map: elemen <div id=map> otomatis jadi
         properti window, jadi window.map sudah bernilai jauh sebelum
         Leaflet menyentuhnya. Yang membedakan peta sungguhan dari div
         itu adalah metodenya. */
      } else if (window.map && typeof window.map.invalidateSize === 'function') {
        teks = "memuat laporan…";
      } else {
        teks = "menyiapkan peta…";
      }
      el.textContent = teks;
    }

    tulis();
    if (!selesai) jam = setInterval(tulis, 260);
    /* Palang waktu: kalau sesuatu menggantung, jam ini tidak ikut
       berjalan selamanya di latar. */
    setTimeout(function () { selesai = true; clearInterval(jam); }, 90000);
  }

  /* ── Login ────────────────────────────────────────────────────────── */
  function susunLogin() {
    const m = document.getElementById("auth-modal");
    if (!m || document.getElementById("rk-masuk")) return;

    const sandi = document.getElementById("login-password");
    const sidik = document.getElementById("btn-biometric-login");
    const galat = document.getElementById("login-error");
    /* Tombol tamu tidak ber-id; dikenali dari onclick-nya. Dipindahkan
       juga supaya onclick bawaannya ikut terbawa. */
    const tamu = m.querySelector('button[onclick*="handleGuestMode"]');

    if (!sandi || !galat) return;   // markup tak seperti dugaan - jangan diutak-atik

    const kartu = document.createElement("div");
    kartu.id = "rk-masuk";
    kartu.innerHTML =
      '<div class="rk-kep">' +
        '<div class="rk-ubin"><img src="' + LOGO + '" alt="Logo BPBD"></div>' +
        '<div><h2>Dashboard E-JITUPASNA</h2><p>BPBD Kabupaten Jember</p></div>' +
      "</div>" +
      '<label class="rk-lab" for="login-password">Kata sandi pengelola</label>' +
      '<div class="rk-isian"><span class="material-symbols-outlined rk-gembok">lock</span></div>' +
      '<div class="rk-pisah"><span></span><b>atau akses publik</b><span></span></div>' +
      '<p class="rk-kaki">Mode tamu hanya dapat melihat</p>';

    const isian = kartu.querySelector(".rk-isian");
    const pisah = kartu.querySelector(".rk-pisah");

    /* dipindah, bukan dibuat ulang */
    isian.appendChild(sandi);
    sandi.setAttribute("placeholder", "Masukkan kata sandi");

    const kirim = document.createElement("button");
    kirim.type = "button";
    kirim.className = "rk-kirim";
    kirim.title = "Masuk";
    kirim.setAttribute("aria-label", "Masuk");
    kirim.innerHTML = '<span class="material-symbols-outlined">arrow_forward</span>';
    /* Satu-satunya tambahan: jalan masuk yang kelihatan. Dulu Enter itu
       satu-satunya cara, dan tidak ada apa pun yang memberitahukannya.
       Memanggil handleLogin() yang sudah ada - tidak ada logika baru. */
    kirim.addEventListener("click", function () {
      if (typeof window.handleLogin === "function") window.handleLogin();
    });
    isian.appendChild(kirim);

    if (sidik) {
      kartu.insertBefore(sidik, pisah);
      const teks = sidik.querySelector(".material-symbols-outlined");
      sidik.innerHTML = "";
      sidik.appendChild(teks || Object.assign(document.createElement("span"), {
        className: "material-symbols-outlined", textContent: "fingerprint"
      }));
      sidik.appendChild(document.createTextNode(" Masuk dengan biometrik"));
    }
    kartu.insertBefore(galat, pisah);
    galat.textContent = "Kata sandi salah.";

    if (tamu) {
      tamu.className = "rk-tamu";
      tamu.innerHTML = '<span class="material-symbols-outlined">visibility</span> Lihat sebagai tamu';
      kartu.insertBefore(tamu, kartu.querySelector(".rk-kaki"));
    }

    m.innerHTML = "";
    m.appendChild(latar());
    m.appendChild(kartu);
  }

  function susun() {
    try { susunSplash(); } catch (e) { console.error("[kulit] splash:", e); }
    try { susunLogin(); } catch (e) { console.error("[kulit] login:", e); }
  }

  /* Skrip ini duduk di ekor body, jadi kedua elemennya sudah terurai.
     Dijalankan langsung supaya splash barunya terlihat sejak awal. */
  susun();
  /* Jaring, kalau suatu saat blok ini dipindah ke atas berkas. */
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", susun);
  }
})();

/* ══════════════════════════════════════════════════════════════════════
   PENANDA PETA: LAMBANG JENIS BENCANA
   ══════════════════════════════════════════════════════════════════════
   Dulu tiap titik cuma bulatan berwarna, dan warnanya menyatakan status
   penanganan: merah menunggu penyaluran, kuning menunggu monitoring,
   hijau tuntas.

   Warna itu SENGAJA DIPERTAHANKAN apa adanya, termasuk ketiga heksanya.
   Lambang jenis bencana ditambahkan sebagai bentuk di dalamnya, bukan
   menggantikan warnanya - kalau warnanya ikut diganti jadi per jenis
   bencana, legenda di pita atas (Menunggu Penyaluran / Monitoring /
   Tuntas) langsung berbohong, dan status tiap titik hilang dari peta.
   Jadi sekarang: warna = status, bentuk = jenis bencana.

   Lambangnya SVG yang digambar sendiri, bukan huruf ikon. Kalau memakai
   Material Symbols lalu satu glif tidak ada, yang tergambar adalah teks
   ligaturnya ("landslide") di dalam cakram 24px - rusak yang jelek dan
   diam. SVG tidak punya jalan gagal seperti itu.

   Cara menyambungnya: processMapData() memanggil L.marker() tepat sekali
   untuk tiap butir data, berurutan. Jadi L.marker ditukar SEMENTARA
   selama pemanggilan itu saja, lalu dikembalikan - bukan ditukar permanen,
   supaya pemakai L.marker lain di luar sini tidak ikut terpengaruh.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  /* Lambang: garis putih tebal di atas cakram berwarna. viewBox 24x24. */
  const LAMBANG = {
    banjir:
      '<path d="M2 16c2.2 0 2.2-2 4.4-2s2.2 2 4.4 2 2.2-2 4.4-2 2.2 2 4.4 2"/>' +
      '<path d="M2 11c2.2 0 2.2-2 4.4-2s2.2 2 4.4 2 2.2-2 4.4-2 2.2 2 4.4 2"/>' +
      '<path d="M2 21c2.2 0 2.2-2 4.4-2s2.2 2 4.4 2 2.2-2 4.4-2 2.2 2 4.4 2"/>',
    cuaca:
      '<path d="M7 13.5A3.5 3.5 0 0 1 7.3 6.6a5 5 0 0 1 9.5 1.1 3.4 3.4 0 0 1-.6 6.8"/>' +
      '<path d="m13 11-3.6 5.4H14L10.6 22"/>',
    longsor:
      '<path d="M2 20h20"/>' +
      '<path d="M3 20 12 7l4 6"/>' +
      /* batu yang jatuh: diisi, bukan cincin kosong - pada 14px cincin
         setipis ini hanya jadi noda abu-abu */
      '<circle cx="17" cy="6" r="1.6" fill="#fff" stroke="none"/>' +
      '<circle cx="21" cy="11" r="1.3" fill="#fff" stroke="none"/>',
    kebakaran:
      '<path fill="#fff" stroke="none" d="M12 2.5c3 4 5.5 6.2 5.5 10.2A5.5 5.5 0 0 1 12 18.2a5.5 5.5 0 0 1-5.5-5.5c0-2.3 1.2-3.7 2.3-5 .3 1.4 1 2.2 1.8 2.6-.3-3 .9-5.6 3.4-7.8z"/>',
    gempa:
      '<path d="M2 12h3.2l2.4-6.5 3 13L13.8 9l1.8 4.3 1.5-2.3H22"/>' +
      '<path d="M4 18h16"/>',
    lain:
      '<path d="M12 3.5 22 20.5H2z"/><path d="M12 10v4.2"/><path d="M12 17.4v.2"/>'
  };

  /* Nama lama dibiarkan terdaftar: laporan yang belum termigrasi tetap
     dapat lambang yang benar, bukan jatuh ke lambang cadangan. */
  const PETA_JENIS = {
    "banjir": "banjir",
    "kebakaran": "kebakaran",
    "tanah longsor": "longsor",
    "longsor": "longsor",
    "gempa bumi": "gempa",
    "gempa": "gempa",
    "cuaca ekstrem": "cuaca",
    "angin kencang": "cuaca",
    "puting beliung": "cuaca"
  };

  function jenisDari(nama) {
    const n = String(nama == null ? "" : nama).trim().toLowerCase();
    if (PETA_JENIS[n]) return PETA_JENIS[n];
    /* Pencocokan longgar untuk tulisan yang tidak persis, mis.
       "Cuaca Ekstrem (Angin)". Diurut dari yang paling khas. */
    const kunci = Object.keys(PETA_JENIS);
    for (let i = 0; i < kunci.length; i++) {
      if (n.indexOf(kunci[i]) !== -1) return PETA_JENIS[kunci[i]];
    }
    return "lain";
  }

  /* Warna status dibaca dari ikon yang SUDAH dipilih kode lama, bukan
     dihitung ulang. Dengan begitu aturan status tetap satu sumber: kalau
     kode lama mengubah caranya menilai, lambang ini ikut tanpa disentuh. */
  function warnaDari(ikon) {
    try {
      const html = ikon && ikon.options && ikon.options.html;
      const m = String(html || "").match(/background-color:\s*(#[0-9a-fA-F]{3,8})/);
      return m ? m[1] : null;
    } catch (e) { return null; }
  }

  const simpanan = {};
  function buatIkon(jenis, warna) {
    const kunci = jenis + "|" + warna;
    if (simpanan[kunci]) return simpanan[kunci];

    const svg =
      '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" ' +
      'stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
      (LAMBANG[jenis] || LAMBANG.lain) +
      "<\/svg>";

    simpanan[kunci] = L.divIcon({
      html:
        '<span class="rk-titik" style="background-color:' + warna + '">' + svg + "</span>",
      className: "",
      iconSize: [24, 24],
      iconAnchor: [12, 12]
    });
    return simpanan[kunci];
  }

  function pasang() {
    if (typeof window.processMapData !== "function" || typeof window.L === "undefined") {
      return false;
    }
    if (window.__rkPenandaTerpasang) return true;
    window.__rkPenandaTerpasang = true;

    const _proses = window.processMapData;
    window.processMapData = function (data) {
      const senarai = Array.isArray(data) ? data : [];
      const aslinya = L.marker;
      let i = 0;

      L.marker = function (posisi, opsi) {
        let butir = senarai[i];
        /* Jalur cepat berdasar urutan, tapi diperiksa koordinatnya.
           Kalau suatu saat kode lama melewati sebagian butir, urutannya
           meleset - dan lambangnya akan tertukar diam-diam. Pemeriksaan
           ini yang mencegahnya, dengan pencarian sebagai jalan mundur. */
        const cocok = butir && Array.isArray(posisi) &&
          butir.lat === posisi[0] && butir.lng === posisi[1];
        if (!cocok && Array.isArray(posisi)) {
          butir = null;
          for (let k = 0; k < senarai.length; k++) {
            if (senarai[k].lat === posisi[0] && senarai[k].lng === posisi[1]) {
              butir = senarai[k];
              break;
            }
          }
        }
        i++;

        const warna = warnaDari(opsi && opsi.icon);
        /* Tanpa butir atau tanpa warna, penanda lama dipakai apa adanya -
           lebih baik bulatan polos daripada lambang yang salah. */
        if (!butir || !warna) return aslinya.call(L, posisi, opsi);

        const baru = {};
        for (const k in opsi) if (Object.prototype.hasOwnProperty.call(opsi, k)) baru[k] = opsi[k];
        baru.icon = buatIkon(jenisDari(butir.bencana), warna);
        return aslinya.call(L, posisi, baru);
      };

      try {
        return _proses.apply(this, arguments);
      } finally {
        /* Dikembalikan apa pun yang terjadi - kalau kode lama melempar di
           tengah jalan, L.marker tidak boleh tertinggal dalam keadaan
           ditukar. */
        L.marker = aslinya;
      }
    };
    return true;
  }

  if (!pasang()) {
    /* Skripnya duduk sesudah penyusun peta, jadi biasanya langsung kena.
       Percobaan ulang ini hanya jaring kalau urutannya berubah kelak. */
    let sisa = 40;
    const jam = setInterval(function () {
      if (pasang() || --sisa <= 0) clearInterval(jam);
    }, 250);
  }
})();

/* ══════════════════════════════════════════════════════════════════════
   PANEL MENYINGKIR SAAT PERANGKAT DIAM
   ══════════════════════════════════════════════════════════════════════
   Setelah 30 detik tanpa interaksi, panel saringan menggeser ke kiri dan
   daftar kerja ke kanan, menyisakan peta utuh. Interaksi apa pun
   mengembalikannya seketika.

   "Kursor tidak bergerak" sengaja diperluas jadi "tidak ada interaksi":
   mengetik, menggulir, dan sentuhan ikut dihitung aktif. Kalau hanya
   gerak tetikus yang dihitung, panelnya menghilang tepat saat seseorang
   sedang mengetik di kotak pencarian - tangannya di papan ketik, tetikus
   diam.

   Waktunya dijaga lewat cap waktu yang diperiksa berkala, bukan lewat
   setTimeout yang disetel ulang tiap peristiwa: mousemove bisa memicu
   puluhan kali per detik, dan membongkar-pasang timer sesering itu hanya
   membuang tenaga. Membangunkannya tetap seketika - itu dikerjakan di
   penangan peristiwanya, bukan menunggu pemeriksaan berikutnya.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const BAKU = 30000;

  /* Bisa disetel lewat window.rkJedaSepi - dipakai uji, dan sekaligus
     jalan buat mengubah tenggatnya tanpa menyunting berkas. */
  function jeda() {
    const n = Number(window.rkJedaSepi);
    return (isFinite(n) && n >= 100) ? n : BAKU;
  }

  let terakhir = Date.now();

  /* Keadaan yang membuat penyingkiran tidak pantas. Bukan sekadar
     "jangan sembunyi": capnya ikut disegarkan, jadi hitungannya mulai
     lagi dari nol begitu keadaannya lewat. */
  function bolehSembunyi() {
    /* Dialog terbuka - orangnya sedang membaca, bukan menganggur. */
    if (document.querySelector(".modal-ov.show")) return false;

    const popup = document.getElementById("custom-popup-overlay");
    if (popup && !popup.classList.contains("hidden")) return false;

    const auth = document.getElementById("auth-modal");
    if (auth && !auth.classList.contains("hidden")) return false;

    /* Masih memuat - splash belum sempat menyingkir. */
    const muat = document.getElementById("loader");
    if (muat && muat.style.display !== "none") return false;

    /* Ada isian yang sedang difokuskan: mungkin sedang dipikirkan apa
       yang mau diketik. Menghilangkan panelnya saat itu terasa seperti
       ditinggal. */
    const fokus = document.activeElement;
    if (fokus && /^(INPUT|TEXTAREA|SELECT)$/.test(fokus.tagName)) return false;

    return true;
  }

  function sedangSepi() {
    return document.body.classList.contains("rk-sepi");
  }

  function bangun() {
    if (sedangSepi()) document.body.classList.remove("rk-sepi");
  }

  function sentuh() {
    terakhir = Date.now();
    /* Dibangunkan di sini, bukan menunggu pemeriksaan berkala -
       menunggu berarti jeda yang terasa sebelum panelnya kembali. */
    bangun();
  }

  function periksa() {
    if (sedangSepi()) return;
    if (Date.now() - terakhir < jeda()) return;
    if (!bolehSembunyi()) { terakhir = Date.now(); return; }
    document.body.classList.add("rk-sepi");
  }

  /* capture:true supaya tetap terbaca walau ada penangan lain yang
     menghentikan gelembungnya di tengah jalan - Leaflet menghentikan
     beberapa peristiwa tetikus di atas peta.
     passive:true supaya tidak pernah menghalangi gulir. */
  const PERISTIWA = ["mousemove", "mousedown", "wheel", "keydown",
                     "touchstart", "pointerdown", "focusin"];
  PERISTIWA.forEach(function (nama) {
    window.addEventListener(nama, sentuh, { passive: true, capture: true });
  });

  setInterval(periksa, 250);

  /* Dibuka untuk uji dan untuk dipanggil dari konsol bila perlu. */
  window.rkSepi = { periksa: periksa, sentuh: sentuh, bangun: bangun,
                    boleh: bolehSembunyi };
})();

/* ══════════════════════════════════════════════════════════════════════
   PANEL SARINGAN MENGALAH PADA APA YANG TURUN DI ATASNYA
   ══════════════════════════════════════════════════════════════════════
   #rk-filter mulai di top:70px - tepat di bawah pita atas. Dua hal turun
   dari daerah yang sama dan menutupinya:

     #search-results   hasil pencarian, turun dari kotak cari
     #offline-panel    panel Mode Lapangan, turun dari rel ikon

   Keduanya ditangani SATU modul, bukan dua. Kalau masing-masing punya
   modulnya sendiri, keduanya menulisi #rk-filter.style.top dan saling
   menimpa: yang terakhir berjalan menang, jadi menutup salah satunya
   mengembalikan panel ke atas walaupun yang lain masih terbuka.

   Yang digeser tepi ATASNYA saja; tepi bawahnya tetap di bottom:74px.
   Jadi panelnya memendek, bukan terdorong turun - kalau ia turun utuh,
   ekornya melewati pita bawah.

   Tingginya penghalang dibaca dari tata letak sungguhan, bukan ditebak:
   hasil pencarian berubah tinggi menurut jumlah temuan, dan panel Mode
   Lapangan berubah menurut isinya.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const ATAS_BAKU = 70;   /* sama dengan top di aturan #rk-filter */
  /* 14px - sama dengan jarak tepi yang dipakai seluruh tata letak
     ini. Dengan 10px kedua ubin terbaca bersentuhan. */
  const JARAK = 14;
  const PENGHALANG = ["search-results", "offline-panel"];

  function lebar() {
    if (typeof window.matchMedia !== "function") return true;
    try { return window.matchMedia("(min-width:881px)").matches; }
    catch (e) { return true; }
  }

  function segarkan() {
    const panel = document.getElementById("rk-filter");
    if (!panel) return;

    /* Di bawah 881px panel saringan adalah laci geser yang sudah punya
       perilakunya sendiri - sama seperti pagar pada penyingkiran saat diam. */
    if (!lebar()) { panel.style.top = ""; return; }

    const induk = panel.offsetParent || panel.parentElement;
    if (!induk) return;
    const kotakInduk = induk.getBoundingClientRect();
    const kotakPanel = panel.getBoundingClientRect();

    let terendah = 0;
    PENGHALANG.forEach(function (id) {
      const el = document.getElementById(id);
      if (!el || el.classList.contains("hidden")) return;
      const k = el.getBoundingClientRect();
      /* Tanpa tata letak sungguhan (tinggi nol) tidak ada yang bisa
         dihitung - lebih baik tidak menyentuhnya daripada memindahkannya
         ke tempat tebakan. */
      if (!(k.height > 0)) return;
      /* Tepi bawahnya diambil dari kotak TATA LETAK (offsetTop+offsetHeight),
         bukan dari getBoundingClientRect: saat panel Mode Lapangan sedang
         beranimasi buka ia masih tergeser naik & sedikit mengecil, dan
         jarak yang dihitung dari situ meleset - ubinnya terbaca rapat. */
      let bawah = k.bottom;
      if (el.offsetParent === induk) bawah = kotakInduk.top + el.offsetTop + el.offsetHeight;
      /* Hanya yang benar-benar bertindih MENDATAR dengan panel saringan.
         Sesuatu yang turun di sebelahnya tidak menutupi apa pun, dan
         memendekkan panel karenanya cuma membuang ruang. */
      if (k.right <= kotakPanel.left || k.left >= kotakPanel.right) return;
      if (bawah > terendah) terendah = bawah;
    });

    if (!terendah) { panel.style.top = ""; return; }
    const atas = Math.round(terendah - kotakInduk.top + JARAK);
    panel.style.top = Math.max(ATAS_BAKU, atas) + "px";
  }

  function pasang() {
    if (!document.getElementById("rk-filter")) return false;
    const ada = PENGHALANG.map(function (id) { return document.getElementById(id); })
                          .filter(Boolean);
    if (!ada.length) return false;

    ada.forEach(function (el) {
      /* Kelas .hidden yang dibuka-tutup kode lama: itu tanda muncul-hilangnya.
         childList & subtree: isinya berubah tanpa kelasnya berubah. */
      new MutationObserver(segarkan).observe(el, {
        attributes: true, attributeFilter: ["class", "style"],
        childList: true, subtree: true
      });
      /* Tingginya bisa berubah tanpa kelas maupun isinya berubah - misal
         saat teksnya membungkus ulang karena lebar jendela berubah. */
      if (typeof window.ResizeObserver === "function") {
        new window.ResizeObserver(segarkan).observe(el);
      }
    });

    window.addEventListener("resize", segarkan, { passive: true });
    /* Setelah animasi buka selesai, ukurannya dihitung ulang - penjaga
       kalau suatu saat jaraknya masih diukur di tengah gerakan. */
    ada.forEach(function (el) {
      el.addEventListener("animationend", segarkan);
      el.addEventListener("transitionend", segarkan);
    });
    segarkan();

    window.rkCari = { segarkan: segarkan, penghalang: PENGHALANG };
    return true;
  }

  if (!pasang()) {
    let sisa = 60;
    const jam = setInterval(function () {
      if (pasang() || --sisa <= 0) clearInterval(jam);
    }, 250);
  }
})();

/* ══════════════════════════════════════════════════════════════════════
   MENGATUR ULANG IRAMA PENARIKAN DATA
   ══════════════════════════════════════════════════════════════════════
   Angka yang diukur dari pemasangan yang sedang berjalan:

     muatan            518 KB (218 laporan x 50 kolom)
     jeda penarikan    5 detik
     waktu jawab       5-8 detik, pernah 31 detik saat server dingin

   Waktu jawabnya LEBIH LAMA daripada jeda penarikannya. Artinya tarikan
   berikutnya selalu dimulai sebelum yang sebelumnya selesai, dan
   permintaannya menumpuk. Saat server sedang lambat, tumpukan itu
   memenuhi jatah koneksi peramban ke script.google.com - dan modul
   Logistik maupun pengiriman form ikut tertahan di belakang antrean.
   Di situlah "berat"-nya terasa, bukan di penggambaran petanya.

   Yang diubah hanya IRAMANYA, bukan cara kerjanya. fetchData() tetap
   milik kode lama seutuhnya; modul ini cuma memutuskan kapan ia pantas
   dijalankan:

     tab tersembunyi   tidak menarik sama sekali
     pengguna diam     paling cepat 60 detik sekali
     sedang dipakai    paling cepat 12 detik sekali

   Dua belas detik dipilih karena servernya sendiri butuh 5-8 detik: pada
   jeda 5 detik, kesegaran yang benar-benar didapat sudah sekitar 6-13
   detik. Menaikkannya ke 12 detik memangkas separuh lebih lalu lintas
   tanpa banyak mengubah kesegarannya, dan menghentikan penumpukan.

   Saat tab dibuka kembali, penarikan dilakukan SEKETIKA - jadi menoleh
   ke tab ini tidak pernah memperlihatkan data basi.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  /* Dua belas detik itu angka untuk keadaan MAHAL: tiap siklus berarti
     518 KB dan 5-8 detik menunggu. Begitu jalur murah (mode=sidik)
     terbukti ada, satu siklus cuma puluhan byte - jadi kesegarannya
     dikembalikan ke lima detik seperti semula. Keadaannya ditanya ke
     modul sidik, bukan diduga: sebelum Apps Script-nya di-deploy,
     jawabannya tetap 12 detik. */
  /* Angka-angka ini bukan soal kenyamanan, tapi soal jatah. Apps Script
     akun biasa punya 90 menit RUNTIME per hari, dan tiap tarikan adalah
     satu eksekusi yang makan beberapa detik:

       jeda  5 detik x eksekusi 4 detik -> 48 menit/jam -> jatah habis 1,9 jam
       jeda 12 detik x eksekusi 4 detik -> 20 menit/jam -> jatah habis 4,5 jam
       jeda 60 detik x eksekusi 4 detik -> 4 menit/jam  -> jatah cukup ~22 jam

     Angka lama menghabiskan jatahnya sebelum sore, lalu SELURUH skrip
     berhenti melayani - jalur mana pun, penempatan mana pun - dan yang
     terlihat dari halaman cuma 404.

     Kesegarannya tidak dibayar semahal itu: menoleh kembali ke tab ini
     tetap menarik seketika (lihat pendengar visibilitychange di bawah),
     dan tombol "Coba lagi" di bilah galat menarik saat itu juga. Yang
     diperlambat hanya detak latarnya. */
  const MAHAL = { aktif: 60000, sepi: 300000 };
  const MURAH = { aktif: 45000, sepi: 240000 };

  /* Gagal beruntun berarti MUNDUR, bukan mengulang lebih keras. Menembak
     pada irama yang sama ke server yang sedang menolak cuma
     memperpanjang matinya sendiri dan menghabiskan sisa jatah untuk
     permintaan yang pasti gagal. Satu keberhasilan mengembalikannya
     seketika - hitungannya dinolkan di pulih(). */
  const MUNDUR_MAKS = 10;
  function pengali() {
    try {
      const n = window.rkPutusData && window.rkPutusData.gagalBeruntun
        ? window.rkPutusData.gagalBeruntun() : 0;
      if (!n) return 1;
      return Math.min(Math.pow(2, n), MUNDUR_MAKS);
    } catch (e) { return 1; }
  }

  function baku(nama) {
    let murah = false;
    try { murah = window.rkSidik && window.rkSidik.keadaan() === "ada"; }
    catch (e) { murah = false; }
    return (murah ? MURAH : MAHAL)[nama];
  }

  function jeda(nama) {
    const setelan = window.rkJedaTarik;
    const nilai = setelan ? setelan[nama] : undefined;
    /* Diperiksa ketat, dan sengaja menolak nol. Number(null) bernilai 0,
       jadi pemeriksaan longgar semacam n >= 0 membuat setelan null diam-
       diam mematikan penahannya - dan penarikan kembali menumpuk seperti
       semula, tanpa ada yang sadar. */
    const dasar = (typeof nilai === "number" && isFinite(nilai) && nilai > 0)
      ? nilai : baku(nama);
    return dasar * pengali();
  }

  let mulaiTerakhir = 0;
  let pernahJalan = false;

  function tersembunyi() {
    return typeof document.visibilityState === "string" &&
           document.visibilityState === "hidden";
  }

  function sedangDiam() {
    /* Menumpang penanda yang sudah dipakai penyingkiran panel - satu
       sumber untuk "pengguna sedang tidak di sini", bukan dua hitungan
       yang bisa berbeda pendapat. */
    return document.body.classList.contains("rk-sepi");
  }

  function boleh() {
    /* Panggilan pertama selalu diloloskan. Kalau tidak, membuka halaman
       di tab latar membuat splash-nya tidak pernah hilang - datanya tidak
       pernah sampai, dan tidak ada yang menutup layar pembuka. */
    if (!pernahJalan) return true;
    if (tersembunyi()) return false;
    return Date.now() - mulaiTerakhir >= jeda(sedangDiam() ? "sepi" : "aktif");
  }

  function pasang() {
    if (typeof window.fetchData !== "function") return false;
    if (window.__rkIramaTerpasang) return true;
    window.__rkIramaTerpasang = true;

    const _tarik = window.fetchData;

    /* Batas aman kalau sebuah tarikan menggantung selamanya: sesudah ini
       tarikan baru tetap diizinkan, supaya dasbor tidak membeku permanen
       gara-gara satu permintaan yang tidak pernah selesai. */
    const GANTUNG_MAKS = 240000;
    let sedangTarik = false, mulaiTarik = 0;

    window.fetchData = function () {
      /* Menumpuk permintaan berat ke Apps Script yang sedang tersendat
         justru memperpanjang sendatnya - dan itulah yang membuat /echo
         membalas 404. Satu tarikan pada satu waktu. */
      if (sedangTarik && Date.now() - mulaiTarik < GANTUNG_MAKS) return;
      if (!boleh()) return;
      mulaiTerakhir = Date.now();
      pernahJalan = true;
      sedangTarik = true; mulaiTarik = Date.now();
      const selesai = function () {
        sedangTarik = false;
        /* jeda berikutnya dihitung sejak SELESAI, bukan sejak dimulai -
           kalau tidak, tarikan 167 detik langsung disusul yang berikutnya */
        mulaiTerakhir = Date.now();
      };
      let hasil;
      try { hasil = _tarik.apply(this, arguments); }
      catch (e) { selesai(); throw e; }
      if (hasil && typeof hasil.then === "function") hasil.then(selesai, selesai);
      else selesai();
      return hasil;
    };

    /* Menoleh kembali ke tab ini harus langsung menyegarkan. Capnya
       dimundurkan supaya penjaga jeda tidak menahannya. */
    document.addEventListener("visibilitychange", function () {
      if (tersembunyi()) return;
      mulaiTerakhir = 0;
      try { window.fetchData(); } catch (e) { console.error("[kulit] tarik:", e); }
    });

    /* Penarikan atas permintaan orang, bukan giliran jam. Cap waktunya
       dinolkan dulu supaya penjaga irama tidak menahannya - kalau tidak,
       tombol "Coba lagi" hanya akan terlihat menekan tanpa terjadi apa-apa. */
    function paksa() {
      mulaiTerakhir = 0;
      try { return window.fetchData(); } catch (e) { console.error("[kulit] paksa:", e); }
    }

    /* Pemeriksaan sidik pun perlu mencatat waktunya: kalau tidak, ia dianggap
       belum pernah jalan dan diulang tiap 5 detik walau tidak ada yang berubah. */
    function tandai() { mulaiTerakhir = Date.now(); pernahJalan = true; }
    /* Sidik yang sudah berubah TIDAK boleh ditahan penjaga: pemeriksaannya
       barusan mencatat waktu, dan tanpa lepas() tarikan penuhnya ikut
       terblokir - dasbor jadi tahu ada laporan baru tapi tidak menariknya. */
    function lepas() { mulaiTerakhir = 0; }
    window.rkIrama = { boleh: boleh, jeda: jeda, paksa: paksa, tandai: tandai, lepas: lepas };
    return true;
  }

  if (!pasang()) {
    let sisa = 60;
    const jam = setInterval(function () {
      if (pasang() || --sisa <= 0) clearInterval(jam);
    }, 250);
  }
})();

/* ══════════════════════════════════════════════════════════════════════
   PERIKSA DULU, BARU TARIK
   ══════════════════════════════════════════════════════════════════════
   Dasbor menarik 518 KB tiap siklus hanya untuk mengetahui apakah ada
   yang berubah - padahal datanya berubah beberapa kali sehari. Apps
   Script kini punya jalur murah (mode=sidik) yang menjawab pertanyaan
   yang sama dengan puluhan byte, tanpa membaca satu sel pun.

   Alurnya: ambil sidiknya dulu; kalau sama dengan yang terakhir, tidak
   ada yang perlu ditarik.

   TIGA HAL YANG DIJAGA, karena salah di sini berarti dasbor berhenti
   memperbarui diri tanpa ada yang sadar:

   1. Kalau Apps Script versi LAMA yang terpasang, mode yang tidak
      dikenal jatuh ke jalur data biasa - artinya jawabannya 518 KB penuh,
      bukan sidik. Kalau itu tidak dikenali, hasilnya bukan penghematan
      melainkan lalu lintas GANDA. Maka bentuk jawabannya diperiksa, dan
      begitu terbukti bukan sidik, jalur murah ini dimatikan untuk sisa
      sesi - tidak dicoba-coba lagi.

   2. Kalau permintaan sidiknya gagal (jaringan, kuota, galat server),
      penarikan penuh TETAP dijalankan. Lebih baik boros daripada diam.

   3. Ada batas waktu paksa: sekali dalam dua menit, penarikan penuh
      dilakukan apa pun kata sidiknya. Ini jaring untuk hal-hal yang
      mungkin tidak tertangkap sidiknya - waktu ubah Drive bisa
      tertinggal beberapa detik setelah baris ditulis.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const PAKSA = 120000;        /* batas waktu penarikan penuh paksa */
  const BATAS_SIDIK = 4096;    /* jawaban sidik yang sehat jauh lebih kecil */

  let keadaan = "belum";       /* belum | ada | tidak-ada */
  let sidikTerakhir = null;
  let penuhTerakhir = 0;

  /* Alamatnya diambil dari kode lama, bukan ditulis ulang - satu sumber.
     Tapi ada jebakan: DATA_URL dideklarasikan dengan const di tingkat
     atas skrip klasik, dan const semacam itu TIDAK menempel di window.
     Ia hanya ada di lingkup leksikal global. Jadi window.DATA_URL
     bernilai undefined, dan yang berhasil justru rujukan langsung -
     dipagari typeof supaya tidak melempar kalau suatu saat hilang. */
  function alamat() {
    if (typeof window.DATA_URL === "string" && window.DATA_URL) return window.DATA_URL;
    try {
      if (typeof DATA_URL === "string" && DATA_URL) return DATA_URL;
    } catch (e) { /* tidak ada - jatuh ke null di bawah */ }
    return null;
  }

  async function ambilSidik() {
    const u = alamat();
    if (!u) return null;
    const pemisah = u.indexOf("?") === -1 ? "?" : "&";
    const r = await fetch(u + pemisah + "mode=sidik");
    const teks = await r.text();

    /* Jawaban sebesar ini pasti bukan sidik - berarti Apps Script yang
       terpasang belum punya cabangnya dan mengembalikan datanya. */
    if (teks.length > BATAS_SIDIK) return { salah: "terlalu besar (" + teks.length + " byte)" };

    let isi;
    try { isi = JSON.parse(teks); }
    catch (e) { return { salah: "bukan JSON" }; }

    if (!isi || typeof isi.sidik !== "string" || !isi.sidik) {
      return { salah: "tanpa medan sidik" };
    }
    return { sidik: isi.sidik };
  }

  function pasang() {
    if (typeof window.fetchData !== "function") return false;
    if (window.__rkSidikTerpasang) return true;
    window.__rkSidikTerpasang = true;

    const _tarik = window.fetchData;

    window.fetchData = function () {
      /* Penjaga irama ada di lapisan DALAM, jadi tanpa penjagaan di sini
         pemeriksaan sidik ikut jalan tiap 5 detik - murah per permintaan,
         tapi tetap satu eksekusi Apps Script tiap kali, sepanjang hari. */
      try {
        if (window.rkIrama && window.rkIrama.boleh) {
          if (!window.rkIrama.boleh()) return;
          if (window.rkIrama.tandai) window.rkIrama.tandai();
        }
      } catch (e) {}
      const argumen = arguments;
      const diri = this;

      function tarikPenuh() {
        penuhTerakhir = Date.now();
        try { if (window.rkIrama && window.rkIrama.lepas) window.rkIrama.lepas(); } catch (e) {}
        return _tarik.apply(diri, argumen);
      }

      /* Jalur murah sudah terbukti tidak ada - jangan ganggu lagi. */
      if (keadaan === "tidak-ada") return tarikPenuh();

      /* Login/logout mengubah SIAPA yang meminta, bukan isi lembar - sidiknya
         sama, tapi data yang dikirim server berbeda (lengkap vs disamarkan). */
      if (window.__rkTarikPaksa) { window.__rkTarikPaksa = false; return tarikPenuh(); }

      /* Batas waktu paksa, dan tarikan pertama (belum ada pembanding). */
      if (sidikTerakhir === null || Date.now() - penuhTerakhir >= PAKSA) {
        /* Sidiknya tetap diambil supaya pembandingnya tercatat, tapi
           penarikan penuh tidak menunggu hasilnya. */
        ambilSidik().then(function (h) {
          if (h && h.sidik) { sidikTerakhir = h.sidik; keadaan = "ada"; }
          else if (h && h.salah) { keadaan = "tidak-ada"; catat(h.salah); }
        }).catch(function () {});
        return tarikPenuh();
      }

      ambilSidik().then(function (h) {
        if (!h) return;
        if (h.salah) {
          keadaan = "tidak-ada";
          catat(h.salah);
          tarikPenuh();
          return;
        }
        keadaan = "ada";
        if (h.sidik === sidikTerakhir) return;   /* tidak ada yang berubah */
        sidikTerakhir = h.sidik;
        tarikPenuh();
      }).catch(function () {
        /* Gagal memeriksa bukan alasan untuk berhenti memperbarui. */
        tarikPenuh();
      });
    };

    let sudahCatat = false;
    function catat(sebab) {
      if (sudahCatat) return;
      sudahCatat = true;
      console.info("[kulit] jalur sidik tidak dipakai (" + sebab +
                   "). Apps Script yang terpasang belum punya mode=sidik; " +
                   "penarikan berjalan penuh seperti sebelumnya.");
    }

    window.rkSidik = {
      keadaan: function () { return keadaan; },
      sidik: function () { return sidikTerakhir; },
      ambilSidik: ambilSidik
    };
    return true;
  }

  if (!pasang()) {
    let sisa = 60;
    const jam = setInterval(function () {
      if (pasang() || --sisa <= 0) clearInterval(jam);
    }, 250);
  }
})();

/* ══════════════════════════════════════════════════════════════════════
   PENJAGA UBIN: KALAU OSM MEMBLOKIR, ALIHKAN SENDIRI
   ══════════════════════════════════════════════════════════════════════
   OpenStreetMap dipakai sebagai basemap sesuai pilihan. Tapi server ubin
   mereka bisa memblokir, dan cara memblokirnya yang membuatnya susah:
   jawabannya BERSTATUS 200 dengan tipe image/png: tidak ada galat, tidak
   ada tileerror di Leaflet, hanya ubin bertulisan "Access blocked" yang
   terpasang rapi di seluruh peta.

   Jadi blokirnya dikenali dari satu sifat yang tidak bisa dipalsukan:
   ubin blokir itu GAMBAR YANG SAMA untuk setiap petak. Dua petak yang
   berbeda diambil, lalu isinya dibandingkan. Kalau sama persis, itu
   blokir - dua petak peta sungguhan tidak mungkin identik byte per byte.

   Terbukti diblokir, lapisan ubinnya dialihkan ke Esri (yang sudah
   dipakai berkas ini untuk satelit dan topografi) dan atribusinya ikut
   dibetulkan - menyajikan ubin Esri dengan kredit OpenStreetMap itu
   keliru dua arah sekaligus.

   Kalau pemeriksaannya sendiri gagal - jaringan mati, atau CORS ditolak
   karena halaman dibuka dari file:// - OSM DIBIARKAN. Pilihan Anda yang
   menang saat tidak ada bukti; menukar penyedia berdasarkan dugaan lebih
   buruk daripada tidak menukar sama sekali.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}";
  const ATRIBUSI_ESRI = 'Citra &copy; <a href="https://www.esri.com/">Esri</a>';

  /* Dua petak yang pasti berbeda isinya: pusat kota Jember dan
     pinggirannya. Kalau keduanya identik, itu bukan peta. */
  const PETAK = [
    "https://tile.openstreetmap.org/13/6683/4282.png",
    "https://tile.openstreetmap.org/13/6676/4287.png"
  ];

  let sudahAlih = false;

  async function diblokir() {
    const isi = await Promise.all(PETAK.map(async function (u) {
      const r = await fetch(u, { mode: "cors", cache: "no-store" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const b = await r.arrayBuffer();
      return new Uint8Array(b);
    }));

    if (isi[0].length !== isi[1].length) return false;
    for (let i = 0; i < isi[0].length; i++) {
      if (isi[0][i] !== isi[1][i]) return false;
    }
    return true;   /* dua petak berbeda, isinya sama persis */
  }

  function alihkanLapisan() {
    /* window.map itu <div id="map">, bukan petanya - penamaan elemen
       otomatis. Memeriksanya dulu lalu menyerah diam-diam persis yang
       membuat penjaga ini mengalihkan nol lapisan sambil mengumumkan
       berhasil. Yang dipakai sekarang titipan bernama rkPeta. */
    const peta = (window.rkPeta && typeof window.rkPeta.eachLayer === "function")
      ? window.rkPeta : null;
    if (!peta) { console.warn("[kulit] peta Leaflet tidak terjangkau - tidak ada yang dialihkan"); return 0; }
    let jumlah = 0;
    peta.eachLayer(function (l) {
      /* Hanya lapisan ubin yang menunjuk ke OSM. Lapisan Esri yang sudah
         ada (satelit, label, topografi) tidak boleh ikut disentuh. */
      if (l && typeof l.setUrl === "function" && typeof l._url === "string" &&
          l._url.indexOf("tile.openstreetmap.org") !== -1) {
        l.setUrl(ESRI);
        jumlah++;
      }
    });
    return jumlah;
  }

  function betulkanAtribusi() {
    /* Menyajikan ubin Esri dengan kredit OpenStreetMap itu keliru dua
       arah: Esri tidak diakui, dan OSM diakui untuk sesuatu yang bukan
       miliknya. */
    /* Tanpa pagar induk: lencananya berpindah rumah menurut lebar layar. */
    const el = document.querySelector(".leaflet-control-attribution");
    if (el) el.innerHTML = ATRIBUSI_ESRI;
  }

  function alihkan(sebab) {
    if (sudahAlih) return;
    const n = alihkanLapisan();
    /* Tidak ada yang dialihkan berarti tidak ada yang perlu diumumkan.
       Mengaku berhasil padahal nol adalah kebohongan yang tenang: petanya
       tetap penuh ubin blokir, sementara pesannya bilang sudah beres -
       dan orang berhenti mencari di tempat yang benar. */
    if (n === 0) {
      console.warn("[kulit] blokir OSM terdeteksi (" + sebab + ") tapi tidak ada " +
                   "lapisan OSM yang sedang terpasang - tidak ada yang dialihkan.");
      return;
    }
    sudahAlih = true;
    betulkanAtribusi();
    console.warn("[kulit] ubin OpenStreetMap tidak terpakai (" + sebab + "). " +
                 n + " lapisan dialihkan ke Esri. Peta tetap jalan; " +
                 "kredit atribusinya ikut dibetulkan.");
    if (typeof window.showNotification === "function") {
      window.showNotification("Ubin OpenStreetMap sedang diblokir — peta dialihkan ke Esri.");
    }
  }

  async function periksa() {
    /* Dari berkas, OSM memang sudah tidak dipakai sejak lapisannya
       dibuat - tidak ada yang perlu diperiksa, dan memeriksanya berarti
       menembak server yang sudah menolak kita sebanyak dua ubin lagi. */
    if (location.protocol === "file:") {
      console.info("[kulit] dibuka dari berkas - ubin OSM tidak dipakai sejak awal, " +
                   "pemeriksaan blokir dilewati.");
      return;
    }
    let hasil;
    try {
      hasil = await diblokir();
    } catch (e) {
      /* Tidak ada bukti - OSM dibiarkan. Ini disengaja: dibuka dari
         file://, CORS memang sering ditolak, dan menukar penyedia
         berdasarkan dugaan lebih buruk daripada tidak menukar. */
      console.info("[kulit] pemeriksaan ubin tidak bisa dijalankan (" + e.message +
                   "). OpenStreetMap dibiarkan terpakai.");
      return;
    }
    if (hasil) alihkan("dua petak berbeda mengembalikan gambar yang sama");
  }

  /* Tema berganti berarti lapisan gelap/terang bertukar - yang baru
     masuk perlu ikut dialihkan kalau blokirnya sudah terbukti. */
  function jagaPergantian() {
    const ulang = function () {
      if (!sudahAlih) return;
      alihkanLapisan();
      betulkanAtribusi();
    };
    const tema = document.getElementById("theme-toggle");
    if (tema) tema.addEventListener("click", function () { setTimeout(ulang, 120); });
    try {
      /* Sekali lagi: window.map itu div-nya, dan div tidak punya .on -
         sehingga penjagaan ini dulu gagal diam-diam di dalam try/catch,
         dan lapisan yang masuk lewat pergantian basemap tidak pernah
         ikut dialihkan. */
      const peta = window.rkPeta;
      if (peta && typeof peta.on === "function") {
        peta.on("baselayerchange", function () { setTimeout(ulang, 60); });
      }
    } catch (e) { /* peta belum siap - tidak apa-apa */ }
  }

  function mulai() {
    if (window.__rkPenjagaUbin) return true;
    /* Menanti yang benar. Div #map sudah ada sejak HTML diurai, jadi
       memakainya sebagai tanda "peta siap" membuat penjaga ini berangkat
       sebelum Leaflet sempat berjalan - lalu menemukan nol lapisan. */
    if (!window.rkPeta || typeof window.rkPeta.eachLayer !== "function") return false;
    window.__rkPenjagaUbin = true;
    jagaPergantian();
    periksa();
    window.rkPenjagaUbin = {
      diblokir: diblokir, alihkan: alihkan, periksa: periksa,
      sudahAlih: function () { return sudahAlih; }
    };
    return true;
  }

  if (!mulai()) {
    let sisa = 60;
    const jam = setInterval(function () {
      if (mulai() || --sisa <= 0) clearInterval(jam);
    }, 250);
  }
})();

/* ══════════════════════════════════════════════════════════════════════
   PEMAKAIAN UBIN OSM YANG SANTUN
   ══════════════════════════════════════════════════════════════════════
   Kebijakan ubin OpenStreetMap (operations.osmfoundation.org/policies/
   tiles) menyebut beberapa hal yang bisa dikerjakan dari sisi halaman.
   Yang dikerjakan di sini:

     1. Tidak mengunduh wilayah di muka. Sudah dicabut di sumbernya;
        di sini tombolnya ikut dibereskan supaya tidak ada lagi jalan
        yang tampak terbuka padahal sudah ditutup.

     2. Meminta ubin hanya setelah gesernya BERHENTI. Bawaan Leaflet
        meminta ubin baru terus-menerus selama peta digeser - satu kali
        geser panjang bisa jadi ratusan permintaan yang langsung dibuang
        lagi. updateWhenIdle menunggu sampai diam dulu.

     3. Menahan lebih sedikit ubin di luar layar (keepBuffer). Bawaannya
        dua cincin; satu cukup, dan itu memangkas permintaan tiap geser.

   Yang TIDAK bisa dikerjakan dari sini, dan perlu diketahui: kebijakan
   itu menuntut permintaannya bisa dikenali - lewat Referer dari alamat
   yang jelas. Halaman yang dibuka sebagai file:// tidak mengirim Referer
   sama sekali, jadi dari sisi OSM ia tidak bisa dibedakan dari pengais.
   Itu hanya bisa dibereskan dengan menyajikan halamannya lewat http(s).
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const OSM = "tile.openstreetmap.org";

  /* ── 1. Tombol peta offline: dijadikan jujur ────────────────────── */
  function bereskanTombol() {
    const tombol = document.getElementById("offline-ubin");
    const bar = document.getElementById("offline-ubin-bar");
    const info = document.getElementById("offline-ubin-info");
    const status = document.getElementById("offline-ubin-status");
    if (!tombol) return false;

    /* Penangan lamanya dipasang dengan addEventListener, jadi tidak bisa
       dilepas tanpa rujukan ke fungsinya. Simpulnya disalin: salinan node
       tidak membawa penangan apa pun, dan id-nya tetap sama. */
    const salinan = tombol.cloneNode(true);
    salinan.textContent = "Periksa peta tersimpan";
    tombol.parentNode.replaceChild(salinan, tombol);

    if (bar) bar.classList.add("hidden");
    if (info) {
      info.textContent = "Ubin peta terkumpul sendiri saat dibuka dan digeser. " +
        "Buka daerah yang perlu sekali saja waktu ada sinyal — sesudahnya " +
        "daerah itu tersedia offline.";
    }

    salinan.addEventListener("click", async function () {
      if (!status) return;
      /* Hanya MEMBACA simpanan - tidak satu pun permintaan ke jaringan. */
      if (typeof caches === "undefined") { status.textContent = "tidak didukung"; return; }
      status.textContent = "menghitung…";
      try {
        const c = await caches.open("jitupasna-ubin");
        const kunci = await c.keys();
        status.textContent = kunci.length
          ? kunci.length.toLocaleString("id-ID") + " ubin tersimpan"
          : "belum ada — buka petanya dulu";
      } catch (e) {
        status.textContent = "gagal membaca simpanan";
      }
    });
    return true;
  }

  /* ── 2 & 3. Permintaan ubin dibuat lebih jarang ─────────────────── */
  function santunkanLapisan() {
    if (typeof window.map === "undefined" || !window.map ||
        typeof window.map.eachLayer !== "function") return 0;
    let n = 0;
    window.map.eachLayer(function (l) {
      if (!l || !l.options || typeof l._url !== "string") return;
      if (l._url.indexOf(OSM) === -1) return;
      /* Menunggu gesernya berhenti dulu. Tanpa ini, satu geser panjang
         meminta ratusan ubin di jalan yang langsung dibuang lagi. */
      l.options.updateWhenIdle = true;
      /* Cincin ubin di luar layar dikurangi dari dua jadi satu. */
      l.options.keepBuffer = 1;
      n++;
    });
    return n;
  }

  function pasang() {
    const a = bereskanTombol();
    const b = santunkanLapisan();
    if (!a && !b) return false;

    /* Lapisan bertukar saat tema atau basemap berganti - yang baru masuk
       perlu ikut disantunkan, kalau tidak ia kembali ke perilaku bawaan. */
    const ulang = function () { setTimeout(santunkanLapisan, 80); };
    const tema = document.getElementById("theme-toggle");
    if (tema) tema.addEventListener("click", ulang);
    try {
      if (window.map && typeof window.map.on === "function") {
        window.map.on("baselayerchange", ulang);
      }
    } catch (e) { /* peta belum siap */ }

    window.rkSantun = { santunkanLapisan: santunkanLapisan, bereskanTombol: bereskanTombol };
    return true;
  }

  /* Tombolnya baru dipasangi penangan lama saat modul Logistik berjalan
     (DOMContentLoaded), jadi salinannya harus dibuat SESUDAH itu -
     kalau lebih dulu, penangan lamanya menempel di salinan yang baru. */
  function mulai() {
    if (window.__rkSantunTerpasang) return;
    if (!pasang()) return;
    window.__rkSantunTerpasang = true;
  }

  let sisa = 60;
  const jam = setInterval(function () {
    mulai();
    if (window.__rkSantunTerpasang || --sisa <= 0) clearInterval(jam);
  }, 300);
  window.addEventListener("load", function () { setTimeout(mulai, 700); });
})();

/* ══════════════════════════════════════════════════════════════════════
   ATRIBUSI PETA: GARIS TIPIS DI TEPI BAWAH
   ══════════════════════════════════════════════════════════════════════
   Kredit peta itu syarat lisensi (OpenStreetMap berlisensi ODbL, ubin
   Esri juga menuntut namanya disebut), jadi dikembalikan - tapi tidak
   lagi sebagai kotak di sudut peta yang menabrak panel.

   Kontrol atribusi Leaflet DIPINDAHKAN ke #rk-atribusi, satu baris teks
   kecil di tepi paling bawah layar:
     desktop    di bawah pita bawah (#rk-bawah), rata kanan
     hp / tab   di bawah kapsul navigasi, rata kanan
     rebah      di sudut bawah peta, di kiri panel kerja
   Dipindahkan, bukan disalin: Leaflet terus memperbarui isi simpul yang
   sama saat peta dasar berganti (Esri ↔ OpenStreetMap), dan
   betulkanAtribusi() juga masih menemukannya lewat kelasnya.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const gaya = document.createElement("style");
  gaya.id = "rk-atribusi-gaya";
  gaya.textContent =
    "#rk-atribusi{position:absolute;z-index:39;right:18px;bottom:1px;max-width:calc(100% - 36px);pointer-events:none;" +
      "font-family:'Plus Jakarta Sans',system-ui,sans-serif;text-align:right;line-height:12px}" +
    "#rk-atribusi .leaflet-control-attribution{display:inline-block;margin:0 !important;padding:0 !important;border-radius:0;background:none !important;" +
      "box-shadow:none !important;font-size:9.5px;line-height:12px;color:var(--rk-tipis,#7B8B90) !important;opacity:.8;pointer-events:auto;" +
      "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;transition:opacity .15s;" +
      "text-shadow:0 0 3px var(--rk-dasar,#fff),0 0 6px var(--rk-dasar,#fff)}" +
    "#rk-atribusi .leaflet-control-attribution:hover{opacity:1}" +
    "#rk-atribusi .leaflet-control-attribution a{color:inherit !important;text-decoration:none}" +
    "#rk-atribusi .leaflet-control-attribution a:hover{text-decoration:underline}" +
    /* mode saku: token saku, jarak aman bawah, dan posisi per mode */
    "html[data-saku] #rk-atribusi{position:fixed;z-index:59;right:16px;bottom:calc(env(safe-area-inset-bottom,0px) + 1px);max-width:calc(100% - 32px)}" +
    "html[data-saku] #rk-atribusi .leaflet-control-attribution{font-size:9px;color:var(--sk-tipis) !important;text-shadow:0 0 3px var(--sk-app),0 0 6px var(--sk-app)}" +
    "html[data-saku='hp-rebah'] #rk-atribusi,html[data-saku='tab-rebah'] #rk-atribusi{bottom:1px;right:calc(var(--sk-panel-w) + 20px);" +
      "max-width:calc(100% - var(--sk-panel-w) - var(--sk-rel-w) - 110px)}";
  document.head.appendChild(gaya);

  function pindah() {
    const el = document.querySelector("#map .leaflet-control-attribution") ||
               document.querySelector(".leaflet-control-attribution:not(.rkw-radar *)");
    if (!el) return false;
    if (el.closest("#rk-atribusi")) return true;
    const induk = document.querySelector("body.rk main") || document.body;
    let wadah = document.getElementById("rk-atribusi");
    if (!wadah) {
      wadah = document.createElement("div");
      wadah.id = "rk-atribusi";
      induk.appendChild(wadah);
    }
    /* Sudut kontrol Leaflet yang ditinggal kosong dibuang - kalau
       dibiarkan, kotak tak terlihatnya masih menangkap klik di peta. */
    const sudut = el.parentElement;
    wadah.appendChild(el);
    if (sudut && sudut.classList.contains("leaflet-bottom") && sudut.children.length === 0) sudut.remove();
    return true;
  }

  if (!pindah()) {
    let sisa = 80;
    const jam = setInterval(function () {
      if (pindah() || --sisa <= 0) clearInterval(jam);
    }, 250);
  }

  window.rkAtribusi = { pindah: pindah };
})();

/* ══════════════════════════════════════════════════════════════════════
   PANEL LAPANGAN SATU LAPISAN DENGAN PANEL SARINGAN
   ══════════════════════════════════════════════════════════════════════
   Panel Mode Lapangan tinggal di dalam #rk-rel, dan rel itu ber-
   z-index:70. Nilai itu membentuk KONTEKS PENUMPUKAN: seluruh isi rel
   dibandingkan sebagai satu tumpukan terhadap saudara-saudaranya, dan
   z-index anak-anaknya tidak pernah dibandingkan dengan elemen di luar
   rel. Akibatnya panel itu selalu berada di atas panel saringan
   (z-index:45) - dan bayangannya jatuh di atasnya. Memberi panel itu
   z-index:45 tidak mengubah apa pun; angkanya cuma berlaku di dalam rel.

   Satu-satunya jalan menjadikannya SATU lapisan dengan panel saringan
   adalah memindahkannya keluar dari rel, jadi saudara #rk-filter di
   dalam <main>. Setelah itu keduanya dibandingkan di tumpukan yang sama
   dan z-index-nya barulah berarti.

   Dipindahkan, bukan dibuat ulang: tombol dan id di dalamnya masih
   dipegang kode lama (penangan buka-tutup, antrean kiriman, status).
   Membuat ulang berarti id-nya tetap ada tapi penangannya hilang -
   rusak yang tidak kelihatan sampai seseorang menekannya.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  function pindah() {
    const panel = document.getElementById("offline-panel");
    const saring = document.getElementById("rk-filter");
    if (!panel || !saring || !saring.parentElement) return false;

    /* Sudah sekamar - tidak ada yang perlu dikerjakan. */
    if (panel.parentElement === saring.parentElement) return true;

    /* Ditaruh TEPAT SEBELUM panel saringan. Dengan z-index yang sama,
       urutan DOM yang menentukan - dan urutan ini membuat panel saringan
       menang kalau suatu saat keduanya bertindih, bukan sebaliknya. */
    saring.parentElement.insertBefore(panel, saring);
    return true;
  }

  function mulai() {
    if (window.__rkLapanganSatuLapis) return true;
    if (!pindah()) return false;
    window.__rkLapanganSatuLapis = true;
    window.rkLapangan = { pindah: pindah };
    return true;
  }

  if (!mulai()) {
    /* #rk-filter baru disusun modul kerangka saat load; ditunggu. */
    let sisa = 80;
    const jam = setInterval(function () {
      if (mulai() || --sisa <= 0) clearInterval(jam);
    }, 250);
  }
})();

/* ══════════════════════════════════════════════════════════════════════
   KALAU DATA TIDAK SAMPAI, JANGAN DIAM
   ══════════════════════════════════════════════════════════════════════
   fetchData() menutup layar pembuka lalu diam ketika penarikannya gagal.
   Halaman pun menampilkan nol di mana-mana - dan nol itu terbaca persis
   seperti "memang tidak ada laporan". Untuk dasbor kebencanaan, dua
   kalimat itu tidak boleh terlihat sama.

   Modul ini membungkus window.fetch dan HANYA mengamati permintaan ke
   Apps Script. Tiga bentuk kegagalan yang dibedakan, karena penanganannya
   di dunia nyata juga berbeda:

     - permintaannya ditolak sebelum sampai  -> jaringan, CORS, pemblokir
     - server menjawab, tapi bukan 2xx       -> kuota, izin, penempatan
     - server menjawab 2xx tapi bukan JSON   -> halaman galat Apps Script,
                                                yang paling menyesatkan
                                                karena r.json() yang pecah,
                                                bukan permintaannya

   Bunyi galat aslinya ikut ditampilkan apa adanya. Tanpa itu, ketiganya
   terlihat sama dari kursi pemakainya, dan tidak ada yang bisa menebak
   mana yang sedang terjadi.

   Galatnya TETAP dilempar ulang - penangan aslinya tidak kehilangan
   apa pun, dan modul ini murni pengamat.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const ASAL = "https://script.google.com/";

  /* --- Simpanan data terakhir yang berhasil ---------------------------
     Dipakai hanya kalau penarikan gagal, dan selalu disertai keterangan
     jamnya. Disimpan paling sering sekali per dua menit: menulis 500 KB
     ke penyimpanan lokal tiap tarikan membuat halaman tersendat tanpa
     ada gunanya - datanya jarang berubah. */
  const KUNCI = "rk-data-terakhir";
  const KUNCI_JAM = "rk-data-terakhir-jam";
  const JEDA_SIMPAN = 120000;
  let simpanTerakhir = 0;

  function bacaanData(alamat, pilihan) {
    /* Hanya penarikan data dasbor. Sidik tidak - kalau ia dijawab dari
       simpanan, ia menyimpulkan "tidak ada yang berubah" selamanya dan
       dasbor berhenti menarik ulang bahkan sesudah servernya pulih.
       POST juga tidak - itu penyimpanan, dan menjawabnya dari simpanan
       berarti berbohong soal data yang tersimpan. */
    /* Jalur GET lain yang membawa "mode=" (sidik, generateAI, pengaturan)
       juga TIDAK - jawabannya bukan daftar laporan. Dulu hanya sidik yang
       dikecualikan, sehingga jawaban Susun Narasi AI bisa tersimpan sebagai
       "data terakhir" dan kelak dilayani ke dasbor sebagai pengganti data. */
    const cara = (pilihan && pilihan.method) ? String(pilihan.method).toUpperCase() : "GET";
    return cara === "GET" && alamat.indexOf("mode=") === -1;
  }

  /* Salinan lengkap (tanpa penanda _samar dari server) hanya pantas untuk
     sesi petugas yang masih berlaku. Dipakai saat menyimpan DAN saat
     melayani, lihat dariSimpanan(). */
  function salinanTamu(teks) { return String(teks || "").indexOf('"_samar":true') !== -1; }
  function adaSesi() { try { return !!(window.rkSesi && rkSesi.aktif()); } catch (e) { return false; } }

  function simpan(teks) {
    /* Tarikan petugas yang baru tiba SESUDAH logout tidak boleh menulis
       ulang data lengkap yang baru saja dibuang rkSesi.hapus(). */
    if (!salinanTamu(teks) && !adaSesi()) return;
    if (Date.now() - simpanTerakhir < JEDA_SIMPAN) return;
    try {
      localStorage.setItem(KUNCI, teks);
      localStorage.setItem(KUNCI_JAM, String(Date.now()));
      simpanTerakhir = Date.now();
    } catch (e) {
      /* Penyimpanan penuh atau ditolak - bukan alasan menggagalkan
         tarikan yang justru berhasil. */
      console.warn("[kulit] data terakhir tidak bisa disimpan: " + e.name);
    }
  }

  function ambilSimpanan() {
    try {
      const teks = localStorage.getItem(KUNCI);
      if (!teks) return null;
      const jam = Number(localStorage.getItem(KUNCI_JAM)) || 0;
      return { teks: teks, jam: jam };
    } catch (e) { return null; }
  }

  function jamTerbaca(ms) {
    try {
      return new Date(ms).toLocaleString("id-ID",
        { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
    } catch (e) { return "waktu tidak diketahui"; }
  }

  let bilah = null, sebabEl = null;

  function bangun() {
    if (bilah) return bilah;
    bilah = document.createElement("div");
    bilah.id = "rk-putus-data";
    bilah.innerHTML =
      '<span class="lambang"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="2.2" stroke-linecap="round"><path d="M12 8v5"/><path d="M12 16.5v.01"/>' +
      '<path d="M10.3 3.9 2.4 17.4A1.9 1.9 0 0 0 4 20.3h16a1.9 1.9 0 0 0 1.6-2.9L13.7 3.9a1.9 1.9 0 0 0-3.4 0z"/>' +
      '<\/svg></span>' +
      '<span class="isi"><b>Data tidak bisa ditarik dari Google Spreadsheet</b>' +
      '<span class="sebab"></span></span>' +
      '<button type="button">Coba lagi</button>';
    sebabEl = bilah.querySelector(".sebab");
    bilah.querySelector("button").addEventListener("click", function () {
      sebabEl.textContent = "Mencoba lagi\u2026";
      if (window.rkIrama && window.rkIrama.paksa) window.rkIrama.paksa();
      else if (typeof window.fetchData === "function") window.fetchData();
    });
    document.body.appendChild(bilah);
    return bilah;
  }

  /* Apps Script di sisi Google sesekali tersendat beberapa menit: permintaan
     tertahan puluhan detik lalu dijawab 404, sedangkan percobaan berikutnya
     biasanya langsung berhasil. Kalau data tersimpan masih ada, kegagalan
     PERTAMA tidak perlu diumumkan dengan bilah merah - cukup dicoba lagi
     diam-diam. Bilah baru muncul kalau gagalnya berturut-turut, atau kalau
     memang tidak ada data yang bisa ditampilkan (layar akan kosong). */
  const SABAR = 2;               // gagal TARIKAN DATA berturut-turut sebelum bilah muncul
  let gagalData = 0, jamCobaCepat = 0;
  function cobaLagiCepat() {
    if (jamCobaCepat) return;
    jamCobaCepat = setTimeout(function () {
      jamCobaCepat = 0;
      try { if (window.rkIrama && window.rkIrama.paksa) window.rkIrama.paksa(); } catch (e) {}
    }, 8000);
  }

  function lapor(sebab, jalur, opsi) {
    gagalBeruntun++;
    /* Yang menentukan bukan cuma simpanan: selama dasbor MASIH menampilkan
       laporan, layarnya tidak kosong dan tidak ada yang perlu ditakutkan dulu.
       Pemeriksa sidik pun gagal saat Apps Script tersendat, dan ia tidak punya
       simpanan sendiri. */
    let adaDiLayar = false;
    try { adaDiLayar = typeof allData !== "undefined" && Array.isArray(allData) && allData.length > 0; } catch (e) {}
    /* Pemeriksa sidik (mode=sidik) tidak pernah meributkan dirinya sendiri:
       kalau ia gagal, kode langsung menarik data penuh - tarikan ITU yang
       berhak memutuskan ada masalah atau tidak. */
    const sidik = /mode=sidik/.test(jalur || "");
    if (!sidik) gagalData++;
    if (((opsi && opsi.adaSimpanan) || adaDiLayar) && (sidik || gagalData < SABAR)) { cobaLagiCepat(); return; }
    const b = bangun();
    /* Halaman yang dibuka dari berkas punya asal "null", dan sebagian
       permintaan memang ditolak di sana. Disebut sebagai KEMUNGKINAN,
       bukan sebagai kesimpulan - penolakan bisa juga datang dari kuota
       Apps Script atau pemblokir di browser, dan menebak dengan yakin
       justru membuat orang mencari di tempat yang salah. */
    const tambahan = (location.protocol === "file:")
      ? "  \u00b7  halaman dibuka dari berkas (file://)"
      : "";
    /* Tiga jalur berbeda menembak alamat yang sama - tarikan data,
       pemeriksa sidik, dan panggilan Logistik. Menyebut angka galatnya
       saja membuat ketiganya terlihat sama, dan langkah berikutnya cuma
       tebakan. */
    sebabEl.textContent = (jalur ? jalur + "  \u00b7  " : "") + sebab + tambahan;
    /* Satu tempat untuk semua notifikasi: kartu ini menggantikan bilah
       melayang yang dulu. Kuncinya membuat gangguan berulang memperbarui
       kartu yang sama, bukan menumpuk kartu baru. */
    if (window.rkNotif && window.rkNotif.tampil) {
      window.rkNotif.tampil({
        jenis: "galat", kepala: "Gangguan server", kunci: "data-putus", tetap: true,
        judul: "Data tidak bisa ditarik", sub: sebabEl.textContent, mono: true,
        aksi: {
          teks: "Coba lagi",
          fn: function (kartu) {
            const t = kartu.querySelector(".rkn-teks s");
            if (t) t.textContent = "Mencoba lagi\u2026";
            if (window.rkIrama && window.rkIrama.paksa) window.rkIrama.paksa();
            else if (typeof window.fetchData === "function") window.fetchData();
          }
        }
      });
    } else {
      b.classList.add("tampil");
    }
    cobaLagiCepat();
  }

  function pulih() {
    gagalBeruntun = 0; gagalData = 0;
    if (jamCobaCepat) { clearTimeout(jamCobaCepat); jamCobaCepat = 0; }
    try { if (window.rkNotif && window.rkNotif.tutupKunci) window.rkNotif.tutupKunci("data-putus"); } catch (e) {}
    if (bilah) bilah.classList.remove("tampil");
  }

  /* Dihitung supaya penjaga irama bisa mundur. Yang menghitung modul ini
     karena ia satu-satunya yang melihat SEMUA permintaan ke Apps Script -
     tarikan dasbor, pemeriksa sidik, dan panggilan Logistik sekaligus. */
  let gagalBeruntun = 0;

  /* --- Antrean satu jalur ke Apps Script ------------------------------
     Hanya permintaan ke sana yang diantre. Selebihnya - cuaca, ubin peta,
     berkas setempat - lewat tanpa disentuh. */
  const TUNGGU_MAKS = 25000;
  let giliran = Promise.resolve();

  function antre(jalankan) {
    const hasil = giliran.then(jalankan, jalankan);
    /* Yang gagal tetap dihitung selesai, supaya satu kegagalan tidak
       mematikan seluruh antrean sesudahnya. Dan ada batas waktu yang
       melepaskan ANTREANNYA - bukan membatalkan permintaannya - supaya
       satu permintaan yang menggantung tidak menahan yang lain
       selamanya. */
    giliran = Promise.race([
      hasil.then(function () {}, function () {}),
      new Promise(function (lepas) { setTimeout(lepas, TUNGGU_MAKS); })
    ]);
    return hasil;
  }

  const aslinya = window.fetch;
  if (typeof aslinya !== "function") return;

  window.fetch = function (masukan, pilihan) {
    const alamat = (typeof masukan === "string")
      ? masukan
      : (masukan && typeof masukan.url === "string" ? masukan.url : "");
    /* Yang bukan Apps Script lewat begitu saja - tidak dibungkus, tidak
       diamati, tidak ditunda. */
    if (alamat.indexOf(ASAL) !== 0) return aslinya.apply(this, arguments);

    /* Tidak pernah dari simpanan. Dua alasan, dan yang kedua yang
       menggigit: (a) datanya berubah sepanjang hari, jadi jawaban
       tersimpan selalu basi; (b) jawaban GALAT yang tersimpan akan
       dilayani ulang di tiap muat ulang - dasbornya terkunci pada satu
       kegagalan lama yang sudah tidak ada lagi di servernya, dan tidak
       ada cara melihatnya dari dalam halaman. Persis itu yang terjadi
       dengan 404 kemarin.

       Hanya disisipkan kalau permintaannya berupa alamat; yang sudah
       berbentuk objek Request dibiarkan apa adanya, karena menyusunnya
       ulang berisiko menjatuhkan isi yang tidak kelihatan dari sini. */
    const diri = this;
    let argumen = arguments;
    if (typeof masukan === "string") {
      argumen = [masukan, Object.assign({}, pilihan || {}, { cache: "no-store" })];
    }
    const jalur = (function () {
      const m = (pilihan && pilihan.method) ? String(pilihan.method).toUpperCase() : "GET";
      const potong = alamat.slice(alamat.lastIndexOf("/exec"));
      return m + " " + (potong || alamat.slice(-24));
    })();

    /* Kegagalan yang punya simpanan dijawab dari simpanan - tapi TETAP
       dilaporkan, lengkap dengan jam data itu ditarik. Menampilkan data
       lama diam-diam, seolah baru, lebih buruk daripada layar kosong. */
    function dariSimpanan(sebab) {
      if (!bacaanData(alamat, pilihan)) return null;
      const simpanan = ambilSimpanan();
      if (!simpanan) return null;
      /* Salinan harus cocok dengan peran sekarang. Salinan lengkap untuk tamu
         membocorkan data pribadi ke memori browser; salinan tamu untuk petugas
         dibaca prosesDataLaporan sebagai tanda token dicabut, lalu petugasnya
         dikeluarkan paksa hanya karena server sedang tersendat. */
      if (salinanTamu(simpanan.teks) === adaSesi()) return null;
      lapor(sebab + "  \u00b7  menampilkan data tersimpan " + jamTerbaca(simpanan.jam), jalur, { adaSimpanan: true });
      return new Response(simpanan.teks, {
        status: 200, headers: { "Content-Type": "application/json" }
      });
    }

    /* Apps Script kadang tertahan ~30 detik lalu Google gagal menyerahkan
       hasilnya: halaman googleusercontent.com/echo membalas 404, padahal
       permintaan berikutnya biasanya langsung berhasil dalam 2-3 detik.
       Permintaan BACA (GET) dicoba ulang sekali sebelum dianggap gagal.
       Permintaan tulis tidak pernah diulang - bisa tersimpan dua kali. */
    const metodeKirim = (pilihan && pilihan.method) ? String(pilihan.method).toUpperCase() : "GET";
    /* POST yang hanya MEMBACA (stok, log, riwayat logistik: action get_*) aman
       diulang - tidak ada yang tersimpan dua kali. */
    let aksiKirim = "";
    try { if (pilihan && typeof pilihan.body === "string") aksiKirim = String(JSON.parse(pilihan.body).action || ""); } catch (e) {}
    const bolehUlang = metodeKirim === "GET" || (metodeKirim === "POST" && (/^get_/.test(aksiKirim) || aksiKirim === "cekSesi"));
    const jeda = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
    function kirim(sudahUlang) {
      return aslinya.apply(diri, argumen).then(function (res) {
        if (!res.ok && !sudahUlang && bolehUlang && (res.status === 404 || res.status >= 500)) {
          return jeda(1500).then(function () { return kirim(true); });
        }
        return res;
      }, function (e) {
        if (!sudahUlang && bolehUlang && !(e && e.name === "AbortError")) {
          return jeda(1500).then(function () { return kirim(true); });
        }
        throw e;
      });
    }

    /* Login tidak ikut antre. Saat orang mengetik sandi, tarikan data tamu
       (500-an KB, 3-8 detik) atau pemeriksa sidik hampir selalu sedang
       berjalan, dan login yang diantre di belakangnya menunggu sampai itu
       selesai - terasa sebagai "login lama" padahal servernya belum
       disentuh. Satu permintaan kecil yang jalan sejajar tidak membebani
       Apps Script. */
    const lewatAntre = metodeKirim === "POST" && aksiKirim === "login";
    return (lewatAntre ? function (f) { return f(); } : antre)(function () {
    return kirim(false).then(function (res) {
      if (!res.ok) {
        const sebab = "Server menjawab " + res.status + (res.statusText ? " " + res.statusText : "");
        const ganti = dariSimpanan(sebab);
        if (ganti) return ganti;
        lapor(sebab, jalur);
        return res;
      }
      /* Apps Script yang tersendat membalas halaman galat ber-HTML dengan
         status 200. Permintaannya "berhasil", lalu r.json() yang pecah -
         dan galat yang muncul di konsol menyebut JSON, bukan sebabnya.
         Jenis isinya diperiksa supaya yang dilaporkan yang sebenarnya. */
      const jenis = String(res.headers.get("content-type") || "");
      if (jenis && jenis.indexOf("json") === -1 && jenis.indexOf("text/plain") === -1) {
        const sebab = "Jawaban server bukan JSON (" + jenis.split(";")[0] + ")";
        const ganti = dariSimpanan(sebab);
        if (ganti) return ganti;
        lapor(sebab, jalur);
        return res;
      }
      /* Disalin dulu: membaca badan jawaban menghabiskannya, dan yang
         asli masih harus sampai utuh ke pemanggilnya. */
      if (bacaanData(alamat, pilihan)) {
        try { res.clone().text().then(simpan, function () {}); } catch (e) {}
      }
      pulih();
      return res;
    }, function (e) {
      const sebab = e && e.name ? e.name + ": " + e.message : String(e);
      const ganti = dariSimpanan(sebab);
      if (ganti) return ganti;
      lapor(sebab, jalur);
      throw e;   /* pengamat, bukan penadah - penangan aslinya tetap kebagian */
    });
    });
  };

  window.rkPutusData = {
    lapor: lapor, pulih: pulih,
    gagalBeruntun: function () { return gagalBeruntun; }
  };
})();

/* ══════════════════════════════════════════════════════════════════════
   KALAU BERHASIL, TIDAK USAH MEMBERI TAHU
   ══════════════════════════════════════════════════════════════════════
   Pita pesan singkat dipakai 30-an kali, dan sebagian besar hanya
   mengumumkan bahwa yang barusan ditekan memang berhasil - padahal
   hasilnya sudah terlihat sendiri di tabel, di tanggal yang muncul, di
   angka yang berubah.

   ARAHNYA SENGAJA DIBALIK. Yang DIAM didaftarkan satu per satu; apa pun
   yang tidak dikenali tetap ditampilkan. Kalau sebaliknya - "tampilkan
   yang terdaftar, diamkan sisanya" - pesan gagal yang ditulis besok akan
   hilang tanpa ada yang tahu. Kesalahan yang boleh terjadi di sini adalah
   terlalu banyak bicara, bukan terlalu sedikit.

   DAN PERINGATAN DIPERIKSA LEBIH DULU. Beberapa pesan keberhasilan
   menempel jadi satu dengan peringatan di kalimat yang sama:

     "Stok disesuaikan: Semen -5 \u00b7 \u26a0\ufe0f Stok minus: Genteng"
     "3 kolom diperbarui \u00b7 \u26a0\ufe0f Nama di Logistik belum ikut diperbarui"

   Membungkam bagian depannya berarti membungkam stok yang jadi minus -
   kabar yang justru paling perlu didengar.

   Yang dibungkam tetap dicatat ke konsol: jejaknya tidak hilang, ia cuma
   berhenti meminta perhatian.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  /* Penanda peringatan. Diperiksa PALING DULU - menang atas pola
     keberhasilan mana pun, karena keduanya bisa ada di satu kalimat. */
  const PERINGATAN = [
    /\u26a0/,                      /* tanda seru segitiga */
    /gagal/i,
    /minus/i,
    /belum sempat/i,
    /belum ikut/i,
    /belum ada di inventori/i
  ];

  /* Pola keberhasilan - hanya yang di daftar ini yang dibungkam. */
  const BERHASIL = [
    /^berhasil\s*[!:.]/i,
    /^sukses\s*[!:.]/i,
    /^\u2705/,                     /* centang hijau */
    /^login biometrik berhasil/i,
    /^pdf berhasil dibuat/i,
    /^dokumen laporan berhasil dibuat/i,
    /^berkas berhasil dibuat/i,
    /^laporan diperbarui & ditimpa/i,
    /^narasi tersusun/i,
    /^data logistik diperbarui/i,
    /^stok disesuaikan:/i,
    /^bantuan tersimpan/i,
    /^\d+\s+kolom diperbarui/i,
    /berhasil (di|ter)[a-z]+/i
  ];

  function peringatan(pesan) {
    return PERINGATAN.some(function (p) { return p.test(pesan); });
  }

  function keberhasilanMurni(pesan) {
    if (peringatan(pesan)) return false;
    return BERHASIL.some(function (p) { return p.test(pesan); });
  }

  function pasang() {
    if (typeof window.showNotification !== "function") return false;
    if (window.__rkSaringNotif) return true;
    window.__rkSaringNotif = true;

    const _tampil = window.showNotification;

    window.showNotification = function (pesan) {
      const teks = String(pesan == null ? "" : pesan);

      if (keberhasilanMurni(teks)) {
        /* Dibungkam, bukan dibuang - jejaknya tetap ada di konsol. */
        console.log("[pesan] berhasil, tidak ditampilkan: " + teks);
        return;
      }

      /* Nadanya ditandai di elemennya supaya gaya yang menentukan
         rupanya, bukan skrip ini. Dipasang SEBELUM kode lama menulis
         isinya, jadi tidak ada kedipan warna lama. */
      const pita = document.getElementById("notification");
      if (pita) pita.classList.toggle("rk-pita-gagal", peringatan(teks));

      return _tampil.apply(this, arguments);
    };

    window.rkSaringNotif = {
      berhasil: keberhasilanMurni,
      peringatan: peringatan
    };
    return true;
  }

  if (!pasang()) {
    let sisa = 60;
    const jam = setInterval(function () {
      if (pasang() || --sisa <= 0) clearInterval(jam);
    }, 250);
  }
})();


