
/* ══════════════════════════════════════════════════════════════════════
   LAMPIRAN DOKUMENTASI - serah terima & monitoring
   ══════════════════════════════════════════════════════════════════════
   Dua berkas formatnya (LAMPIRAN SERAH TERIMA.docx & LAMPIRAN
   MONITORING.docx) isinya sama persis kecuali judul dan tanggalnya, jadi
   keduanya disusun satu modul ini:
     kop, judul (tebal, bergaris bawah, spasi 3x),
     "a.n. <nama> (<tanggal>)" (spasi 3x), lalu fotonya.

   Tata letak fotonya TIDAK ditentukan berkas formatnya - di template Docs
   fotonya cuma disisipkan di penanda <<FOTO 1>> sampai <<FOTO 8>>. Di
   sini kisinya dihitung supaya memakai halaman dengan baik:
     - jumlah kolom: 1 foto satu kolom, 2-6 dua kolom, 7 ke atas tiga
     - TINGGI foto dihitung dari ruang yang tersisa, tetap mendatar
       (paling tinggi 4:3, paling pendek 16:9)
   Tanpa perhitungan tinggi itu, lima foto - jumlah yang biasa - tumpah
   ke halaman kedua yang isinya cuma satu baris.

   Tidak ada batas 8 foto seperti jalur server lama.
   ══════════════════════════════════════════════════════════════════════ */
