
/* ══════════════════════════════════════════════════════════════════════
   SERAH TERIMA TERPAL - disusun di peramban
   ══════════════════════════════════════════════════════════════════════
   Paling sederhana dari semua dokumen surat: SATU lembar, satu halaman.
   Bentuknya seperti lembar pertama Serah Terima Barang, tapi daftar
   materialnya diganti dua baris ukuran terpal.

   Ukuran & jarak diambil dari FORMAT SERAH TERIMA TERPAL.docx:
     halaman  A4, margin 1440 dxa -> area teks 602 px
     huruf    Arial 12 pt
     spasi    gaya Normal w:line="240" = TUNGGAL; yang dilonggarkan:
              nomor surat 3x, "Yang bertanda tangan" 1,5x, baris "Nama"
              tiap pihak 1,15x, "Selanjutnya disebut..." 2x, baris terpal
              1,5x (dan before 200 dxa di baris pertamanya)
     daftar   dua pihak bernomor, dan dua ukuran terpal bernomor sendiri;
              paragrafnya menjorok 540 dxa = 36 px
     tabel    tanda tangan 9026 dxa = 602 px, dua kolom 4513 dxa =
              300,9 px, baris kedua menyatu untuk "Mengetahui"

   Dua hal yang sengaja berbeda dari .docx-nya, mengikuti yang sudah
   disepakati di dokumen lain:
     1. Kelipatan spasi Word jatuh DI BAWAH baris, bukan dibagi rata -
        jadi kelipatannya diterjemahkan jadi margin-bawah.
     2. Balok tanda tangan diberi jarak lebih lega daripada aslinya,
        termasuk sebelum "Mengetahui".

   Dan satu hal yang berbeda atas permintaan: ukuran terpal yang
   jumlahnya NOL tidak ikut dicetak. Di templatenya kedua baris selalu
   ada, sehingga laporan yang cuma menerima 3x4 akan mencetak "Terpal
   dengan ukuran 5 x 6 m sejumlah - buah/lembar" - membingungkan di surat
   yang ditandatangani. Penomorannya ikut merapat sendiri.
   ══════════════════════════════════════════════════════════════════════ */
