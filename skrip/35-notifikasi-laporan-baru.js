
/* ══════════════════════════════════════════════════════════════════════
   NOTIFIKASI LAPORAN BARU
   ══════════════════════════════════════════════════════════════════════
   Pemberitahuan perangkat saat laporan baru masuk - berguna untuk petugas
   piket yang dasbornya terbuka di tab lain. Yang perlu diingat:

   · Ini BUKAN push server. Kalau dasbor ditutup sama sekali, tidak ada
     pemberitahuan. Selama masih terbuka (boleh di latar, boleh terpasang
     sebagai aplikasi), pemberitahuan tetap jalan.
   · Nama korban TIDAK disebut: pemberitahuan bisa terbaca di layar kunci.
   · Saat pertama kali data dimuat, laporan yang sudah ada TIDAK diberitahukan.
     Patokannya disimpan di perangkat, jadi muat ulang tidak membanjiri layar.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const KUNCI = "rk-notif-dilihat";
  const JEDA = 3000;           /* seberapa sering isi dasbor diperiksa */
  const MAKS_SATUAN = 3;       /* lebih dari ini diringkas jadi satu pemberitahuan */
  let dikenal = null, siapDari = 0;

  const data = function () { try { return Array.isArray(allData) ? allData : []; } catch (e) { return []; } };
  const kunciLaporan = function (it) { return String(it.timestamp || (it.dateObj && it.dateObj.getTime()) || ""); };
  const bersih = function (v) { v = String(v == null ? "" : v).trim(); return v && v !== "-" ? v : ""; };
  function nyala() {
    try { return !!(window.rkPengaturan && window.rkPengaturan.semua().notifPerangkat); } catch (e) { return false; }
  }
  function bacaDilihat() { try { return JSON.parse(localStorage.getItem(KUNCI) || "[]") || []; } catch (e) { return []; } }
  function simpanDilihat(daftar) { try { localStorage.setItem(KUNCI, JSON.stringify(daftar.slice(-400))); } catch (e) {} }

  async function tampilkan(judul, isi, tag, ts) {
    const pilihan = { body: isi, tag: tag, icon: LOGO_NOTIF, badge: LOGO_NOTIF, data: { ts: ts || "" }, lang: "id" };
    /* Lewat service worker kalau ada - di Android hanya jalur ini yang bisa
       menampilkan notifikasi. TAPI ready bisa menggantung selamanya (belum
       terdaftar, dibuka dari berkas, atau pendaftarannya gagal), jadi diberi
       batas waktu; sesudah itu dipakai cara biasa. */
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.ready) {
        const reg = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise(function (ok) { setTimeout(function () { ok(null); }, 1500); })
        ]);
        if (reg && reg.showNotification) { await reg.showNotification(judul, pilihan); return true; }
      }
    } catch (e) { /* jatuh ke cara biasa di bawah */ }
    try { new Notification(judul, pilihan); return true; } catch (e) { return false; }
  }
  const LOGO_NOTIF = (function () {
    const im = document.querySelector("#rk-merek img");
    return im && im.src ? im.src : "";
  })();

  function ringkas(it) {
    /* "Ds." vs "Kel." ditentukan kecamatannya - Kaliwates, Patrang, dan
       Sumbersari berisi kelurahan. Aturannya dipinjam dari rkWilayah. */
    const jenisW = (window.rkWilayah && rkWilayah.jenisPendek) ? rkWilayah.jenisPendek(it.kec) : "Ds.";
    const bagian = [bersih(it.bencana), bersih(it.desakelurahan) ? jenisW + " " + bersih(it.desakelurahan) : ""];
    const jiwa = parseFloat(it.jumlahKeluarga) || 0;
    if (jiwa) bagian.push(jiwa + " jiwa");
    const d = it.dateObj instanceof Date && !isNaN(it.dateObj) ? it.dateObj : null;
    if (d) bagian.push(String(d.getHours()).padStart(2, "0") + "." + String(d.getMinutes()).padStart(2, "0"));
    return bagian.filter(Boolean).join(" · ");
  }

  async function periksa() {
    const isi = data();
    if (!isi.length) return;
    const sekarang = isi.map(kunciLaporan).filter(Boolean);
    if (dikenal === null) {
      /* Patokan awal: yang sudah ada sekarang + yang pernah dilihat di perangkat ini */
      dikenal = {};
      sekarang.concat(bacaDilihat()).forEach(function (k) { dikenal[k] = true; });
      simpanDilihat(Object.keys(dikenal));
      siapDari = Date.now() + 4000;   /* jeda sebentar supaya data susulan tidak dianggap baru */
      return;
    }
    const baru = isi.filter(function (it) { const k = kunciLaporan(it); return k && !dikenal[k]; });
    if (!baru.length) return;
    baru.forEach(function (it) { dikenal[kunciLaporan(it)] = true; });
    simpanDilihat(Object.keys(dikenal));
    if (Date.now() < siapDari) return;
    if (!nyala() || !("Notification" in window) || Notification.permission !== "granted") return;

    if (baru.length > MAKS_SATUAN) {
      const kec = {};
      baru.forEach(function (it) { const k = bersih(it.kec); if (k) kec[k] = 1; });
      await tampilkan(baru.length + " laporan baru masuk",
        Object.keys(kec).slice(0, 4).join(", ") || "Buka dasbor untuk melihat rinciannya", "rk-laporan-banyak", "");
      return;
    }
    for (const it of baru) {
      const kec = bersih(it.kec);
      await tampilkan("Laporan baru" + (kec ? " — Kec. " + kec : ""), ringkas(it), "rk-laporan-" + kunciLaporan(it), kunciLaporan(it));
    }
  }

  /* Klik notifikasi: panel laporan yang dimaksud langsung dibuka. */
  function bukaLaporan(ts) {
    if (!ts) return;
    const it = data().find(function (x) { return String(x.timestamp) === String(ts); });
    if (it && typeof window.openSidebarWithData === "function") {
      try { window.openSidebarWithData(it); } catch (e) { console.error("[notif] buka laporan:", e); }
    }
  }
  if (navigator.serviceWorker) {
    navigator.serviceWorker.addEventListener("message", function (e) {
      if (e.data && e.data.jenis === "rk-buka-laporan") { try { window.focus(); } catch (x) {} bukaLaporan(e.data.ts); }
    });
  }
  try {
    const m = location.hash.match(/laporan=([^&]+)/);
    if (m) setTimeout(function () { bukaLaporan(decodeURIComponent(m[1])); }, 3000);
  } catch (e) {}

  setInterval(function () { periksa().catch(function (e) { console.error("[notif] periksa:", e); }); }, JEDA);

  window.rkNotifBaru = {
    periksa: periksa,
    /* Untuk memeriksa saat ada keluhan "notifikasi tidak muncul". */
    keadaan: function () {
      return { nyala: nyala(), izin: ("Notification" in window) ? Notification.permission : "tidak ada",
        dikenal: dikenal ? Object.keys(dikenal).length : 0, siapDalam: Math.max(0, siapDari - Date.now()) };
    },
    /* Dipakai tombol "Coba notifikasi" di Pengaturan. */
    coba: async function () {
      if (!("Notification" in window)) return { ok: false, pesan: "Browser ini tidak mendukung notifikasi perangkat." };
      if (Notification.permission === "denied") return { ok: false, pesan: "Izin notifikasi diblokir untuk situs ini. Ubah di setelan situs pada browser." };
      if (Notification.permission !== "granted") {
        const izin = await Notification.requestPermission();
        if (izin !== "granted") return { ok: false, pesan: "Izin notifikasi belum diberikan." };
      }
      const ok = await tampilkan("Contoh notifikasi laporan baru", "Cuaca Ekstrem · Ds. Contoh · 3 jiwa", "rk-laporan-coba", "");
      return ok
        ? { ok: true, pesan: "Notifikasi terkirim. Kalau tidak terlihat, periksa mode Jangan Ganggu di perangkat." }
        : { ok: false, pesan: "Notifikasi gagal ditampilkan browser ini." };
    }
  };
})();
