/* =========================================================================
   SERVICE WORKER - DASHBOARD E-JITUPASNA BPBD JEMBER
   =========================================================================
   Tugasnya: membuat aplikasi tetap bisa DIBUKA saat tidak ada sinyal.

   Berkas ini WAJIB diletakkan sejajar dengan index.html di GitHub Pages
   (mis. /peta-bencana-jember/sw.js). Service Worker hanya berkuasa atas
   folder tempat dia berada dan isinya, jadi kalau ditaruh lebih dalam,
   halaman induknya tidak ikut tersimpan.

   Service Worker TIDAK bisa jalan dari berkas lokal (file:// atau yang
   dibuka lewat Telegram/WhatsApp). Harus lewat HTTPS.

   Naikkan VERSI setiap kali index.html diperbarui, supaya petugas di
   lapangan tidak terus memakai versi lama yang tersimpan.
   ========================================================================= */

const VERSI = "v175";
const CACHE_APP = "jitupasna-app-" + VERSI;
const CACHE_UBIN = "jitupasna-ubin";     // sengaja tanpa versi: ubin peta mahal
                                          // diunduh, jangan ikut terhapus tiap rilis

// Kerangka aplikasi. Dipakai relatif supaya ikut ke mana pun folder ini ditaruh.
/* Seluruh berkas aplikasi, bukan index.html saja. Sejak kodenya
   dipecah, index.html yang tersimpan tidak ada gunanya tanpa berkas
   .js dan .css yang dipanggilnya - aplikasi akan terbuka kosong saat
   luring. Daftar ini dibuat ulang tiap kali berkasnya dipecah. */
const ISI_APP = [
  "./",
  "./index.html",
  "./tailwind.css",
  "./skrip/01-tema-mengikuti-perangkat.js",
  "./skrip/02-sesi-login-di-server.js",
  "./skrip/03-data-pribadi-disamarkan-untuk-tamu.js",
  "./gaya/01-rk-samar-gaya.css",
  "./gaya/02-rk-saku-awal.css",
  "./skrip/04-css-kini-disusun-di-muka.js",
  "./gaya/03-dasar-peta-dan-tubuh.css",
  "./gaya/04-stimulan-styles.css",
  "./gaya/05-rk-splash-logo-polos.css",
  "./gaya/06-rk-splash-huruf.css",
  "./gaya/07-splash-lama-dimatikan-sebelum-sempat-tergambar.css",
  "./gaya/08-animasi-dasar.css",
  "./gaya/09-gaya-form-tailwind.css",
  "./skrip/05-inti-peta-dan-data.js",
  "./skrip/06-popup-khusus.js",
  "./gaya/10-stm-inventory-gaya.css",
  "./skrip/07-material-format-panjang.js",
  "./skrip/08-logistik-stimulan.js",
  "./skrip/09-radar-hujan.js",
  "./skrip/10-mode-lapangan-pengiriman-tahan-offline.js",
  "./skrip/11-bilah-bawah-ponsel.js",
  "./skrip/12-batas-kecamatan.js",
  "./skrip/13-mode-edit-semua.js",
  "./gaya/11-rk-gaya.css",
  "./skrip/14-penyusun-kerangka.js",
  "./gaya/12-rk-lembar-gaya.css",
  "./skrip/15-lembar-reports-penggambar.js",
  "./gaya/13-meteran-stok-kritis.css",
  "./gaya/14-rk-form-gaya.css",
  "./skrip/16-navigasi-form.js",
  "./gaya/15-rk-cuaca-gaya.css",
  "./gaya/16-rk-redup-gaya.css",
  "./skrip/17-transisi-lembar.js",
  "./gaya/17-rk-detail-gaya.css",
  "./gaya/18-rk-ikon-cuaca.css",
  "./gaya/19-rk-pengaturan-gaya.css",
  "./skrip/18-pengaturan.js",
  "./gaya/20-rk-anim-kecil.css",
  "./skrip/19-gerak-tenang.js",
  "./gaya/21-rk-kontrol-gaya.css",
  "./skrip/20-kontrol-ruang-kendali.js",
  "./gaya/22-rk-saku-gaya.css",
  "./skrip/21-tampilan-saku.js",
  "./gaya/23-rk-asisten-foto-gaya.css",
  "./skrip/22-asisten-foto.js",
  "./gaya/24-rk-perkiraan-gaya.css",
  "./skrip/23-perkiraan-kerusakan.js",
  "./skrip/24-kalkulator-kerusakan.js",
  "./gaya/25-rk-asisten-foto-laporan-gaya.css",
  "./gaya/26-rk-wilayah-gaya.css",
  "./skrip/25-wilayah-desa.js",
  "./gaya/27-rk-laporan-bulanan-gaya.css",
  "./skrip/26-laporan-bulanan.js",
  "./gaya/28-rk-galeri-foto-gaya.css",
  "./skrip/27-galeri-foto.js",
  "./skrip/28-laporan-baru-wajib-login.js",
  "./skrip/29-tile-status-keyboard.js",
  "./gaya/29-rk-transisi-login.css",
  "./gaya/30-rk-fab-sepi.css",
  "./gaya/31-rk-sorot-kecamatan.css",
  "./gaya/32-rk-saringan-kosong.css",
  "./skrip/30-pesan-saringan-kosong.js",
  "./skrip/31-rumus-kerusakan-kalkulator-panel-edit-dan-tung.js",
  "./gaya/33-rk-antre-lokal-gaya.css",
  "./skrip/32-antrean-lokal-panel.js",
  "./gaya/34-rk-sorot-rel-gaya.css",
  "./skrip/33-tombol-pengaturan.js",
  "./gaya/35-rk-tv-gaya.css",
  "./skrip/34-mode-tv.js",
  "./skrip/35-notifikasi-laporan-baru.js",
  "./gaya/36-rk-berkas-gaya.css",
  "./skrip/36-berkas-tengah-tiga-kolom.js",
  "./gaya/37-rk-notif-gaya.css",
  "./skrip/37-notifikasi-satu-tempat.js",
  "./gaya/38-rk-pusat-gaya.css",
  "./skrip/38-pusat-notifikasi.js",
  "./gaya/39-rk-foto-gaya.css",
  "./skrip/39-lampiran-foto.js",
  "./gaya/40-rk-hapus-gaya.css",
  "./skrip/40-hapus-laporan-dari-dasbor.js",
  "./gaya/41-rk-sehat-gaya.css",
  "./skrip/41-kesehatan-data.js",
  "./skrip/42-keadaan-satu-baris-material-terhadap-stok.js",
  "./skrip/43-dokumen-jitupasna.js",
  "./skrip/44-dokumen-jitupasna-kejadian-masif.js",
  "./skrip/45-perintah-pengiriman-barang-disusun-di-peramban.js",
  "./skrip/46-serah-terima-barang-disusun-di-peramban.js",
  "./skrip/47-serah-terima-terpal-disusun-di-peramban.js",
  "./skrip/48-laporan-monitoring-disusun-di-peramban.js",
  "./skrip/49-lampiran-dokumentasi-serah-terima-monitoring.js",
  "./skrip/50-daftar-rumah-yang-belum-dimonitor.js",
  "./skrip/51-saringan-tahun-di-lembar-reports.js",
  "./gaya/42-rk-wa-gaya.css",
  "./skrip/52-laporan-whatsapp-dari-satu-laporan-asesmen.js",
  "./gaya/43-rk-edit-foto-gaya.css",
  "./skrip/53-mode-edit-foto-putar-90-derajat-potong.js",
  "https://bidangrrjember.github.io/peta-bencana-jember/logo-bpbd.png"
];

