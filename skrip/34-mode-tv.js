
/* ══════════════════════════════════════════════════════════════════════
   MODE TV
   Dibuka dari Pengaturan (Tampilan → Mode TV) atau langsung lewat alamat
   ...?tv  - untuk dipasang di browser TV. Tanpa login pun jalan (masuk
   sebagai tamu). Keluar: tombol Tutup (muncul saat tetikus bergerak) atau Esc.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  const WARNA_JENIS = ["#F2711C", "#38BDF8", "#EF4444", "#A78BFA", "#94A3B8", "#22C55E", "#F5B82E"];
  /* Warna diikat ke NAMA jenis, bukan ke urutan terbanyak. Dulu warnanya
     ikut peringkat, jadi Banjir bisa berganti warna begitu jumlahnya
     disalip jenis lain - dan awan di peta tidak akan cocok dengan pita di
     kotak bawah. Semua warnanya tetap diambil dari WARNA_JENIS di atas. */
  /* ikon Material Symbols, hurufnya sudah dimuat halaman ini */
  const IKON_BENCANA = {
    "Cuaca Ekstrem": "storm",
    "Kebakaran": "local_fire_department",
    "Banjir": "flood",
    "Tanah Longsor": "landslide",
    "Gempa Bumi": "earthquake",
    "Kegagalan Teknologi": "engineering"
  };
  const ikonBencana = function (n) { return IKON_BENCANA[String(n == null ? "" : n).trim()] || "crisis_alert"; };
  const WARNA_BENCANA = {
    "Cuaca Ekstrem": "#F2711C",
    "Kebakaran": "#EF4444",
    "Banjir": "#38BDF8",
    "Tanah Longsor": "#F5B82E",
    "Gempa Bumi": "#A78BFA"
  };
  /* jenis di luar daftar tetap dapat warna, diambil bergiliran dari WARNA_JENIS */
  const warnaBencana = (function () {
    const cadangan = {}; let urut = 0;
    return function (nama) {
      const n = String(nama == null ? "" : nama).trim();
      if (WARNA_BENCANA[n]) return WARNA_BENCANA[n];
      if (!cadangan[n]) { cadangan[n] = WARNA_JENIS[urut % WARNA_JENIS.length]; urut++; }
      return cadangan[n];
    };
  })();
  /* Sengaja bukan jingga: tile 3 di sebelahnya sudah memakai jingga untuk
     jenis bencana, dan dua pita jingga bersebelahan dengan arti berbeda
     membingungkan dari jauh. */
  const WARNA_RUSAK = { "Rusak Ringan": "#6B8F3A", "Rusak Sedang": "#E0A32E", "Rusak Berat": "#D8443A", _: "#4B5C61" };
  const JEDA_FOTO = 6000;
  /* Di TV tidak ada yang menyentuh tetikus, jadi dasbor menganggap sesinya
     "sepi" dan memperlambat tarikan data sampai 4-5 menit sekali. Untuk layar
     yang harus terasa langsung, Mode TV menarik sendiri tiap setengah menit
     (lewat jalur murah mode=sidik - kalau tidak ada yang berubah, jawabannya
     cuma beberapa puluh byte) dan menggambar ulang begitu datanya berubah. */
  const JEDA_TARIK = 30000, JEDA_CEK = 2000;
  const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
  let akar = null, peta = null, lapisPanas = null, lapisTitik = null, lapisRedup = null, lapisBaru = null, batas = null, zoom = null, zoomTitik = null;
  let buka = false, kunciBaru = "", fotoKe = 0;
  let jamDetik = 0, jamSegar = 0, jamFoto = 0, jamGerak = 0, jamTarik = 0, jamCek = 0, kunciLayar = null;
  /* giliran jenis bencana: slot 0 selalu "Semua jenis" */
  const JEDA_GILIRAN = 10000;
  let giliranKe = 0, jamGiliran = 0, mulaiSlot = 0, slotGiliran = [], titikTahun = [], tahunIni = [], semuaLaporan = [];
  /* morph awan: keadaan yang sedang tampil, dipakai sebagai titik awal
     perpindahan berikutnya */
  const MORPH_MS = 850;
  /* dua lapisan awan dipakai bergantian: satu memudar keluar, satu masuk */
  let lapisPanasB = null, jamMorph = 0;
  /* penanda laporan dipertahankan, bukan dibuat ulang, supaya letaknya
     bisa digeser halus dari laporan satu ke laporan berikutnya */
  const GESER_MS = 950;
  let penandaLuar = null, penandaDalam = null, rafGeser = 0;
  const PUDAR_TEKS_MS = 240;
  /* teksTertunda: tulisan yang akan dipasang begitu pudarnya mencapai dasar */
  let jamTeks = 0, teksTertunda = null;
  let jamFotoPudar = 0, fotoTertunda = null;
  let sidikData = "";

  const $ = function (s) { return akar.querySelector(s); };
  const esc = function (t) { return String(t == null ? "" : t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  const data = function () { try { return Array.isArray(allData) ? allData : []; } catch (e) { return []; } };
  const tgl = function (it) { return it && it.dateObj instanceof Date && !isNaN(it.dateObj) ? it.dateObj : null; };
  const isi = function (k, v) { const el = $('[data-tv="' + k + '"]'); if (el) el.textContent = v; };
  const bersih = function (v) { v = String(v == null ? "" : v).trim(); return v && v !== "-" ? v : ""; };
  function rupiahSingkat(n) {
    n = +n || 0;
    if (n >= 1e9) return "Rp " + (n / 1e9).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " M";
    if (n >= 1e6) return "Rp " + (n / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " jt";
    return "Rp " + n.toLocaleString("id-ID");
  }
  function rupiahKolom(n) {
    n = +n || 0;
    if (n >= 1e9) return (n / 1e9).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " M";
    if (n >= 1e6) return Math.round(n / 1e6).toLocaleString("id-ID") + " jt";
    return n.toLocaleString("id-ID");
  }
  const jamMenit = function (d) { return String(d.getHours()).padStart(2, "0") + "." + String(d.getMinutes()).padStart(2, "0"); };
  function batasKecamatan() { try { return typeof BATAS_KECAMATAN !== "undefined" ? BATAS_KECAMATAN : null; } catch (e) { return null; } }
  function fotoDari(it) {
    return (Array.isArray(it.photos) ? it.photos : []).map(function (u) {
      const m = String(u || "").match(/[-\w]{25,}/);
      return m ? "https://lh3.googleusercontent.com/d/" + m[0] + "=w1000" : "";
    }).filter(Boolean).slice(0, 6);
  }

  /* Bulan: bulan berjalan; kalau belum ada laporan, bulan terakhir yang ada.
     Tahun (untuk titik panas & jenis bencana) ikut bulan itu. */
  function periode(semua) {
    const kini = new Date();
    let th = kini.getFullYear(), bl = kini.getMonth();
    const di = function (it, t, b) { const d = tgl(it); return d && d.getFullYear() === t && d.getMonth() === b; };
    if (!semua.some(function (it) { return di(it, th, bl); })) {
      const akhir = semua.map(tgl).filter(Boolean).filter(function (d) { return d <= kini; }).sort(function (a, b) { return b - a; })[0];
      if (akhir) { th = akhir.getFullYear(); bl = akhir.getMonth(); }
    }
    const lalu = new Date(th, bl - 1, 1);
    return {
      th: th, bl: bl,
      isi: semua.filter(function (it) { return di(it, th, bl); }),
      lalu: semua.filter(function (it) { return di(it, lalu.getFullYear(), lalu.getMonth()); }), namaLalu: BULAN[lalu.getMonth()],
      tahun: semua.filter(function (it) { const d = tgl(it); return d && d.getFullYear() === th; })
    };
  }

  function bangun() {
    akar = document.createElement("div");
    akar.id = "rk-tv";
    akar.setAttribute("role", "dialog");
    akar.setAttribute("aria-label", "Mode TV");
    const logo = document.querySelector("#rk-merek img");
    akar.innerHTML =
      '<button type="button" class="tv-tutup" data-tv="tutup"><span class="material-symbols-outlined">close</span>Tutup Mode TV</button>' +
      '<div class="tv-panggung">' +
        '<div id="rk-tv-peta"></div><div class="tv-pudar"></div><svg class="tv-garis" data-tv="garis"></svg>' +
        '<div class="tv-kep"><div class="tv-logo">' + (logo ? '<img src="' + esc(logo.src) + '" alt="">' : "") + "</div>" +
          "<div><small>PUSDALOPS · BPBD KABUPATEN JEMBER</small><b>Titik Panas Kejadian Bencana</b></div></div>" +
        '<div class="tv-jam"><b data-tv="jam"></b><span data-tv="tanggal"></span></div>' +
        '<div class="tv-baru" hidden><div class="tv-dua"><div class="tv-foto" data-tv="foto"></div><div id="rk-tv-zoom"></div></div>' +
          '<div class="tv-ket"><small data-tv="baru-waktu"></small><b data-tv="baru-judul"></b><p data-tv="baru-ket"></p></div></div>' +
        '<div class="tv-legenda" data-tv="giliran"></div>' +
        '<div class="tv-bawah">' +
          '<div class="tv-k"><small data-tv="k1-label"></small>' +
            '<div><b data-tv="k1"></b><p data-tv="k1-ket"></p></div>' +
            '<div><div class="tv-kapsi" data-tv="k1-kapsi"></div>' +
              '<div class="tv-komposisi" data-tv="k1-bar" style="margin-top:6px"></div></div>' +
            '<div class="tv-tabel" data-tv="k1-tabel"></div></div>' +
          '<div class="tv-k"><small>Jiwa terdampak</small>' +
            '<div><b data-tv="k2"></b><p data-tv="k2-ket"></p></div>' +
            '<div class="tv-banding" data-tv="k2-banding"></div></div>' +
          '<div class="tv-k tv-jenis"><small data-tv="k3-label"></small><div><span class="tv-j-nama" data-tv="k3"></span><span class="tv-j-jml" data-tv="k3-ket"></span></div>' +
            '<div class="tv-komposisi" data-tv="komposisi"></div><div class="tv-j-lain" data-tv="jenis-lain"></div></div>' +
          '<div class="tv-k"><small>Taksiran kerusakan</small>' +
            '<div><b class="sedang" data-tv="k4"></b><p data-tv="k4-ket"></p></div>' +
            '<div><div class="tv-kapsi" data-tv="k4-kapsi"></div>' +
              '<div class="tv-komposisi" data-tv="k4-bar" style="margin-top:6px"></div></div>' +
            '<div class="tv-tabel" data-tv="k4-tabel"></div></div>' +
          '<div class="tv-grafik"><h3>Kejadian per bulan <span>12 bulan terakhir</span></h3><div class="tv-batang" data-tv="batang"></div></div>' +
        "</div>" +
      "</div>";
    document.body.appendChild(akar);
    akar.addEventListener("click", function (e) { if (e.target.closest('[data-tv="tutup"]')) tutup(); });
    akar.addEventListener("mousemove", tandaGerak);
  }

  function tarikData() {
    try {
      if (window.rkIrama && window.rkIrama.paksa) window.rkIrama.paksa();
      else if (typeof window.fetchData === "function") window.fetchData();
    } catch (e) { console.error("[tv] tarik data:", e); }
  }
  /* Sidik ringkas isi layar: jumlah laporan + laporan terbaru + berkasnya.
     Begitu berubah, Mode TV langsung menggambar ulang - tidak menunggu
     giliran 20 detik berikutnya. */
  function sidikIsi() {
    const d = data();
    let akhir = null;
    d.forEach(function (it) { const t = tgl(it); if (t && (!akhir || t > akhir.t)) akhir = { t: t, it: it }; });
    return d.length + "|" + (akhir ? String(akhir.it.timestamp || akhir.t.getTime()) + "|" + (akhir.it.photos || []).length : "-");
  }
  function cekData() {
    const s = sidikIsi();
    if (s === sidikData) return;
    sidikData = s;
    gambar();
  }

  function skala() {
    if (!akar) return;
    const s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    $(".tv-panggung").style.transform = "translate(-50%,-50%) scale(" + s + ")";
  }
  function tandaGerak() {
    akar.classList.add("gerak");
    clearTimeout(jamGerak);
    jamGerak = setTimeout(function () { akar.classList.remove("gerak"); }, 3000);
  }

  const DIAM = { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false,
    boxZoom: false, keyboard: false, touchZoom: false, zoomSnap: 0.1 };
  function siapkanPeta() {
    if (peta || typeof L === "undefined") return;
    peta = L.map("rk-tv-peta", DIAM);
    L.tileLayer(ESRI, { maxZoom: 18 }).addTo(peta);
    const bk = batasKecamatan();
    if (bk) batas = L.geoJSON(bk, { interactive: false, style: { color: "rgba(255,255,255,.28)", weight: 1, fill: false } }).addTo(peta);
    pasBatas();
    lapisTitik = L.layerGroup().addTo(peta);
    /* kejadian jenis LAIN saat satu jenis sedang disorot - tetap tampak
       samar supaya penonton tidak mengira kejadian lain hilang */
    lapisRedup = L.layerGroup().addTo(peta);
    lapisBaru = L.layerGroup().addTo(peta);
  }
  function pasBatas() {
    if (!peta) return;
    const b = batas ? batas.getBounds() : L.latLngBounds([[-8.55, 113.25], [-7.93, 114.05]]);
    peta.fitBounds(b, { paddingTopLeft: [40, 40], paddingBottomRight: [520, 40] });
  }

  function gambar() {
    if (!buka) return;
    const semua = data();
    const p = periode(semua);
    const namaBulan = BULAN[p.bl] + " " + p.th;

    // ── angka ──
    isi("k1-label", "Kejadian " + BULAN[p.bl].slice(0, 3) + " " + p.th);
    isi("k1", p.isi.length);
    const beda = p.isi.length - p.lalu.length;
    $('[data-tv="k1-ket"]').innerHTML = (beda > 0 ? '<span class="naik">▲ ' + beda + "</span> dari " : beda < 0 ? '<span class="turun">▼ ' + (-beda) + "</span> dari " : "sama dengan ") + esc(p.namaLalu);
    const jiwa = p.isi.reduce(function (s, it) { return s + (parseFloat(it.jumlahKeluarga) || 0); }, 0);
    isi("k2", jiwa.toLocaleString("id-ID"));
    isi("k2-ket", p.isi.length ? "rata-rata " + (jiwa / p.isi.length).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " per kejadian" : namaBulan);
    const rusak = p.isi.reduce(function (s, it) { return s + (parseFloat(it.nilaiKerusakan) || 0); }, 0);
    const rugi = p.isi.reduce(function (s, it) { return s + (parseFloat(it.nilaiKerugian) || 0); }, 0);
    isi("k4", rupiahSingkat(rusak));
    isi("k4-ket", "kerugian " + rupiahSingkat(rugi));

    /* ── tile 1: tingkat kerusakan setahun ── */
    /* Urutannya dipatok Ringan → Sedang → Berat, bukan diurutkan menurun:
       tiga kolom yang selalu di tempat yang sama lebih cepat dibaca dari
       jauh daripada kolom yang berpindah tempat tiap bulan. */
    const TINGKAT = ["Rusak Ringan", "Rusak Sedang", "Rusak Berat"];
    const rusKel = {};
    let belumNilai = 0;
    p.tahun.forEach(function (it) {
      const k = bersih(it.kerusakan);
      if (TINGKAT.indexOf(k) >= 0) rusKel[k] = (rusKel[k] || 0) + 1;
      else belumNilai++;
    });
    /* Pita hanya menggambar yang disebut tabelnya. Yang belum dinilai
       sengaja tidak ikut digambar - pita yang isinya tidak sama dengan
       keterangannya persis kesalahan yang sedang diperbaiki di sini.
       Jumlahnya tetap disebut di baris judul, jadi tidak ada yang hilang. */
    $('[data-tv="k1-bar"]').innerHTML = TINGKAT.map(function (k) {
      return '<i style="flex:' + (rusKel[k] || 0) + ";background:" + WARNA_RUSAK[k] + '"></i>';
    }).join("");
    $('[data-tv="k1-tabel"]').innerHTML = TINGKAT.map(function (k) {
      return '<div><s><i style="background:' + WARNA_RUSAK[k] + '"></i>' +
        esc(k.replace("Rusak ", "")) + "</s><em>" + (rusKel[k] || 0) + "</em></div>";
    }).join("");
    const dinilai = p.tahun.length - belumNilai;
    isi("k1-kapsi", "setahun" + (belumNilai ? " · " + dinilai + " dari " + p.tahun.length + " dinilai" : ""));

    /* ── tile 2: bulan ini vs bulan lalu vs rata-rata bulanan ── */
    const jiwaLalu = p.lalu.reduce(function (s, it) { return s + (parseFloat(it.jumlahKeluarga) || 0); }, 0);
    const jiwaTahun = p.tahun.reduce(function (s, it) { return s + (parseFloat(it.jumlahKeluarga) || 0); }, 0);
    const rataBulan = Math.round(jiwaTahun / 12);
    const maksB = Math.max(jiwa, jiwaLalu, rataBulan, 1);
    const barJiwa = function (nilai, label, warna) {
      return '<span><u>' + esc(label) + '</u><i style="background:' + warna + ";width:" +
        Math.max(3, Math.round(nilai / maksB * 110)) + 'px"></i>' + nilai.toLocaleString("id-ID") + "</span>";
    };
    $('[data-tv="k2-banding"]').innerHTML =
      barJiwa(jiwa, BULAN[p.bl].slice(0, 3), "#F2711C") +
      barJiwa(jiwaLalu, p.namaLalu.slice(0, 3), "#5A6B70") +
      barJiwa(rataBulan, "rata", "#3B4A4F");

    /* ── tile 4: nilai kerusakan setahun, dibagi menurut tingkatnya ── */
    /* Tingkat dan warnanya sama persis dengan tile 1, jadi keduanya
       terbaca sebagai sepasang: di sana berapa banyak, di sini berapa mahal. */
    const nilaiTingkat = {};
    let nilaiBelum = 0;
    p.tahun.forEach(function (it) {
      const k = bersih(it.kerusakan);
      const v = parseFloat(it.nilaiKerusakan) || 0;
      if (TINGKAT.indexOf(k) >= 0) nilaiTingkat[k] = (nilaiTingkat[k] || 0) + v;
      else nilaiBelum += v;
    });
    const nilaiDinilai = TINGKAT.reduce(function (s, k) { return s + (nilaiTingkat[k] || 0); }, 0);
    /* Pita hanya menggambar yang disebut tabelnya - aturan yang sama
       seperti tile 1. Kalau semuanya nol, pitanya dibiarkan kosong supaya
       tiga nol tidak digambar sebagai tiga bagian yang sama besar. */
    $('[data-tv="k4-bar"]').innerHTML = nilaiDinilai > 0
      ? TINGKAT.map(function (k) {
          return '<i style="flex:' + (nilaiTingkat[k] || 0) + ";background:" + WARNA_RUSAK[k] + '"></i>';
        }).join("")
      : "";
    $('[data-tv="k4-tabel"]').innerHTML = TINGKAT.map(function (k) {
      return '<div><s><i style="background:' + WARNA_RUSAK[k] + '"></i>' +
        esc(k.replace("Rusak ", "")) + "</s><em>" + rupiahKolom(nilaiTingkat[k] || 0) + "</em></div>";
    }).join("");
    /* Yang belum dinilai jarang punya taksiran, tapi kalau ada, jumlahnya
       disebut - supaya 284+910+348 yang tidak pas dengan totalnya tidak
       jadi teka-teki. */
    isi("k4-kapsi", "nilai kerusakan setahun" + (nilaiBelum > 0 ? " · " + rupiahSingkat(nilaiBelum) + " tak dinilai" : ""));

    // ── jenis bencana setahun ──
    const jenis = {};
    p.tahun.forEach(function (it) { const j = bersih(it.bencana) || "Lainnya"; jenis[j] = (jenis[j] || 0) + 1; });
    const urut = Object.keys(jenis).map(function (k) { return [k, jenis[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
    isi("k3-label", "Bencana terbanyak · " + p.th);
    isi("k3", urut.length ? urut[0][0] : "-");
    isi("k3-ket", urut.length ? urut[0][1] + " dari " + p.tahun.length + " kejadian" : "belum ada kejadian");
    $('[data-tv="komposisi"]').innerHTML = urut.map(function (x) {
      return '<i style="flex:' + x[1] + ";background:" + warnaBencana(x[0]) + '"></i>';
    }).join("");
    $('[data-tv="jenis-lain"]').innerHTML = urut.slice(1, 3).map(function (x) {
      return '<span><i style="background:' + warnaBencana(x[0]) + '"></i>' + esc(x[0]) + " " + x[1] + "</span>";
    }).join("");

    // ── grafik 12 bulan, berakhir di bulan periode ──
    const bulan12 = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(p.th, p.bl - i, 1);
      bulan12.push({ l: BULAN[d.getMonth()].slice(0, 3), n: semua.filter(function (it) { const t = tgl(it); return t && t.getFullYear() === d.getFullYear() && t.getMonth() === d.getMonth(); }).length });
    }
    const maks = Math.max(1, Math.max.apply(null, bulan12.map(function (b) { return b.n; })));
    $('[data-tv="batang"]').innerHTML = bulan12.map(function (b, i) {
      return "<div" + (i === 11 ? ' class="ini"' : "") + "><b>" + b.n + '</b><i style="height:' + Math.max(2, b.n / maks * 78) + '%"></i><span>' + b.l + "</span></div>";
    }).join("");

    // ── titik panas, bergiliran per jenis (setahun) ──
    semuaLaporan = semua;
    tahunIni = p.tahun;
    /* Titik di luar Kabupaten Jember dibuang dari PETA saja - jumlah pada
       papan tetap dihitung dari seluruh laporan, supaya angkanya tidak
       bertentangan dengan kotak di bawah. */
    titikTahun = p.tahun.map(function (it) {
      const la = parseFloat(it.lat), ln = parseFloat(it.lng);
      if (!isFinite(la) || !isFinite(ln)) return null;
      if (la < -8.85 || la > -7.95 || ln < 113.15 || ln > 114.10) return null;
      return { la: la, ln: ln, j: bersih(it.bencana) || "Lainnya" };
    }).filter(Boolean);
    const slotLama = slotGiliran.length ? slotGiliran[giliranKe].label : null;
    slotGiliran = susunSlot(p.tahun);
    /* jenisnya bisa berubah saat data baru masuk - pertahankan slot yang
       sedang tampil kalau masih ada, supaya layar tidak melompat */
    const ketemu = slotGiliran.map(function (x) { return x.label; }).indexOf(slotLama);
    giliranKe = ketemu >= 0 ? ketemu : 0;
    if (!mulaiSlot) mulaiSlot = Date.now();
    siapkanPeta();
    gambarGiliran();

    gambarCuaca();
  }


  /* ══ GILIRAN JENIS BENCANA ═══════════════════════════════════════════
     Awan titik panas hanya menampilkan satu jenis, lalu berganti tiap 10
     detik. Slot pertama "Semua jenis" memakai gradasi pelangi yang lama,
     jadi tampilan asli Mode TV tetap muncul sebagai salah satu giliran.
     ════════════════════════════════════════════════════════════════ */
  function susunSlot(daftar) {
    const hit = {};
    daftar.forEach(function (it) { const j = bersih(it.bencana) || "Lainnya"; hit[j] = (hit[j] || 0) + 1; });
    const urut = Object.keys(hit).sort(function (a, b) { return hit[b] - hit[a] || a.localeCompare(b, "id"); });
    const slot = [{ nama: null, label: "Semua jenis", jumlah: daftar.length }];
    /* kalau cuma ada satu jenis, giliran per jenis tidak ada gunanya */
    if (urut.length > 1) urut.forEach(function (n) { slot.push({ nama: n, label: n, jumlah: hit[n] }); });
    return slot;
  }

  /* ── gradasi disimpan sebagai lima hentian tetap, supaya gradasi mana pun
     bisa dicampur dengan gradasi lain titik demi titik ── */
  const HENTIAN = [0.2, 0.4, 0.6, 0.8, 1];
  const RGB_PELANGI = [[29, 78, 216], [34, 197, 94], [250, 204, 21], [249, 115, 22], [239, 68, 68]];
  function rgbDariHex(h) {
    const x = String(h).replace("#", "");
    return [parseInt(x.substr(0, 2), 16), parseInt(x.substr(2, 2), 16), parseInt(x.substr(4, 2), 16)];
  }
  /* Gradasi awan SAMA untuk semua giliran - pelangi seperti sedia kala.
     Dulu tiap jenis diberi rona sendiri, tapi akibatnya pekat-tipisnya tidak
     bisa dibandingkan antar jenis: merah pada giliran Banjir dan merah pada
     giliran Cuaca Ekstrem berarti jumlah yang jauh berbeda. Dengan gradasi
     yang sama, warna kembali berarti kepadatan, dan jenis yang jarang memang
     tampak lebih sejuk. Warna jenisnya tetap hidup di baris giliran. */
  function gradasiUntuk() {
    return RGB_PELANGI.map(function (c) { return [c[0], c[1], c[2], 1]; });
  }
  function gradasiObjek(g) {
    const o = {};
    HENTIAN.forEach(function (h, i) {
      o[h] = "rgba(" + g[i][0] + "," + g[i][1] + "," + g[i][2] + "," + g[i][3] + ")";
    });
    return o;
  }

  /* Morph: titik lama menyusut ke bobot 0, titik baru tumbuh ke 1, dan
     gradasinya dicampur sejalan. Titik yang ada di dua-duanya (mis. kejadian
     cuaca ekstrem saat pindah dari "Semua jenis") muncul dua kali dengan
     bobot yang berjumlah 1, jadi tidak berkedip.
     Dibatasi ~30 bingkai per detik: menggambar ulang kanvas seukuran layar
     TV itu mahal, dan 30 fps sudah terasa halus untuk gerakan selembut ini. */
  /* Perpindahan antar jenis: lapisan awan yang sedang tampil dipudarkan
     keluar sementara lapisan berisi jenis baru dipudarkan masuk. Kanvasnya
     cuma digambar sekali; peleburannya diurus compositor lewat opacity. */
  function pasangPanas(titik, nama, maks, halus) {
    if (jamMorph) { clearTimeout(jamMorph); jamMorph = 0; }
    if (!peta) return;
    if (!L.heatLayer) {
      /* cadangan bila plugin titik panas gagal dimuat: titik oranye transparan */
      if (!lapisTitik) return;
      lapisTitik.clearLayers();
      titik.forEach(function (t) {
        L.circleMarker([t.la, t.ln], { radius: 14, stroke: false, fillColor: "#F2711C", fillOpacity: .35, interactive: false }).addTo(lapisTitik);
      });
      return;
    }
    const panas = titik.map(function (t) { return [t.la, t.ln, 1]; });
    const opsi = { radius: 44, blur: 36, maxZoom: 10, max: maks, minOpacity: .25,
      gradient: gradasiObjek(gradasiUntuk()) };
    const isiLapis = function (l) {
      if (typeof l.setOptions === "function") l.setOptions(opsi);
      l.setLatLngs(panas);
    };
    if (!lapisPanas) { lapisPanas = L.heatLayer(panas, opsi).addTo(peta); return; }

    const diam = window.matchMedia && window.matchMedia("(prefers-reduced-motion:reduce)").matches;
    if (!halus || diam) {
      isiLapis(lapisPanas);
      if (lapisPanas._canvas) lapisPanas._canvas.style.opacity = "1";
      if (lapisPanasB && lapisPanasB._canvas) lapisPanasB._canvas.style.opacity = "0";
      return;
    }

    if (!lapisPanasB) lapisPanasB = L.heatLayer(panas, opsi).addTo(peta);
    else isiLapis(lapisPanasB);
    const masuk = lapisPanasB._canvas, keluar = lapisPanas._canvas;
    if (!masuk || !keluar) { isiLapis(lapisPanas); return; }

    /* lapisan yang masuk harus berada di ATAS yang keluar, kalau tidak ia
       tertutup dan pudarnya tidak kelihatan */
    if (masuk.parentNode) masuk.parentNode.appendChild(masuk);
    masuk.style.transition = "none";
    masuk.style.opacity = "0";
    void masuk.offsetWidth;
    requestAnimationFrame(function () {
      masuk.style.transition = "opacity " + MORPH_MS + "ms cubic-bezier(.4,0,.2,1)";
      keluar.style.transition = "opacity " + MORPH_MS + "ms cubic-bezier(.4,0,.2,1)";
      masuk.style.opacity = "1";
      keluar.style.opacity = "0";
    });
    /* peran ditukar: yang baru jadi lapisan utama, yang lama menunggu giliran */
    const t = lapisPanas; lapisPanas = lapisPanasB; lapisPanasB = t;
    jamMorph = setTimeout(function () { jamMorph = 0; }, MORPH_MS + 60);
  }

  /* bilah sisa waktu; dihitung dari jam mulai slot supaya gambar ulang di
     tengah slot tidak membuat bilahnya melompat balik */
  function aturBilah() {
    const bar = $(".gl-babak .on .gl-maju");
    if (!bar) return;
    const lewat = Math.max(0, Math.min(JEDA_GILIRAN, Date.now() - mulaiSlot));
    const diam = window.matchMedia && window.matchMedia("(prefers-reduced-motion:reduce)").matches;
    bar.style.transition = "none";
    bar.style.width = (lewat / JEDA_GILIRAN * 100).toFixed(1) + "%";
    if (diam) return;
    void bar.offsetWidth;
    bar.style.transition = "width " + (JEDA_GILIRAN - lewat) + "ms linear";
    bar.style.width = "100%";
  }

  function gambarGiliran(halus) {
    if (!slotGiliran.length) return;
    if (giliranKe >= slotGiliran.length) giliranKe = 0;
    const s = slotGiliran[giliranKe];
    const semua = !s.nama;
    const w = semua ? "#F2711C" : warnaBencana(s.nama);
    const pakai = semua ? titikTahun : titikTahun.filter(function (t) { return t.j === s.nama; });

    /* kejadian jenis lain tetap tampak samar, memudar seirama morph */
    if (lapisRedup) {
      const pasangRedup = function () {
        lapisRedup.clearLayers();
        if (semua) return;
        titikTahun.forEach(function (t) {
          if (t.j === s.nama) return;
          L.circleMarker([t.la, t.ln], { radius: 4, stroke: false, fillColor: "#C9D4D1",
            fillOpacity: halus ? 0 : .3, className: "gl-redup", interactive: false }).addTo(lapisRedup);
        });
        if (halus) requestAnimationFrame(function () {
          lapisRedup.eachLayer(function (l) { l.setStyle({ fillOpacity: .3 }); });
        });
      };
      if (halus) {
        /* yang lama dipudarkan dulu, yang baru menyusul di tengah morph */
        lapisRedup.eachLayer(function (l) { l.setStyle({ fillOpacity: 0 }); });
        setTimeout(pasangRedup, Math.round(MORPH_MS * 0.45));
      } else pasangRedup();
    }

    /* puncak gradasi sama untuk semua giliran, jadi pekat-tipisnya berarti
       kepadatan yang sebenarnya dan bisa dibandingkan antar jenis */
    pasangPanas(pakai, null, 3.2, halus);

    /* baris giliran */
    const baris = $('[data-tv="giliran"]');
    if (!baris) return;
    const kec = {};
    tahunIni.forEach(function (it) {
      if (!semua && (bersih(it.bencana) || "Lainnya") !== s.nama) return;
      const k = bersih(it.kec); if (k) kec[k] = (kec[k] || 0) + 1;
    });
    const kecUrut = Object.keys(kec).sort(function (a, b) { return kec[b] - kec[a]; });
    /* dipasang lewat textContent, jadi tidak perlu dilolosi */
    const ket = s.jumlah + " kejadian" + (kecUrut.length ? " · terbanyak di " + kecUrut[0] + " (" + kec[kecUrut[0]] + ")" : "");
    /* kartu kanan mengikuti giliran: kejadian terakhir dari jenis ini */
    if (semuaLaporan.length) gambarTerbaru(semuaLaporan, s.nama, halus);
    baris.style.setProperty("--w", w);
    /* Ruasnya dibangun SEKALI. Kalau ditulis ulang tiap pergantian,
       elemennya selalu baru dan transition melebar/menyempit tidak pernah
       berjalan - itu yang membuat perpindahannya terasa kasar. */
    const sidik = slotGiliran.map(function (x) { return x.label + ":" + x.jumlah; }).join("|");
    let babak = baris.querySelector(".gl-babak");
    if (!babak || baris.getAttribute("data-sidik") !== sidik) {
      baris.setAttribute("data-sidik", sidik);
      baris.innerHTML = '<div class="gl-babak">' + slotGiliran.map(function (x) {
        return '<div style="--w:' + (x.nama ? warnaBencana(x.nama) : "#F2711C") + '">' +
          '<span class="gl-garis"></span><span class="gl-maju"></span>' +
          '<span class="gl-ik"><span class="material-symbols-outlined" aria-hidden="true">' +
          (x.nama ? ikonBencana(x.nama) : "scatter_plot") + "</span></span>" +
          '<span class="gl-tk"><b>' + esc(x.label) + "</b><s></s></span></div>";
      }).join("") + "</div>";
      babak = baris.querySelector(".gl-babak");
    }
    Array.prototype.forEach.call(babak.children, function (el, i) {
      const ini = i === giliranKe;
      el.classList.toggle("on", ini);
      const teks = el.querySelector(".gl-tk s");
      if (teks) teks.textContent = ini ? ket : slotGiliran[i].jumlah + " kejadian";
      if (ini) return;
      const maju = el.querySelector(".gl-maju");
      if (maju) { maju.style.transition = "none"; maju.style.width = "0%"; }
    });
    aturBilah();
  }

  function majuGiliran() {
    if (!buka || slotGiliran.length < 2) return;
    giliranKe = (giliranKe + 1) % slotGiliran.length;
    mulaiSlot = Date.now();
    gambarGiliran(true);
  }

  /* Menukar isi kotak foto dengan memudar keluar lalu masuk. Kelas
     "tanpa-foto" ikut ditukar di saat yang sama - kalau tidak, tata letak
     kartunya melompat di tengah pudar. */
  function tulisFoto(html, kosong, halus) {
    const kotak = $('[data-tv="foto"]');
    const kartu = $(".tv-baru");
    if (!kotak) return;
    const pasang = function (p) {
      kotak.innerHTML = p[0];
      if (kartu) kartu.classList.toggle("tanpa-foto", p[1]);
      fotoKe = 0;
    };
    const diam = window.matchMedia && window.matchMedia("(prefers-reduced-motion:reduce)").matches;
    if (jamFotoPudar) { fotoTertunda = [html, kosong]; return; }
    if (!halus || diam) {
      pasang([html, kosong]);
      kotak.classList.remove("tv-foto-pudar");
      return;
    }
    fotoTertunda = [html, kosong];
    kotak.classList.add("tv-foto-pudar");
    jamFotoPudar = setTimeout(function () {
      jamFotoPudar = 0;
      const pakai = fotoTertunda || [html, kosong];
      fotoTertunda = null;
      pasang(pakai);
      requestAnimationFrame(function () { kotak.classList.remove("tv-foto-pudar"); });
    }, PUDAR_TEKS_MS);
  }

  /* Menukar ketiga baris teks kartu dengan memudar keluar lalu masuk.
     Kalau isinya sama persis, tidak ada yang dikerjakan - supaya gambar
     ulang berkala tiap 20 detik tidak membuat teksnya berkedip. */
  function tulisKartu(baris, halus) {
    const KUNCI = ["baru-waktu", "baru-judul", "baru-ket"];
    const sama = KUNCI.every(function (k, i) {
      const el = $('[data-tv="' + k + '"]');
      return el && el.textContent === baris[i];
    });
    if (sama) return;
    const blok = $(".tv-ket");
    const diam = window.matchMedia && window.matchMedia("(prefers-reduced-motion:reduce)").matches;
    /* pudar yang sedang berjalan tidak dipotong - cukup perbarui tulisan
       yang akan dipasang begitu sampai di dasar */
    if (jamTeks) { teksTertunda = baris; return; }
    if (!halus || diam || !blok) {
      KUNCI.forEach(function (k, i) { isi(k, baris[i]); });
      if (blok) blok.classList.remove("tv-ket-pudar");
      return;
    }
    teksTertunda = baris;
    blok.classList.add("tv-ket-pudar");
    jamTeks = setTimeout(function () {
      jamTeks = 0;
      const pakai = teksTertunda || baris;
      teksTertunda = null;
      KUNCI.forEach(function (k, i) { isi(k, pakai[i]); });
      requestAnimationFrame(function () { blok.classList.remove("tv-ket-pudar"); });
    }, PUDAR_TEKS_MS);
  }

  /* jenis: null = laporan terbaru apa pun jenisnya; selain itu, kejadian
     terakhir dari jenis itu saja - mengikuti giliran yang sedang tampil */
  function gambarTerbaru(semua, jenis, halus) {
    const calon = semua.filter(function (x) {
      if (!tgl(x)) return false;
      return !jenis || (bersih(x.bencana) || "Lainnya") === jenis;
    });
    const it = calon.slice().sort(function (a, b) { return tgl(b) - tgl(a); })[0];
    const kartu = $(".tv-baru");
    if (!it) { kartu.hidden = true; $('[data-tv="garis"]').innerHTML = ""; return; }
    const d = tgl(it), hariIni = d.toDateString() === new Date().toDateString();
    const kapan = hariIni ? "hari ini " + jamMenit(d) : d.getDate() + " " + BULAN[d.getMonth()].slice(0, 3) + " " + d.getFullYear();
    const jiwa = parseFloat(it.jumlahKeluarga) || 0;
    tulisKartu([
      "● " + (jenis ? jenis + " terakhir" : "Laporan terbaru") + " · " + kapan,
      (bersih(it.bencana) || "Kejadian") + " — " + (bersih(it.desakelurahan) || bersih(it.kec) || "-"),
      [bersih(it.kerusakan), bersih(it.kec) ? "Kec. " + bersih(it.kec) : "", jiwa ? jiwa + " jiwa terdampak" : ""].filter(Boolean).join(" · ")
    ], halus);
    kartu.hidden = false;

    const kunci = String(jenis || "*") + "|" + String(it.timestamp || "") + "|" + (it.photos || []).length;
    const la = parseFloat(it.lat), ln = parseFloat(it.lng), adaTitik = isFinite(la) && isFinite(ln);
    if (kunci !== kunciBaru) {
      kunciBaru = kunci;
      // foto kerusakan, bergantian
      const foto = fotoDari(it);
      tulisFoto(
        foto.map(function (u, i) { return '<img src="' + esc(u) + '" alt="" referrerpolicy="no-referrer"' + (i ? "" : ' class="aktif"') + ">"; }).join("") +
          (foto.length ? "<em>FOTO KERUSAKAN " + (foto.length > 1 ? '<span data-tv="foto-ke">1</span>/' + foto.length : "") + "</em>" : "") +
          (foto.length > 1 ? '<span class="tv-titik">' + foto.map(function (_, i) { return "<i" + (i ? "" : ' class="aktif"') + "></i>"; }).join("") + "</span>" : ""),
        !foto.length, halus);
      // zoom satelit
      if (typeof L !== "undefined" && adaTitik) {
        const baruDibuat = !zoom;
        if (!zoom) {
          zoom = L.map("rk-tv-zoom", DIAM);
          /* Dua lapis alas, sumber ubin yang sama tapi dikunci di perbesaran
             rendah lalu diperbesar sendiri oleh peramban. Tanpa ini, daerah
             yang dilintasi panTo tampak hitam - ubin tajamnya memang belum
             pernah diunduh, dan jarak antar laporan rata-rata 21 km sementara
             jendela sisipan cuma 0,71 km.
             Perbesaran 10: satu ubin ±39 km, beberapa ubin menutupi seluruh
             kabupaten. Jaring pengaman - dimuat sekali, sesudah itu tidak
             pernah ada yang hitam, walau kabur sekali. */
          L.tileLayer(ESRI, { maxNativeZoom: 10, maxZoom: 18, keepBuffer: 2 }).addTo(zoom);
          /* Perbesaran 13: satu ubin ±4,8 km, cukup dikenali saat bergeser. */
          L.tileLayer(ESRI, { maxNativeZoom: 13, maxZoom: 18, keepBuffer: 2 }).addTo(zoom);
          /* ubin tajam, menumpang di atas alas; memudar masuk begitu termuat */
          L.tileLayer(ESRI, { maxZoom: 18, keepBuffer: 4 }).addTo(zoom);
          zoomTitik = L.layerGroup().addTo(zoom);
        }
        setTimeout(function () {
          zoom.invalidateSize();
          /* bergeser mendatar pada perbesaran yang sama, bukan melompat.
             animate:true dipasang tegas karena Leaflet menolak
             menganimasikan geseran yang melebihi ukuran petanya sendiri. */
          const diam = window.matchMedia && window.matchMedia("(prefers-reduced-motion:reduce)").matches;
          if (halus && !baruDibuat && !diam && zoom.getZoom() === 16 && typeof zoom.panTo === "function") {
            zoom.panTo([la, ln], { animate: true, duration: 1.1, easeLinearity: .3 });
          } else zoom.setView([la, ln], 16);
        }, 60);
        zoomTitik.clearLayers();
        L.circleMarker([la, ln], { radius: 30, color: "#F2711C", weight: 3, fillColor: "#F2711C", fillOpacity: .15, interactive: false }).addTo(zoomTitik);
        L.circleMarker([la, ln], { radius: 10, color: "#fff", weight: 3, fillColor: "#EF4444", fillOpacity: 1, interactive: false }).addTo(zoomTitik);
      }
      if (lapisBaru) {
        if (!adaTitik) {
          lapisBaru.clearLayers(); penandaLuar = null; penandaDalam = null;
        } else {
          if (!penandaDalam) {
            lapisBaru.clearLayers();
            penandaLuar = L.circleMarker([la, ln], { radius: 22, color: "#F2711C", weight: 2, fillColor: "#F2711C", fillOpacity: .15, interactive: false }).addTo(lapisBaru);
            penandaDalam = L.circleMarker([la, ln], { radius: 10, color: "#fff", weight: 3, fillColor: "#F2711C", fillOpacity: 1, interactive: false }).addTo(lapisBaru);
            gambarGaris(la, ln);
          } else geserPenanda(la, ln, halus);
        }
      }
    }
    if (!adaTitik) gambarGaris(null, null);
  }

  /* garis putus-putus dari titik di peta ke kartu laporan. Elemennya dipakai
     ulang - kalau ditulis ulang tiap bingkai, animasinya jadi mahal. */
  function gambarGaris(la, ln) {
    const garis = $('[data-tv="garis"]');
    if (!garis) return;
    if (!peta || !isFinite(la) || !isFinite(ln)) { garis.innerHTML = ""; return; }
    let baris = garis.firstElementChild;
    if (!baris) {
      garis.innerHTML = '<line x2="' + (1920 - 48 - 660) + '" y2="320" stroke="#F2711C" stroke-width="2" stroke-dasharray="6 6"/>';
      baris = garis.firstElementChild;
    }
    const pt = peta.latLngToContainerPoint([la, ln]);
    baris.setAttribute("x1", pt.x);
    baris.setAttribute("y1", pt.y);
  }

  /* Menggeser penanda dari letak lama ke letak baru. Dua lingkaran SVG saja,
     jadi aman digambar 60 kali sedetik. */
  function geserPenanda(la, ln, halus) {
    if (rafGeser) { cancelAnimationFrame(rafGeser); rafGeser = 0; }
    if (!penandaDalam) return;
    const diam = window.matchMedia && window.matchMedia("(prefers-reduced-motion:reduce)").matches;
    const dari = penandaDalam.getLatLng();
    const langsung = function () {
      penandaLuar.setLatLng([la, ln]); penandaDalam.setLatLng([la, ln]); gambarGaris(la, ln);
    };
    if (!halus || diam || !dari || (Math.abs(dari.lat - la) < 1e-7 && Math.abs(dari.lng - ln) < 1e-7)) { langsung(); return; }
    const t0 = (window.performance || Date).now();
    const langkah = function (kini) {
      const t = Math.min(1, (kini - t0) / GESER_MS);
      const e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const y = dari.lat + (la - dari.lat) * e, x = dari.lng + (ln - dari.lng) * e;
      penandaLuar.setLatLng([y, x]); penandaDalam.setLatLng([y, x]); gambarGaris(y, x);
      if (t < 1) { rafGeser = requestAnimationFrame(langkah); return; }
      rafGeser = 0; langsung();
    };
    rafGeser = requestAnimationFrame(langkah);
  }
  function gantiFoto() {
    const img = akar.querySelectorAll(".tv-foto img");
    if (img.length < 2) return;
    fotoKe = (fotoKe + 1) % img.length;
    img.forEach(function (el, i) { el.classList.toggle("aktif", i === fotoKe); });
    akar.querySelectorAll(".tv-titik i").forEach(function (el, i) { el.classList.toggle("aktif", i === fotoKe); });
    isi("foto-ke", fotoKe + 1);
  }

  function gambarCuaca() {
    const s = document.getElementById("weather-temp"), d = document.getElementById("weather-desc");
    const suhu = s ? s.textContent.trim() : "";
    const tanggal = new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    isi("tanggal", tanggal + (suhu && suhu !== "--" ? " · " + (/°/.test(suhu) ? suhu : suhu + "°C") + (d && d.textContent.trim() ? " " + d.textContent.trim().toLowerCase() : "") : ""));
  }
  function detak() { isi("jam", jamMenit(new Date())); }

  async function jagaLayar() {
    try { if ("wakeLock" in navigator && !kunciLayar && document.visibilityState === "visible") { kunciLayar = await navigator.wakeLock.request("screen"); kunciLayar.addEventListener("release", function () { kunciLayar = null; }); } }
    catch (e) { kunciLayar = null; }
  }

  function bukaTv(opsi) {
    if (!akar) bangun();
    buka = true;
    akar.classList.add("buka");
    document.documentElement.classList.add("rk-tv-aktif");
    skala();
    if (opsi && opsi.layarPenuh && document.documentElement.requestFullscreen && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(function () {});
    }
    detak();
    gambar();
    setTimeout(function () {
      if (peta) { peta.invalidateSize(); pasBatas(); }
      if (zoom) zoom.invalidateSize();
      kunciBaru = ""; gambar();
    }, 120);
    clearInterval(jamDetik); jamDetik = setInterval(detak, 5000);
    clearInterval(jamSegar); jamSegar = setInterval(gambar, 20000);
    clearInterval(jamFoto); jamFoto = setInterval(gantiFoto, JEDA_FOTO);
    giliranKe = 0; mulaiSlot = Date.now();
    clearInterval(jamGiliran); jamGiliran = setInterval(majuGiliran, JEDA_GILIRAN);
    gambarGiliran();
    sidikData = sidikIsi();
    clearInterval(jamTarik); jamTarik = setInterval(tarikData, JEDA_TARIK);
    clearInterval(jamCek); jamCek = setInterval(cekData, JEDA_CEK);
    tarikData();
    jagaLayar();
    tandaGerak();
    try { $('[data-tv="tutup"]').focus({ preventScroll: true }); } catch (e) {}
  }
  function tutup() {
    if (!buka) return;
    buka = false;
    akar.classList.remove("buka", "gerak");
    document.documentElement.classList.remove("rk-tv-aktif");
    clearInterval(jamDetik); clearInterval(jamSegar); clearInterval(jamFoto); clearInterval(jamTarik); clearInterval(jamCek);
    clearInterval(jamGiliran); jamGiliran = 0;
    if (jamMorph) { clearTimeout(jamMorph); jamMorph = 0; }
    if (rafGeser) { cancelAnimationFrame(rafGeser); rafGeser = 0; }
    if (jamTeks) { clearTimeout(jamTeks); jamTeks = 0; }
    if (jamFotoPudar) { clearTimeout(jamFotoPudar); jamFotoPudar = 0; }
    teksTertunda = null; fotoTertunda = null;
    const ket = $(".tv-ket"); if (ket) ket.classList.remove("tv-ket-pudar");
    const ftk = $('[data-tv="foto"]'); if (ftk) ftk.classList.remove("tv-foto-pudar");
    if (kunciLayar) { try { kunciLayar.release(); } catch (e) {} kunciLayar = null; }
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {});
    // alamat ?tv dibersihkan supaya muat ulang berikutnya kembali ke dasbor
    try { const u = new URL(location.href); if (u.searchParams.has("tv")) { u.searchParams.delete("tv"); history.replaceState(null, "", u.pathname + (u.search || "") + u.hash); } } catch (e) {}
  }

  window.addEventListener("resize", function () { if (buka) skala(); });
  document.addEventListener("keydown", function (e) { if (buka && e.key === "Escape") tutup(); });
  document.addEventListener("visibilitychange", function () { if (buka && document.visibilityState === "visible") jagaLayar(); });
  // tombol di Pengaturan
  /* Alamat khusus TV: halaman ini + penanda tv. Disalin ke papan klip supaya
     tidak perlu mengetik apa pun di TV - cukup tempel di bilah alamatnya. */
  function alamatTv() {
    try { const u = new URL(location.href); u.hash = ""; u.search = "?tv"; return u.toString(); }
    catch (e) { return location.origin + location.pathname + "?tv"; }
  }
  document.addEventListener("click", async function (e) {
    if (!e.target.closest("#rkp-tv-salin")) return;
    const alamat = alamatTv();
    const kotak = document.getElementById("rkp-tv-alamat");
    let tersalin = false;
    try { await navigator.clipboard.writeText(alamat); tersalin = true; } catch (err) { tersalin = false; }
    if (kotak) kotak.textContent = (tersalin ? "Tersalin: " : "Salin sendiri alamat ini: ") + alamat;
    if (typeof showNotification === "function") showNotification(tersalin ? "Alamat TV tersalin. Tempel di browser TV." : "Alamat TV ditampilkan di bawah tombol - salin manual.");
  });
  document.addEventListener("click", function (e) {
    if (!e.target.closest("#rkp-tv") || e.target.closest("#rkp-tv-salin")) return;
    const t = document.getElementById("rk-pengaturan-btn");
    if (t && t.classList.contains("aktif")) t.click();      // tutup lembar Pengaturan dulu
    bukaTv({ layarPenuh: true });
  });

  /* Alamat ...?tv (atau #tv): langsung Mode TV. Tanpa sesi login, masuk
     sebagai tamu - layar TV tidak boleh tertahan di kotak login. */
  const lewatAlamat = (function () {
    try { return new URLSearchParams(location.search).has("tv") || location.hash === "#tv"; } catch (e) { return false; }
  })();
  if (lewatAlamat) {
    let coba = 0;
    const tunggu = setInterval(function () {
      coba++;
      const modal = document.getElementById("auth-modal");
      const sesi = window.rkSesi && window.rkSesi.aktif();
      if (!sesi && modal && !modal.classList.contains("hidden") && getComputedStyle(modal).display !== "none" && typeof handleGuestMode === "function") {
        try { handleGuestMode(); } catch (e) {}
      }
      if (data().length || coba > 240) { clearInterval(tunggu); bukaTv({ layarPenuh: false }); }
    }, 500);
  }
  window.rkModeTv = { buka: bukaTv, tutup: tutup };
})();
