
/* ══════════════════════════════════════════════════════════════════════
   LAPORAN MONITORING - disusun di peramban
   ══════════════════════════════════════════════════════════════════════
   Dua halaman teks, tanpa lampiran foto (lampirannya sengaja tidak ikut
   atas permintaan - butir 8 tetap menulis "(terlampir)").

   Susunan dari FORMAT MONITORING.docx:
     I / II / III   bagian utama, upperRoman, teks di 36 px
     1 - 9          sub-butir di bawah "Hasil Monitoring", decimal,
                    teks di 72 px
     butir daun     KOTAK CENTANG, teks di 96 px
     ttd            rata kanan, ditutup "Ttd." - bentuk yang sama dengan
                    dokumen JITUPASNA, bukan tabel dua kolom

   Dua hal yang sengaja berbeda dari .docx-nya:
     1. Butir daun digambar sebagai kotak centang, bukan titik hitam.
        Di Word tidak ada kotak centang yang mudah dipakai sehingga
        diibaratkan titik tebal - memang itu maksudnya.
     2. Area "Catatan" digambar sebagai tiga BARIS TULIS. Di .docx-nya
        itu deretan titik panjang yang mestinya membungkus beberapa
        baris; ditiru apa adanya hasilnya cuma satu baris, karena
        deretan titik tanpa spasi tidak terpotong sebagaimana mestinya.

   "TA <tahun>" di judul dan di badan ikut tahun TANGGAL MONITORING.
   ══════════════════════════════════════════════════════════════════════ */
