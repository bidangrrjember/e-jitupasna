
/* ══════════════════════════════════════════════════════════════════════
   SERAH TERIMA BARANG - disusun di peramban
   ══════════════════════════════════════════════════════════════════════
   Satu perintah menghasilkan DUA lembar, sesuai isi FORMAT SERAH TERIMA
   BARANG.docx (tiga sectPr, dua bagian berisi):
     1. BERITA ACARA PENYERAHAN BARANG
        ttd Kabid (Pihak Pertama) + korban (Pihak Kedua),
        diketahui Camat/Lurah/Kepala Desa - dibiarkan kosong bertitik
     2. SURAT PERNYATAAN TANGGUNG JAWAB PENYELESAIAN REHABILITASI
        DAN REKONSTRUKSI RUMAH PASCA BENCANA
        yang menyatakan kosong bertitik; yang mengetahui justru Kabid

   Ukuran dan jarak barisnya dicocokkan dengan PDF hasil Word dari berkas
   formatnya sendiri, bukan dikira-kira:
     halaman  A4, margin 1440 dxa -> area teks 602 px
     huruf    Arial 12 pt
     spasi    gaya Normal w:line="240" = TUNGGAL; beberapa paragraf
              dilonggarkan 276/360/480/720 dxa
     tabel    9026 dxa = 602 px, dua kolom sama besar 300,9 px, baris
              kedua menyatu
     daftar   dua pihak bernomor, paragrafnya menjorok 540 dxa = 36 px

   PENTING: pada "Multiple line spacing" Word menaruh kelebihan spasinya
   DI BAWAH baris, bukan dibagi rata atas-bawah seperti line-height CSS.
   Karena itu kelipatannya di sini diterjemahkan jadi MARGIN-BAWAH dan
   line-height tetap tunggal. Versi pertama saya membaginya rata, dan
   hasilnya dua jarak justru terbalik dari aslinya.
   ══════════════════════════════════════════════════════════════════════ */
