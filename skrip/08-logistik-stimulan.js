
/* =========================================================================
   MODUL LOGISTIK BANTUAN STIMULAN (digabung dari aplikasi "index stimulan")
   - Semua fungsi dibungkus dalam objek global STM agar tidak bentrok dengan
     fungsi milik dashboard E-JITUPASNA.
   - Role mengikuti login E-JITUPASNA:
       isLoggedIn === true  -> Admin (akses penuh)
       isLoggedIn === false -> Tamu (hanya lihat Ringkasan & Inventori)
   ========================================================================= */
window.STM = (function () {

  // --- KONFIGURASI ---
  // Satu deployment untuk E-JITUPASNA dan Logistik. Sengaja meminjam
  // DATA_URL, bukan menyalin alamatnya - supaya kalau URL-nya berganti
  // cukup diubah di satu tempat dan tidak mungkin tertinggal separuh.
  const API_URL = DATA_URL;
  /* Mutasi memuat pemasukan, pengeluaran, dan log - semuanya dulu khusus
     admin, jadi batas izinnya tidak berubah: tamu tetap hanya melihat
     Ringkasan dan Barang. */
  const ADMIN_PAGES = ["mutasi"];
  /* Nama laman lama dipetakan ke yang baru: ada pemanggil di luar modul
     (dan tautan lama) yang masih menyebut nama lamanya. */
  const LAMAN_LAMA = { dashboard: "ringkasan", inventory: "barang",
    pemasukan: "mutasi", bantuan: "mutasi", internal: "mutasi", log: "mutasi" };
  const SARING_LAMA = { pemasukan: "m", bantuan: "b", internal: "i", log: "s" };

  // --- STATE ---
  let page = "ringkasan";
  let invData = [];
  let bantuanData = [];
  /* Singgahan sumber buku besar. Ditaruh di sini bersama keadaan modul
     yang lain, bukan di tengah kode laman: laman boleh ditulis ulang,
     keadaan modulnya tidak ikut hilang. */
  let masukData = null, internalData = null, logData = null;
  let mSaring = "semua";
  let started = false;
  let itemRowCounter = 0;
  let kotakTerakhir = 0;

  // --- HELPER ---
  const $ = (id) => document.getElementById(id);

  // isLoggedIn, allData, isWeatherMode & lastActiveView pada dashboard E-JITUPASNA
  // dideklarasikan dengan "let" sehingga bukan properti window. Diakses lewat
  // binding global (dibungkus typeof agar aman bila urutan skrip berubah).
  const isAdmin = () => (typeof isLoggedIn !== "undefined" && isLoggedIn === true);
  const getAllData = () => (typeof allData !== "undefined" && allData ? allData : []);
  const operatorName = () => (isAdmin() ? "Admin BPBD" : "Tamu");

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function notifySuccess(msg) {
    /* Keberhasilan tidak lagi diumumkan ke layar: tabelnya sudah
       tergambar ulang dan angkanya sudah berubah di depan mata. Tetap
       dicatat ke konsol supaya jejaknya tidak hilang saat menelusuri
       masalah. Pesannya datang dari server, jadi bunyinya tidak bisa
       didaftarkan dari sini - yang dipakai justru namanya sendiri. */
    if (msg) console.log("[STM] " + msg);
  }

  function notifyError(msg) {
    // Kotaknya satu elemen bersama: yang kedua menimpa yang pertama tanpa
    // sempat dibaca. Jadi laporan yang menyusul dalam sekejap ditahan -
    // itu kejadian yang sama yang dilaporkan dua kali, dan yang pertama
    // justru yang paling menjelaskan. Konsol tetap mencatat semuanya.
    if (Date.now() - kotakTerakhir < 1500) { console.warn("[STM] galat susulan ditahan: " + msg); return; }
    kotakTerakhir = Date.now();
    if (typeof customAlert === "function") customAlert(msg, "error", "Logistik Stimulan");
    else alert(msg);
  }

  // --- Dua cara melapor, dipilih menurut siapa yang memulai ---------------
  // Penarikan data berjalan sendiri di latar; satu kunjungan memanggilnya
  // tiga kali. Kalau semuanya melapor lewat kotak, pemakainya menutup tiga
  // kotak berturut-turut untuk satu keadaan yang sama. Jadi yang begini
  // cukup lewat bilah di halamannya - menetap, tidak menghalangi, dan hilang
  // sendiri begitu datanya berhasil ditarik.
  //
  // Sebaliknya, tindakan yang ditekan sendiri tetap lewat kotak: bilah yang
  // tenang mudah terlewat, dan orang akan mengira simpanannya berhasil.
  // Dulu di sini ada pesan yang menuding file:// sebagai penyebab, dan
  // pra-blokir yang tidak pernah mencoba menghubungi server sama sekali.
  // Premisnya keliru: diukur dari halaman file:// (asal "null") ke /exec
  // sungguhan, GET polos maupun POST text/plain sama-sama dijawab 200
  // dengan type "cors". POST text/plain itu permintaan sederhana - tidak
  // ada praterbang - dan Apps Script menjawab dengan
  // Access-Control-Allow-Origin: *, yang berlaku juga untuk asal "null".
  // Yang menolak sebelumnya adalah sesi, bukan asal halaman.
  const PESAN_PUTUS = "Gagal terhubung ke server logistik. Periksa sambungan internet, lalu coba lagi.";

  function bacaan(action) { return /^get_/.test(String(action)); }

  function tandaiPutus(pesan) {
    const bilah = $("stm-putus"), teks = $("stm-putus-teks");
    if (!bilah || !teks) return;
    teks.textContent = pesan;
    bilah.classList.remove("stm-hidden");
  }

  function sembunyikanPutus() {
    const bilah = $("stm-putus");
    if (bilah) bilah.classList.add("stm-hidden");
  }

  function fmtDate(d) {
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return String(d || "-");
    return dt.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
  }

  function isAktif(v) { return v === true || v === "TRUE" || v === "true"; }

  function parseItems(json) {
    if (Array.isArray(json)) return json;
    try { return JSON.parse(json) || []; } catch (e) { return []; }
  }

  async function api(action, payload) {
    try {
      const res = await fetch(API_URL, {
        method: "POST",
        body: JSON.stringify(Object.assign({ action: action, operator: operatorName() }, payload || {})),
        headers: { "Content-Type": "text/plain;charset=utf-8" }
      });
      return await res.json();
    } catch (e) {
      console.error("[STM] " + action, e);
      // Sebabnya tidak ditebak di sini. fetch yang gagal bisa berarti
      // jaringan putus, server sedang tidak menjawab, atau penyebaran GAS
      // yang kedaluwarsa - dan menyebut satu sebab yang keliru membuat
      // orang memperbaiki hal yang salah.
      if (bacaan(action)) tandaiPutus(PESAN_PUTUS); else notifyError(PESAN_PUTUS);
      return { status: "error", message: "Koneksi gagal" };
    }
  }

  function unskel(el) { if (el) el.classList.remove("skel"); }

  // Daftar material di e-form ikut berubah begitu Inventori diubah
  function segarkanEForm() {
    if (typeof renderBantuanFields === "function") {
      renderBantuanFields(true).catch(e => console.error(e));
    }
  }

  // =======================================================================
  // ROLE
  // =======================================================================
  function applyRole() {
    const admin = isAdmin();
    document.querySelectorAll(".stm-admin").forEach(el => el.classList.toggle("stm-hidden", !admin));
    const note = $("stm-guest-note");
    if (note) note.classList.toggle("stm-hidden", admin);
    if (!admin && ADMIN_PAGES.indexOf(page) !== -1) go("dashboard");

    // Tamu tidak melihat menu Logistik sama sekali - nav tinggal
    // Dashboard & Reports.
    const nav = $("main-nav");
    if (nav) nav.classList.toggle("nav-tamu", !admin);

    // Kalau admin logout sementara halaman Logistik sedang terbuka,
    // kembalikan ke Dashboard supaya tidak tertinggal di layar itu.
    if (!admin && isActive()) {
      exitView();
      if (typeof lastActiveView !== "undefined") lastActiveView = "dashboard";
      const dv = document.getElementById("dashboard-view");
      if (dv) dv.classList.remove("hidden");
    }
  }

  // =======================================================================
  // NAVIGASI SUB-HALAMAN
  // =======================================================================
  function go(p) {
    /* nama lama tetap diterima, sekalian memilih saringannya */
    if (LAMAN_LAMA[p]) { if (SARING_LAMA[p]) mSaring = SARING_LAMA[p]; p = LAMAN_LAMA[p]; }
    if (!isAdmin() && ADMIN_PAGES.indexOf(p) !== -1) return;
    page = p;
    document.querySelectorAll("#logistik-view .stm-page").forEach(x => x.classList.remove("active"));
    const target = $("stm-page-" + p);
    if (target) target.classList.add("active");
    document.querySelectorAll("#logistik-view .lgk-laci button").forEach(function (x) {
      x.classList.toggle("on", x.id === "stm-tab-" + p);
    });
    setKepala(p);

    if (p === "ringkasan") loadRingkasan();
    else if (p === "mutasi") loadMutasi();
    else if (p === "barang") loadBarang();
  }

  /* ── Pemilih laman ─────────────────────────────────────────────────
     Judulnya sendiri yang jadi tombol. Karena pilihan lain tersembunyi
     sampai diketuk, laci menyebut keterangan tiap laman - bukan cuma
     namanya - supaya orang tahu apa yang akan dibukanya. */
  const LAMAN_RUPA = {
    ringkasan: { ikon: "insights", nama: "Ringkasan" },
    mutasi: { ikon: "swap_vert", nama: "Mutasi" },
    barang: { ikon: "inventory_2", nama: "Barang" }
  };

  function tutupLaci() {
    const laci = $("stm-laci"), tombol = $("stm-pilihLaman");
    if (laci) laci.hidden = true;
    if (tombol) tombol.setAttribute("aria-expanded", "false");
  }

  /* Dipanggil tombol di dalam laci: tutup dulu, baru pindah. Dengan
     begini go() boleh dipanggil dari mana saja tanpa mengganggu laci. */
  function pilihLaman(p) { tutupLaci(); go(p); }

  function bukaLaci() {
    const laci = $("stm-laci"), tombol = $("stm-pilihLaman");
    if (!laci || !tombol) return;
    const tampil = laci.hidden;
    laci.hidden = !tampil;
    tombol.setAttribute("aria-expanded", tampil ? "true" : "false");
    if (tampil) {
      requestAnimationFrame(function () {
        const pilih = laci.querySelector("button.on") ||
          laci.querySelector("button:not(.stm-hidden)");
        if (pilih) pilih.focus();
      });
    }
  }

  /* Satu pasang pendengar untuk seluruh modul, dipasang sekali - bukan
     dipasang ulang tiap kali laci dibuka, yang akan menumpuk diam-diam. */
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    const laci = $("stm-laci");
    if (!laci || laci.hidden) return;
    tutupLaci();
    const tombol = $("stm-pilihLaman");
    if (tombol) tombol.focus();
  });
  document.addEventListener("pointerdown", function (e) {
    const laci = $("stm-laci");
    if (!laci || laci.hidden) return;
    if (laci.contains(e.target)) return;
    const tombol = $("stm-pilihLaman");
    if (tombol && tombol.contains(e.target)) return;
    tutupLaci();
  });

  /* Kepala laman memuat judul-pemilih dan tombol yang berbeda tiap laman -
     satu bilah, bukan tiga kepala kartu yang berlainan bentuk. */
  function setKepala(p) {
    const aksi = $("stm-kepAksi");
    if (!aksi) return;
    const admin = isAdmin();

    /* Judul-pemilih dan keterangan di dalam laci.
       Jumlah catatan hanya disebut kalau SEMUA sumbunya sudah ditarik.
       Kalau belum, mutasiRekam() hanya memuat yang kebetulan sudah ada -
       dan angka yang kurang jauh lebih buruk daripada tanpa angka, karena
       tampak pasti. */
    const mutSiap = masukData !== null && internalData !== null && logData !== null;
    const rupa = LAMAN_RUPA[p] || LAMAN_RUPA.ringkasan;
    const meta = { ringkasan: "kesiapan gudang",
      mutasi: mutSiap ? mutasiRekam().length + " catatan" : "masuk & keluar",
      barang: invData.length + " material" };
    const setTeks = function (id, teks) { const el = $(id); if (el) el.textContent = teks; };
    setTeks("stm-pilihIkon", rupa.ikon);
    setTeks("stm-pilihNama", rupa.nama);
    setTeks("stm-pilihMeta", meta[p] || "");
    setTeks("stm-laciMutasi", meta.mutasi);
    setTeks("stm-laciBarang", meta.barang);
    const sub = $("stm-kepSub");
    if (sub) sub.textContent = "";

    if (p === "ringkasan") {
      aksi.innerHTML = '<button class="btn btn-outline" onclick="STM.cetakRingkasan()">' +
        '<span class="msym" style="font-size:16px">print</span> Cetak</button>';
    } else if (p === "mutasi") {
      aksi.innerHTML = admin
        ? '<button class="btn btn-outline" onclick="STM.openAddPemasukan()">' +
            '<span class="msym" style="font-size:16px">south_west</span> Restok</button>' +
          '<button class="btn btn-outline" onclick="STM.openAddBantuan()">' +
            '<span class="msym" style="font-size:16px">volunteer_activism</span> Bantuan</button>' +
          '<button class="btn btn-primary" onclick="STM.openAddInternal()">' +
            '<span class="msym" style="font-size:16px">outbox</span> Internal</button>'
        : "";
    } else {
      aksi.innerHTML =
        '<label class="lgk-cari"><span class="msym">search</span>' +
        '<input id="stm-invCari" type="search" placeholder="Cari material\u2026" autocomplete="off" ' +
        'value="' + esc(invCari) + '" oninput="STM.cariInventory(this.value)" aria-label="Cari material"></label>' +
        (admin ? '<button class="btn btn-primary" onclick="STM.openAddItem()">' +
          '<span class="msym" style="font-size:16px">add</span> Tambah</button>' : "");
    }
  }

  function refresh() { invData = []; masukData = null; internalData = null; logData = null; go(page); }

  // ---------------------------------------------------------------------
  // AUTO-SEGARKAN
  // Log Aktivitas mencatat SETIAP perubahan (tambah item, pemasukan,
  // penyaluran, edit). Jadi jumlah baris log + waktu entri teratas sudah
  // cukup jadi sidik jari "ada yang berubah" - cukup satu panggilan ringan,
  // tidak perlu menarik ulang seluruh data untuk sekadar membandingkan.
  //
  // Hanya berjalan selama tampilan Logistik terbuka dan tab sedang dilihat,
  // supaya tidak menambah beban kuota Apps Script saat ditinggal.
  // ---------------------------------------------------------------------
  const JEDA_PANTAU = 120000;
  let jadwalPantau = null;
  let sidikTerakhir = null;

  async function ambilSidik() {
    // Sengaja tidak lewat api(): itu memunculkan notifikasi galat, sedangkan
    // ini pemeriksaan latar belakang yang boleh gagal diam-diam.
    try {
      const res = await fetch(API_URL, {
        method: "POST",
        body: JSON.stringify({ action: "get_log", operator: operatorName() }),
        headers: { "Content-Type": "text/plain;charset=utf-8" }
      });
      const r = await res.json();
      if (r.status !== "success" || !Array.isArray(r.data)) return null;
      const atas = r.data[0];
      return r.data.length + "|" + (atas ? String(atas.Waktu) : "-");
    } catch (e) {
      return null;
    }
  }

  async function periksaPerubahan() {
    if (!isActive() || document.hidden) return;
    const sidik = await ambilSidik();
    if (sidik === null) return;
    if (sidikTerakhir === null) { sidikTerakhir = sidik; return; }  // patokan awal
    if (sidik === sidikTerakhir) return;
    sidikTerakhir = sidik;
    refresh();
    notifySuccess("Data logistik diperbarui.");
  }

  function mulaiPantau() {
    if (jadwalPantau) return;
    sidikTerakhir = null;
    ambilSidik().then(function (s) { sidikTerakhir = s; });
    jadwalPantau = setInterval(periksaPerubahan, JEDA_PANTAU);
  }

  function hentikanPantau() {
    if (jadwalPantau) { clearInterval(jadwalPantau); jadwalPantau = null; }
  }

  // Kembali ke tab setelah ditinggal: periksa saat itu juga, jangan
  // menunggu giliran berikutnya.
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && isActive()) periksaPerubahan();
  });

  async function ensureStarted() {
    if (started) {
      // Kunjungan kedua dan seterusnya. Datanya bisa sudah berubah dari layar
      // lain - misalnya penyaluran lewat panel detail laporan E-JITUPASNA - jadi
      // selalu ditarik ulang. Tanpa ini yang tampil adalah sisa kunjungan
      // pertama, dan stok terlihat seolah belum terpotong.
      //
      // loadInventory() dipanggil terpisah karena pemuat laman hanya
      // mengambil inventori bila invData masih kosong; kalau isinya basi,
      // dia justru memakai yang basi itu.
      await loadInventory();
      go(page);
      return;
    }
    started = true;
    applyRole();
    await loadInventory();
    go(page);
  }

  // =======================================================================
  // RINGKASAN / DASHBOARD
  // =======================================================================
  // Ambang kesiapan, dihitung dalam "berapa rumah lagi yang bisa dilayani".
  // Satuan unit dipakai lama tidak berguna: stok 50 terpal terdengar sedikit
  // padahal cukup untuk 38 rumah, sedangkan 5.000 genteng terdengar banyak
  // padahal hanya cukup untuk 6 rumah.
  // Angka bawaan; admin bisa menggantinya lewat lembar Pengaturan
  // (STM.aturAmbangStok). Karena itu let, bukan const.
  let RUMAH_KRITIS = 10;
  let RUMAH_WASPADA = 25;
  let RUMAH_PENUH = 30;   // panjang penuh bar

  // Nama material di Inventori dan di E-JITUPASNA tidak selalu sama
  // ("Besi 6mm" vs "Besi ø 6 mm"), jadi dijembatani lewat legacySlot().
  function kunciMaterial(nama) {
    try {
      const slot = (typeof legacySlot === "function") ? legacySlot(nama) : null;
      if (slot) return slot.nama;
    } catch (e) {}
    return String(nama == null ? "" : nama).trim();
  }

  // Rata-rata kebutuhan tiap material per rumah, dari laporan E-JITUPASNA.
  // "sampel" = berapa laporan memakai material itu; dipakai untuk menandai
  // angka yang berdiri di atas terlalu sedikit data.
  function rataPemakaian() {
    const jumlah = {}, sampel = {};
    getAllData().forEach(function (lap) {
      if (!lap || !lap.bantuan || typeof lap.bantuan !== "object") return;
      for (const nama in lap.bantuan) {
        const n = parseFloat(lap.bantuan[nama]);
        if (!(n > 0)) continue;
        const k = kunciMaterial(nama);
        jumlah[k] = (jumlah[k] || 0) + n;
        sampel[k] = (sampel[k] || 0) + 1;
      }
    });
    const hasil = {};
    for (const k in jumlah) hasil[k] = { rata: jumlah[k] / sampel[k], sampel: sampel[k] };
    return hasil;
  }

  function statusStok(b) {
    if (b.kapasitas === null) return { k: "n", label: "Belum ada data" };
    const warna = b.kapasitas <= RUMAH_KRITIS ? "k"
                : (b.kapasitas <= RUMAH_WASPADA ? "w" : "a");
    // Rata-rata dari 1-2 laporan terlalu rapuh untuk disebut angka pasti
    if (b.sampel <= 2) return { k: warna, label: "Data tipis" };
    return { k: warna, label: warna === "k" ? "Kritis" : (warna === "w" ? "Waspada" : "Aman") };
  }

  function hitungPapanStok() {
    const pakai = rataPemakaian();

    const baris = invData.filter(it => isAktif(it.Aktif)).map(function (it) {
      const info = pakai[kunciMaterial(it.Nama_Barang)];
      const stok = parseFloat(it.Stok_Akhir) || 0;
      const ada = !!(info && info.rata > 0);
      return {
        nama: it.Nama_Barang,
        satuan: it.Satuan || "",
        stok: stok,
        rata: ada ? info.rata : 0,
        sampel: ada ? info.sampel : 0,
        kapasitas: ada ? Math.floor(stok / info.rata) : null
      };
    });

    // Paling kritis di atas; yang belum ada datanya ditaruh paling bawah
    baris.sort(function (a, b) {
      if (a.kapasitas === null && b.kapasitas === null) return 0;
      if (a.kapasitas === null) return 1;
      if (b.kapasitas === null) return -1;
      return a.kapasitas - b.kapasitas;
    });
    return baris;
  }

  /* ══════════════════════════════════════════════════════════════════
     LAMAN RINGKASAN — lembar kesiapan gudang
     ══════════════════════════════════════════════════════════════════
     Ditata seperti lembar laporan supaya bisa dicetak apa adanya jadi
     lampiran: kepala formulir, pernyataan keadaan dengan KATA-KATA
     (bukan angka telanjang), lalu daftar tally berkolom rata.

     Meterannya beruas - satu ruas satu rumah - jadi panjangnya berarti
     sesuatu. Batang polos yang hanya menyatakan persentase tidak
     menjawab pertanyaan yang sebenarnya dibawa orang ke laman ini:
     "cukup untuk berapa rumah lagi?"
     ══════════════════════════════════════════════════════════════════ */

  /* Material pembatas: yang paling cepat habis DAN datanya cukup tebal.
     Satu atau dua laporan terlalu rapuh untuk dipakai membatasi
     kapasitas seluruh gudang. */
  function pembatas(baris) {
    return baris.filter(function (b) { return b.kapasitas !== null && b.sampel > 2; })[0] || null;
  }

  function kalimatKeadaan(baris) {
    const p = pembatas(baris);
    if (!baris.length) {
      return { judul: "Gudang belum punya material aktif.",
        isi: "Tambahkan material lewat laman Barang agar kesiapannya bisa dihitung." };
    }
    if (!p) {
      return { judul: "Kapasitas gudang belum bisa dihitung.",
        isi: "Rata-rata pemakaian per rumah diambil dari laporan E-JITUPASNA, dan datanya belum cukup. " +
          "Angka akan muncul setelah beberapa penyaluran tercatat." };
    }
    const kritis = baris.filter(function (b) { return b.kapasitas !== null && b.kapasitas <= RUMAH_KRITIS; });
    const ekor = " Dibatasi stok <b>" + esc(p.nama.toLowerCase()) +
      "</b> \u2014 material yang paling cepat habis, bukan yang stoknya paling sedikit." +
      (kritis.length ? " <b>" + kritis.length + "</b> dari " + baris.length + " material perlu restok." : "");
    if (p.kapasitas < 1) return { judul: "Stok gudang tidak cukup untuk satu rumah pun.", isi: ekor };
    return { judul: "Gudang cukup untuk " + p.kapasitas.toLocaleString("id-ID") + " rumah lagi.", isi: ekor };
  }

  function ruasHtml(b, s) {
    const ada = b.kapasitas !== null;
    const lebar = ada ? Math.min(100, Math.max(3, (b.kapasitas / RUMAH_PENUH) * 100)) : 0;
    return '<div class="lgk-ruas" style="--ruas:' + RUMAH_PENUH + '">' +
      (ada ? '<span class="' + s.k + '" style="width:' + lebar + '%"></span>' : "") + "</div>";
  }

  function renderRingkasan(baris) {
    const kal = kalimatKeadaan(baris);
    const judul = $("stm-judul"), sub = $("stm-judul-sub");
    if (judul) judul.textContent = kal.judul;
    if (sub) sub.innerHTML = kal.isi;

    const tgl = $("stm-rTgl"), pet = $("stm-rPetugas"), no = $("stm-rNo");
    const kini = new Date();
    if (tgl) tgl.textContent = fmtDate(kini);
    if (pet) pet.textContent = operatorName();
    if (no) {
      const dua = function (n) { return String(n).padStart(2, "0"); };
      no.textContent = "LOG/R/" + kini.getFullYear() + "/" +
        dua(kini.getMonth() + 1) + "-" + dua(kini.getDate());
    }

    const wrap = $("stm-tally");
    if (!wrap) return;
    if (!baris.length) {
      wrap.innerHTML = '<div class="lgk-kosong">Belum ada material aktif di gudang.</div>';
    } else {
      wrap.innerHTML = baris.map(function (b) {
        const st = statusStok(b);
        const ada = b.kapasitas !== null;
        return '<div class="lgk-trw">' +
          '<div class="c1"><b>' + esc(b.nama) + "</b><s>" +
            (ada ? "~" + satuDesimal(b.rata) + " / rumah" : "belum ada data pemakaian") +
            "</s></div>" +
          '<div class="c2">' + b.stok.toLocaleString("id-ID") + " " + esc(b.satuan) + "</div>" +
          '<div class="c3">' + ruasHtml(b, st) + "</div>" +
          '<div class="c4"><u class="' + st.k + '">' + (ada ? b.kapasitas : "&mdash;") + "</u></div>" +
          '<div class="c5"><span class="lgk-cap ' + st.k + '">' + esc(st.label) + "</span></div>" +
          "</div>";
      }).join("");
    }

    const kaki = $("stm-rKaki");
    if (kaki) {
      kaki.innerHTML = "\u201cCukup untuk\u201d dihitung dari rata-rata pemakaian per rumah pada laporan " +
        "E-JITUPASNA, dibagi stok saat ini. Material yang jarang muncul di laporan ditandai " +
        "\u201cData tipis\u201d agar angkanya tidak dipercaya berlebihan. Jalur penuh = cukup untuk " +
        RUMAH_PENUH + " rumah; tiap ruas satu rumah.";
    }
  }

  async function loadRingkasan() {
    if (!invData.length) await loadInventory();
    if (!bantuanData.length) {
      const r = await api("get_pengeluaran_bantuan");
      if (r.status === "success") bantuanData = r.data || [];
    }
    renderRingkasan(hitungPapanStok());
    setKepala("ringkasan");
  }

  /* Lembar cetak dibangun sendiri, bukan window.print() pada seluruh
     aplikasi: yang perlu tercetak hanya lembarnya, tanpa peta, bilah
     navigasi, dan panel di sekelilingnya. */
  function cetakRingkasan() {
    const baris = hitungPapanStok();
    const kal = kalimatKeadaan(baris);
    const kini = new Date();
    const dua = function (n) { return String(n).padStart(2, "0"); };
    const noLembar = "LOG/R/" + kini.getFullYear() + "/" + dua(kini.getMonth() + 1) + "-" + dua(kini.getDate());
    const tr = baris.map(function (b) {
      const st = statusStok(b);
      const ada = b.kapasitas !== null;
      return "<tr><td><b>" + esc(b.nama) + "</b><br><s>" +
        (ada ? "~" + satuDesimal(b.rata) + " / rumah" : "belum ada data pemakaian") + "</s></td>" +
        "<td class=n>" + b.stok.toLocaleString("id-ID") + " " + esc(b.satuan) + "</td>" +
        "<td class=n>" + (ada ? b.kapasitas : "\u2014") + "</td>" +
        "<td>" + esc(st.label) + "</td></tr>";
    }).join("");

    const html = "<!doctype html><html lang=id><meta charset=utf-8>" +
      "<title>Lembar Kesiapan Gudang " + noLembar + "</title><style>" +
      "@page{size:A4;margin:16mm}" +
      "body{font:12px/1.5 'Plus Jakarta Sans',system-ui,sans-serif;color:#111;margin:0}" +
      "h1{font-size:19px;margin:0 0 4px;letter-spacing:-.01em}" +
      ".kop{display:flex;justify-content:space-between;align-items:flex-start;" +
        "border-bottom:2px solid #111;padding-bottom:9px;margin-bottom:12px}" +
      ".kop .ins{font-size:11px;color:#555;margin-top:3px}" +
      ".form{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;" +
        "border-bottom:1px dashed #bbb;padding-bottom:11px;margin-bottom:13px}" +
      ".fl{font-size:8.5px;letter-spacing:.1em;text-transform:uppercase;color:#777;margin-bottom:3px}" +
      ".fv{font-size:12px;font-weight:700}" +
      ".sorot{margin:0 0 15px}" +
      ".sorot h2{font-size:17px;margin:0 0 5px;letter-spacing:-.01em}" +
      ".sorot p{margin:0;font-size:11.5px;color:#444;max-width:68ch}" +
      "table{width:100%;border-collapse:collapse}" +
      "th{text-align:left;font-size:8.5px;letter-spacing:.1em;text-transform:uppercase;color:#777;" +
        "border-bottom:1px solid #111;padding:7px 8px}" +
      "th.n,td.n{text-align:right}" +
      "td{padding:8px;border-bottom:1px dashed #ccc;font-size:11.5px;vertical-align:top}" +
      "td s{text-decoration:none;font-size:10px;color:#777}" +
      ".kaki{margin-top:14px;font-size:9.5px;color:#666;line-height:1.6}" +
      ".ttd{margin-top:34px;display:flex;justify-content:flex-end}" +
      ".ttd div{width:210px;text-align:center;font-size:11px}" +
      ".ttd .garis{margin-top:52px;border-top:1px solid #111;padding-top:4px}" +
      "</style><body>" +
      "<div class=kop><div><h1>Lembar Kesiapan Gudang Logistik</h1>" +
        "<div class=ins>BPBD Kabupaten Jember</div></div>" +
        "<div style='text-align:right;font-size:11px'>" + esc(noLembar) + "</div></div>" +
      "<div class=form>" +
        "<div><div class=fl>Tanggal</div><div class=fv>" + esc(fmtDate(kini)) + "</div></div>" +
        "<div><div class=fl>Petugas</div><div class=fv>" + esc(operatorName()) + "</div></div>" +
        "<div><div class=fl>Gudang</div><div class=fv>Gudang Utama BPBD</div></div>" +
        "<div><div class=fl>Jumlah material</div><div class=fv>" + baris.length + "</div></div>" +
      "</div>" +
      "<div class=sorot><h2>" + esc(kal.judul) + "</h2><p>" +
        kal.isi.replace(/<\/?b>/g, "") + "</p></div>" +
      "<table><thead><tr><th>Material</th><th class=n>Stok</th>" +
        "<th class=n>Kapasitas (rumah)</th><th>Status</th></tr></thead><tbody>" +
        (tr || "<tr><td colspan=4>Belum ada material aktif.</td></tr>") + "</tbody></table>" +
      "<div class=kaki>\u201cKapasitas\u201d dihitung dari rata-rata pemakaian per rumah pada laporan " +
        "E-JITUPASNA, dibagi stok saat ini. Material bertanda \u201cData tipis\u201d dihitung dari " +
        "dua laporan atau kurang, sehingga angkanya belum dapat dipegang.</div>" +
      "<div class=ttd><div>Mengetahui,<div class=garis>" + esc(operatorName()) + "</div></div></div>" +
      "</body></html>";

    const w = window.open("", "_blank");
    if (!w) { notifyError("Jendela cetak diblokir peramban. Izinkan pop-up untuk mencetak."); return; }
    w.document.write(html);
    w.document.close();
    w.focus();
    /* tunggu fon & tata letak selesai sebelum dialog cetak muncul */
    setTimeout(function () { try { w.print(); } catch (e) {} }, 350);
  }

  // =======================================================================
  // INVENTORI
  // =======================================================================
  async function loadInventory() {
    const r = await api("get_inventory");
    if (r.status !== "success") return;
    // Sampai di sini berarti servernya terjawab - keterangan "tidak
    // terhubung" tidak berlaku lagi dan dicabut tanpa diminta.
    sembunyikanPutus();
    invData = r.data || [];
    /* Setiap penyimpanan (restok, penyaluran, pemakaian internal)
       memanggil loadInventory, jadi di sini satu-satunya tempat yang
       perlu membatalkan singgahan mutasi - kalau tidak, riwayat di
       panel kanan masih menampilkan keadaan sebelum penyimpanan.
       bantuanData TIDAK disentuh: lencana penyaluran di panel laporan
       membacanya serentak, dan jalur simpan bantuan sudah memanggil
       loadBantuan() yang menariknya ulang. */
    masukData = null; internalData = null; logData = null;
    if (page === "barang") renderBarang();
  }

  /* ══════════════════════════════════════════════════════════════════
     LAMAN BARANG — register material + kartu stok
     ══════════════════════════════════════════════════════════════════
     Kiri: register, satu baris per material dengan kode dan meteran
     kesiapan. Kanan: kartu stok material terpilih - persis bentuk kartu
     stok gudang, lengkap dengan kolom Masuk / Keluar / SALDO BERJALAN.

     Saldo berjalan itu yang baru. Tanpa kolom itu orang bisa melihat
     stok sekarang minus, tapi tidak bisa menunjuk SEJAK KAPAN - dan
     tanpa itu tidak ada yang bisa diperbaiki.

     Stok dibaca sebagai "berapa rumah lagi", memakai rata-rata pemakaian
     nyata dari hitungPapanStok() - aturan yang sama dengan papan stok,
     bukan aturan kedua. Tabel lama memakai "stok <= 5" yang ditulis keras
     di kode, sehingga ambang yang diatur admin tidak pernah sampai ke
     sana, dan "5" menyamakan 5 sak semen dengan 5 batang kayu.
     ══════════════════════════════════════════════════════════════════ */
  let invCari = "", invPilih = null;

  function cariInventory(q) {
    invCari = String(q || "").trim().toLowerCase();
    renderBarang();
  }

  /* Kapasitas diambil dari papan stok supaya aturannya satu, bukan dua.
     Papan stok hanya memuat material AKTIF; register memuat semuanya,
     yang nonaktif ditandai redup. */
  function invOlah() {
    const papan = {};
    try { hitungPapanStok().forEach(function (b) { papan[normNama(b.nama)] = b; }); } catch (e) {}
    return invData.map(function (it, n) {
      const b = papan[normNama(it.Nama_Barang)] || null;
      const st = statusStok(b || { kapasitas: null });
      return { it: it, nama: it.Nama_Barang, kode: "M-" + String(n + 1).padStart(2, "0"),
        aktif: isAktif(it.Aktif), stok: Number(it.Stok_Akhir) || 0, satuan: it.Satuan || "",
        kap: b ? b.kapasitas : null, rata: b ? b.rata : 0,
        sampel: b ? b.sampel : 0, k: st.k, label: st.label };
    });
  }

  function ruasBarang(x, kecil) {
    const ada = x.kap !== null;
    const lebar = ada ? Math.min(100, Math.max(3, (x.kap / RUMAH_PENUH) * 100)) : 0;
    return '<div class="lgk-ruas' + (kecil ? " kcl" : "") + '" style="--ruas:' + RUMAH_PENUH + '">' +
      (ada ? '<span class="' + x.k + '" style="width:' + lebar + '%"></span>' : "") + "</div>";
  }

  function renderBarang() {
    const reg = $("stm-regIsi");
    if (!reg) return;
    const semua = invOlah();
    const jml = $("stm-regJml");
    if (jml) jml.textContent = semua.length;

    const tampil = invCari
      ? semua.filter(function (x) { return x.nama.toLowerCase().indexOf(invCari) >= 0; })
      : semua;

    if (!semua.length) {
      reg.innerHTML = '<div class="lgk-kosong">Belum ada material logistik.</div>';
      return renderKartuStok(null);
    }
    if (!tampil.length) {
      reg.innerHTML = '<div class="lgk-kosong">Tidak ada material yang cocok dengan \u201c' +
        esc(invCari) + '\u201d.</div>';
      return renderKartuStok(null);
    }

    /* Pilihan dipertahankan selama materialnya masih tampil; kalau tidak,
       pindah ke yang paling mendesak - bukan dibiarkan kosong. */
    if (!tampil.some(function (x) { return x.nama === invPilih; })) {
      const urut = tampil.slice().sort(function (a, b) {
        return (a.kap === null ? 9999 : a.kap) - (b.kap === null ? 9999 : b.kap);
      });
      invPilih = urut[0].nama;
    }

    reg.innerHTML = tampil.map(function (x) {
      return '<button type="button" class="lgk-it' + (x.aktif ? "" : " mati") +
        (x.nama === invPilih ? " on" : "") + '" onclick="STM.pilihBarang(\'' +
        esc(x.nama).replace(/'/g, "&#39;") + '\')">' +
        '<span class="kd mono">' + x.kode + "</span>" +
        '<span class="tx"><b>' + esc(x.nama) + "</b>" + ruasBarang(x, true) + "</span>" +
        '<span class="kp ' + x.k + '">' + (x.kap === null ? "&mdash;" : x.kap) + "</span></button>";
    }).join("");

    renderKartuStok(tampil.filter(function (x) { return x.nama === invPilih; })[0] || null);
  }

  async function pilihBarang(nama) { invPilih = nama; renderBarang(); }
  /* nama lama dipertahankan: dipanggil dari luar modul */
  function riwayatBarang(nama) { if (page !== "barang") go("barang"); return pilihBarang(nama); }

  function renderKartuStok(x) {
    const el = $("stm-kartuStok");
    if (!el) return;
    if (!x) {
      el.innerHTML = '<div class="lgk-hampa"><div>' +
        '<span class="msym" style="font-size:30px;display:block;margin-bottom:8px">inventory_2</span>' +
        "Pilih satu material di sebelah kiri<br>untuk melihat kartu stoknya.</div></div>";
      return;
    }
    const admin = isAdmin();
    const kol = function (lb, nilai, kelas, satuan) {
      return "<div><div class=\"lgk-fl\">" + lb + '</div><div class="fv' + (kelas ? " " + kelas : "") +
        '">' + nilai + '</div><div class="fs">' + satuan + "</div></div>";
    };
    el.innerHTML =
      '<div class="lgk-kjd"><div><h2>' + esc(x.nama) + "</h2>" +
        '<div class="sub mono">' + x.kode + " \u00b7 satuan " + esc(x.satuan || "-") + " \u00b7 " +
          (x.aktif ? "aktif" : "nonaktif") +
          (x.sampel ? " \u00b7 dipakai di " + x.sampel + " penyaluran" : "") + "</div></div>" +
        (admin ? '<div class="kn">' +
          '<button class="btn btn-outline" onclick="STM.openEditItem(\'' + esc(x.it.ID_Barang) +
            '\')"><span class="msym" style="font-size:16px">edit</span> Ubah</button>' +
          '<button class="btn btn-primary" onclick="STM.openAddPemasukan()">' +
            '<span class="msym" style="font-size:16px">move_to_inbox</span> Restok</button></div>' : "") +
      "</div>" +
      '<div class="lgk-k4">' +
        kol("Stok gudang", x.stok.toLocaleString("id-ID"), x.stok < 0 ? "k" : "", esc(x.satuan)) +
        kol("Kapasitas", x.kap === null ? "&mdash;" : x.kap, x.kap === null ? "n" : x.k,
          x.kap === null ? "belum ada data" : "rumah lagi") +
        kol("Pakai / rumah", x.rata ? "~" + satuDesimal(x.rata) : "&mdash;", "",
          x.rata ? esc(x.satuan) : "belum terpakai") +
        '<div id="stm-ksSaldo">' + kol("Masuk / keluar", "&hellip;", "", "sepanjang catatan") + "</div>" +
      "</div>" +
      ruasBarang(x, false) +
      '<div class="lgk-hr" style="padding-top:14px">Kartu stok<span class="gs"></span>' +
        "<em>saldo berjalan</em></div>" +
      '<div id="stm-ksIsi"><div class="skel" style="height:46px;border-radius:9px;margin-bottom:8px"></div>' +
        '<div class="skel" style="height:46px;border-radius:9px"></div></div>';
    muatKartuStok(x);
  }

  async function muatKartuStok(x) {
    const nama = x.nama;
    try {
      const perlu = [];
      if (masukData === null) perlu.push(api("get_pemasukan").then(function (r) {
        masukData = (r.status === "success" && r.data) ? r.data : [];
      }));
      if (internalData === null) perlu.push(api("get_pengeluaran_internal").then(function (r) {
        internalData = (r.status === "success" && r.data) ? r.data : [];
      }));
      if (!bantuanData.length) perlu.push(api("get_pengeluaran_bantuan").then(function (r) {
        if (r.status === "success") bantuanData = r.data || [];
      }));
      await Promise.all(perlu);
    } catch (e) {}

    /* Pengguna bisa sudah pindah material sementara ini menunggu jaringan;
       jawaban yang basi tidak boleh menimpa yang sedang dilihat. */
    if (invPilih !== nama) return;
    const wadah = $("stm-ksIsi");
    if (!wadah) return;

    const h = saldoBerjalan(nama);
    let msk = 0, klr = 0;
    h.baris.forEach(function (b) { if (b.arah === "masuk") msk += b.jumlah; else klr += b.jumlah; });
    const saldoSel = $("stm-ksSaldo");
    if (saldoSel) {
      saldoSel.innerHTML = '<div class="lgk-fl">Masuk / keluar</div><div class="fv" style="font-size:18px">' +
        '<span style="color:var(--stm-success)">+' + msk.toLocaleString("id-ID") + "</span>" +
        '<span style="color:var(--stm-faint)"> / </span>' +
        '<span style="color:var(--stm-danger)">\u2212' + klr.toLocaleString("id-ID") + "</span></div>" +
        '<div class="fs">' + esc(x.satuan) + ", sepanjang catatan</div>";
    }

    if (!h.baris.length) {
      wadah.innerHTML = '<div class="lgk-kosong">Belum ada pemasukan maupun pengeluaran tercatat ' +
        "untuk material ini.<br>Mutasi akan muncul di sini begitu ada penyaluran atau restok.</div>";
      return;
    }

    wadah.innerHTML =
      '<table class="lgk-ks"><thead><tr><th style="width:86px">Tanggal</th><th>Uraian</th>' +
      '<th class="n" style="width:78px">Masuk</th><th class="n" style="width:78px">Keluar</th>' +
      '<th class="n" style="width:88px">Saldo</th><th style="width:110px"></th></tr></thead><tbody>' +
      h.baris.map(function (b) {
        const masuk = b.arah === "masuk";
        return "<tr>" +
          '<td class="tg mono">' + esc(fmtDate(b.tgl)) + "</td>" +
          '<td class="ur"><b>' + esc(b.judul) + "</b><s>" + esc(b.no) + " \u00b7 " + esc(b.ket) + "</s></td>" +
          '<td class="n ' + (masuk ? "msk" : "kos") + '">' +
            (masuk ? "+" + b.jumlah.toLocaleString("id-ID") : "&mdash;") + "</td>" +
          '<td class="n ' + (masuk ? "kos" : "klr") + '">' +
            (masuk ? "&mdash;" : "\u2212" + b.jumlah.toLocaleString("id-ID")) + "</td>" +
          '<td class="n sld' + (b.saldo < 0 ? " minus" : "") + '">' + b.saldo.toLocaleString("id-ID") + "</td>" +
          '<td><span class="lgk-cap' + (b.auto ? " auto" : "") + '">' + esc(b.cap) + "</span></td></tr>";
      }).join("") +
      "</tbody></table>" +
      '<div class="lgk-kaki" style="padding:11px 0 0">Saldo adalah sisa stok <b>sesudah</b> tiap mutasi, ' +
      "dihitung mundur dari stok sekarang (" + x.stok.toLocaleString("id-ID") + " " + esc(x.satuan) + "). " +
      "Saldo sebelum catatan terlama: <b>" + h.awal.toLocaleString("id-ID") + " " + esc(x.satuan) + "</b>" +
      (h.awal !== 0 ? " \u2014 selisih ini berarti ada stok awal yang tidak pernah tercatat sebagai pemasukan." : "") +
      "</div>";
  }

  async function loadBarang() {
    if (!invData.length) await loadInventory();
    renderBarang();
    setKepala("barang");
  }

  function openAddItem() {
    if (!isAdmin()) return;
    $("stm-modalItemTitle").textContent = "Tambah Item Baru";
    $("stm-itemId").value = "";
    $("stm-itemNama").value = "";
    $("stm-itemSatuan").value = "";
    $("stm-itemStokAwal").value = "0";
    $("stm-groupStokAwal").style.display = "block";
    openModal("stm-modalItem");
  }

  function openEditItem(id) {
    const it = invData.find(x => x.ID_Barang === id);
    if (!it) return;
    $("stm-modalItemTitle").textContent = "Edit Item";
    $("stm-itemId").value = it.ID_Barang;
    $("stm-itemNama").value = it.Nama_Barang;
    $("stm-itemSatuan").value = it.Satuan;
    $("stm-groupStokAwal").style.display = "none";
    openModal("stm-modalItem");
  }

  async function saveItem() {
    const id = $("stm-itemId").value;
    const nama = $("stm-itemNama").value.trim();
    const satuan = $("stm-itemSatuan").value.trim();
    if (!nama || !satuan) return notifyError("Nama dan satuan wajib diisi.");

    const btn = $("stm-btnSaveItem");
    btn.disabled = true;
    let r;
    if (id) {
      r = await api("edit_product", { id_barang: id, nama_barang: nama, satuan: satuan });
    } else {
      r = await api("add_product", { nama_barang: nama, satuan: satuan, stok_awal: Number($("stm-itemStokAwal").value) || 0 });
    }
    btn.disabled = false;

    if (r.status === "success") {
      notifySuccess(r.message);
      closeModal("stm-modalItem");
      await loadInventory();
      segarkanEForm();
    } else notifyError(r.message);
  }

  async function toggleAktif(id, aktifBaru) {
    const r = await api("toggle_aktif", { id_barang: id, aktif: aktifBaru });
    if (r.status === "success") { notifySuccess(r.message); await loadInventory(); segarkanEForm(); }
    else notifyError(r.message);
  }

  // =======================================================================
  // PEMASUKAN
  // =======================================================================
  /* ══════════════════════════════════════════════════════════════════
     LAMAN MUTASI — satu buku besar
     ══════════════════════════════════════════════════════════════════
     Menggantikan empat laman: Pemasukan, Pengeluaran Bantuan,
     Pengeluaran Internal, dan Log Aktivitas. Keempatnya mencatat
     peristiwa dengan bentuk yang sama - kapan, apa, berapa, ke/dari
     siapa - dan hanya berbeda arah dan alasan. Digabung jadi satu lajur
     waktu, urutannya akhirnya benar: restok dan penyaluran di hari yang
     sama tampil bersebelahan, hal yang mustahil ketika keduanya duduk
     di laman terpisah.

     NOMOR URUT, BUKAN NOMOR SURAT. Datanya tidak menyimpan nomor surat
     jalan. Mengarang satu akan menghasilkan angka yang TAMPAK resmi
     padahal tidak ada di berkas mana pun - berbahaya untuk dokumen
     bantuan. Yang dipakai di sini nomor urut dalam deretnya sendiri,
     dihitung dari yang paling tua, dengan awalan jenisnya.
     ══════════════════════════════════════════════════════════════════ */

  const MUT_SISI = { m: "MASUK", b: "KELUAR", i: "INTERNAL", s: "SISTEM" };
  const MUT_NAMA = { m: "Masuk", b: "Bantuan", i: "Internal", s: "Perubahan sistem" };

  function waktuJam(d) {
    const t = new Date(d);
    if (isNaN(t.getTime())) return "";
    return String(t.getHours()).padStart(2, "0") + "." + String(t.getMinutes()).padStart(2, "0");
  }
  function kunciHari(d) {
    const t = new Date(d);
    if (isNaN(t.getTime())) return "x";
    return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") +
      "-" + String(t.getDate()).padStart(2, "0");
  }
  function labelHari(k) {
    const t = new Date(k + "T00:00:00");
    if (isNaN(t.getTime())) return "Tanpa tanggal";
    const kini = new Date(), nol = function (x) { return new Date(x.getFullYear(), x.getMonth(), x.getDate()); };
    const beda = Math.round((nol(kini) - nol(t)) / 864e5);
    const panjang = t.toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
    if (beda === 0) return "Hari ini \u00b7 " + panjang;
    if (beda === 1) return "Kemarin \u00b7 " + panjang;
    return panjang;
  }
  function noUrut(awalan, n) { return awalan + "-" + String(n).padStart(4, "0"); }

  /* Satu angka di belakang koma, ditulis dengan KOMA. Titik dalam
     penulisan Indonesia adalah pemisah ribuan, jadi "823.8" bisa
     terbaca delapan ratus dua puluh tiga ribu delapan. */
  function satuDesimal(n) {
    return (Math.round(Number(n) * 10) / 10).toLocaleString("id-ID",
      { minimumFractionDigits: 0, maximumFractionDigits: 1 });
  }

  /* Nama penerima disamarkan untuk tamu. Dikerjakan di sini - satu tempat,
     saat catatannya dirakit - supaya tidak ada jalur render yang bisa
     terlewat. Server juga menyamarkan untuk permintaan tanpa token sah;
     ini lapisan kedua, bukan penggantinya. */
  function namaPenerima(n) {
    try {
      if (window.rkSamar && rkSamar.aktif && rkSamar.aktif()) return rkSamar.nama(n);
    } catch (e) {}
    return n;
  }
  function naikTgl(a, b) { return new Date(a.Tanggal || a.Waktu) - new Date(b.Tanggal || b.Waktu); }

  /* Satu catatan per REKAMAN (bukan per material): laman ini menjawab
     "apa yang bergerak", bukan "berapa semen tersisa". */
  function mutasiRekam() {
    const out = [];
    (masukData || []).slice().sort(naikTgl).forEach(function (p, n) {
      out.push({ tgl: p.Tanggal, kelas: "m", no: noUrut("MSK", n + 1),
        judul: p.Keterangan || "Pemasukan stok",
        ket: "Diterima " + (p.Operator || "\u2014"),
        barang: p.Nama_Barang || "", jumlah: Number(p.Jumlah) || 0,
        satuan: p.Satuan || "", lain: 0, cap: "Pemasukan", auto: false });
    });
    const dariItems = function (rows, kelas, awalan, judulDari, ketDari, capDari) {
      (rows || []).slice().sort(naikTgl).forEach(function (p, n) {
        const items = parseItems(p.Items_JSON);
        const u = items[0] || {};
        out.push({ tgl: p.Tanggal, kelas: kelas, no: noUrut(awalan, n + 1),
          judul: judulDari(p), ket: ketDari(p),
          barang: u.nama_barang || "", jumlah: Number(u.jumlah) || 0,
          satuan: u.satuan || "", lain: Math.max(0, items.length - 1),
          cap: capDari(p), auto: p.Sumber === "JITUPASNA" });
      });
    };
    dariItems(bantuanData, "b", "BTN",
      function (p) { return namaPenerima(p.Nama_Penerima) || "Penerima bantuan"; },
      function (p) { return (p.Sumber === "JITUPASNA" ? "Dari laporan E-JITUPASNA" : "Input manual") +
        " \u00b7 " + (p.Operator || "\u2014"); },
      function (p) { return p.Sumber === "JITUPASNA" ? "E-JITUPASNA" : "Manual"; });
    dariItems(internalData, "i", "INT",
      function (p) { return p.Keperluan || "Keperluan internal"; },
      function (p) { return "Keperluan kantor \u00b7 " + (p.Operator || "\u2014"); },
      function () { return "Internal"; });
    (logData || []).slice().sort(naikTgl).forEach(function (l, n) {
      out.push({ tgl: l.Waktu, kelas: "s", no: noUrut("SYS", n + 1),
        judul: l.Aksi || "Perubahan sistem",
        ket: (l.Keterangan || "") + (l.Operator || l.Aktor ? " \u00b7 " + (l.Operator || l.Aktor) : ""),
        barang: "", jumlah: 0, satuan: "", lain: 0, cap: "Sistem", auto: false });
    });
    out.sort(function (a, b) { return new Date(b.tgl) - new Date(a.tgl); });
    return out;
  }

  /* Satu catatan per BARIS MATERIAL - dipakai kartu stok di laman Barang. */
  function mutasiBarang(nama) {
    const kunci = normNama(nama);
    const out = [];
    (masukData || []).slice().sort(naikTgl).forEach(function (p, n) {
      if (normNama(p.Nama_Barang) !== kunci) return;
      out.push({ tgl: p.Tanggal, kelas: "m", arah: "masuk", no: noUrut("MSK", n + 1),
        judul: p.Keterangan || "Pemasukan stok", ket: p.Operator || "\u2014",
        jumlah: Number(p.Jumlah) || 0, satuan: p.Satuan || "", cap: "Pemasukan", auto: false });
    });
    const dariItems = function (rows, kelas, awalan, judulDari, capDari) {
      (rows || []).slice().sort(naikTgl).forEach(function (p, n) {
        parseItems(p.Items_JSON).forEach(function (u) {
          if (normNama(u.nama_barang) !== kunci) return;
          out.push({ tgl: p.Tanggal, kelas: kelas, arah: "keluar", no: noUrut(awalan, n + 1),
            judul: judulDari(p), ket: p.Operator || "\u2014",
            jumlah: Number(u.jumlah) || 0, satuan: u.satuan || "",
            cap: capDari(p), auto: p.Sumber === "JITUPASNA" });
        });
      });
    };
    dariItems(bantuanData, "b", "BTN",
      function (p) { return namaPenerima(p.Nama_Penerima) || "Penerima bantuan"; },
      function (p) { return p.Sumber === "JITUPASNA" ? "E-JITUPASNA" : "Manual"; });
    dariItems(internalData, "i", "INT",
      function (p) { return p.Keperluan || "Keperluan internal"; },
      function () { return "Internal"; });
    out.sort(function (a, b) { return new Date(b.tgl) - new Date(a.tgl); });
    return out;
  }

  /* Saldo berjalan: saldo SESUDAH tiap mutasi, dihitung mundur dari stok
     sekarang. Inilah yang membuat orang bisa menunjuk baris mana stok
     mulai minus - pertanyaan yang tidak terjawab oleh daftar mana pun. */
  function saldoBerjalan(nama) {
    const baris = mutasiBarang(nama);
    const it = invData.filter(function (x) { return normNama(x.Nama_Barang) === normNama(nama); })[0];
    let saldo = it ? (Number(it.Stok_Akhir) || 0) : 0;
    baris.forEach(function (b) {
      b.saldo = saldo;
      saldo -= (b.arah === "masuk" ? b.jumlah : -b.jumlah);
    });
    return { baris: baris, awal: saldo };
  }

  /* Titik stok akhir bulan, direka ulang dari saldo berjalan - jadi tidak
     perlu tabel riwayat stok baru di server. */
  function titikBulanan(nama, banyak) {
    const h = saldoBerjalan(nama);
    const kini = new Date(), titik = [];
    for (let k = banyak - 1; k >= 0; k--) {
      const akhir = new Date(kini.getFullYear(), kini.getMonth() - k + 1, 0, 23, 59, 59, 999);
      const b = h.baris.filter(function (x) { return new Date(x.tgl) <= akhir; })[0];
      titik.push({ bulan: akhir, nilai: b ? b.saldo : h.awal });
    }
    return titik;
  }

  function grafikStok(nama) {
    const t = titikBulanan(nama, 6);
    if (!t.length) return "";
    const nilai = t.map(function (x) { return x.nilai; });
    const atas = Math.max.apply(null, nilai), bawah = Math.min.apply(null, nilai.concat([0]));
    const rentang = (atas - bawah) || 1;
    const x0 = 30, x1 = 264, y0 = 10, y1 = 56;
    const px = function (i) { return x0 + (x1 - x0) * (t.length === 1 ? 1 : i / (t.length - 1)); };
    const py = function (v) { return y1 - (y1 - y0) * ((v - bawah) / rentang); };
    const d = t.map(function (p, i) { return (i ? "L" : "M") + px(i).toFixed(1) + " " + py(p.nilai).toFixed(1); }).join(" ");
    const isi = d + " L" + px(t.length - 1).toFixed(1) + " " + y1 + " L" + px(0).toFixed(1) + " " + y1 + " Z";
    const ringkas = function (v) {
      const n = Math.round(v);
      return Math.abs(n) >= 1000 ? (n / 1000).toFixed(1).replace(".", ",") + "rb" : String(n);
    };
    const bln = t.map(function (p, i) {
      if (i !== 0 && i !== Math.floor((t.length - 1) / 2) && i !== t.length - 1) return "";
      return '<text x="' + px(i).toFixed(1) + '" y="70" text-anchor="' +
        (i === 0 ? "start" : (i === t.length - 1 ? "end" : "middle")) + '">' +
        p.bulan.toLocaleDateString("id-ID", { month: "short" }) + "</text>";
    }).join("");
    const akhir = t[t.length - 1].nilai;
    return '<svg class="grafik" viewBox="0 0 268 76" role="img" aria-label="Stok ' + esc(nama) +
      ' enam bulan terakhir">' +
      '<defs><linearGradient id="lgkGrad" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="currentColor" stop-opacity=".38"/>' +
      '<stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>' +
      '<g stroke="var(--stm-container)" stroke-width="1">' +
      '<line x1="' + x0 + '" y1="' + y0 + '" x2="' + x1 + '" y2="' + y0 + '"/>' +
      '<line x1="' + x0 + '" y1="' + y1 + '" x2="' + x1 + '" y2="' + y1 + '"/></g>' +
      '<g fill="var(--stm-faint)" font-size="8" text-anchor="end">' +
      '<text x="' + (x0 - 5) + '" y="' + (y0 + 3) + '">' + ringkas(atas) + "</text>" +
      '<text x="' + (x0 - 5) + '" y="' + (y1 + 3) + '">' + ringkas(bawah) + "</text></g>" +
      '<path d="' + isi + '" fill="url(#lgkGrad)"/>' +
      '<path d="' + d + '" fill="none" stroke="currentColor" stroke-width="2.2" ' +
      'stroke-linejoin="round" stroke-linecap="round"/>' +
      '<circle cx="' + px(t.length - 1).toFixed(1) + '" cy="' + py(akhir).toFixed(1) + '" r="3.2" fill="currentColor"/>' +
      '<g fill="var(--stm-faint)" font-size="8">' + bln + "</g></svg>";
  }

  function renderBento() {
    const el = $("stm-mBento");
    if (!el) return;
    const baris = hitungPapanStok();
    const p = pembatas(baris);
    const sel = function (warna, lb, no, isi, kelas) {
      return '<div class="lgk-sel' + (kelas ? " " + kelas : "") + '">' +
        '<div class="pita" style="background:' + warna + '"></div><div class="dlm">' +
        '<div class="lb">' + lb + '<s class="mono">' + no + "</s></div>" + isi + "</div></div>";
    };

    /* F-01 kapasitas */
    const kapIsi = p
      ? '<div class="bn' + (p.kapasitas <= RUMAH_KRITIS ? " k" : "") + '">' + p.kapasitas + "</div>" +
        '<div class="kt">rumah lagi &mdash; dibatasi stok <b>' + esc(p.nama.toLowerCase()) + "</b></div>"
      : '<div class="bn">&mdash;</div><div class="kt">data pemakaian belum cukup</div>';

    /* F-02 grafik stok material pembatas, direka dari buku besar */
    const grafIsi = p
      ? '<div style="color:var(--stm-danger)">' + grafikStok(p.nama) + "</div>" +
        '<div class="kt" style="margin-top:4px">Stok <b>' + esc(p.nama) + "</b> enam bulan terakhir</div>"
      : '<div class="kt" style="margin-top:14px">Belum ada material pembatas untuk digambar.</div>';

    /* F-03 arah bulan ini, DIBATASI pada material pembatas.
       Menjumlahkan semua material akan menjumlahkan Zak dengan Buah dan
       Batang - angka yang kelihatan rapi tapi tidak berarti apa-apa. */
    let arahIsi;
    if (p) {
      const kini = new Date();
      const bln = mutasiBarang(p.nama).filter(function (x) {
        const d = new Date(x.tgl);
        return !isNaN(d.getTime()) && d.getMonth() === kini.getMonth() && d.getFullYear() === kini.getFullYear();
      });
      let msk = 0, klr = 0;
      bln.forEach(function (x) { if (x.arah === "masuk") msk += x.jumlah; else klr += x.jumlah; });
      const sat = esc(p.satuan || "");
      arahIsi = '<div class="dua">' +
        '<div><b style="color:var(--stm-success)">+' + msk.toLocaleString("id-ID") + "</b><s>" + sat + " masuk</s></div>" +
        '<div><b style="color:var(--stm-danger)">\u2212' + klr.toLocaleString("id-ID") + "</b><s>" + sat + " keluar</s></div></div>" +
        '<div class="kt" style="margin-top:11px">' +
          (msk === 0 && klr === 0 ? "Belum ada pergerakan bulan ini."
            : (msk === 0 ? "Hanya keluar, tidak ada pemasukan bulan ini."
              : "Keluar <b>" + satuDesimal(klr / msk) +
                "\u00d7</b> lipat dibanding masuk.")) +
          " Dihitung untuk <b>" + esc(p.nama.toLowerCase()) + "</b> saja \u2014 menjumlahkan semua material " +
          "berarti menjumlahkan satuan yang berbeda.</div>";
    } else {
      arahIsi = '<div class="kt" style="margin-top:14px">Belum ada material pembatas.</div>';
    }

    el.innerHTML =
      sel("linear-gradient(180deg,var(--stm-primary),var(--stm-primary-hover))",
        "Kapasitas layanan", "F-01", kapIsi) +
      sel("var(--stm-danger)", "Stok \u00b7 6 bulan", "F-02", grafIsi) +
      sel("linear-gradient(180deg,var(--stm-success) 50%,var(--stm-danger) 50%)",
        "Arah bulan ini", "F-03", arahIsi);
  }

  function renderSaringMutasi(rekam) {
    const el = $("stm-mSaring");
    if (!el) return;
    const n = { m: 0, b: 0, i: 0, s: 0 };
    rekam.forEach(function (r) { n[r.kelas]++; });
    const warna = { m: "var(--stm-success)", b: "var(--stm-danger)",
      i: "var(--stm-warning)", s: "var(--stm-faint)" };
    const cip = function (k, teks, w) {
      return '<button type="button" class="lgk-cip' + (mSaring === k ? " on" : "") +
        '" onclick="STM.saringMutasi(\'' + k + '\')">' +
        (w ? '<i style="background:' + w + '"></i>' : '<i style="background:var(--stm-primary)"></i>') +
        teks + "</button>";
    };
    el.innerHTML = cip("semua", "Semua") +
      ["m", "b", "i", "s"].map(function (k) {
        return n[k] ? cip(k, MUT_NAMA[k] + " " + n[k], warna[k]) : "";
      }).join("") +
      '<span class="ss">' + rekam.length + " catatan tercatat</span>";
  }

  function renderMutasi() {
    const wrap = $("stm-mBuku");
    if (!wrap) return;
    const rekam = mutasiRekam();
    renderBento();
    renderSaringMutasi(rekam);

    const tampil = mSaring === "semua" ? rekam
      : rekam.filter(function (r) { return r.kelas === mSaring; });
    if (!tampil.length) {
      wrap.innerHTML = '<div class="lgk-kosong">' +
        (rekam.length ? "Tidak ada catatan pada saringan \u201c" + esc(MUT_NAMA[mSaring] || mSaring) + "\u201d."
          : "Belum ada mutasi tercatat.<br>Pemasukan dan penyaluran akan muncul di sini begitu dicatat.") +
        "</div>";
      return;
    }

    const hari = [];
    const peta = {};
    tampil.forEach(function (r) {
      const k = kunciHari(r.tgl);
      if (!peta[k]) { peta[k] = []; hari.push(k); }
      peta[k].push(r);
    });

    wrap.innerHTML = hari.map(function (k) {
      const isi = peta[k];
      /* Ringkasan hari dihitung sebagai JUMLAH KEJADIAN, bukan jumlah
         satuan: satu hari bisa memuat Zak, Buah, dan Batang sekaligus,
         dan menjumlahkannya menghasilkan angka yang tidak berarti. */
      const nM = isi.filter(function (r) { return r.kelas === "m"; }).length;
      const nK = isi.filter(function (r) { return r.kelas === "b" || r.kelas === "i"; }).length;
      const ring = [];
      if (nM) ring.push(nM + " masuk");
      if (nK) ring.push(nK + " keluar");
      return '<div class="lgk-hr">' + esc(labelHari(k)) + '<span class="gs"></span>' +
        (ring.length ? "<em>" + ring.join(" \u00b7 ") + "</em>" : "") + "</div>" +
        isi.map(barisMutasi).join("");
    }).join("");
  }

  function barisMutasi(r) {
    const keluar = r.kelas === "b" || r.kelas === "i";
    const jumlah = r.kelas === "s"
      ? '<u class="x">&mdash;</u><s>tanpa pergerakan stok</s>'
      : '<u class="' + (keluar ? "t" : "n") + '">' + (keluar ? "\u2212" : "+") +
        r.jumlah.toLocaleString("id-ID") + "</u><s>" + esc(r.satuan) + " " + esc(r.barang) +
        (r.lain ? " +" + r.lain : "") + "</s>";
    return '<div class="lgk-br">' +
      '<div class="sisi ' + r.kelas + '"><span class="ar">' + MUT_SISI[r.kelas] + "</span></div>" +
      '<div class="lgk-sobek"></div>' +
      '<div class="isi">' +
        '<div class="no"><b class="mono">' + r.no + '</b><s class="mono">' + waktuJam(r.tgl) + "</s></div>" +
        '<div class="tx"><b>' + esc(r.judul) + "</b><s>" + esc(r.ket) + "</s></div>" +
        '<div class="jm">' + jumlah + "</div>" +
        '<span class="lgk-cap' + (r.auto ? " auto" : "") + '">' + esc(r.cap) + "</span>" +
      "</div></div>";
  }

  function saringMutasi(k) { mSaring = k; renderMutasi(); }

  async function loadMutasi() {
    if (!invData.length) await loadInventory();
    /* empat sumber ditarik berbarengan, bukan berantai: laman ini dulu
       empat laman, dan menunggunya satu per satu terasa empat kali lama */
    const perlu = [];
    if (masukData === null) perlu.push(api("get_pemasukan").then(function (r) {
      masukData = (r.status === "success" && r.data) ? r.data : [];
    }));
    if (internalData === null) perlu.push(api("get_pengeluaran_internal").then(function (r) {
      internalData = (r.status === "success" && r.data) ? r.data : [];
    }));
    if (!bantuanData.length) perlu.push(api("get_pengeluaran_bantuan").then(function (r) {
      if (r.status === "success") bantuanData = r.data || [];
    }));
    if (logData === null) perlu.push(api("get_log").then(function (r) {
      logData = (r.status === "success" && r.data) ? r.data : [];
    }));
    try { await Promise.all(perlu); } catch (e) {}
    renderMutasi();
    setKepala("mutasi");
  }

  /* ── Pencatatan ──────────────────────────────────────────────────
     Tiga jenis kejadian yang berbeda, jadi tetap tiga formulir. Yang
     dilebur jadi satu hanya CATATANNYA di laman Mutasi, bukan cara
     mencatatnya.
     ──────────────────────────────────────────────────────────────── */

  /* Sesudah menyimpan, data di layar sudah basi. loadInventory() menarik
     stok terbaru sekaligus membatalkan singgahan mutasi; bantuanData
     hanya ditarik ulang kalau yang berubah memang penyaluran bantuan,
     karena lencana penyaluran di panel laporan membacanya serentak. */
  async function segarkanSetelahSimpan(ikutBantuan) {
    await loadInventory();
    if (ikutBantuan) {
      const r = await api("get_pengeluaran_bantuan");
      if (r.status === "success") bantuanData = r.data || [];
    }
    if (page === "ringkasan") loadRingkasan();
    else if (page === "mutasi") loadMutasi();
    else if (page === "barang") renderBarang();
  }

  async function openAddPemasukan() {
    if (!isAdmin()) return;
    if (!invData.length) await loadInventory();
    const sel = $("stm-pmkBarang");
    sel.innerHTML = invData.map(it =>
      '<option value="' + esc(it.ID_Barang) + '">' + esc(it.Nama_Barang) + " (" + esc(it.Satuan) + ")</option>"
    ).join("");
    $("stm-pmkJumlah").value = "";
    $("stm-pmkKeterangan").value = "";
    openModal("stm-modalPemasukan");
  }

  async function savePemasukan() {
    const idBarang = $("stm-pmkBarang").value;
    const jumlah = Number($("stm-pmkJumlah").value);
    const keterangan = $("stm-pmkKeterangan").value.trim();
    if (!idBarang || !jumlah || jumlah <= 0) return notifyError("Pilih barang dan isi jumlah dengan benar.");

    const btn = $("stm-btnSavePemasukan");
    btn.disabled = true;
    const r = await api("add_pemasukan", { id_barang: idBarang, jumlah: jumlah, keterangan: keterangan });
    btn.disabled = false;

    if (r.status === "success") {
      notifySuccess(r.message);
      closeModal("stm-modalPemasukan");
      await segarkanSetelahSimpan(false);
    } else notifyError(r.message);
  }

  async function openAddBantuan() {
    if (!isAdmin()) return;
    if (!invData.length) await loadInventory();
    $("stm-banTitle").textContent = "Input Pengeluaran Bantuan Manual";
    $("stm-banSub").textContent = "Untuk bantuan di luar alur E-JITUPASNA";
    $("stm-banSumber").value = "Manual";
    $("stm-banLaporanId").value = "";
    $("stm-banPenerima").value = "";
    $("stm-banPenerima").readOnly = false;
    const warn = $("stm-banWarnDuplikat");
    warn.style.display = "none";
    $("stm-banItemsWrap").innerHTML = "";
    addItemRow("stm-banItemsWrap");
    openModal("stm-modalBantuan");
  }

  async function saveBantuan() {
    const penerima = $("stm-banPenerima").value.trim();
    const items = collectItemRows("stm-banItemsWrap");
    if (!penerima) return notifyError("Nama penerima wajib diisi.");
    if (!items.length) return notifyError("Tambahkan minimal 1 item dengan jumlah lebih dari 0.");

    const btn = $("stm-btnSaveBantuan");
    btn.disabled = true;
    const r = await api("add_pengeluaran_bantuan", {
      nama_penerima: penerima,
      items: items,
      sumber: $("stm-banSumber").value || "Manual",
      id_laporan_jitupasna: $("stm-banLaporanId").value || "-"
    });
    btn.disabled = false;

    if (r.status === "success") {
      notifySuccess(r.message);
      closeModal("stm-modalBantuan");
      await segarkanSetelahSimpan(true);
      refreshSalurBadge();
    } else notifyError(r.message);
  }

  async function openAddInternal() {
    if (!isAdmin()) return;
    if (!invData.length) await loadInventory();
    $("stm-intKeperluan").value = "";
    $("stm-intItemsWrap").innerHTML = "";
    addItemRow("stm-intItemsWrap");
    openModal("stm-modalInternal");
  }

  async function saveInternal() {
    const keperluan = $("stm-intKeperluan").value.trim();
    const items = collectItemRows("stm-intItemsWrap");
    if (!keperluan) return notifyError("Keperluan wajib diisi.");
    if (!items.length) return notifyError("Tambahkan minimal 1 item dengan jumlah lebih dari 0.");

    const btn = $("stm-btnSaveInternal");
    btn.disabled = true;
    const r = await api("add_pengeluaran_internal", { keperluan: keperluan, items: items });
    btn.disabled = false;

    if (r.status === "success") {
      notifySuccess(r.message);
      closeModal("stm-modalInternal");
      await segarkanSetelahSimpan(false);
    } else notifyError(r.message);
  }

  // =======================================================================
  // BARIS PEMILIH ITEM (dipakai modal Bantuan & Internal)
  // =======================================================================
  function addItemRow(wrapId, preselectId, preJumlah) {
    const wrap = $(wrapId);
    if (!wrap) return;
    const rowId = "stm-row-" + (itemRowCounter++);
    const options = invData
      .filter(it => isAktif(it.Aktif))
      .map(it =>
        '<option value="' + esc(it.ID_Barang) + '"' + (preselectId && preselectId === it.ID_Barang ? " selected" : "") +
        ' data-satuan="' + esc(it.Satuan) + '" data-nama="' + esc(it.Nama_Barang) + '" data-stok="' + esc(it.Stok_Akhir) + '">' +
        esc(it.Nama_Barang) + " (sisa " + esc(it.Stok_Akhir) + " " + esc(it.Satuan) + ")</option>"
      ).join("");

    const div = document.createElement("div");
    div.className = "item-row";
    div.id = rowId;
    div.innerHTML =
      '<select class="form-input row-select">' + options + '</select>' +
      '<input type="number" min="1" class="form-input row-jumlah" placeholder="Jumlah" style="max-width:96px;flex:0 0 96px;" value="' + (preJumlah ? esc(preJumlah) : "") + '">' +
      '<button type="button" class="rm-btn" title="Hapus baris" onclick="STM.removeItemRow(\'' + rowId + '\')"><span class="msym" style="font-size:16px;">delete</span></button>';
    wrap.appendChild(div);
  }

  function removeItemRow(rowId) {
    const el = $(rowId);
    if (el) el.remove();
  }

  function collectItemRows(wrapId) {
    const wrap = $(wrapId);
    const items = [];
    if (!wrap) return items;
    wrap.querySelectorAll(".item-row").forEach(row => {
      const sel = row.querySelector(".row-select");
      const jumlah = Number(row.querySelector(".row-jumlah").value);
      if (sel && sel.value && jumlah > 0) {
        const opt = sel.options[sel.selectedIndex];
        items.push({
          id_barang: sel.value,
          nama_barang: opt.dataset.nama,
          satuan: opt.dataset.satuan,
          jumlah: jumlah
        });
      }
    });
    return items;
  }

  // =======================================================================
  // MODAL HELPER
  // =======================================================================
  function openModal(id) { const el = $(id); if (el) el.classList.add("show"); }
  function closeModal(id) { const el = $(id); if (el) el.classList.remove("show"); }

  // =======================================================================
  // INTEGRASI DENGAN LAPORAN E-JITUPASNA
  // =======================================================================
  // Mencocokkan nama material di laporan E-JITUPASNA dengan item Master_Barang
  function normNama(s) {
    return String(s || "").toLowerCase().replace(/ø/g, "").replace(/[^a-z0-9]/g, "");
  }

  function cariItemInventory(namaMaterial) {
    const target = normNama(namaMaterial);
    if (!target) return null;
    const aktif = invData.filter(it => isAktif(it.Aktif));

    // 1) nama persis
    const persis = aktif.find(it => normNama(it.Nama_Barang) === target);
    if (persis) return persis;

    // 2) lewat tabel alias material lama (mis. "Terpal 3x4m" -> "Terpal 3×4")
    if (typeof legacySlot === "function") {
      const slot = legacySlot(namaMaterial);
      if (slot) {
        const viaAlias = aktif.find(it => {
          const n = normNama(it.Nama_Barang);
          return n === normNama(slot.nama) || slot.alias.indexOf(n) !== -1;
        });
        if (viaAlias) return viaAlias;
      }
    }
    return null;
  }

  function riwayatLaporan(laporanId) {
    if (!laporanId) return [];
    const t = new Date(laporanId).getTime();
    return bantuanData.filter(p => {
      if (!p.ID_Laporan_JITUPASNA || p.ID_Laporan_JITUPASNA === "-") return false;
      const pt = new Date(p.ID_Laporan_JITUPASNA).getTime();
      if (!isNaN(pt) && !isNaN(t)) return Math.abs(pt - t) < 1000;
      return String(p.ID_Laporan_JITUPASNA) === String(laporanId);
    });
  }

  // Dipanggil dari tombol "Salurkan Bantuan" di panel detail laporan
  async function salurkanDariLaporan(idx) {
    if (!isAdmin()) return notifyError("Hanya Admin yang dapat menyalurkan bantuan.");
    const item = getAllData().find(d => d.idx == idx);
    if (!item) return notifyError("Data laporan tidak ditemukan.");

    if (!invData.length) await loadInventory();
    if (!bantuanData.length) {
      const r = await api("get_pengeluaran_bantuan");
      if (r.status === "success") bantuanData = r.data || [];
    }

    $("stm-banTitle").textContent = "Salurkan Bantuan Stimulan";
    $("stm-banSub").textContent = "Stok otomatis terpotong & tercatat dengan sumber E-JITUPASNA";
    $("stm-banSumber").value = "JITUPASNA";
    $("stm-banLaporanId").value = item.timestamp || "";
    $("stm-banPenerima").value = item.nama || "";
    $("stm-banPenerima").readOnly = false;

    // Peringatan bila laporan ini sudah pernah disalurkan
    const sudah = riwayatLaporan(item.timestamp);
    const warn = $("stm-banWarnDuplikat");
    if (sudah.length) {
      warn.style.display = "block";
      warn.innerHTML = "&#9888;&#65039; Laporan ini sudah pernah disalurkan pada " +
        sudah.map(s => fmtDate(s.Tanggal)).join(", ") + ". Pastikan ini bukan input ganda.";
    } else {
      warn.style.display = "none";
    }

    // Prefill item dari rencana bantuan pada laporan
    const wrap = $("stm-banItemsWrap");
    wrap.innerHTML = "";
    let terisi = 0;
    let tidakCocok = [];
    if (item.bantuan && typeof item.bantuan === "object") {
      for (const namaMaterial in item.bantuan) {
        const jumlah = parseFloat(item.bantuan[namaMaterial]) || 0;
        if (jumlah <= 0) continue;
        const found = cariItemInventory(namaMaterial);
        if (found) { addItemRow("stm-banItemsWrap", found.ID_Barang, jumlah); terisi++; }
        else tidakCocok.push(namaMaterial);
      }
    }
    if (!terisi) addItemRow("stm-banItemsWrap");

    if (tidakCocok.length) {
      const info = document.createElement("div");
      info.style.cssText = "font-size:11px;color:var(--stm-warning);font-weight:600;margin-top:6px;";
      info.innerHTML = "Belum ada item inventori yang cocok untuk: " + esc(tidakCocok.join(", ")) +
        ". Tambahkan dulu di tab Inventori bila perlu.";
      wrap.appendChild(info);
    }

    openModal("stm-modalBantuan");
  }

  // Menyisipkan tombol "Salurkan Bantuan" ke panel detail laporan E-JITUPASNA
  function injectSalurButton(data) {
    if (!data || !isAdmin()) return;
    const host = document.getElementById("view-bantuan-" + data.idx);
    if (!host || host.querySelector(".stm-salur-badge")) return;

    // Tombol "Salurkan Bantuan (Potong Stok)" DIHAPUS. Isi laporan sekarang
    // adalah barang yang benar-benar dikirim, dan stok mengikutinya sendiri
    // saat laporan disimpan atau diubah. Langkah penyaluran terpisah hanya
    // akan menghasilkan dua angka yang bisa berbeda untuk hal yang sama.
    const badge = document.createElement("div");
    badge.className = "stm-salur-badge";
    badge.style.cssText = "margin-top:8px;";
    badge.dataset.laporan = data.timestamp || "";
    host.appendChild(badge);
    renderSalurBadge(badge, data.timestamp);
  }

  function renderSalurBadge(badge, laporanId) {
    const rows = riwayatLaporan(laporanId);
    if (!rows.length) { badge.innerHTML = ""; return; }

    // Kotak "Bantuan Stimulan" di atas berisi RENCANA kebutuhan dari e-form.
    // Yang di sini REALISASI penyalurannya. Keduanya sengaja tidak digabung:
    // isinya sering berbeda (disalurkan sebagian, atau menyesuaikan stok),
    // dan Papan Stok ikut bergantung pada perbedaan itu. Menggabungkannya
    // akan membuat rencana terlihat seolah sudah terpenuhi.
    // Satu laporan menghasilkan satu catatan pengeluaran yang isinya selalu
    // sama dengan daftar bantuan tepat di atas kotak ini, jadi tidak ada yang
    // perlu dikatakan lagi - keterangannya cuma mengulang apa yang sudah
    // terbaca. Rinciannya baru ditampilkan kalau catatannya lebih dari satu,
    // yang berarti ada penyaluran manual di luar isi laporan.
    if (rows.length < 2) { badge.innerHTML = ""; return; }

    const daftar = rows.map(function (p) {
      const isi = parseItems(p.Items_JSON).map(function (it) {
        return esc(it.nama_barang) + " " +
          Number(it.jumlah).toLocaleString("id-ID") +
          (it.satuan ? " " + esc(it.satuan) : "");
      }).join(", ");

      return '<div class="rkd-salur-baris">' +
        '<span>' + fmtDate(p.Tanggal) + '</span>' +
        '<b>' + (isi || "-") + '</b>' +
        '</div>';
    }).join("");

    badge.innerHTML =
      '<div class="rkd-salur">' +
        '<div class="rkd-salur-kep">' +
          '<span class="material-symbols-outlined">local_shipping</span>' +
          'Sudah tersalurkan &middot; ' + rows.length + '&times;' +
        '</div>' +
        daftar +
      '</div>';
  }

  function refreshSalurBadge() {
    document.querySelectorAll(".stm-salur-badge").forEach(b => renderSalurBadge(b, b.dataset.laporan));
  }

  // =======================================================================
  // INTEGRASI TAMPILAN DENGAN switchView() E-JITUPASNA
  // =======================================================================
  const ANIM_VISIBLE = ["opacity-100", "scale-100"];
  const ANIM_HIDDEN = ["opacity-0", "scale-95"];
  const TEXT_ACTIVE = ["text-primary", "hover:text-primary", "dark:hover:text-primary"];
  const TEXT_INACTIVE = ["text-gray-500", "dark:text-gray-400", "hover:text-gray-900", "dark:hover:text-gray-100"];

  function isActive() {
    const v = $("logistik-view");
    return !!(v && !v.classList.contains("hidden"));
  }

  function enterView() {
    const logistikView = $("logistik-view");
    if (!logistikView) return;
    // Penanda untuk CSS: navigasi utama disembunyikan, bilah Logistik
    // yang mengambil tempatnya di dasar layar.
    document.body.classList.add("logistik-aktif");

    const dashboardView = $("dashboard-view");
    const reportsView = $("reports-view");
    const weatherFocusView = $("weather-focus-view");
    const floatBtn = $("open-form-btn");
    const scroller = $("main-scroller");

    if (typeof isWeatherMode !== "undefined" && isWeatherMode) {
      isWeatherMode = false;
      if (weatherFocusView) {
        weatherFocusView.classList.remove(...ANIM_VISIBLE);
        weatherFocusView.classList.add(...ANIM_HIDDEN, "hidden");
      }
    }

    if (dashboardView) { dashboardView.classList.add("hidden", ...ANIM_HIDDEN); dashboardView.classList.remove(...ANIM_VISIBLE); }
    if (reportsView) { reportsView.classList.add("hidden", ...ANIM_HIDDEN); reportsView.classList.remove(...ANIM_VISIBLE); }
    const summaryBox = $("summary-box"); if (summaryBox) summaryBox.classList.add("hidden");
    const dashGrid = $("dashboard-grid"); if (dashGrid) dashGrid.classList.add("hidden");
    if (floatBtn) floatBtn.classList.add("hidden");

    if (scroller) { scroller.style.overflowY = "auto"; scroller.style.height = ""; scroller.style.maxHeight = ""; scroller.scrollTop = 0; }

    logistikView.classList.remove("hidden");
    void logistikView.offsetWidth;
    logistikView.classList.remove(...ANIM_HIDDEN);
    logistikView.classList.add(...ANIM_VISIBLE);

    setNav("logistik");
    ensureStarted();
    mulaiPantau();
  }

  function exitView() {
    tutupLaci();
    document.body.classList.remove("logistik-aktif");
    hentikanPantau();
    const logistikView = $("logistik-view");
    if (logistikView) {
      logistikView.classList.add("hidden", ...ANIM_HIDDEN);
      logistikView.classList.remove(...ANIM_VISIBLE);
    }
    const navPill = $("nav-pill");
    if (navPill) navPill.classList.remove("translate-x-[200%]");
    const navLogistik = $("nav-logistik");
    if (navLogistik) { navLogistik.classList.remove(...TEXT_ACTIVE); navLogistik.classList.add(...TEXT_INACTIVE); }
  }

  function setNav(which) {
    const navPill = $("nav-pill");
    const map = { dashboard: $("nav-dashboard"), reports: $("nav-reports"), logistik: $("nav-logistik") };
    for (const k in map) {
      if (!map[k]) continue;
      if (k === which) { map[k].classList.add(...TEXT_ACTIVE); map[k].classList.remove(...TEXT_INACTIVE); }
      else { map[k].classList.remove(...TEXT_ACTIVE); map[k].classList.add(...TEXT_INACTIVE); }
    }
    if (navPill) {
      navPill.classList.remove("hidden", "translate-x-0", "translate-x-full", "translate-x-[200%]");
      navPill.classList.add(which === "logistik" ? "translate-x-[200%]" : (which === "reports" ? "translate-x-full" : "translate-x-0"));
    }
  }

  // Dipanggil tombol panah di bilah Logistik (ponsel). Kembali ke tampilan
  // yang dibuka sebelum masuk Logistik, atau Dashboard sebagai cadangan.
  function kembaliKeUtama() {
    const tujuan = (typeof lastActiveView !== "undefined" && lastActiveView === "reports")
      ? "reports" : "dashboard";
    if (typeof switchView === "function") switchView(tujuan);
  }

  // --- API PUBLIK ---
  return {
    go: go, refresh: refresh, applyRole: applyRole, kembaliKeUtama: kembaliKeUtama,
    pramuat: ensureStarted,
    getInventory: function () { return invData.slice(); },
    ambangStok: function () { return { kritis: RUMAH_KRITIS, waspada: RUMAH_WASPADA, penuh: RUMAH_PENUH }; },
    aturAmbangStok: function (a) {
      if (!a) return;
      const ok = (n) => typeof n === "number" && isFinite(n) && n > 0;
      if (ok(a.kritis)) RUMAH_KRITIS = a.kritis;
      if (ok(a.waspada)) RUMAH_WASPADA = a.waspada;
      if (ok(a.penuh)) RUMAH_PENUH = a.penuh;
      // Gambar ulang laman yang sedang terbuka dari data yang sudah ada,
      // tanpa menarik lagi. Ketiganya menghitung keadaan dari ambang yang
      // sama, jadi kalau tidak digambar ulang warnanya masih memakai
      // ambang lama - persis kesalahan yang dulu membuat ambang admin
      // tidak pernah sampai ke laman Inventori.
      try {
        if (!invData.length) return;
        if (page === "ringkasan") renderRingkasan(hitungPapanStok());
        else if (page === "mutasi") renderMutasi();
        else if (page === "barang") renderBarang();
      } catch (e) {}
    },
    ensureInventory: async function () { if (!invData.length) await loadInventory(); return invData.slice(); },
    openAddItem: openAddItem, openEditItem: openEditItem, saveItem: saveItem, toggleAktif: toggleAktif,
    cariInventory: cariInventory, riwayatBarang: riwayatBarang, pilihBarang: pilihBarang,
    openAddPemasukan: openAddPemasukan, savePemasukan: savePemasukan,
    openAddBantuan: openAddBantuan, saveBantuan: saveBantuan,
    openAddInternal: openAddInternal, saveInternal: saveInternal,
    addItemRow: addItemRow, removeItemRow: removeItemRow,
    openModal: openModal, closeModal: closeModal,
    salurkanDariLaporan: salurkanDariLaporan, injectSalurButton: injectSalurButton,
    saringMutasi: saringMutasi, cetakRingkasan: cetakRingkasan,
    bukaLaci: bukaLaci, pilihLaman: pilihLaman,
    /* Buku besar dibuka apa adanya supaya layar lain (mode saku) tidak
       perlu mengais DOM untuk mendapatkannya. */
    ambilMutasi: async function (kelas) {
      await loadMutasi();
      const r = mutasiRekam();
      return kelas && kelas !== "semua" ? r.filter(function (x) { return x.kelas === kelas; }) : r;
    },
    jumlahPenerima: function () { return bantuanData.length; },
    enterView: enterView, exitView: exitView, isActive: isActive
  };
})();