window.rkDokTerpal = (function () {
  "use strict";

  const A = window.rkDokJitupasna.alat;
  const esc = A.esc, baris = A.baris;

  const TITIK = "……………………………..";
  const KABID_PANJANG = "Ir. Anang Dwi Resdianto, S.T., M.M., M.T.";
  const KABID_PENDEK = "Ir. Anang Dwi R., S.T., M.M., M.T.";
  const NIP_TEKS = "NIP. 19781019 201001 1 005";
  const NIP_ANGKA = "19781019 201001 1 005";

  const GAYA = [
    "*{box-sizing:border-box}",
    "html,body{margin:0;padding:0;background:#fff}",
    "body{font-family:Arial,Helvetica,sans-serif;font-size:12pt;line-height:1.15;color:#111;",
    "  -webkit-print-color-adjust:exact;print-color-adjust:exact}",
    "@page{size:A4;margin:25.4mm}",
    ".kertas{width:602px;margin:0 auto}",
    A.GAYA_KOP,
    /* Kelipatan spasi = ruang DI BAWAH, sebesar (kelipatan - 1) x satu
       baris tunggal (1,15 em). Diawali .kertas supaya lebih khusus
       daripada h1.tajuk{margin:0} dan .nomor-surat{margin:0}. */
    ".kertas .sp115{margin-bottom:0.17em}",
    ".kertas .sp15{margin-bottom:0.58em}",
    ".kertas .sp20{margin-bottom:1.15em}",
    ".kertas .sp30{margin-bottom:2.30em}",
    ".kertas .before200{margin-top:10px}",
    "h1.tajuk{margin:0;text-align:center;font-size:12pt;font-weight:700;",
    "  text-decoration:underline;text-underline-offset:3px;line-height:1.15}",
    ".nomor-surat{text-align:center;margin:0}",
    "p.alinea{margin:0;text-align:justify}",
    "p.rapat{margin:0}",
    "ol.nomor{margin:0;padding:0;list-style:none;counter-reset:n}",
    "ol.nomor > li{counter-increment:n;position:relative;padding-left:36px;",
    "  break-inside:avoid;page-break-inside:avoid}",
    "ol.nomor > li::before{content:counter(n) \".\";position:absolute;left:12px;top:0}",
    ".baris{display:grid;grid-template-columns:var(--lbl,90px) auto 1fr}",
    ".baris > .lbl{white-space:nowrap}",
    ".baris > .ttk{padding-right:6px}",
    ".baris > .isi{min-width:0}",
    /* Balok tanda tangan: sel kiri diawali satu baris kosong supaya
       "Pihak Pertama" sejajar dengan "Pihak Kedua", yang di sel kanan
       didahului baris tanggal. Jaraknya sengaja lebih lega dari aslinya. */
    ".ttd{width:602px;margin-top:1.72em;break-inside:avoid;page-break-inside:avoid}",
    ".ttd-baris{display:grid;grid-template-columns:1fr 1fr}",
    ".ttd-sel{text-align:center}",
    ".ttd-sel .tgl{text-align:right}",
    ".ttd-ruang{height:4.6em}",
    ".ttd-satu{text-align:center;margin-top:1.72em}"
  ].join("\n");

  function balok(kiri, kanan, bawah) {
    const isiSel = function (daftar) {
      return daftar.map(function (b) {
        if (b === null) return '<div class="ttd-ruang"></div>';
        if (b === "") return "<div>&nbsp;</div>";
        if (b && b.tgl) return '<div class="tgl">' + esc(b.tgl) + "</div>";
        return "<div>" + esc(b) + "</div>";
      }).join("");
    };
    return '<div class="ttd"><div class="ttd-baris">' +
      '<div class="ttd-sel">' + isiSel(kiri) + "</div>" +
      '<div class="ttd-sel">' + isiSel(kanan) + "</div></div>" +
      '<div class="ttd-satu">' + isiSel(bawah) + "</div></div>";
  }

  /* Jumlah terpal per ukuran, dari kolom bantuan. */
  function jumlahTerpal(it, nama) {
    if (!it || !it.bantuan || typeof it.bantuan !== "object") return 0;
    const v = parseFloat(it.bantuan[nama]);
    return isFinite(v) && v > 0 ? v : 0;
  }
  function daftarTerpal(it) {
    const item = [];
    const a = jumlahTerpal(it, "Terpal 3x4m");
    const b = jumlahTerpal(it, "Terpal 5x6m");
    if (a > 0) item.push("Terpal dengan ukuran 3 × 4 m sejumlah " + a + " buah/lembar");
    if (b > 0) item.push("Terpal dengan ukuran 5 × 6 m sejumlah " + b + " buah/lembar");
    if (!item.length) return "";
    return '<ol class="nomor before200">' + item.map(function (x) {
      return '<li class="sp15">' + esc(x) + "</li>";
    }).join("") + "</ol>";
  }
  function adaTerpal(it) {
    return jumlahTerpal(it, "Terpal 3x4m") > 0 || jumlahTerpal(it, "Terpal 5x6m") > 0;
  }

  function badan(it) {
    return '<div class="kertas">' + A.KOP +
      '<h1 class="tajuk">BERITA ACARA PENYERAHAN BARANG</h1>' +
      '<div class="nomor-surat sp30">Nomor: ' + esc(it.noBATerpal || "-") + "</div>" +
      '<p class="rapat sp15">Yang bertanda tangan dibawah ini:</p>' +
      '<ol class="nomor">' +
        '<li class="sp20">' + baris("Nama", KABID_PANJANG, "sp115") +
          baris("NIP", NIP_ANGKA) +
          baris("Jabatan", "Kepala Bidang Rehabilitasi dan Rekonstruksi") +
          baris("Alamat", "Jl. Danau Toba No. 16, Tegalgede, Kec. Sumbersari, Kab. Jember") +
          "<div>Selanjutnya disebut sebagai Pihak Pertama (Perwakilan Pemberi Bantuan)</div></li>" +
        '<li class="sp20">' + baris("Nama", it.nama, "sp115") + baris("Alamat", A.alamat(it)) +
          "<div>Selanjutnya disebut sebagai Pihak Kedua (Penerima Bantuan)</div></li>" +
      "</ol>" +
      '<p class="alinea">Pihak Pertama menyerahkan bantuan berupa terpal dan Pihak Kedua telah ' +
        "menerima dari Pihak Pertama dalam keadaan baik berupa:</p>" +
      daftarTerpal(it) +
      balok(["", "Pihak Pertama", null, KABID_PENDEK, NIP_TEKS],
            [{ tgl: "Jember, " + A.tanggalSurat(it) }, "Pihak Kedua", null, TITIK],
            ["Mengetahui,", "Camat/Lurah/Kepala Desa…………….", null, TITIK]) +
      "</div>";
  }

  function html(it) {
    return '<!doctype html><html lang="id"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      "<title>" + esc(namaBerkas(it)) + "</title>" +
      "<style>" + GAYA + "</style></head><body>" + badan(it) +
      "<" + "script>" + A.UKUR + "<" + "/script></body></html>";
  }

  function namaBerkas(it) {
    const bersih = function (s) { return String(s || "").replace(/[\\/:*?"<>|]+/g, " ").trim(); };
    return ["B.A. Penyerahan Terpal", bersih(it.nama) || "Tanpa Nama",
      bersih(A.tanggalSurat(it))].filter(Boolean).join(" - ");
  }

  function cetak(idx) {
    const semua = (typeof allData !== "undefined" && Array.isArray(allData)) ? allData : [];
    const it = semua.find(function (d) { return String(d.idx) === String(idx); });
    if (!it) return;
    let dok;
    try {
      dok = html(it);
    } catch (e) {
      console.error("[dok terpal] gagal menyusun:", e);
      try { customAlert("Dokumen gagal disusun: " + (e && e.message ? e.message : e), "warning"); } catch (x) {}
      return;
    }
    window.rkDokJitupasna.cetakHtml(dok, namaBerkas(it));
  }

  return { cetak: cetak, html: html, namaBerkas: namaBerkas, adaTerpal: adaTerpal };
})();