window.rkDokSerah = (function () {
  "use strict";

  const A = window.rkDokJitupasna.alat;
  const esc = A.esc, baris = A.baris;

  const TITIK = "……………………………..";
  /* cukup panjang untuk memenuhi kolom mana pun, sisanya dipotong */
  const TITIK_PANJANG = new Array(14).join("……………");
  const KABID_PANJANG = "Ir. Anang Dwi Resdianto, S.T., M.M., M.T.";
  const KABID_PENDEK = "Ir. Anang Dwi R., S.T., M.M., M.T.";
  const NIP_TEKS = "NIP. 19781019 201001 1 005";
  const NIP_ANGKA = "19781019 201001 1 005";

  const GAYA = [
    "*{box-sizing:border-box}",
    "html,body{margin:0;padding:0;background:#fff}",
    /* line-height TUNGGAL; kelipatan spasi jadi margin-bawah di bawah ini */
    "body{font-family:Arial,Helvetica,sans-serif;font-size:12pt;line-height:1.15;color:#111;",
    "  -webkit-print-color-adjust:exact;print-color-adjust:exact}",
    "@page{size:A4;margin:25.4mm}",
    ".kertas{width:602px;margin:0 auto}",
    ".kertas + .kertas{break-before:page;page-break-before:always}",
    A.GAYA_KOP,
    /* Kelipatan spasi = ruang DI BAWAH, sebesar (kelipatan - 1) x satu
       baris tunggal (1,15 em). Diawali .kertas supaya lebih khusus
       daripada aturan seperti h1.tajuk{margin:0} - tanpa itu kelas ini
       kalah dan diam-diam tidak berlaku sama sekali. */
    ".kertas .sp115{margin-bottom:0.17em}",   /* w:line 276 */
    ".kertas .sp15{margin-bottom:0.58em}",    /* w:line 360 */
    ".kertas .sp20{margin-bottom:1.15em}",    /* w:line 480 */
    ".kertas .sp30{margin-bottom:2.30em}",    /* w:line 720 */
    ".kertas .after200{margin-bottom:10px}",  /* w:after 200 dxa */
    ".kertas .before200{margin-top:10px}",    /* w:before 200 dxa */
    "h1.tajuk{margin:0;text-align:center;font-size:12pt;font-weight:700;",
    "  text-decoration:underline;text-underline-offset:3px;line-height:1.15}",
    ".nomor-surat{text-align:center;margin:0}",
    "p.alinea{margin:0;text-align:justify}",
    "p.rapat{margin:0}",
    "ol.pihak{margin:0;padding:0;list-style:none;counter-reset:pihak}",
    "ol.pihak > li{counter-increment:pihak;position:relative;padding-left:36px;",
    "  break-inside:avoid;page-break-inside:avoid}",
    "ol.pihak > li::before{content:counter(pihak) \".\";position:absolute;left:12px;top:0}",
    /* Titik dua di kolomnya sendiri supaya baris sambungan dari isi yang
       panjang lurus dengan kata pertamanya - perbaikan yang sama dengan
       dokumen JITUPASNA. (Di .docx aslinya baris sambungan justru balik
       ke tepi kiri blok.) */
    ".baris{display:grid;grid-template-columns:var(--lbl,90px) auto 1fr}",
    ".baris > .lbl{white-space:nowrap}",
    ".baris > .ttk{padding-right:6px}",
    ".baris > .isi{min-width:0}",
    /* Isian bertitik: titiknya memenuhi sampai tepi kanan, seperti aslinya. */
    ".baris > .isi.titik{overflow:hidden;white-space:nowrap}",
    ".blok-korban{margin-left:18px}",         /* w:ind left=270 dxa */
    ".bt{margin:0}",
    ".bt.menjorok{margin-left:42px}",         /* w:ind left=630 dxa */
    ".bt-kolom{display:grid;column-gap:14px}",
    /* Balok tanda tangan: sel kiri diawali satu baris kosong supaya
       "Pihak Pertama" sejajar dengan "Pihak Kedua", yang di sel kanan
       didahului baris tanggal. */
    /* Diberi jarak satu setengah baris dari teks di atasnya. Di .docx
       aslinya jaraknya cuma ~8 px (diukur dari posisi paragraf di Word),
       dan baris "Jember, <tanggal>" jadi menempel pada alinea penutup.
       Ini memang SENGAJA lebih lega daripada aslinya. */
    ".ttd{width:602px;margin-top:1.72em;break-inside:avoid;page-break-inside:avoid}",
    ".ttd-baris{display:grid;grid-template-columns:1fr 1fr}",
    ".ttd-sel{text-align:center}",
    ".ttd-sel .tgl{text-align:right}",
    ".ttd-ruang{height:4.6em}",               /* empat paragraf kosong */
    /* Tempat tanda tangan KETIGA ("Mengetahui") dipisahkan dari dua yang
       di atasnya. Di aslinya jaraknya cuma ~15 px sehingga ketiganya
       terbaca seperti satu balok; ini juga sengaja lebih lega. */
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

  function daftarBantuan(it, kelas) {
    const list = window.rkDokJitupasna.bantuan(it);
    if (!list.length) return "";
    const sel = list.map(function (b, i) {
      return '<div class="bt-baris">' + (i + 1) + ". " + esc(b) + "</div>";
    });
    const kolom = A.kolomkanBantuan(sel);
    return '<div class="bt ' + (kelas || "") + '">' + (kolom || sel.join("")) + "</div>";
  }

  /* ── lembar 1: BERITA ACARA PENYERAHAN BARANG ────────────────────
     Nomor suratnya dicetak UTUH apa adanya dari Register, bukan dibungkus
     pola 640/.../416/2026 seperti di templatenya - sama dengan dokumen
     Perintah Pengiriman, supaya satu kolom Register berlaku sama di
     semua dokumen. */
  function beritaAcara(it) {
    return '<div class="kertas">' + A.KOP +
      '<h1 class="tajuk">BERITA ACARA PENYERAHAN BARANG</h1>' +
      '<div class="nomor-surat sp30">Nomor: ' + esc(it.noBAPenyerahan || "-") + "</div>" +
      '<p class="rapat sp15">Yang bertanda tangan dibawah ini:</p>' +
      '<ol class="pihak">' +
        '<li class="sp20">' + baris("Nama", KABID_PANJANG, "sp115") +
          baris("NIP", NIP_ANGKA) +
          baris("Jabatan", "Kepala Bidang Rehabilitasi dan Rekonstruksi") +
          baris("Alamat", "Jl. Danau Toba No. 16, Tegalgede, Kec. Sumbersari, Kab. Jember") +
          "<div>Selanjutnya disebut sebagai Pihak Pertama (Perwakilan Pemberi Bantuan)</div></li>" +
        '<li class="sp20">' + baris("Nama", it.nama, "sp115") + baris("Alamat", A.alamat(it)) +
          "<div>Selanjutnya disebut sebagai Pihak Kedua (Penerima Bantuan)</div></li>" +
      "</ol>" +
      '<p class="alinea">Pihak Pertama menyerahkan bantuan berupa Bahan Bangunan Rumah Tahun ' +
        "Anggaran " + esc(A.tahunAnggaran(it)) + " dan Pihak Kedua telah menerima dari Pihak " +
        "Pertama dalam keadaan baik berupa:</p>" +
      '<div class="before200">' + daftarBantuan(it, "") + "</div>" +
      balok(["", "Pihak Pertama", null, KABID_PENDEK, NIP_TEKS],
            [{ tgl: "Jember, " + A.tanggalSurat(it) }, "Pihak Kedua", null, TITIK],
            ["Mengetahui,", "Camat/Lurah/Kepala Desa…………….", null, TITIK]) +
      "</div>";
  }

  /* ── lembar 2: SURAT PERNYATAAN TANGGUNG JAWAB ─────────────────── */
  function suratPernyataan(it) {
    return '<div class="kertas">' + A.KOP +
      '<h1 class="tajuk">SURAT PERNYATAAN TANGGUNG JAWAB PENYELESAIAN REHABILITASI</h1>' +
      '<h1 class="tajuk sp30">DAN REKONSTRUKSI RUMAH PASCA BENCANA</h1>' +
      '<p class="rapat">Yang bertanda tangan dibawah ini saya:</p>' +
      baris("Nama", TITIK_PANJANG, "", true) +
      baris("Instansi", TITIK_PANJANG, "", true) +
      baris("Jabatan", TITIK_PANJANG, "after200", true) +
      '<p class="alinea after200">Dengan ini menyatakan bersedia bertanggung jawab terhadap ' +
        "penyelesaian program rehabilitasi perbaikan rumah pasca bencana melalui upaya " +
        "monitoring dan penyelesaian secara swadaya desa maupun secara gotong royong yang " +
        "sesuai dengan pengamalan nilai–nilai Pancasila terhadap korban bencana alam yang " +
        "namanya tertera dibawah ini:</p>" +
      '<div class="blok-korban">' + baris("Nama", it.nama) +
        baris("Alamat", A.alamat(it), "after200") + "</div>" +
      '<p class="rapat blok-korban">Bantuan yang diterima:</p>' +
      '<div class="after200">' + daftarBantuan(it, "menjorok") + "</div>" +
      '<p class="alinea">Demikian surat pernyataan pertanggungjawaban pemantauan ini saya buat ' +
        "dengan penuh kesadaran tanpa ada tekanan dan paksaan dari pihak manapun juga.</p>" +
      balok(["", "Pihak Pertama", null, TITIK],
            [{ tgl: "Jember, " + A.tanggalSurat(it) }, "Pihak Kedua", null, TITIK],
            ["Mengetahui,", "Kepala Bidang Rehabilitasi dan Rekonstruksi BPBD Kabupaten Jember",
             null, KABID_PANJANG, NIP_TEKS]) +
      "</div>";
  }

  function html(it) {
    return '<!doctype html><html lang="id"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      "<title>" + esc(namaBerkas(it)) + "</title>" +
      "<style>" + GAYA + "</style></head><body>" +
      beritaAcara(it) + suratPernyataan(it) +
      "<" + "script>" + A.UKUR + "<" + "/script></body></html>";
  }

  function namaBerkas(it) {
    const bersih = function (s) { return String(s || "").replace(/[\\/:*?"<>|]+/g, " ").trim(); };
    return ["Serah Terima Barang", bersih(it.nama) || "Tanpa Nama",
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
      console.error("[dok serah] gagal menyusun:", e);
      try { customAlert("Dokumen gagal disusun: " + (e && e.message ? e.message : e), "warning"); } catch (x) {}
      return;
    }
    window.rkDokJitupasna.cetakHtml(dok, namaBerkas(it));
  }

  return { cetak: cetak, html: html, namaBerkas: namaBerkas };
})();
