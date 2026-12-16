
/* =========================================================================
   Radar hujan langsung. Memakai RainViewer: gratis, tanpa API key, jadi
   tidak ada watermark "API KEY REQUIRED" seperti penyedia berbayar.

   Ubin dasarnya OSM (kelas .radar-dasar supaya ikut gelap otomatis lewat
   CSS), sedangkan lapisan radarnya TIDAK ikut dibalik warnanya supaya skala
   intensitas hujannya tetap terbaca benar.
   ========================================================================= */
(function () {
  let petaRadar = null;
  let lapisanRadar = null;
  let jadwalSegar = null;

  async function muatUbinRadar() {
    if (!petaRadar) return;
    try {
      const r = await fetch("https://api.rainviewer.com/public/weather-maps.json");
      const j = await r.json();
      const bingkai = (j.radar && j.radar.past) ? j.radar.past : [];
      if (!bingkai.length) return;

      const terbaru = bingkai[bingkai.length - 1];
      const baru = L.tileLayer(
        j.host + terbaru.path + "/256/{z}/{x}/{y}/4/1_1.png",
        // RainViewer gratis hanya menyediakan ubin sampai zoom 7. Dengan
        // maxNativeZoom, Leaflet memperbesar ubin z7 saat pengguna zoom lebih
        // dalam - kalau tidak, yang muncul gambar 'Zoom Level Not Supported'.
        { opacity: 0.65, zIndex: 400, maxNativeZoom: 7, maxZoom: 19 }
      );
      baru.addTo(petaRadar);

      // Lapisan lama dibuang SETELAH yang baru terpasang, supaya tidak berkedip
      if (lapisanRadar) {
        const sebelumnya = lapisanRadar;
        setTimeout(function () { petaRadar.removeLayer(sebelumnya); }, 400);
      }
      lapisanRadar = baru;

      const el = document.getElementById("radar-waktu");
      if (el) {
        el.textContent = new Date(terbaru.time * 1000)
          .toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
      }
    } catch (e) {
      console.error("[radar] gagal memuat ubin:", e);
      const el = document.getElementById("radar-waktu");
      if (el) el.textContent = "gagal";
    }
  }

  // Dipanggil dari renderBigWeather() setiap data cuaca selesai dirender
  window.siapkanRadar = function () {
    const wadah = document.getElementById("radar-map");
    if (!wadah || typeof L === "undefined") return;

    if (!petaRadar) {
      petaRadar = L.map("radar-map", {
        center: [-8.17, 113.70],
        zoom: 7,
        zoomControl: false,
        attributionControl: false,
        scrollWheelZoom: false   // supaya gulir halaman tidak tersangkut peta
      });

      L.tileLayer(
        (typeof RK_UBIN_JALAN === "string" && RK_UBIN_JALAN)
          ? RK_UBIN_JALAN
          : "https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        className: "radar-dasar"
      }).addTo(petaRadar);

      L.control.zoom({ position: "bottomright" }).addTo(petaRadar);

      // Penanda posisi Jember
      L.circleMarker([-8.17, 113.70], {
        radius: 5, color: "#007BFF", fillColor: "#007BFF",
        fillOpacity: 0.9, weight: 2
      }).addTo(petaRadar);

      if (!jadwalSegar) jadwalSegar = setInterval(muatUbinRadar, 10 * 60 * 1000);
    }

    muatUbinRadar();
    // Wadahnya baru punya ukuran setelah tampilan cuaca terlihat
    setTimeout(function () { if (petaRadar) petaRadar.invalidateSize(); }, 300);
  };

  // Saat masuk tampilan cuaca, ukur ulang - peta yang dibuat dalam keadaan
  // tersembunyi selalu lahir dengan tinggi 0.
  const _toggleAsli = window.toggleWeatherMode;
  if (typeof _toggleAsli === "function") {
    window.toggleWeatherMode = function () {
      const hasil = _toggleAsli.apply(this, arguments);
      setTimeout(function () {
        if (petaRadar) petaRadar.invalidateSize();
      }, 400);
      return hasil;
    };
  }
})();