// Pustaka pihak ketiga. Disimpan saat pertama kali diminta (bukan di awal),
// supaya pemasangan tidak gagal total hanya karena satu CDN sedang bermasalah.
const ASAL_PUSTAKA = [
  "https://unpkg.com",
  "https://cdn.jsdelivr.net",
  "https://npmcdn.com",
  "https://cdn.tailwindcss.com",
  "https://fonts.googleapis.com",
  "https://fonts.gstatic.com",
  "https://bidangrrjember.github.io"
];

const ASAL_UBIN = ["https://tile.openstreetmap.org", "https://server.arcgisonline.com"];

/* Ubin lama dari server OSM dibuang sekali. Balasan "Access blocked"
   mereka berstatus 200, jadi ia tersimpan seperti ubin biasa - dan akan
   terus tersaji dari cache meski kodenya tidak lagi memintanya. */
const ASAL_BUANG = ["openstreetmap.fr", "basemaps.cartocdn.com"];

/* Ubin blokir OSM berstatus 200 dan berukuran tetap 6933 byte - gambar
   yang SAMA untuk setiap petak. Kalau tidak ditolak di sini, ia tersimpan
   seperti ubin biasa dan terus tersaji dari cache lama setelah blokirnya
   lepas. Ukurannya dipakai sebagai tanda karena tajuk x-blocked tidak
   selalu bisa dibaca dari sisi halaman. */
const UKURAN_UBIN_BLOKIR = 6933;

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE_APP)
      .then(function (c) { return c.addAll(ISI_APP); })
      .then(function () { return self.skipWaiting(); })
      .catch(function (err) { console.error("[sw] gagal memasang:", err); })
  );
});

/* Ubin lama dari server OSM dibuang satu per satu dari CACHE_UBIN.
   Cache-nya sendiri TIDAK dihapus - ubin CARTO dan Esri yang sudah
   terkumpul tetap dipakai; yang dibuang hanya yang asalnya sudah tidak
   diminta lagi. Tanpa ini, gambar "Access blocked" dari OSM terus
   tersaji dari simpanan meski kodenya sudah pindah penyedia: balasan
   blokir itu berstatus 200, jadi ia tersimpan seperti ubin biasa. */