/* ---------------------------------------------------------------------
   PENYAMBUNGAN KE FUNGSI DASHBOARD E-JITUPASNA (tanpa mengubah kode aslinya)
   --------------------------------------------------------------------- */
/* ---------------------------------------------------------------------
   PRAMUAT DATA LOGISTIK
   Dulu data Logistik baru ditarik saat halamannya dibuka pertama kali,
   jadi selalu ada jeda menunggu jaringan padahal dashboard sudah tampil.

   Sekarang ditarik di latar belakang begitu dashboard selesai memuat.
   Saat Logistik dibuka, isinya sudah tergambar - penyegaran tetap jalan
   tapi tidak lagi menahan tampilan.

   URUTANNYA PENTING, bukan sekadar rapi:
   - Menunggu dashboard dulu karena keduanya menembak Apps Script yang
     sama. Menembak barengan justru memperlambat peta yang lebih dulu
     dilihat orang.
   - WAJIB menunggu allData terisi. Papan Stok menghitung rata-rata
     pemakaian dari laporan E-JITUPASNA; kalau dipanggil sebelum allData
     ada, seluruh material akan tertulis "BELUM ADA DATA".
   --------------------------------------------------------------------- */
(function () {
  let sudahPramuat = false;

  function pramuatLogistik() {
    if (sudahPramuat) return;
    sudahPramuat = true;
    try {
      const p = STM.pramuat();
      if (p && p.catch) p.catch(function (e) { console.warn("[logistik] pramuat gagal:", e.message); });
    } catch (e) {
      console.warn("[logistik] pramuat gagal:", e.message);
    }
  }

  const jaga = setInterval(function () {
    if (typeof allData !== "undefined" && allData && allData.length) {
      clearInterval(jaga);
      // Beri jeda sebentar supaya peta & tabel selesai digambar lebih dulu
      setTimeout(pramuatLogistik, 1200);
    }
  }, 500);

  // Jaring pengaman: kalau data dashboard tak kunjung datang (jaringan buruk
  // atau Apps Script tersendat), Logistik tetap dipramuat supaya tidak ikut
  // tertahan selamanya.
  setTimeout(function () { clearInterval(jaga); pramuatLogistik(); }, 20000);
})();

