
/* ══════════════════════════════════════════════════════════════════════
   PERINTAH PENGIRIMAN BARANG - disusun di peramban
   ══════════════════════════════════════════════════════════════════════
   Satu perintah menghasilkan TIGA lembar, karena memang begitu isi
   FORMAT PERINAH PENGIRIMAN BARANG.docx (tiga bagian, dipisah pemutus
   bagian - 4 sectPr - bukan pemutus halaman):
     1. NOTA DINAS      Kabid RR  -> Kepala BPBD   (ttd Kabid)
     2. SURAT PERINTAH  Kepala BPBD -> rekanan     (ttd Kepala Badan)
     3. LAMPIRAN SURAT  daftar material            (ttd Kepala Badan)

   Ukurannya diambil dari XML-nya, bukan dikira-kira dari rupa cetakan:
     halaman  A4, margin 1440 dxa (25,4 mm) empat sisi -> teks 602 px
     huruf    Arial 12 pt (w:rFonts ascii="Arial"; tanpa w:sz di badan,
              jadi ikut docDefaults 12 pt)
     kop      tabel 9782 dxa = 652 px, menjorok -431 dxa = -29 px,
              sel logo 1844 dxa = 123 px, sel tulisan 7938 dxa = 529 px;
              "PEMERINTAH KABUPATEN JEMBER" 14 pt TEBAL (di format
              JITUPASNA baris ini TIDAK tebal - memang beda berkas),
              "BADAN PENANGGULANGAN BENCANA DAERAH" 16 pt tebal
     data     tabel dua kolom 191 px + 415 px, menjorok -6 px
     ttd      Nota Dinas: sel kiri 263 px + sel kanan 337 px;
              Surat & Lampiran: sel kiri 225 px + sel kanan 375 px;
              isinya rata KIRI di dalam selnya, bukan rata kanan
     alinea   baris pertama menjorok 720 dxa = 48 px, rata kiri-kanan

   Yang sengaja TIDAK ditiru: di .docx-nya kolom "Kepada / Dari /
   Tanggal" dibuat dengan tombol Tab - satu tab untuk label panjang, dua
   untuk label pendek - sehingga titik duanya tidak benar-benar lurus.
   Di sini dipakai kolom tetap, sama seperti yang sudah disepakati di
   dokumen JITUPASNA.
   ══════════════════════════════════════════════════════════════════════ */