window.rkDokLampiran = (function () {
  "use strict";

  const A = window.rkDokJitupasna.alat;
  const esc = A.esc;

  const JENIS = {
    serahTerima: {
      judul: "DOKUMENTASI KEGIATAN SERAH TERIMA BBR",
      berkas: "Lampiran Serah Terima",
      tanggal: function (it) { return A.tanggalSurat(it); },
      foto: function (it) {
        return A.daftarFoto(it.fotoSerahTerima !== undefined ? it.fotoSerahTerima : it.linkSerahTerima);
      }
    },
    monitoring: {
      judul: "DOKUMENTASI KEGIATAN MONITORING",
      berkas: "Lampiran Monitoring",
      tanggal: function (it) { return A.tanggalMonitoring(it); },
      foto: function (it) {
        return A.daftarFoto(it.fotoMonitoring !== undefined ? it.fotoMonitoring : it.linkMonitoring);
      }
    }
  };

  const LEBAR_TEKS = 602;   /* area teks A4 */
  /* Sisa tinggi sesudah kop + judul + baris "a.n.". Bertambah 48 px
     sejak kop naik ke posisi header Word. */
  const RUANG = 732;
  const KAKI = 27;          /* keterangan foto + jarak antar baris */
  const SELA = 10;

  const GAYA = [
    "*{box-sizing:border-box}",
    "html,body{margin:0;padding:0;background:#fff}",
    "body{font-family:Arial,Helvetica,sans-serif;font-size:12pt;line-height:1.15;color:#111;",
    "  -webkit-print-color-adjust:exact;print-color-adjust:exact}",
    "@page{size:A4;margin:25.4mm}",
    ".kertas{width:602px;margin:0 auto}",
    A.GAYA_KOP,
    /* Jarak sesudah judul dan sesudah baris "a.n." disamakan dengan
       dokumen lain (judul 14 px), BUKAN mengikuti spasi 3x di berkas
       formatnya. Terukur dari PDF hasil Word: di berkas aslinya jarak
       judul ke baris "a.n." memang 40 px, sementara di dokumen lain
       cuma 24 px - dan yang diminta keseragaman. */
    "h1.tajuk{margin:0 0 14px;text-align:center;font-size:12pt;font-weight:700;",
    "  text-decoration:underline;text-underline-offset:3px;line-height:1.15}",
    ".atas-nama{text-align:center;margin:0 0 18px}",
    /* Disusun baris demi baris supaya pemenggalan halaman jatuh di antara
       baris, bukan membelah satu baris foto. */
    ".kisi-baris{display:grid;gap:10px;margin-bottom:7px;",
    "  break-inside:avoid;page-break-inside:avoid}",
    ".kisi-baris figure{margin:0}",
    ".kisi-baris figcaption{margin-top:4px;text-align:center;font-size:10pt;color:#555}",
    ".bingkai{border:1px solid #999;background:#f2f2f2;overflow:hidden;position:relative}",
    ".bingkai img{width:100%;height:100%;object-fit:cover;display:block}",
    ".bingkai.gagal img{visibility:hidden}",
    ".bingkai.gagal::after{content:\"foto tidak termuat\";position:absolute;inset:0;",
    "  display:grid;place-items:center;font:400 9pt Arial,sans-serif;color:#777}"
  ].join("\n");

  function kolomFoto(n) { return n <= 1 ? 1 : (n <= 6 ? 2 : 3); }
  function tinggiFoto(kolom, nBaris) {
    const lebar = (LEBAR_TEKS - (kolom - 1) * SELA) / kolom;
    const muat = RUANG / nBaris - KAKI;
    return Math.round(Math.max(lebar * 9 / 16, Math.min(lebar * 3 / 4, muat)));
  }

  function kisi(foto) {
    const n = foto.length;
    if (!n) return "";
    const kolom = kolomFoto(n);
    const nBaris = Math.ceil(n / kolom);
    const lebarPetak = (LEBAR_TEKS - (kolom - 1) * SELA) / kolom;
    const rasio = (lebarPetak / tinggiFoto(kolom, nBaris)).toFixed(4) + " / 1";
    /* Pencetak bekerja di 300 dpi: berkas diminta sekitar tiga kali
       lebar petaknya supaya tidak pecah, tidak lebih. */
    const minta = kolom === 1 ? 1600 : (kolom === 2 ? 1000 : 800);
    let html = "";
    for (let i = 0; i < n; i += kolom) {
      const sisa = Math.min(kolom, n - i);
      let sel = "";
      for (let k = 0; k < sisa; k++) {
        const no = i + k + 1;
        sel += "<figure>" +
          '<div class="bingkai" style="aspect-ratio:' + rasio + '">' +
            '<img src="' + esc(A.fotoUrl(foto[i + k], minta)) + '" alt="Foto ' + no + '" ' +
            'onerror="this.parentNode.className=\'bingkai gagal\'">' +
          "</div><figcaption>Foto " + no + "</figcaption></figure>";
      }
      let gaya = "grid-template-columns:repeat(" + sisa + ",1fr)";
      /* Baris terakhir yang tidak penuh: petaknya tetap selebar satu
         kolom (tidak melar), lalu barisnya dipasang di tengah. */
      if (sisa < kolom) {
        gaya += ";width:calc((100% - " + ((kolom - 1) * SELA) + "px) * " +
          (sisa / kolom).toFixed(4) + " + " + ((sisa - 1) * SELA) + "px);" +
          "margin-left:auto;margin-right:auto";
      }
      html += '<div class="kisi-baris" style="' + gaya + '">' + sel + "</div>";
    }
    return html;
  }

  function jumlahFoto(it, jenis) {
    const j = JENIS[jenis];
    return j ? j.foto(it).length : 0;
  }

  function html(it, jenis) {
    const j = JENIS[jenis];
    if (!j) return "";
    return '<!doctype html><html lang="id"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      "<title>" + esc(namaBerkas(it, jenis)) + "</title>" +
      "<style>" + GAYA + "</style></head><body>" +
      '<div class="kertas">' + A.KOP +
        '<h1 class="tajuk">' + esc(j.judul) + "</h1>" +
        '<div class="atas-nama">a.n. ' + esc(it.nama || "-") +
          " (" + esc(j.tanggal(it)) + ")</div>" +
        kisi(j.foto(it)) +
      "</div></body></html>";
  }

  function namaBerkas(it, jenis) {
    const j = JENIS[jenis];
    const bersih = function (s) { return String(s || "").replace(/[\\/:*?"<>|]+/g, " ").trim(); };
    return [j ? j.berkas : "Lampiran", bersih(it.nama) || "Tanpa Nama",
      bersih(j ? j.tanggal(it) : "")].filter(Boolean).join(" - ");
  }

  function cetak(idx, jenis) {
    if (!JENIS[jenis]) return;
    const semua = (typeof allData !== "undefined" && Array.isArray(allData)) ? allData : [];
    const it = semua.find(function (d) { return String(d.idx) === String(idx); });
    if (!it) return;
    if (!JENIS[jenis].foto(it).length) {
      try { customAlert("Belum ada foto untuk lampiran ini.", "info"); } catch (e) {}
      return;
    }
    let dok;
    try {
      dok = html(it, jenis);
    } catch (e) {
      console.error("[dok lampiran] gagal menyusun:", e);
      try { customAlert("Dokumen gagal disusun: " + (e && e.message ? e.message : e), "warning"); } catch (x) {}
      return;
    }
    window.rkDokJitupasna.cetakHtml(dok, namaBerkas(it, jenis));
  }

  return { cetak: cetak, html: html, namaBerkas: namaBerkas, jumlahFoto: jumlahFoto };
})();