(function () {
  // 1) switchView: tambah tujuan 'logistik'
  const _origSwitchView = window.switchView;
  window.switchView = function (viewName) {
    if (viewName === "logistik") {
      // Palang tambahan: tamu tidak bisa masuk walau memanggil langsung
      if (typeof isLoggedIn === "undefined" || isLoggedIn !== true) return;
      STM.enterView();
      return;
    }
    if (STM.isActive()) STM.exitView();
    return _origSwitchView.apply(this, arguments);
  };

  // 2) updateAuthUI: role logistik ikut status login E-JITUPASNA
  const _origUpdateAuthUI = window.updateAuthUI;
  if (typeof _origUpdateAuthUI === "function") {
    window.updateAuthUI = function () {
      const r = _origUpdateAuthUI.apply(this, arguments);
      try { STM.applyRole(); } catch (e) { console.error(e); }
      return r;
    };
  }

  // 3) openSidebarWithData: sisipkan tombol "Salurkan Bantuan"
  const _origOpenSidebar = window.openSidebarWithData;
  if (typeof _origOpenSidebar === "function") {
    window.openSidebarWithData = function (data) {
      const r = _origOpenSidebar.apply(this, arguments);
      try { STM.injectSalurButton(data); } catch (e) { console.error(e); }
      return r;
    };
  }

  // 4) toggleWeatherMode: keluar dari tampilan logistik lebih dulu
  const _origToggleWeather = window.toggleWeatherMode;
  if (typeof _origToggleWeather === "function") {
    window.toggleWeatherMode = function () {
      if (typeof isWeatherMode !== "undefined" && !isWeatherMode && STM.isActive()) {
        STM.exitView();
        if (typeof lastActiveView !== "undefined") lastActiveView = "dashboard";
        const dv = document.getElementById("dashboard-view");
        if (dv) dv.classList.remove("hidden");
      }
      return _origToggleWeather.apply(this, arguments);
    };
  }

  // Terapkan role awal setelah halaman siap
  document.addEventListener("DOMContentLoaded", function () {
    try { STM.applyRole(); } catch (e) { console.error(e); }
  });
  if (document.readyState !== "loading") { try { STM.applyRole(); } catch (e) {} }
})();