window.rkDokKirim = (function () {
  "use strict";

  const A = window.rkDokJitupasna.alat;
  const esc = A.esc, ada = A.ada;

  /* Rekanan tertulis mati di templatenya. Ditaruh di sini sebagai satu
     tetapan supaya gampang diubah kalau nanti rekanannya berganti. */
  const REKANAN = "CV Eka Pratama";
  const KABID = ["Kepala Bidang Rehabilitasi dan Rekonstruksi", "BPBD Kabupaten Jember",
    null, "Ir. Anang Dwi Resdianto, S.T., M.M., M.T.", "NIP. 19781019 201001 1 005"];
  const KEPALA = ["Kepala Badan Penanggulangan Bencana Daerah", "Kabupaten Jember",
    null, "Dr. Drs. Edy Budi Susilo, M.Si.", "Pembina Utama Muda (IV/c)",
    "NIP. 19681214 198809 1 001"];

  const GAYA = [
    "*{box-sizing:border-box}",
    "html,body{margin:0;padding:0;background:#fff}",
    "body{font-family:Arial,Helvetica,sans-serif;font-size:12pt;line-height:1.45;color:#111;",
    "  -webkit-print-color-adjust:exact;print-color-adjust:exact}",
    "@page{size:A4;margin:25.4mm}",
    ".kertas{width:602px;margin:0 auto}",
    ".kertas + .kertas{break-before:page;page-break-before:always}",
    /* Kop yang SAMA dengan dokumen JITUPASNA - satu sumber di modul itu.
       Berkas format surat ini sebenarnya berkop sedikit berbeda (652 px,
       menjorok -29 px, baris pertama tebal), tapi itu ketidakseragaman
       berkas sumbernya saja; satu kantor berkop satu. */
    A.GAYA_KOP,
    "h1.tajuk{margin:0 0 14px;text-align:center;font-size:12pt;font-weight:700;",
    "  text-decoration:underline;text-underline-offset:3px}",
    "h2.tajuk-tbl{margin:14px 0 10px;text-align:center;font-size:12pt;font-weight:700}",
    /* Titik dua berdiri di kolomnya sendiri supaya baris sambungan dari
       isi yang panjang lurus dengan kata pertamanya, bukan dengan titik
       duanya. */
    ".baris{display:grid;grid-template-columns:var(--lbl,120px) auto 1fr}",
    ".baris > .lbl{white-space:nowrap}",
    ".baris > .ttk{padding-right:6px}",
    /* TIDAK rata kiri-kanan: di .docx-nya hanya paragraf badan yang
       w:jc="both", bukan isi sel tabel. Kalau dipaksa, alamat yang
       membungkus jadi melar jarak katanya. */
    ".baris > .isi{min-width:0}",
    ".baris.tebal{font-weight:700}",
    /* Lebar tabel data sudah ditetapkan .docx-nya, jadi tidak ikut diukur
       dari labelnya seperti blok kepala surat. */
    ".data{margin:8px 0 8px -6px;break-inside:avoid;page-break-inside:avoid}",
    ".data .baris{grid-template-columns:191px auto 1fr}",
    "p.alinea{margin:0 0 8px;text-align:justify;text-indent:48px}",
    "p.rapat{margin:0 0 2px}",
    ".tanggal-kanan{text-align:right;margin-bottom:10px}",
    ".tujuan{margin:14px 0 0}",
    ".tujuan .tempat{font-weight:700;text-decoration:underline;text-underline-offset:3px;",
    "  letter-spacing:.12em}",
    /* Balok tanda tangan = sel kanan sebuah tabel tanpa garis; sel kirinya
       kosong dan menentukan letaknya. */
    ".ttd{margin-top:26px;display:flex;break-inside:avoid;page-break-inside:avoid}",
    ".ttd .sela-kiri{flex:0 0 auto}",
    ".ttd .blok{flex:0 0 auto}",
    /* Empat paragraf kosong berspasi TUNGGAL = 4 x 1,15 em = 74 px.
       Sebelumnya dipatok 96 px - ikut dugaan jarak baris 1,45 yang
       ternyata keliru - dan lembar Surat Perintah jadi 15 px melebihi
       area teks A4. Dinyatakan dalam em supaya ikut ukuran hurufnya. */
    ".ttd .ruang{height:4.6em}",
    ".ttd-nota .sela-kiri{width:263px}",
    ".ttd-nota .blok{width:337px}",
    ".ttd-kepala .sela-kiri{width:225px}",
    ".ttd-kepala .blok{width:375px}",
    /* Daftar material: satu kolom kalau sedikit, dua kolom kalau lebih
       dari lima - aturan yang sama dengan DAFTAR_BANTUAN di template
       Docs, yang di sana dikerjakan dengan tab. */
    ".bt-satu{margin-top:2px}",
    ".bt-kolom{display:grid;column-gap:14px;margin-top:2px}",
    ".bt-baris{margin-bottom:1px}"
  ].join("\n");

  /* Kop yang sama persis, bukan salinan - termasuk tulisannya.
     Berkas format surat ini menulis "Telp/Fax." bertitik sementara
     format JITUPASNA menulis "Telp/Fax:"; yang dipakai satu saja. */
  const KOP = A.KOP;

  const baris = A.baris;

  function ttd(jenis, isi) {
    return '<div class="ttd ' + jenis + '"><div class="sela-kiri"></div><div class="blok">' +
      isi.map(function (b) {
        return b === null ? '<div class="ruang"></div>' : "<div>" + esc(b) + "</div>";
      }).join("") + "</div></div>";
  }

  /* ── isian dari laporan ──────────────────────────────────────────
     alamat / tanggal surat / tahun anggaran tinggal di alat bersama
     (rkDokJitupasna.alat) sejak dokumen Serah Terima juga memakainya. */
  const alamat = A.alamat;
  const tglSuratMentah = A.tglSuratMentah;
  const tanggalSurat = A.tanggalSurat;
  const tahunAnggaran = A.tahunAnggaran;
  function daftarBantuan(it) {
    const list = window.rkDokJitupasna.bantuan(it);
    if (!list.length) return "";
    const sel = list.map(function (b, i) {
      return '<div class="bt-baris">' + (i + 1) + ". " + esc(b) + "</div>";
    });
    const kolom = A.kolomkanBantuan(sel);
    if (kolom) return kolom;
    return '<div class="bt-satu">' + sel.join("") + "</div>";
  }

  /* ── lembar 1: NOTA DINAS ───────────────────────────────────────── */
  function notaDinas(it) {
    return '<div class="kertas">' + KOP +
      '<h1 class="tajuk">NOTA DINAS</h1>' +
      '<div class="surat-kep">' +
        baris("Kepada", "Kepala BPBD Kabupaten Jember") +
        baris("Dari", "Kepala Bidang Rehabilitasi dan Rekonstruksi") +
        baris("Tanggal", tanggalSurat(it)) +
        baris("Sifat", "Biasa") +
        baris("Lampiran", "1 (satu) lembar") +
        baris("Perihal", "Bantuan Stimulan yang Akan Diberikan Kepada Masyarakat Terdampak Bencana") +
      "</div>" +
      '<p class="alinea" style="margin-top:12px">Berdasarkan hasil kegiatan Pengkajian ' +
        "Kebutuhan Pasca Bencana (JITUPASNA) dengan pada:</p>" +
      '<div class="data">' + baris("Nama Korban", it.nama) + baris("Alamat", alamat(it)) +
        baris("Tanggal JITUPASNA", A.waktuLaporan(it).tanggal) + "</div>" +
      '<p class="alinea">Berikut kami laporkan hal sebagai berikut dalam bentuk Hasil Laporan ' +
        "Pengkajian Kebutuhan Pasca Bencana (terlampir).</p>" +
      '<p class="alinea">Demikian untuk menjadikan periksa dan mohon petunjuk.</p>' +
      ttd("ttd-nota", KABID) + "</div>";
  }

  /* ── lembar 2: SURAT PERINTAH ───────────────────────────────────── */
  function suratPerintah(it) {
    return '<div class="kertas">' + KOP +
      '<div class="tanggal-kanan">Jember, ' + esc(tanggalSurat(it)) + "</div>" +
      '<div class="surat-kep">' +
        baris("Nomor", it.noSuratPengiriman) +
        baris("Sifat", "Penting") +
        baris("Lampiran", "1 (satu) berkas") +
        baris("Perihal", "Perintah Pengiriman Bantuan Material Bagi Korban Terdampak Bencana", "tebal") +
      "</div>" +
      '<div class="tujuan"><div>Yth. Direktur ' + esc(REKANAN) + "</div>" +
        '<div>di</div><div class="tempat">TEMPAT</div></div>' +
      '<p class="rapat" style="margin-top:14px">Dengan hormat,</p>' +
      '<p class="alinea">Berdasarkan hasil kegiatan Pengkajian Kebutuhan Pasca Bencana ' +
        "(JITUPASNA) dengan pada:</p>" +
      '<div class="data">' + baris("Nama Korban", it.nama) + baris("Alamat", alamat(it)) +
        baris("Jenis Bencana", it.bencana) + "</div>" +
      '<p class="alinea">Sehubungan dengan hal tersebut diatas dimohon Saudara untuk ' +
        "mengirimkan bantuan bahan baku bangunan kepada korban terdampak (daftar terlampir).</p>" +
      '<p class="alinea">Demikian surat perintah ini kami buat, atas perhatian dan ' +
        "kerjasamanya disampaikan terima kasih.</p>" +
      ttd("ttd-kepala", KEPALA) + "</div>";
  }

  /* ── lembar 3: LAMPIRAN SURAT ───────────────────────────────────── */
  function lampiran(it) {
    return '<div class="kertas">' + KOP +
      '<h1 class="tajuk">LAMPIRAN SURAT</h1>' +
      '<div class="surat-kep">' + baris("Nomor", it.noSuratPengiriman) +
        baris("Tanggal", tanggalSurat(it)) + "</div>" +
      '<h2 class="tajuk-tbl">DATA NAMA KORBAN BENCANA DAN BANTUAN BAHAN BAKU BANGUNAN<br>' +
        "TAHUN ANGGARAN " + esc(tahunAnggaran(it)) + " YANG AKAN DISERAHKAN</h2>" +
      '<div class="data">' + baris("Nama Korban", it.nama) + baris("Alamat", alamat(it)) + "</div>" +
      '<div class="data" style="margin-top:10px"><div>Bahan Bangunan yang Diserahkan:</div>' +
        daftarBantuan(it) + "</div>" +
      ttd("ttd-kepala", KEPALA) + "</div>";
  }

  function html(it) {
    return '<!doctype html><html lang="id"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      "<title>" + esc(namaBerkas(it)) + "</title>" +
      "<style>" + GAYA + "</style></head><body>" +
      notaDinas(it) + suratPerintah(it) + lampiran(it) +
      "<" + "script>" + A.UKUR.replace(".baris > .lbl", ".surat-kep .baris > .lbl") + "<" + "/script>" +
      "</body></html>";
  }

  function namaBerkas(it) {
    const bersih = function (s) { return String(s || "").replace(/[\\/:*?"<>|]+/g, " ").trim(); };
    return ["Perintah Pengiriman Barang", bersih(it.nama) || "Tanpa Nama",
      bersih(tanggalSurat(it))].filter(Boolean).join(" - ");
  }

  function cetak(idx) {
    const semua = (typeof allData !== "undefined" && Array.isArray(allData)) ? allData : [];
    const it = semua.find(function (d) { return String(d.idx) === String(idx); });
    if (!it) return;
    let dok;
    try {
      dok = html(it);
    } catch (e) {
      console.error("[dok kirim] gagal menyusun:", e);
      try { customAlert("Dokumen gagal disusun: " + (e && e.message ? e.message : e), "warning"); } catch (x) {}
      return;
    }
    window.rkDokJitupasna.cetakHtml(dok, namaBerkas(it));
  }

  return {
    cetak: cetak, html: html, namaBerkas: namaBerkas,
    tanggalSurat: tanggalSurat, tglSuratMentah: tglSuratMentah,
    tahunAnggaran: tahunAnggaran, alamat: alamat,
    REKANAN: REKANAN
  };
})();
