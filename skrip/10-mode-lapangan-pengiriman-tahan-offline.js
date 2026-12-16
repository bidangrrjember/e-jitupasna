
/* =========================================================================
   MODE LAPANGAN - PENGIRIMAN TAHAN OFFLINE
   =========================================================================
   Tiga hal yang dikerjakan berkas ini:

   1. Laporan yang gagal terkirim disimpan di IndexedDB, bukan hilang.
      localStorage tidak dipakai karena satu laporan bisa berisi 8 foto
      (puluhan MB base64) sementara localStorage cuma muat 5-10 MB.

   2. Antrean dikirim ulang otomatis saat sinyal kembali. Laporan baru
      dihapus dari antrean SETELAH server menjawab "sukses" - bukan sekadar
      setelah permintaan terkirim.

   3. Ubin peta wilayah Jember bisa disimpan lebih dulu, supaya peta tetap
      terlihat di lapangan.

   Catatan penting soal waktu: stempel waktu laporan dipatok saat form
   DIKIRIM DARI LAPANGAN, bukan saat akhirnya tersambung. Tanpa ini,
   laporan yang menunggu sinyal semalaman akan tercatat di hari berikutnya.
   ========================================================================= */
window.OFFLINE = (function () {
  const NAMA_DB = "jitupasna-lapangan";
  const TOKO = "antrean";
  const CACHE_UBIN = "jitupasna-ubin";

  // Batas wilayah Kabupaten Jember
  const JEMBER = { latMin: -8.85, latMax: -7.95, lonMin: 113.15, lonMax: 114.10 };
  // Zoom 10-12 saja: 202 ubin, sekitar 3 MB.
  //
  // Batas ini BUKAN soal ukuran berkas, tapi kebijakan pemakaian OpenStreetMap:
  // mengunduh lebih dari 250 ubin pada zoom 13 ke atas dilarang tanpa izin.
  // Wilayah Jember di z13-14 saja butuh 2.398 ubin - jauh melewati batas, dan
  // berisiko membuat alamat IP kantor diblokir OSM untuk semua pemakai.
  //
  // Untuk peta offline sampai tingkat jalan, perlu penyedia ubin yang memang
  // mengizinkan penyimpanan (MapTiler, Stadia Maps) atau ubin yang dihosting
  // sendiri. Koordinat GPS tetap akurat tanpa itu.
  const ZOOM_MIN = 10, ZOOM_MAX = 12;

  let db = null;
  let sedangSinkron = false;

  // --- IndexedDB ---------------------------------------------------------
  function bukaDB() {
    if (db) return Promise.resolve(db);
    return new Promise(function (ok, gagal) {
      /* Satu jalan keluar saja: peristiwa yang datang belakangan diabaikan. */
      let sudah = false;
      const selesai = function (f, v) { if (sudah) return; sudah = true; f(v); };
      const p = indexedDB.open(NAMA_DB, 1);
      p.onupgradeneeded = function () {
        const d = p.result;
        if (!d.objectStoreNames.contains(TOKO)) {
          d.createObjectStore(TOKO, { keyPath: "id", autoIncrement: true });
        }
      };
      p.onsuccess = function () { db = p.result; selesai(ok, db); };
      p.onerror = function () { selesai(gagal, p.error || new Error("Penyimpanan perangkat tidak bisa dibuka.")); };
      /* Dulu onblocked tidak ditangani sama sekali. Kalau permintaannya
         terblokir - misalnya tab lain menahan basis datanya - onsuccess
         maupun onerror TIDAK PERNAH menyala, dan laporan menggantung
         selamanya tanpa pesan apa pun. */
      p.onblocked = function () {
        selesai(gagal, new Error("Penyimpanan perangkat sedang dipakai tab lain. Tutup tab aplikasi yang lain, lalu coba lagi."));
      };
      /* Jaring terakhir: sebagian peramban (mode penyamaran, setelan
         privasi tertentu) membiarkan permintaannya menggantung tanpa
         peristiwa apa pun. Lebih baik gagal berpesan daripada diam. */
      setTimeout(function () {
        selesai(gagal, new Error("Penyimpanan perangkat tidak menjawab. Periksa setelan privasi/penyimpanan peramban."));
      }, 8000);
    });
  }

  function transaksi(mode) {
    return bukaDB().then(function (d) { return d.transaction(TOKO, mode).objectStore(TOKO); });
  }

  function tambah(rec) {
    return transaksi("readwrite").then(function (t) {
      return new Promise(function (ok, gagal) {
        const r = t.add(rec);
        r.onsuccess = function () { ok(r.result); };
        r.onerror = function () { gagal(r.error); };
      });
    });
  }

  function semua() {
    return transaksi("readonly").then(function (t) {
      return new Promise(function (ok, gagal) {
        const r = t.getAll();
        r.onsuccess = function () { ok(r.result || []); };
        r.onerror = function () { gagal(r.error); };
      });
    });
  }

  function hapus(id) {
    return transaksi("readwrite").then(function (t) {
      return new Promise(function (ok) { const r = t.delete(id); r.onsuccess = function(){ok();}; r.onerror = function(){ok();}; });
    });
  }

  function perbarui(rec) {
    return transaksi("readwrite").then(function (t) {
      return new Promise(function (ok) { const r = t.put(rec); r.onsuccess = function(){ok();}; r.onerror = function(){ok();}; });
    });
  }

  // --- Pengiriman --------------------------------------------------------
  // Apps Script bisa tersendat sampai puluhan detik saat sibuk. Tanpa batas
  // waktu, petugas menatap tulisan "Mengirim..." tanpa kepastian sama sekali.
  // Lewat batas ini laporan masuk antrean dan dicoba lagi otomatis - aman,
  // karena server mengenali idKiriman dan tidak menyimpan kiriman yang sama
  // dua kali (lihat PENGAMAN KIRIMAN GANDA di GAS).
  //
  // Dulu 20 detik: terlalu pendek untuk laporan berfoto. Server masih
  // mengunggah foto ke Drive ketika halaman sudah menyerah, sehingga laporan
  // yang sebenarnya tersimpan ikut masuk antrean dan dikirim ulang terus.
  const BATAS_KIRIM_MS = 90000;

  async function kirimKeServer(payload) {
    // Sengaja TIDAK memakai mode:'no-cors'. Dengan no-cors balasan server
    // tidak terbaca sama sekali, sehingga mustahil tahu kapan sebuah laporan
    // aman dihapus dari antrean. Jalur cetak PDF di aplikasi ini sudah
    // membuktikan Apps Script menjawab dengan benar lewat fetch biasa.
    const kendali = new AbortController();
    const pewaktu = setTimeout(function () { kendali.abort(); }, BATAS_KIRIM_MS);

    try {
      const res = await fetch(DATA_URL, {
        method: "POST",
        redirect: "follow",
        signal: kendali.signal,
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      });
      const teks = await res.text();
      let hasil;
      try { hasil = JSON.parse(teks); }
      catch (e) { throw new Error("Balasan server tidak terbaca"); }
      if (hasil.status !== "sukses") {
        const tolak = new Error(hasil.message || "Server menolak laporan");
        // "masih diproses" bukan penolakan - cukup dicoba lagi nanti
        tolak.ditolak = hasil.kode !== "PROSES";
        throw tolak;
      }
      return hasil;
    } catch (e) {
      if (e.name === "AbortError") {
        throw new Error("Server tidak menjawab dalam " + (BATAS_KIRIM_MS / 1000) + " detik");
      }
      throw e;
    } finally {
      clearTimeout(pewaktu);
    }
  }

  async function kirimAtauAntre(payload) {
    // Waktu kejadian dipatok sekarang, saat petugas menekan kirim di lapangan
    if (!payload.manualTimestamp) payload.manualTimestamp = new Date().toISOString();
    // Penanda unik supaya percobaan kirim ulang tidak menghasilkan data ganda
    if (!payload.idKiriman) {
      payload.idKiriman = "K-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
    }

    if (navigator.onLine) {
      try {
        await kirimKeServer(payload);
        return { terkirim: true };
      } catch (e) {
        console.warn("[lapangan] kirim langsung gagal, masuk antrean:", e.message);
      }
    }

    try {
      await tambah({ payload: payload, dibuat: Date.now(), percobaan: 0, galat: "" });
    } catch (e) {
      // Penyimpanan penuh atau diblokir - jangan diam-diam menelan laporan
      throw new Error("Laporan gagal dikirim DAN gagal disimpan: " + e.message);
    }
    perbaruiTampilan();
    return { terkirim: false };
  }

  /* Kiriman dari panel detail (unggah foto/dokumen, edit kolom, tanggal).
     Ada sinyal: dikirim langsung. Tanpa sinyal atau jaringan putus di
     tengah jalan: disimpan di antrean yang sama dengan laporan baru dan
     terkirim otomatis. Kalau SERVER menolak (sesi habis, baris tidak ada),
     galatnya dilempar ke pemanggil - mengantrekannya tidak menolong. */
  async function kirimPenting(payload, label) {
    if (!payload.idKiriman) {
      payload.idKiriman = "K-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
    }
    if (navigator.onLine) {
      try {
        return { terkirim: true, hasil: await kirimKeServer(payload) };
      } catch (e) {
        if (e.ditolak) throw e;
        console.warn("[lapangan] kiriman panel gagal, masuk antrean:", e.message);
      }
    }
    try {
      await tambah({ payload: payload, label: label || "", dibuat: Date.now(), percobaan: 0, galat: "" });
    } catch (e) {
      throw new Error("Tanpa sinyal, dan perangkat tidak bisa menyimpannya: " + e.message);
    }
    perbaruiTampilan();
    return { terkirim: false };
  }

  /* Kiriman yang masih menunggu untuk satu laporan (dicocokkan lewat laporanId). */
  async function antreUntuk(laporanId) {
    let a = [];
    try { a = await semua(); } catch (e) { return []; }
    return a.filter(function (r) { return r.payload && r.payload.laporanId != null && String(r.payload.laporanId) === String(laporanId); });
  }

  async function sinkron(diminta) {
    if (sedangSinkron || !navigator.onLine) return;

    // IndexedDB bisa diblokir browser (mode penyamaran, setelan privasi, atau
    // halaman dibuka dari berkas lokal). Tanpa penjaga ini, penyegar tiap menit
    // akan melempar galat terus-menerus di latar belakang.
    let antre;
    try { antre = await semua(); }
    catch (e) { console.warn('[lapangan] antrean tidak bisa dibaca:', e.message); return; }

    if (!antre.length) { perbaruiTampilan(); return; }

    sedangSinkron = true;
    perbaruiTampilan();

    let sukses = 0, gagal = 0;
    for (const rec of antre) {
      try {
        await kirimKeServer(rec.payload);
        await hapus(rec.id);
        sukses++;
      } catch (e) {
        rec.percobaan = (rec.percobaan || 0) + 1;
        rec.galat = e.message;
        await perbarui(rec);
        gagal++;
        if (e.ditolak) continue;   // ditolak server - jangan menahan kiriman lain
        break;   // sinyal sedang buruk - berhenti, coba lagi nanti
      }
      perbaruiTampilan();
    }

    sedangSinkron = false;
    perbaruiTampilan();

    if (sukses && typeof showNotification === "function") {
      showNotification("✅ " + sukses + " laporan tertunda berhasil terkirim");
    } else if (diminta && gagal && typeof showNotification === "function") {
      showNotification("⚠️ Masih gagal terkirim. Akan dicoba lagi otomatis.");
    }
    if (sukses && typeof fetchData === "function") fetchData();
  }

  // --- Tampilan ----------------------------------------------------------
  async function perbaruiTampilan() {
    const ikon = document.getElementById("offline-ikon");
    const badge = document.getElementById("offline-badge");
    const tombol = document.getElementById("offline-btn");
    const jml = document.getElementById("offline-jumlah");
    const bKirim = document.getElementById("offline-kirim");
    if (!ikon || !tombol) return;

    let n = 0;
    try { n = (await semua()).length; } catch (e) {}
    try { document.dispatchEvent(new CustomEvent("rk-antrean-berubah", { detail: { jumlah: n } })); } catch (e) {}
    if (jml) jml.textContent = n;
    if (bKirim) bKirim.disabled = !n || !navigator.onLine || sedangSinkron;

    // Keadaan disampaikan lewat ikon, warna, DAN angka lencana - bukan warna
    // saja, supaya tetap terbaca oleh yang sulit membedakan warna.
    let namaIkon, warna, judul;
    if (!navigator.onLine) {
      namaIkon = "wifi_off"; warna = "text-red-500";
      judul = n ? "Tanpa sinyal \u2014 " + n + " laporan menunggu" : "Tanpa sinyal";
    } else if (sedangSinkron) {
      namaIkon = "cloud_upload"; warna = "text-amber-500";
      judul = "Mengirim " + n + " laporan...";
    } else if (n) {
      namaIkon = "cloud_off"; warna = "text-amber-500";
      judul = n + " laporan menunggu kirim";
    } else {
      namaIkon = "cloud_done"; warna = "text-text-light dark:text-text-dark";
      judul = "Mode Lapangan \u2014 semua laporan terkirim";
    }

    ikon.textContent = namaIkon;
    ikon.className = "material-symbols-outlined " + warna;
    tombol.title = judul;

    if (badge) {
      badge.textContent = n > 99 ? "99+" : String(n);
      badge.classList.toggle("hidden", !n);
      badge.classList.toggle("flex", !!n);
    }
  }

  // --- Ubin peta offline -------------------------------------------------
  function keX(lon, z) { return Math.floor((lon + 180) / 360 * Math.pow(2, z)); }
  function keY(lat, z) {
    const r = lat * Math.PI / 180;
    return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * Math.pow(2, z));
  }

  function daftarUbin() {
    const daftar = [];
    /* Batas yang dipakai: apa yang sedang tampak, bukan seluruh kabupaten.
       Kalau petanya belum siap, jatuh ke kotak Jember pada satu tingkat
       zoom saja - bukan tiga. */
    let kotak = JEMBER, zAwal = ZOOM_MIN, zAkhir = ZOOM_MAX;
    try {
      if (window.map && typeof window.map.getBounds === "function") {
        const b = window.map.getBounds();
        kotak = { latMin: b.getSouth(), latMax: b.getNorth(),
                  lonMin: b.getWest(), lonMax: b.getEast() };
        zAwal = Math.max(ZOOM_MIN, window.map.getZoom());
        zAkhir = Math.min(19, zAwal + 1);
      }
    } catch (e) { /* pakai kotak bawaan di atas */ }

    for (let z = zAwal; z <= zAkhir; z++) {
      const x1 = keX(kotak.lonMin, z), x2 = keX(kotak.lonMax, z);
      const y1 = keY(kotak.latMax, z), y2 = keY(kotak.latMin, z);
      for (let x = x1; x <= x2; x++) {
        for (let y = y1; y <= y2; y++) {
          /* Urutan OSM itu {z}/{x}/{y} - kolom dulu, baru baris. Esri
             kebalikannya, jadi kalau kelak pindah lagi, urutan di sini
             harus ikut ditukar; tertukar berarti mengunduh petak yang
             salah tanpa satu pun galat. */
          daftar.push("https://tile.openstreetmap.org/" + z + "/" + x + "/" + y + ".png");
        }
      }
    }
    return daftar;
  }

  async function siapkanUbin() {
    /* DICABUT. Mengunduh wilayah di muka dilarang kebijakan ubin OSM,
       dan itu yang membuat alamat kantor diblokir. Jalan keluarnya bukan
       memperlambat atau mempersempit - melainkan tidak melakukannya.

       Yang menggantikan: ubin terkumpul sendiri saat peta dibuka dan
       digeser (sw.js menyimpan tiap ubin yang benar-benar dilihat).
       Buka daerah yang perlu sekali saja saat ada sinyal, dan daerah itu
       tersedia offline sesudahnya.

       Sisa kode di bawah dibiarkan utuh, tidak dihapus, supaya riwayatnya
       tetap terbaca - tapi tidak pernah lagi dijalankan. */
    {
      const st = document.getElementById("offline-ubin-status");
      if (st) st.textContent = "terkumpul sendiri";
      return;
    }
    /* eslint-disable no-unreachable */
    const status = document.getElementById("offline-ubin-status");
    const bar = document.getElementById("offline-ubin-bar");
    const isi = document.getElementById("offline-ubin-isi");
    const tombol = document.getElementById("offline-ubin");
    if (!navigator.onLine) {
      if (status) status.textContent = "perlu sinyal";
      return;
    }

    const daftar = daftarUbin();
    const lanjut = (typeof customConfirm === "function")
      ? await customConfirm("Akan mengunduh " + daftar.length.toLocaleString("id-ID") +
          " ubin peta (sekitar " + Math.max(1, Math.round(daftar.length * 15 / 1024)) +
          " MB) dari OpenStreetMap. Lakukan saat sinyal kuat. Lanjutkan?", "Siapkan Peta Offline")
      : confirm("Unduh " + daftar.length + " ubin peta?");
    if (!lanjut) return;

    if (tombol) { tombol.disabled = true; tombol.textContent = "Mengunduh..."; }
    if (bar) bar.classList.remove("hidden");

    const cache = await caches.open(CACHE_UBIN);
    let selesai = 0, gagal = 0;

    // Diunduh empat-empat dengan jeda. OpenStreetMap melarang pengunduhan
    // massal tanpa rem - tanpa ini, alamat IP kantor bisa diblokir.
    const ANTRIAN = daftar.slice();
    async function pekerja() {
      while (ANTRIAN.length) {
        const url = ANTRIAN.shift();
        try {
          const sudah = await cache.match(url);
          if (!sudah) {
            const res = await fetch(url, { mode: "cors" });
            if (res && res.status === 200) await cache.put(url, res.clone());
            else gagal++;
            await new Promise(function (r) { setTimeout(r, 250); });
          }
        } catch (e) { gagal++; }
        selesai++;
        if (isi) isi.style.width = Math.round(selesai / daftar.length * 100) + "%";
        if (status) status.textContent = selesai + " / " + daftar.length;
      }
    }
    /* SATU pekerja, bukan empat. Empat pekerja berjeda 60 ms itu sekitar
       66 permintaan per detik; satu pekerja berjeda 250 ms jadi empat per
       detik - masih wajar untuk permintaan yang dimulai orangnya sendiri. */
    await pekerja();

    if (tombol) { tombol.disabled = false; tombol.textContent = "Perbarui peta offline"; }
    if (status) status.textContent = gagal ? (daftar.length - gagal) + " ubin siap (" + gagal + " gagal)" : "siap dipakai";
    try { localStorage.setItem("ubinSiap", String(daftar.length - gagal)); } catch (e) {}
  }

  async function statusUbinAwal() {
    const status = document.getElementById("offline-ubin-status");
    const tombol = document.getElementById("offline-ubin");
    if (!status) return;
    try {
      const cache = await caches.open(CACHE_UBIN);
      const isi = await cache.keys();
      if (isi.length) {
        status.textContent = isi.length.toLocaleString("id-ID") + " ubin siap";
        if (tombol) tombol.textContent = "Perbarui peta offline";
      }
    } catch (e) {}
  }

  // --- Pemasangan --------------------------------------------------------
  function pasang() {
    const tombol = document.getElementById("offline-btn");
    const panel = document.getElementById("offline-panel");
    if (tombol && panel) {
      tombol.addEventListener("click", function (e) {
        e.stopPropagation();
        panel.classList.toggle("hidden");
        // Di layar sempit panel dipatok ke lebar layar, jadi posisi atasnya
        // dihitung dari tombol - ikut berapa pun tinggi header.
        panel.style.top = (!panel.classList.contains("hidden") && window.innerWidth < 640)
          ? Math.round(tombol.getBoundingClientRect().bottom + 8) + "px"
          : "";
      });
      document.addEventListener("click", function (e) {
        if (!panel.classList.contains("hidden") && !panel.contains(e.target) && !tombol.contains(e.target)) {
          panel.classList.add("hidden");
          panel.style.top = "";
        }
      });
      window.addEventListener("resize", function () {
        if (panel.classList.contains("hidden")) return;
        panel.style.top = (window.innerWidth < 640)
          ? Math.round(tombol.getBoundingClientRect().bottom + 8) + "px"
          : "";
      });
    }
    const bKirim = document.getElementById("offline-kirim");
    if (bKirim) bKirim.addEventListener("click", function () { sinkron(true); });
    const bUbin = document.getElementById("offline-ubin");
    if (bUbin) bUbin.addEventListener("click", siapkanUbin);

    window.addEventListener("online", function () { perbaruiTampilan(); sinkron(); });
    window.addEventListener("offline", perbaruiTampilan);
    pasangPitaAntrean();

    perbaruiTampilan();
    statusUbinAwal();
    sinkron();
    // Jaring pengaman: sinyal bisa pulih tanpa memicu event 'online'
    setInterval(function () { sinkron(); }, 60000);
  }

  /* ── Pita antrean ──────────────────────────────────────────────────
     Ikon antrean di rel kiri ikut tersembunyi di mode saku, jadi di HP
     dan tablet TIDAK ADA satu pun tanda bahwa ada laporan menunggu -
     padahal justru di lapangan sinyal paling sering hilang. Pita ini
     menetap selama antreannya belum kosong, dan membawa tombolnya
     sendiri supaya tidak bergantung pada panel yang juga tersembunyi. */
  let pita = null, pitaJumlah = 0;

  function bikinPita() {
    if (pita) return pita;
    pita = document.createElement("div");
    pita.id = "rk-antre-pita";
    pita.hidden = true;
    pita.setAttribute("role", "status");
    pita.innerHTML =
      '<span class="material-symbols-outlined rk-antre-ik">cloud_off</span>' +
      '<span class="rk-antre-tk"><b id="rk-antre-judul">0 laporan menunggu kirim</b>' +
      '<s id="rk-antre-sub">Tersimpan di perangkat ini</s></span>' +
      '<button type="button" id="rk-antre-kirim">Kirim</button>';
    document.body.appendChild(pita);
    pita.querySelector("#rk-antre-kirim").addEventListener("click", function () {
      if (!navigator.onLine) return;
      sinkron(true);
      gambarPita(pitaJumlah);
    });
    return pita;
  }

  function gambarPita(n) {
    pitaJumlah = n || 0;
    const p = bikinPita();
    if (!pitaJumlah) { p.hidden = true; return; }
    p.hidden = false;
    const ik = p.querySelector(".rk-antre-ik");
    const jd = p.querySelector("#rk-antre-judul");
    const sb = p.querySelector("#rk-antre-sub");
    const bt = p.querySelector("#rk-antre-kirim");
    jd.textContent = pitaJumlah + " laporan menunggu kirim";
    if (sedangSinkron) {
      ik.textContent = "cloud_upload"; p.className = "kirim";
      sb.textContent = "Sedang dikirim\u2026"; bt.textContent = "Mengirim"; bt.disabled = true;
    } else if (!navigator.onLine) {
      ik.textContent = "wifi_off"; p.className = "sepi";
      sb.textContent = "Tanpa sinyal \u2014 terkirim otomatis saat sinyal kembali";
      bt.textContent = "Menunggu sinyal"; bt.disabled = true;
    } else {
      ik.textContent = "cloud_off"; p.className = "";
      sb.textContent = "Tersimpan di perangkat ini"; bt.textContent = "Kirim sekarang"; bt.disabled = false;
    }
  }

  function pasangPitaAntrean() {
    document.addEventListener("rk-antrean-berubah", function (e) {
      gambarPita(e && e.detail ? e.detail.jumlah : 0);
    });
    window.addEventListener("online", function () { gambarPita(pitaJumlah); });
    window.addEventListener("offline", function () { gambarPita(pitaJumlah); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", pasang);
  else pasang();

  return {
    kirimAtauAntre: kirimAtauAntre,
    kirimPenting: kirimPenting,
    antreUntuk: antreUntuk,
    sinkron: sinkron,
    jumlahAntre: function () { return semua().then(function (a) { return a.length; }); },
    /* Membuang seluruh antrean. Laporan di dalamnya BELUM sampai server -
       pemanggilnya (lembar Pengaturan) wajib meminta konfirmasi dulu. */
    kosongkan: function () {
      return transaksi("readwrite").then(function (t) {
        return new Promise(function (ok, gagal) {
          const r = t.clear();
          r.onsuccess = function () { ok(); };
          r.onerror = function () { gagal(r.error); };
        });
      }).then(function () { perbaruiTampilan(); });
    },
    siapkanUbin: siapkanUbin,
    batasJember: JEMBER
  };
})();

/* --- Pendaftaran Service Worker ---
   Hanya jalan lewat HTTPS. Kalau berkas dibuka langsung dari penyimpanan
   (file:// atau lewat Telegram/WhatsApp), bagian ini dilewati diam-diam dan
   aplikasi tetap berfungsi normal - hanya saja tidak bisa dibuka saat offline. */
if ("serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("sw.js").catch(function (e) {
      console.warn("[sw] gagal mendaftar:", e.message);
    });
  });
}