window.rkDokMonitoring = (function () {
  "use strict";

  const A = window.rkDokJitupasna.alat;
  const esc = A.esc, baris = A.baris;

  const GAYA = [
    "*{box-sizing:border-box}",
    "html,body{margin:0;padding:0;background:#fff}",
    "body{font-family:Arial,Helvetica,sans-serif;font-size:12pt;line-height:1.15;color:#111;",
    "  -webkit-print-color-adjust:exact;print-color-adjust:exact}",
    "@page{size:A4;margin:25.4mm}",
    ".kertas{width:602px;margin:0 auto}",
    A.GAYA_KOP,
    /* Kelipatan spasi = ruang DI BAWAH baris. Diawali .kertas supaya
       lebih khusus daripada h1.tajuk{margin:0}. */
    ".kertas .sp115{margin-bottom:0.17em}",
    ".kertas .sp30{margin-bottom:2.30em}",
    ".kertas .after200{margin-bottom:10px}",
    ".kertas .before200{margin-top:10px}",
    "h1.tajuk{margin:0;text-align:center;font-size:12pt;font-weight:700;",
    "  text-decoration:underline;text-underline-offset:3px;line-height:1.15}",
    "p.alinea{margin:0;text-align:justify}",
    /* I. II. III. - teks di 36 px, nomor menggantung */
    "ol.bagian{margin:0;padding:0;list-style:none;counter-reset:bagian}",
    "ol.bagian > li{counter-increment:bagian;position:relative;padding-left:36px}",
    "ol.bagian > li > .nomor{position:absolute;left:0;top:0;width:30px}",
    "ol.bagian > li > .nomor::after{content:counter(bagian,upper-roman) \".\"}",
    "ol.bagian > li > .kepala{display:block;font-weight:700}",
    /* 1. 2. 3. ... - 36 px lagi ke dalam */
    "ol.butir{margin:0;padding:0;list-style:none;counter-reset:butir}",
    "ol.butir > li{counter-increment:butir;position:relative;padding-left:36px;",
    "  break-inside:avoid;page-break-inside:avoid}",
    "ol.butir > li > .no{position:absolute;left:0;top:0;width:30px}",
    "ol.butir > li > .no::after{content:counter(butir) \".\"}",
    /* butir daun = kotak centang */
    "ul.centang{margin:0;padding:0;list-style:none}",
    "ul.centang > li{position:relative;padding-left:24px}",
    "ul.centang > li::before{content:\"\";position:absolute;left:0;top:0.22em;",
    "  width:11px;height:11px;border:1.2px solid #111;border-radius:1px}",
    ".baris{display:grid;grid-template-columns:var(--lbl,70px) auto 1fr}",
    ".baris > .lbl{white-space:nowrap}",
    ".baris > .ttk{padding-right:6px}",
    ".baris > .isi{min-width:0}",
    ".bt-kolom{display:grid;column-gap:14px;margin-top:2px}",
    /* ruang tulis Catatan */
    ".catatan{margin-top:4px}",
    ".catatan i{display:block;height:1.7em;border-bottom:1px dotted #111}",
    ".ttd{margin-top:16px;text-align:right;break-inside:avoid;page-break-inside:avoid}",
    ".ttd .sela{height:1.15em}",
    ".ttd .sela.lebar{height:2.9em}"
  ].join("\n");

  function centang(daftar) {
    return '<ul class="centang">' + daftar.map(function (x) {
      return '<li class="sp115">' + esc(x) + "</li>";
    }).join("") + "</ul>";
  }
  function daftarBantuan(it) {
    const list = window.rkDokJitupasna.bantuan(it);
    if (!list.length) return "<div>-</div>";
    const sel = list.map(function (b, i) { return "<div>" + (i + 1) + ". " + esc(b) + "</div>"; });
    const kolom = A.kolomkanBantuan(sel);
    return kolom || "<div>" + sel.join("") + "</div>";
  }
  function butir(kepala, isi, kelas) {
    return '<li class="' + (kelas || "sp115") + '"><span class="no"></span>' +
      '<span class="kepala">' + esc(kepala) + "</span>" + (isi || "") + "</li>";
  }

  function badan(it) {
    const tahun = A.tahunMonitoring(it);
    return '<div class="kertas">' + A.KOP +
      '<h1 class="tajuk">LAPORAN HASIL MONITORING DAN EVALUASI BANTUAN STIMULAN BAHAN</h1>' +
      '<h1 class="tajuk sp30">BANGUNAN RUMAH TA ' + esc(tahun) + "</h1>" +
      '<p class="alinea after200">Mohon ijin dengan hormat, dilaporkan kegiatan monitoring ' +
        "penyaluran Bahan Bangunan Rumah sebagai Stimulan tahapan rehabilitasi sebagai berikut:</p>" +
      '<ol class="bagian">' +
        '<li class="sp115"><span class="nomor"></span>' +
          '<span class="kepala">Identitas Penerima Bantuan Stimulan</span>' +
          '<div class="after200">' + baris("Nama", it.nama) +
            baris("Alamat", A.alamat(it)) + "</div></li>" +
        '<li class="sp115"><span class="nomor"></span>' +
          '<span class="kepala">Hasil Monitoring</span>' +
          '<p class="alinea after200">Kegiatan monitoring dan evaluasi rehabilitasi dan/atau ' +
            "rekonstruksi rumah dilaksanakan melalui bantuan stimulan Bahan Bangunan Rumah TA " +
            esc(tahun) + " disampaikan hasil sebagai berikut:</p>" +
          '<ol class="butir">' +
            butir("Pemanfaatan Bahan Bangunan yang telah diserahkan",
              centang(["Sudah dimanfaatkan dengan baik secara keseluruhan",
                       "Dimanfaatkan sebagian", "Belum dimanfaatkan"])) +
            butir("Jenis Bahan Bangunan", daftarBantuan(it), "sp115 before200") +
            butir("Dampak rehabilitasi dan/atau rekonstruksi melalui penyaluran BBR pada perekonomian keluarga",
              centang(["Terdapat dampak", "Tidak terdampak"]), "sp115 before200") +
            butir("Dampak rehabilitasi dan/atau rekonstruksi melalui penyaluran BBR pada psikologi keluarga",
              centang(["Terdapat dampak", "Tidak terdampak"]), "sp115 before200") +
            butir("Dampak rehabilitasi dan/atau rekonstruksi melalui penyaluran BBR pada peningkatan mutu bangunan rumah",
              centang(["Terdapat dampak", "Tidak terdampak"]), "sp115 before200") +
            butir("Pelaksanaan dilaksanakan melalui:",
              centang(["Swakelola mandiri / keluarga",
                       "Penyelesaian bersama dengan pihak lainnya", "Lainnya"]), "sp115 before200") +
            butir("Kendala pada saat rehabilitasi dan/atau rekonstruksi rumah",
              centang(["Terdapat kendala", "Tidak terdapat kendala"]), "sp115 before200") +
            butir("Foto / dokumentasi akhir rehabilitasi dan/atau rekonstruksi rumah melalui BBR stimulan (terlampir)",
              "", "sp115 before200 after200") +
            butir("Catatan:", '<div class="catatan"><i></i><i></i><i></i></div>',
              "sp115 before200 after200") +
          "</ol></li>" +
        '<li class="sp115"><span class="nomor"></span>' +
          '<span class="kepala">Penutup</span>' +
          "<div>Demikian untuk menjadi periksa.</div>" +
          '<div class="ttd">' +
            "<div>Jember, " + esc(A.tanggalMonitoring(it)) + "</div>" +
            '<div class="sela"></div>' +
            "<div>Dilaporkan oleh,</div>" +
            "<div>Bidang Rehabilitasi dan Rekonstruksi BPBD Kabupaten Jember</div>" +
            '<div class="sela lebar"></div>' +
            "<div>Ttd.</div>" +
          "</div></li>" +
      "</ol></div>";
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
    return ["Laporan Monitoring", bersih(it.nama) || "Tanpa Nama",
      bersih(A.tanggalMonitoring(it))].filter(Boolean).join(" - ");
  }

  function cetak(idx) {
    const semua = (typeof allData !== "undefined" && Array.isArray(allData)) ? allData : [];
    const it = semua.find(function (d) { return String(d.idx) === String(idx); });
    if (!it) return;
    let dok;
    try {
      dok = html(it);
    } catch (e) {
      console.error("[dok monitoring] gagal menyusun:", e);
      try { customAlert("Dokumen gagal disusun: " + (e && e.message ? e.message : e), "warning"); } catch (x) {}
      return;
    }
    window.rkDokJitupasna.cetakHtml(dok, namaBerkas(it));
  }

  return { cetak: cetak, html: html, namaBerkas: namaBerkas };
})();