function buangUbinLama() {
  return caches.open(CACHE_UBIN).then(function (c) {
    return c.keys().then(function (permintaan) {
      return Promise.all(permintaan.map(function (req) {
        return cocok(req.url, ASAL_BUANG) ? c.delete(req) : null;
      }));
    });
  }).catch(function () { /* cache belum ada - tidak ada yang perlu dibuang */ });
}

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (kunci) {
      return Promise.all(kunci.map(function (k) {
        // Buang cache app versi lama, tapi JANGAN sentuh cache ubin peta
        if (k !== CACHE_APP && k !== CACHE_UBIN) return caches.delete(k);
      }));
    })
      .then(buangUbinLama)
      .then(function () { return self.clients.claim(); })
  );
});

function cocok(url, daftar) {
  return daftar.some(function (a) { return url.indexOf(a) === 0; });
}

self.addEventListener("fetch", function (e) {
  const req = e.request;

  // Hanya GET yang boleh disimpan. Pengiriman laporan (POST ke Apps Script)
  // harus lewat apa adanya - kalau dicegat, antrean offline di halaman tidak
  // akan pernah tahu apakah kiriman benar-benar sampai.
  if (req.method !== "GET") return;

  const url = req.url;

  // Data dari Apps Script tidak pernah disimpan: laporan basi lebih berbahaya
  // daripada tidak ada data sama sekali.
  if (url.indexOf("script.google.com") !== -1 ||
      url.indexOf("script.googleusercontent.com") !== -1) return;

  // Cuaca & kualitas udara: biarkan gagal saat offline, jangan sajikan yang basi
  if (url.indexOf("api.open-meteo.com") !== -1 ||
      url.indexOf("air-quality-api.open-meteo.com") !== -1) return;

  // --- Ubin peta: ambil dari simpanan dulu ---
  if (cocok(url, ASAL_UBIN)) {
    e.respondWith(
      caches.open(CACHE_UBIN).then(function (c) {
        return c.match(req).then(function (tersimpan) {
          if (tersimpan) return tersimpan;
          return fetch(req).then(function (res) {
            // Ubin di luar wilayah yang disiapkan tetap disimpan saat online,
            // jadi daerah yang pernah dibuka ikut tersedia offline.
            //
            // TAPI: ubin blokir OSM juga berstatus 200. Kalau ia tersimpan,
            // ia akan terus tersaji dari cache lama setelah blokirnya lepas -
            // watermark yang tidak pernah hilang meski masalahnya sudah
            // selesai. Jadi yang berukuran tepat sama dengan ubin blokir
            // ditolak: disajikan ke halaman, tapi tidak disimpan.
            if (res && res.status === 200) {
              const panjang = Number(res.headers.get("content-length"));
              const diblokir = res.headers.get("x-blocked") !== null ||
                               panjang === UKURAN_UBIN_BLOKIR;
              if (!diblokir) c.put(req, res.clone());
            }
            return res;
          }).catch(function () {
            return new Response("", { status: 504, statusText: "Ubin tidak tersedia offline" });
          });
        });
      })
    );
    return;
  }

  // --- Aplikasi & pustaka: sajikan simpanan, perbarui di latar ---
  if (cocok(url, ASAL_PUSTAKA) || url.indexOf(self.location.origin) === 0) {
    e.respondWith(
      caches.open(CACHE_APP).then(function (c) {
        return c.match(req).then(function (tersimpan) {
          const dariJaringan = fetch(req).then(function (res) {
            if (res && res.status === 200) c.put(req, res.clone());
            return res;
          }).catch(function () { return null; });

          // Ada simpanan -> pakai itu (cepat & tahan offline), sambil
          // memperbarui diam-diam untuk kunjungan berikutnya.
          if (tersimpan) { dariJaringan; return tersimpan; }

          return dariJaringan.then(function (res) {
            if (res) return res;
            // Permintaan halaman yang gagal total -> berikan aplikasi tersimpan
            if (req.mode === "navigate") return c.match("./index.html");
            return new Response("", { status: 504, statusText: "Tidak tersedia offline" });
          });
        });
      })
    );
  }
});

/* Klik notifikasi laporan baru: kalau dasbornya masih terbuka, tab itu
   difokuskan dan diminta membuka panel laporannya; kalau sudah ditutup,
   dasbor dibuka lagi dengan penanda laporan di alamatnya. */
self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  const ts = (e.notification.data || {}).ts || "";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (daftar) {
      for (const c of daftar) {
        if ("focus" in c) { try { c.postMessage({ jenis: "rk-buka-laporan", ts: ts }); } catch (x) {} return c.focus(); }
      }
      if (self.clients.openWindow) return self.clients.openWindow("./" + (ts ? "#laporan=" + encodeURIComponent(ts) : ""));
    })
  );
});

// Halaman bisa meminta pembaruan segera setelah index.html berganti versi
self.addEventListener("message", function (e) {
  if (e.data && e.data.tipe === "lewatiMenunggu") self.skipWaiting();
});
