
/* ══════════════════════════════════════════════════════════════════════
   DAFTAR RUMAH YANG BELUM DIMONITOR
   ══════════════════════════════════════════════════════════════════════
   Bukan arsip, melainkan ALAT KERJA: dibawa ke lapangan, dicoret pakai
   pulpen, dibawa pulang lagi. Itu yang menentukan bentuknya.

     - diurutkan menurut rute (kecamatan > desa > dusun), bukan abjad
       maupun umur; petugas mendatangi kampung, bukan daftar
     - ada tempat menulis: kotak centang, tanggal, catatan
     - memuat material yang dulu diserahkan - itu yang harus dicek
     - TIDAK memuat nilai kerusakan, kerugian, narasi, foto: itu urusan
       arsip, dan hanya memperpanjang lembar yang dibolak-balik

   Siapa yang masuk daftar - sama persis dengan pita status di dasbor:
   ada bantuan, BUKAN terpal saja, sudah serah terima, belum ada
   dokumen monitoring. Terpal tidak dimonitor, dan rumah yang belum
   disalurkan belum ada yang bisa dicek.
   ══════════════════════════════════════════════════════════════════════ */
window.rkDokMonitoring = (function () {
  const J = window.rkDokJitupasna;
  const A = J.alat;
  const esc = A.esc, ada = A.ada;

  /* Aturan yang sama dengan statusOf() di dasbor. checkIsDibantu dan
     checkIsOnlyTerpal adalah const lingkup-skrip, jadi terjangkau dengan
     nama telanjang - cara yang sama dipakai modul lain di berkas ini. */
  function perluMonitor(it) {
    if (!it) return false;
    let d = false, t = false;
    try { d = checkIsDibantu(it); t = checkIsOnlyTerpal(it); } catch (e) { return false; }
    return d && !t && !it.linkMonitoring && !!it.linkSerahTerima;
  }

  /* ── tanggal ─────────────────────────────────────────────────────
     Sama dengan tglAman() di modul garis waktu: kolomnya bisa berisi
     "2026-10-14", bisa "14 Oktober 2026", bisa kosong. */
  function tglAman(s) {
    if (!s || s === "-") return null;
    if (s instanceof Date) return isNaN(s) ? null : s;
    const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    try { const d = parseIndonesianDate(s); if (d && !isNaN(d)) return d; } catch (e) {}
    const d = new Date(s);
    return isNaN(d) ? null : d;
  }
  function hariAntara(a, b) {
    const x = new Date(a.getFullYear(), a.getMonth(), a.getDate());
    const y = new Date(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((y - x) / 864e5);
  }
  const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
    "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  function tglPendek(d) {
    return d.getDate() + " " + BULAN[d.getMonth()] + " " + String(d.getFullYear()).slice(2);
  }

  /* Berapa hari menunggu sejak serah terima. null kalau TIDAK BISA
     dihitung - dan itu harus tampil apa adanya, bukan diisi angka
     karangan. Sebagian baris punya tautan serah terima tanpa tanggal
     (lihat cabang "tanggal tidak dicatat" di modul garis waktu), dan
     tanggal salah ketik tidak boleh jadi "menunggu 8.700 hari". */
  function menunggu(it) {
    const d = tglAman(it.tglSerahTerima);
    if (!d) return null;
    const kaji = (it.dateObj && !isNaN(it.dateObj)) ? it.dateObj : null;
    if (kaji && hariAntara(kaji, d) < 0) return null;   /* urutan mustahil */
    const n = hariAntara(d, new Date());
    return n >= 0 ? n : null;                            /* tanggal di depan */
  }

  /* ── isi tiap kolom ──────────────────────────────────────────────── */
  function bantuanTeks(it) {
    /* Penyaringnya (>0) milik rkDokJitupasna.bantuan, supaya daftar
       material di lembar ini tidak pernah berbeda dengan di dokumen
       lain; di sini hanya bentuk tulisannya yang dirapatkan. */
    const list = J.bantuan(it) || [];
    if (!list.length) return "-";
    return list.map(function (s) { return s.replace(": ", " "); }).join(" · ");
  }
  function telepon(it) {
    /* Kolom "No. HP" ada di sheet tapi baru terkirim ke peramban setelah
       headerMap di GAS memetakannya. Sebelum itu, kolomnya kosong -
       bukan salah, memang belum ada datanya. */
    const v = it.noHp == null ? "" : String(it.noHp).trim();
    return (!v || v === "-") ? "" : v;
  }
  function koordinat(it) {
    const la = Number(it.lat), lo = Number(it.lng);
    if (isNaN(la) || isNaN(lo) || !la || !lo) return "-";
    return la.toFixed(5) + ", " + lo.toFixed(5);
  }
  function rtrw(it) {
    const r = ada(it.rt) ? String(it.rt).trim() : "", w = ada(it.rw) ? String(it.rw).trim() : "";
    if (!r && !w) return "";
    return "RT " + (r || "-") + " / RW " + (w || "-");
  }
  function dusun(it) {
    return ada(it.jalandusun) ? String(it.jalandusun).trim() : "Tidak dicatat";
  }

  /* ── pengelompokan menurut rute ──────────────────────────────────
     Kecamatan > desa > dusun. Di dalam satu dusun yang paling lama
     menunggu didahulukan: petugas sudah berjalan kaki di situ, jadi
     urutannya tidak lagi soal jarak. Yang tanggalnya tidak tercatat
     ditaruh di belakang - umurnya tidak diketahui, bukan nol. */
  function kelompok(semua) {
    const pilih = (semua || []).filter(perluMonitor);
    const kec = {};
    pilih.forEach(function (it) {
      const k = ada(it.kec) ? String(it.kec).trim() : "Tanpa kecamatan";
      const d = ada(it.desakelurahan) ? String(it.desakelurahan).trim() : "Tanpa desa";
      if (!kec[k]) kec[k] = {};
      if (!kec[k][d]) kec[k][d] = [];
      kec[k][d].push(it);
    });
    Object.keys(kec).forEach(function (k) {
      Object.keys(kec[k]).forEach(function (d) {
        kec[k][d].sort(function (a, b) {
          const da = dusun(a), db = dusun(b);
          if (da !== db) return da.localeCompare(db, "id");
          const ha = menunggu(a), hb = menunggu(b);
          if (ha === null && hb !== null) return 1;
          if (hb === null && ha !== null) return -1;
          if (ha !== hb) return (hb || 0) - (ha || 0);
          return String(a.nama || "").localeCompare(String(b.nama || ""), "id");
        });
      });
    });
    return kec;
  }

  function jumlah(semua) {
    return (semua || []).filter(perluMonitor).length;
  }

  function himpun(kec) {
    const h = { n: 0, desa: 0, kec: 0, min: null, maks: null, tanpaTgl: 0 };
    const namaKec = Object.keys(kec);
    h.kec = namaKec.length;
    namaKec.forEach(function (k) {
      Object.keys(kec[k]).forEach(function (d) {
        h.desa++;
        kec[k][d].forEach(function (it) {
          h.n++;
          const m = menunggu(it);
          if (m === null) { h.tanpaTgl++; return; }
          if (h.min === null || m < h.min) h.min = m;
          if (h.maks === null || m > h.maks) h.maks = m;
        });
      });
    });
    return h;
  }

  /* ── gaya ──────────────────────────────────────────────────────── */
  const GAYA = [
    "*{box-sizing:border-box}",
    "html,body{margin:0;padding:0;background:#fff}",
    "body{font-family:Arial,Helvetica,sans-serif;font-size:12pt;line-height:1.45;color:#111;",
    "  -webkit-print-color-adjust:exact;print-color-adjust:exact}",
    "@page{size:A4;margin:25.4mm}",
    ".kertas{width:602px;margin:0 auto}",
    A.GAYA_KOP,
    /* Delapan kolom tidak muat tegak, dan kolom catatan harus cukup
       lebar untuk ditulisi pulpen. Seluruh lembar ini dicetak REBAH -
       kopnya ikut melebar mengikuti kertas. */
    "@page rebah{size:A4 landscape;margin:18mm}",
    /* GAYA_KOP memberi .kertas padding-top 48px DENGAN box-decoration-break
       clone, supaya kop dokumen per-rumah bisa ditarik naik ke situ. Di
       sini kopnya cuma di halaman pertama, jadi "clone" berarti 48px
       hangus di tiap halaman berikutnya. slice mengembalikannya: padding
       hanya di penggal pertama. */
    ".kertas.rebah{width:948px;page:rebah;",
    "  -webkit-box-decoration-break:slice;box-decoration-break:slice}",
    ".kertas.rebah .kop,.kertas.rebah .kop-garis{width:986px}",
    ".kertas.rebah .kop-tk{width:882px}",
    "h1.judul{font-size:12pt;font-weight:700;text-align:center;text-decoration:underline;",
    "  margin:10px 0 2px;line-height:1.35}",
    ".sub{font-size:10.5pt;text-align:center;color:#4A5A55;margin-bottom:2px}",
    ".cap{font-size:9pt;text-align:center;color:#7F8C88;margin-bottom:8px}",
    ".angka3{display:flex;border-top:1px solid #D8E0DD;border-bottom:1px solid #D8E0DD;",
    "  margin:4px 0 12px}",
    ".angka3 > div{flex:1;padding:7px 0 7px 14px;border-left:1px solid #D8E0DD}",
    ".angka3 > div:first-child{border-left:0;padding-left:0}",
    ".angka3 s{display:block;text-decoration:none;font-size:8.5pt;letter-spacing:.09em;",
    "  text-transform:uppercase;color:#7F8C88}",
    ".angka3 b{display:block;margin-top:2px;font-size:16pt;font-weight:700;letter-spacing:-.02em}",
    ".angka3 u{font-size:10pt;text-decoration:none;font-weight:400;color:#4A5A55;margin-left:3px}",
    "table.d{border-collapse:collapse;font-size:10pt;width:100%;margin-bottom:14px}",
    /* Nama kecamatan ditaruh DI DALAM thead, bukan di <h2> di atas tabel:
       thead terulang tiap halaman, <h2> tidak. Lembar ini dibawa terpisah-
       pisah di lapangan - halaman yang tidak menyebut kecamatannya tidak
       bisa dipakai. */
    "table.d th.tkec{background:#E3EBE8;font-size:10pt;letter-spacing:.03em;",
    "  padding:6px 7px;border-bottom:0}",
    "table.d th{background:#F4F7F5;border:1px solid #D8E0DD;padding:5px 6px;font-size:8.5pt;",
    "  font-weight:700;text-transform:uppercase;letter-spacing:.04em;text-align:left}",
    "table.d td{border:1px solid #D8E0DD;padding:4px 6px;vertical-align:top;line-height:1.3}",
    /* Daftar material adalah kolom terpanjang dan dialah yang menentukan
       tinggi baris. Pada 10pt ia membungkus tiga baris dan 47 rumah jadi
       tujuh halaman; pada 9pt dengan kolom lebih lebar, paling banyak
       dua - dan petugas membawa empat lembar, bukan tujuh. */
    "table.d td.mat{font-size:9pt}",
    "table.d td.c,table.d th.c{text-align:center}",
    "table.d tr{break-inside:avoid;page-break-inside:avoid}",
    /* Daftar bisa belasan halaman; tanpa ini hanya halaman pertama yang
       punya nama kolom, dan lembar di lapangan jadi tidak terbaca. */
    "table.d thead{display:table-header-group}",
    "table.d thead th{border-top:1px solid #D8E0DD}",
    "tr.desa td{background:#EDF2F0;font-weight:700;font-size:9.5pt;padding:4px 6px;",
    "  text-transform:uppercase;letter-spacing:.03em}",
    /* Baris harus cukup tinggi untuk ditulisi tangan. */
    "td.tulis{height:34px}",
    ".hp{display:block;font-size:9pt;color:#4A5A55;margin-top:1px}",
    ".kecil{font-size:8.5pt;color:#7F8C88}",
    ".koor{font-family:'Courier New',monospace;font-size:8.5pt;white-space:nowrap}",
    ".lama{font-weight:700}",
    ".nota{font-size:9pt;color:#4A5A55;margin:4px 0 0;line-height:1.45}",
    /* Blok yang diisi sepulang dari lapangan - inilah yang mengubah
       lembar jalan jadi dokumen yang kembali ke kantor. */
    ".pulang{break-inside:avoid;page-break-inside:avoid;margin-top:16px;",
    "  border:1px solid #D8E0DD;padding:12px 16px;display:flex;gap:20px;",
    "  align-items:stretch}",
    ".pulang .kiri{flex:1;min-width:0;display:flex;flex-direction:column}",
    ".pulang h3{margin:0 0 9px;font-size:10pt;font-weight:700;text-transform:uppercase;",
    "  letter-spacing:.04em}",
    ".pulang .brs{display:flex;gap:30px;font-size:10pt;margin-bottom:11px}",
    ".pulang .brs span{white-space:nowrap}",
    ".garis{display:inline-block;width:62px;border-bottom:1px solid #111;margin:0 3px}",
    ".garis.lbr{width:116px}",
    ".pulang .cat{display:flex;align-items:flex-end;gap:8px;font-size:10pt}",
    ".pulang .cat i{flex:1;border-bottom:1px solid #C9D4D0;height:20px}",
    ".grs-tulis{border-bottom:1px solid #C9D4D0;height:21px;margin-top:5px}",
    ".ttd{flex:0 0 236px;border-left:1px solid #E4EBE8;padding-left:18px;",
    "  display:flex;flex-direction:column;align-items:center;text-align:center;",
    "  font-size:10pt;line-height:1.55}",
    ".ttd .sela{flex:1;min-height:42px}",
    ".ttd .nm{display:flex;align-items:baseline;justify-content:center;gap:3px}",
    ".ttd .nm i{display:block;width:152px;border-bottom:1px solid #111}",
    ".kaki{margin-top:10px;font-size:8.5pt;color:#7F8C88;text-align:center}"
  ].join("\n");

  /* ── tabel satu kecamatan ────────────────────────────────────────
     Satu tabel per kecamatan, desa jadi baris pita di dalamnya. Kalau
     tiap desa dibuat tabel sendiri, kepala kolomnya terulang terus dan
     memakan tempat yang seharusnya untuk menulis. */
  function tabelKec(namaKec, jumlahKec, desaMap) {
    const kepala = "<thead>" +
      "<tr><th class='tkec' colspan='8'>Kecamatan " + esc(namaKec) +
      " — " + jumlahKec + " rumah</th></tr>" +
      "<tr>" +
      "<th class='c' style='width:26px'>No</th>" +
      "<th style='width:132px'>Nama Kepala Keluarga</th>" +
      "<th style='width:100px'>Dusun · RT/RW</th>" +
      "<th style='width:236px'>Bantuan yang Diserahkan</th>" +
      "<th class='c' style='width:78px'>Serah Terima</th>" +
      "<th class='c' style='width:92px'>Koordinat</th>" +
      "<th class='c' style='width:72px'>Dimonitor Tgl</th>" +
      "<th>Catatan Lapangan</th></tr></thead>";

    let no = 0, isi = "";
    Object.keys(desaMap).sort(function (a, b) { return a.localeCompare(b, "id"); })
      .forEach(function (d) {
        const baris = desaMap[d];
        isi += "<tr class='desa'><td colspan='8'>Desa " + esc(d) +
          " — " + baris.length + " rumah</td></tr>";
        baris.forEach(function (it) {
          no++;
          const m = menunggu(it);
          const tgl = tglAman(it.tglSerahTerima);
          const serah = tgl
            ? tglPendek(tgl) + (m === null ? "" :
                "<span class='kecil'><br>" + m + " hari" + "</span>")
            : "<span class='kecil'>tanggal tidak dicatat</span>";
          const hp = telepon(it);
          isi += "<tr>" +
            "<td class='c tulis'>" + no + "</td>" +
            "<td>" + esc(it.nama || "-") +
              (hp ? "<span class='hp'>" + esc(hp) + "</span>" : "") + "</td>" +
            "<td>" + esc(dusun(it)) +
              (rtrw(it) ? "<span class='kecil'><br>" + esc(rtrw(it)) + "</span>" : "") + "</td>" +
            "<td class='mat'>" + esc(bantuanTeks(it)) + "</td>" +
            "<td class='c'>" + serah + "</td>" +
            "<td class='c koor'>" + esc(koordinat(it)) + "</td>" +
            "<td></td>" +
            "<td></td></tr>";
        });
      });
    return "<table class='d'>" + kepala + "<tbody>" + isi + "</tbody></table>";
  }

  function waktuCetak() {
    const d = new Date();
    const bln = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli",
      "Agustus", "September", "Oktober", "November", "Desember"];
    const jj = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return d.getDate() + " " + bln[d.getMonth()] + " " + d.getFullYear() +
      " pukul " + jj + "." + mm;
  }

  function html(semua) {
    const kec = kelompok(semua);
    const h = himpun(kec);
    const namaKec = Object.keys(kec).sort(function (a, b) { return a.localeCompare(b, "id"); });

    const kepala = '<h1 class="judul">DAFTAR RUMAH YANG BELUM DIMONITOR</h1>' +
      '<div class="sub">Bantuan stimulan sudah diserahkan, pemanfaatannya belum ditinjau</div>' +
      /* Daftar ini basi: satu jam kemudian bisa saja sudah ada yang
         dimonitor orang lain. Lembar yang tidak menyebut kapan ia dibuat
         akan dipercaya terlalu lama. */
      '<div class="cap">Dicetak ' + esc(waktuCetak()) +
      " · keadaan data pada saat pencetakan</div>";

    if (!h.n) {
      return "<!DOCTYPE html><html lang='id'><head><meta charset='utf-8'>" +
        "<title>Daftar Belum Dimonitor</title><style>" + GAYA + "</style></head><body>" +
        '<div class="kertas">' + A.KOP + kepala +
        '<p class="nota" style="text-align:center;margin-top:18px">' +
        "Tidak ada rumah yang menunggu monitoring. Seluruh bantuan stimulan " +
        "yang sudah diserahkan telah ditinjau.</p>" +
        "</div></body></html>";
    }

    const rentang = h.min === null ? "–"
      : (h.min === h.maks ? h.min + " hari" : h.min + "–" + h.maks + " hari");
    const angka = '<div class="angka3">' +
      "<div><s>Rumah menunggu monitoring</s><b>" + h.n + "<u>rumah</u></b></div>" +
      "<div><s>Sebaran</s><b>" + h.desa + "<u>desa di " + h.kec + " kecamatan</u></b></div>" +
      "<div><s>Lama menunggu</s><b>" + rentang + "</b></div>" +
      "</div>";

    const nota = h.tanpaTgl
      ? '<p class="nota"><b>' + h.tanpaTgl + " rumah</b> tercatat sudah serah terima " +
        "tetapi tanggalnya kosong di pangkalan data, jadi lama menunggunya tidak " +
        "dihitung. Mohon tanggalnya ikut ditanyakan di lapangan.</p>"
      : "";

    const badan = namaKec.map(function (k) {
      let n = 0;
      Object.keys(kec[k]).forEach(function (d) { n += kec[k][d].length; });
      return tabelKec(k, n, kec[k]);
    }).join("");

    const pulang = '<div class="pulang">' +
      '<div class="kiri">' +
      "<h3>Diisi sepulang dari lapangan</h3>" +
      '<div class="brs">' +
      "<span>Dimonitor: <i class='garis'></i> rumah</span>" +
      "<span>Tidak ditemui: <i class='garis'></i> rumah</span>" +
      "<span>Belum sempat: <i class='garis'></i> rumah</span>" +
      "</div>" +
      '<div class="cat">Catatan umum:<i></i></div>' +
      '<div class="grs-tulis"></div><div class="grs-tulis"></div>' +
      "</div>" +
      '<div class="ttd">' +
      "<div>Jember, <i class='garis lbr'></i></div>" +
      "<div>Petugas Monitoring,</div>" +
      '<div class="sela"></div>' +
      '<div class="nm">(<i></i>)</div>' +
      "</div>" +
      "</div>";

    /* Lembar ini memuat nomor telepon warga. Peringatannya dicetak,
       bukan hanya diucapkan sekali saat menyerahkan. */
    const kaki = '<div class="kaki">Lembar kerja internal BPBD Kabupaten Jember. ' +
      "Memuat data pribadi warga — jangan ditinggal atau diserahkan ke pihak lain.</div>";

    return "<!DOCTYPE html><html lang='id'><head><meta charset='utf-8'>" +
      "<title>Daftar Belum Dimonitor</title><style>" + GAYA + "</style></head><body>" +
      '<div class="kertas rebah">' + A.KOP + kepala + angka + nota + badan +
      pulang + kaki + "</div></body></html>";
  }

  function namaBerkas() {
    const d = new Date();
    return "DAFTAR BELUM DIMONITOR - " + d.getFullYear() + "-" +
      String(d.getMonth() + 1).padStart(2, "0") + "-" +
      String(d.getDate()).padStart(2, "0");
  }

  function cetak() {
    const semua = (typeof allData !== "undefined" && Array.isArray(allData)) ? allData : [];
    let dok;
    try { dok = html(semua); }
    catch (e) {
      console.error("[dok monitoring] gagal menyusun:", e);
      try { customAlert("Daftar gagal disusun: " + (e && e.message ? e.message : e), "warning"); } catch (x) {}
      return;
    }
    J.cetakHtml(dok, namaBerkas());
  }

  return { cetak: cetak, html: html, namaBerkas: namaBerkas,
    perluMonitor: perluMonitor, kelompok: kelompok, himpun: himpun,
    jumlah: jumlah, menunggu: menunggu };
})();
