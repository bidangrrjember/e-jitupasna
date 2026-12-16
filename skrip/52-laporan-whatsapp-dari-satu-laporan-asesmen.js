
/* ══════════════════════════════════════════════════════════════════════
   LAPORAN WHATSAPP DARI SATU LAPORAN ASESMEN
   ══════════════════════════════════════════════════════════════════════
   Bukan dokumen yang dikecilkan. Dokumen JITUPASNA itu arsip resmi;
   pesan ini dibaca di layar ponsel sambil berdiri. Maka yang dibuang
   bukan isi yang tidak penting, melainkan isi yang fungsinya
   keformalan - penutup, tanda tangan, nomor Romawi.

   Sumber datanya tiga lapis:
     tetap    jenis bencana, alamat, koordinat, nama, status rumah,
              konstruksi, dimensi, jumlah jiwa, rekomendasi, bantuan
     hitungan komponen yang rusak dirakit dari tujuh persentase yang
              selama ini cuma dipakai menghitung nilai kerusakan
     narasi   waktu kejadian, umur, pekerjaan, ruangan, kerugian lain,
              korban, kondisi terkini - diurai AI dari Pengkajian Dampak

   Baris yang datanya tidak ada HILANG, tidak ditulis "-". Nomor
   bagiannya ikut menyesuaikan supaya tidak ada nomor yang bolong.
   ══════════════════════════════════════════════════════════════════════ */
window.rkWaLaporan = (function () {
  "use strict";

  /* Tujuh komponen yang sama dengan kalkulator kerusakan di panel Edit. */
  const KOMPONEN = [
    ["rusakPondasi", "Pondasi"],
    ["rusakRangkaStruktur", "Rangka struktur"],
    ["rusakRangkaAtap", "Rangka atap"],
    ["rusakPenutupAtap", "Penutup atap"],
    ["rusakPlafon", "Plafon"],
    ["rusakDinding", "Dinding"],
    ["rusakLantai", "Lantai"]
  ];
  const SINGKAT = { ringan: "RR", sedang: "RS", berat: "RB" };
  const TITIK = "\u2022 ";

  function teksAman(v) { return String(v == null ? "" : v).trim(); }
  function ada(v) {
    const s = teksAman(v);
    return s !== "" && s !== "-";
  }
  function angka(n) {
    const x = parseFloat(String(n == null ? "" : n).replace(/[^0-9.,-]/g, "").replace(",", "."));
    return isNaN(x) ? null : x;
  }
  function rupiah(n) {
    const x = angka(n);
    if (!x) return "";
    /* Rapat tanpa spasi, mengikuti contoh: Rp15.187.500 */
    return "Rp" + new Intl.NumberFormat("id-ID").format(x);
  }
  function pad3(v) {
    const s = teksAman(v).replace(/^0+/, "");
    return s.length >= 3 ? s : ("00" + s).slice(-3);
  }

  function komponenRusak(it) {
    return KOMPONEN.filter(function (k) { return (angka(it[k[0]]) || 0) > 0; })
      .map(function (k) { return k[1]; });
  }
  function singkatTingkat(v) {
    const s = teksAman(v).toLowerCase();
    for (const k in SINGKAT) if (s.indexOf(k) >= 0) return SINGKAT[k];
    return "";
  }

  /* "Dusun" hanya ditambahkan kalau belum ada penanda jenis jalan di
     depannya - data lapangan memuat "Krajan" maupun "Jl. Melati". */
  function lokasi(it) {
    const alat = window.rkDokJitupasna.alat;
    const sel = [];
    const jd = teksAman(it.jalandusun);
    if (ada(jd)) {
      sel.push(/^(dusun|dsn|jl|jln|jalan|gg|gang|perum|blok|lingk)\b/i.test(jd)
        ? jd : "Dusun " + jd);
    }
    const rtrw = [];
    if (ada(it.rt)) rtrw.push("RT " + pad3(it.rt));
    if (ada(it.rw)) rtrw.push("RW " + pad3(it.rw));
    if (rtrw.length) sel.push(rtrw.join("/"));
    const des = alat.wilayah(it);
    if (ada(des)) sel.push(des);
    if (ada(it.kec)) sel.push("Kec. " + teksAman(it.kec));
    return sel.join(", ");
  }

  /* ── penyusun teks ──────────────────────────────────────────────
     Murni: hanya bergantung pada laporan dan hasil uraian, tidak
     menyentuh DOM - jadi bisa diuji apa adanya. */
  function koordinat(it) {
    return (angka(it.lat) !== null && angka(it.lng) !== null)
      ? Number(it.lat).toFixed(6) + ", " + Number(it.lng).toFixed(6) : "";
  }
  /* Angkanya untuk dicatat, tautannya untuk ditekan - di layar ponsel
     angka saja mati. Bentuk "dir" sama dengan tombol Rute di aplikasi,
     supaya satu laporan tidak mengarah ke dua alamat peta berbeda. */
  function tautanPeta(it) {
    if (angka(it.lat) === null || angka(it.lng) === null) return "";
    return "https://www.google.com/maps/dir/?api=1&destination=" +
      Number(it.lat).toFixed(6) + "," + Number(it.lng).toFixed(6);
  }
  /* "5 x 4,5 m" - koma desimal, sebab angka ini dibaca orang, bukan
     diurai mesin. */
  function ukuran(it) {
    const p = angka(it.panjang), l = angka(it.lebar);
    if (!p || !l) return "";
    const f = function (x) {
      return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(x);
    };
    return f(p) + " x " + f(l) + " m";
  }

  function teks(it, urai) {
    const alat = window.rkDokJitupasna.alat;
    const u = urai || {};
    const w = alat.waktuLaporan(it);
    const keluar = [];

    function butir(label, nilai) {
      return ada(nilai) ? TITIK + label + ": " + teksAman(nilai) : "";
    }
    /* Judul bagian huruf besar tanpa nomor: pesan ini dibaca sekali
       lalu diteruskan, bukan dirujuk per pasal seperti dokumen. */
    function bagian(judul, isi) {
      const hidup = isi.filter(function (x) { return !!x; });
      if (!hidup.length) return;
      keluar.push("*" + judul + "*");
      hidup.forEach(function (x) { keluar.push(x); });
      keluar.push("");
    }

    keluar.push("Kepada Yth.");
    keluar.push("Kepala BPBD Kab. Jember");
    keluar.push("");
    keluar.push("Izin melaporkan hasil asesmen Jitupasna pada " +
      w.hari + ", " + w.tanggal + ", pukul " + w.waktu + ".");
    keluar.push("");

    const jenis = ada(it.bencana)
      ? teksAman(it.bencana) +
        (ada(u.rincianBencana) ? " (" + teksAman(u.rincianBencana) + ")" : "")
      : "";
    bagian("KEJADIAN", [
      butir("Bencana", jenis),
      butir("Waktu", u.waktuKejadian),
      butir("Lokasi", lokasi(it)),
      butir("Koordinat", koordinat(it)),
      tautanPeta(it)
    ]);

    /* "Korban terdampak" di sini berarti rumah tangganya. Ada atau
       tidaknya korban luka/jiwa ditulis terpisah, dan HANYA kalau
       narasi memang menyatakannya. */
    const umur = ada(u.umur)
      ? teksAman(u.umur).replace(/\s*(tahun|thn|th)\.?$/i, "") : "";
    const jiwa = angka(it.jumlahKeluarga);
    bagian("KORBAN TERDAMPAK", [
      butir("Nama", ada(it.nama)
        ? teksAman(it.nama) + (umur ? " (" + umur + " th)" : "") : ""),
      jiwa ? TITIK + "Terdampak: " + jiwa + " jiwa" : "",
      butir("Korban luka/jiwa", u.korban),
      butir("Status", it.statusRumah),
      butir("Pekerjaan", u.pekerjaan)
    ]);

    const komp = komponenRusak(it);
    const dim = ukuran(it);
    let fisik = komp.length ? komp.join(", ") : teksAman(it.bagianRusak);
    if (ada(fisik) && dim) fisik = fisik + " (" + dim + ")";
    else if (!ada(fisik)) fisik = dim;
    const tk = singkatTingkat(it.kerusakan);
    const kategori = ada(it.kerusakan)
      ? teksAman(it.kerusakan) + (tk ? " (" + tk + ")" : "") : "";
    bagian("DAMPAK", [
      butir("Bagian rusak", fisik),
      butir("Ruangan", u.ruangan),
      butir("Konstruksi", it.konstruksi),
      butir("Kategori", kategori),
      butir("Penyebab", u.penyebab),
      butir("Kerugian lain", u.kerugianLain),
      butir("Nilai kerusakan", rupiah(it.nilaiKerusakan)),
      butir("Nilai kerugian", rupiah(it.nilaiKerugian))
    ]);

    bagian("BANTUAN STIMULAN", (window.rkDokJitupasna.bantuan(it) || [])
      .map(function (b, i) {
        return (i + 1) + ". " + String(b).replace(/:\s*/, " \u2014 ");
      }));

    /* Dua bagian terakhir berupa alinea, bukan butir - keduanya kalimat
       utuh, dan titik di depan kalimat panjang justru mengganggu. */
    bagian("KONDISI TERKINI", [ada(u.kondisiTerkini) ? teksAman(u.kondisiTerkini) : ""]);

    /* Narasinya tidak dicetak utuh. Yang muncul cuma intinya, itu pun
       hanya butir yang belum tercakup baris di atas - kalau seluruh isi
       narasi sudah terpakai, bagiannya hilang sendiri. */
    const ringkas = Array.isArray(u.ringkasan) ? u.ringkasan : [];
    bagian("PENGKAJIAN DAMPAK", ringkas.map(function (r) {
      return TITIK + teksAman(r);
    }));

    bagian("REKOMENDASI", (window.rkDokJitupasna.rekomendasi(it.rekomendasi) || [])
      .map(function (r, i) { return (i + 1) + ". " + r; }));

    keluar.push("Demikian dilaporkan, mohon petunjuk. \uD83D\uDE4F\uD83C\uDFFB");
    return keluar.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  /* ── uraian narasi lewat AI ─────────────────────────────────────
     Hasilnya dititipkan pada laporannya sendiri, bersama narasi yang
     melahirkannya: menyusun dua kali dalam satu sesi tidak memanggil
     AI dua kali, dan kalau narasinya disunting, uraian lama otomatis
     dianggap basi. */
  async function uraikan(it) {
    const narasi = teksAman(it.pengkajian);
    if (!narasi) return {};
    if (it.__waUrai && it.__waNarasi === narasi) return it.__waUrai;
    const res = await fetch(DATA_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ mode: "uraiNarasi", narasi: narasi })
    });
    const j = await res.json();
    if (!j || j.status !== "sukses") {
      throw new Error((j && j.message) || "Jawaban layanan tidak dikenali.");
    }
    it.__waUrai = j.urai || {};
    it.__waNarasi = narasi;
    return it.__waUrai;
  }

  function alamatWa(t) {
    return "https://wa.me/?text=" + encodeURIComponent(t);
  }

  /* Teks akhir: diurai dulu kalau ada narasinya, dan kalau penguraian
     gagal laporannya tetap tersusun dari data tetap. Tidak pernah
     mengembalikan kosong. */
  function siapkanTeks(it) {
    return uraikan(it)
      .then(function (urai) { return teks(it, urai); })
      .catch(function (e) {
        console.error("[wa] urai narasi:", e);
        return teks(it, {});
      });
  }

  /* Lapisan tunggu DI DALAM aplikasi. Tab kosong yang menunggu di
     luar sana membingungkan: pengguna melihat halaman putih tanpa
     tahu itu bagian dari aplikasinya. */
  let lapisan = null;

  function tutupMuat() {
    if (!lapisan) return;
    document.removeEventListener("keydown", kunciMuat, true);
    lapisan.remove();
    lapisan = null;
  }
  function kunciMuat(e) {
    if (e.key === "Escape") { e.preventDefault(); tutupMuat(); }
  }

  function bukaMuat() {
    tutupMuat();
    lapisan = document.createElement("div");
    lapisan.id = "rkwa-muat";
    lapisan.innerHTML =
      '<div class="rkwa-tirai"></div>' +
      '<div class="rkwa-kotak" role="status" aria-live="polite">' +
        "<b>Menyiapkan laporan WhatsApp</b>" +
        '<s class="rkwa-tahap">Narasi pengkajian sedang dibaca\u2026</s>' +
        '<div class="rkwa-bilah"></div>' +
        '<button type="button" class="rkwa-lanjut" hidden>Buka WhatsApp</button>' +
        '<button type="button" class="rkwa-batal">Batal</button>' +
      "</div>";
    document.body.appendChild(lapisan);
    document.addEventListener("keydown", kunciMuat, true);
    lapisan.querySelector(".rkwa-tirai").addEventListener("click", tutupMuat);
    lapisan.querySelector(".rkwa-batal").addEventListener("click", tutupMuat);
    return lapisan;
  }

  /* Jalur utama tombol WhatsApp: langsung ke WhatsApp. */
  function kirim(idx) {
    const semua = (typeof allData !== "undefined" && Array.isArray(allData)) ? allData : [];
    const it = semua.find(function (d) { return String(d.idx) === String(idx); });
    if (!it) return;
    if (!window.rkDokJitupasna || !rkDokJitupasna.alat) return;

    /* Tidak ada yang perlu dibaca AI - buka seketika, masih di dalam
       gerakan pengguna, jadi tidak mungkin diblokir. */
    const narasi = teksAman(it.pengkajian);
    if (!narasi || (it.__waUrai && it.__waNarasi === narasi)) {
      window.open(alamatWa(teks(it, it.__waUrai || {})), "_blank", "noopener");
      return;
    }

    const la = bukaMuat();
    siapkanTeks(it).then(function (t) {
      /* Lapisan sudah ditutup pengguna selagi menunggu - jangan
         membuka WhatsApp yang tidak lagi dimintanya. */
      if (lapisan !== la) return;
      let w = null;
      try { w = window.open(alamatWa(t), "_blank", "noopener"); } catch (e) {}
      if (w) { tutupMuat(); return; }
      /* Diblokir. Lapisannya tidak dibubarkan - ia berubah jadi satu
         tombol, dan tekanan pada tombol itu gerakan pengguna baru. */
      const tahap = la.querySelector(".rkwa-tahap");
      const bilah = la.querySelector(".rkwa-bilah");
      const lanjut = la.querySelector(".rkwa-lanjut");
      if (bilah) bilah.remove();
      if (tahap) tahap.textContent = "Laporannya siap. Peramban menahan jendela baru, jadi bukanya perlu satu tekanan lagi.";
      if (lanjut) {
        lanjut.hidden = false;
        lanjut.addEventListener("click", function () {
          window.open(alamatWa(t), "_blank", "noopener");
          tutupMuat();
        });
        lanjut.focus();
      }
    });
  }

  /* ── dialog tinjau ──────────────────────────────────────────────
     Teksnya WAJIB lewat mata manusia dulu: sebagian isinya karangan
     mesin, dan tujuannya meja Kabid. */
  let terbuka = false;

  function buka(idx) {
    if (terbuka) return;
    const semua = (typeof allData !== "undefined" && Array.isArray(allData)) ? allData : [];
    const it = semua.find(function (d) { return String(d.idx) === String(idx); });
    if (!it) return;
    if (!window.rkDokJitupasna || !rkDokJitupasna.alat) return;
    terbuka = true;

    const layar = document.createElement("div");
    layar.id = "rkwa";
    layar.innerHTML =
      '<div class="rkwa-tirai"></div>' +
      '<div class="rkwa-kotak" role="dialog" aria-modal="true" aria-label="Teks laporan WhatsApp">' +
        '<div class="rkwa-kep"><b>Teks laporan WhatsApp</b>' +
          "<s>Tinjau dulu, perbaiki seperlunya, baru salin.</s>" +
          '<div class="rkwa-bilah"></div></div>' +
        '<textarea class="rkwa-isi" spellcheck="false"></textarea>' +
        '<p class="rkwa-nota"></p>' +
        '<div class="rkwa-aksi">' +
          '<button type="button" class="rkwa-batal">Tutup</button>' +
          '<button type="button" class="rkwa-salin">Salin teks</button>' +
          '<button type="button" class="rkwa-kirim">Buka WhatsApp</button>' +
        "</div>" +
      "</div>";
    document.body.appendChild(layar);

    const ta = layar.querySelector(".rkwa-isi");
    const nota = layar.querySelector(".rkwa-nota");
    const bilah = layar.querySelector(".rkwa-bilah");
    const tbSalin = layar.querySelector(".rkwa-salin");
    const tbKirim = layar.querySelector(".rkwa-kirim");
    /* Klik di sini gerakan pengguna yang baru, jadi jendelanya tidak
       diblokir meski teksnya tadi disiapkan lewat panggilan AI. */
    tbKirim.addEventListener("click", function () {
      window.open(alamatWa(ta.value), "_blank", "noopener");
    });
    let disentuh = false;

    ta.value = teks(it, {});
    ta.addEventListener("input", function () { disentuh = true; });

    function tutup() {
      if (!terbuka) return;
      terbuka = false;
      document.removeEventListener("keydown", kunci, true);
      layar.remove();
    }
    function kunci(e) { if (e.key === "Escape") { e.preventDefault(); tutup(); } }
    document.addEventListener("keydown", kunci, true);
    layar.querySelector(".rkwa-tirai").addEventListener("click", tutup);
    layar.querySelector(".rkwa-batal").addEventListener("click", tutup);

    tbSalin.addEventListener("click", function () {
      const isi = ta.value;
      const beres = function () {
        tbSalin.textContent = "Tersalin";
        setTimeout(function () { tbSalin.textContent = "Salin teks"; }, 1600);
        if (typeof showNotification === "function") {
          showNotification("Teks laporan tersalin. Tinggal tempel di WhatsApp.");
        }
      };
      /* navigator.clipboard hanya ada di laman aman; salinan lama tetap
         disediakan supaya berkas lokal dan peramban tua ikut terlayani. */
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(isi).then(beres).catch(salinLama);
      } else salinLama();
      function salinLama() {
        try {
          ta.focus(); ta.select();
          if (document.execCommand("copy")) { beres(); return; }
        } catch (e) {}
        nota.className = "rkwa-nota galat";
        nota.textContent = "Penyalinan otomatis ditolak peramban. Teksnya sudah tersorot - tekan Ctrl+C.";
      }
    });

    if (!teksAman(it.pengkajian)) {
      bilah.remove();
      nota.className = "rkwa-nota";
      nota.textContent = "Laporan ini belum punya narasi Pengkajian Dampak, " +
        "jadi waktu kejadian, korban, dan kondisi terkini belum bisa diisi.";
      return;
    }

    nota.className = "rkwa-nota";
    nota.textContent = "Mengurai narasi Pengkajian Dampak\u2026";
    uraikan(it).then(function (urai) {
      bilah.remove();
      const n = Object.keys(urai || {}).length;
      if (!disentuh) ta.value = teks(it, urai);
      nota.className = "rkwa-nota";
      nota.textContent = n
        ? n + " keterangan terbaca dari narasi. Yang tidak disebut narasi sengaja tidak ditulis."
        : "Narasi tidak menyebut satu pun keterangan tambahan, jadi bagian naratifnya kosong.";
      if (disentuh) {
        nota.textContent += " Teks di bawah tidak diperbarui karena sudah Anda sunting.";
      }
    }).catch(function (e) {
      console.error("[wa] urai narasi:", e);
      bilah.remove();
      nota.className = "rkwa-nota galat";
      nota.textContent = "Narasi tidak bisa diuraikan (" + (e && e.message ? e.message : e) +
        "). Teks di bawah hanya memuat data tetap - bagian naratifnya silakan ditulis sendiri.";
    });
  }

  return { kirim: kirim, buka: buka, teks: teks, uraikan: uraikan,
    tutupMuat: tutupMuat,
    alamatWa: alamatWa, siapkanTeks: siapkanTeks,
    komponenRusak: komponenRusak, lokasi: lokasi };
})();
