
(function () {
  "use strict";
  const $ = function (id) { return document.getElementById(id); };
  const esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  const WARNA_JENIS = ["#E0600E", "#C98A12", "#2A9384", "#8A6E55", "#6E8FB5", "#B25C7E", "#7A8B83"];
  const KEC_KOTA = ["kaliwates", "patrang", "sumbersari"];
  const LOGO = "https://bidangrrjember.github.io/peta-bencana-jember/logo-bpbd.png";
  const admin = function () { return typeof isLoggedIn !== "undefined" && isLoggedIn === true; };
  const data = function () { return Array.isArray(window.rkDataAsli) ? window.rkDataAsli : (typeof allData !== "undefined" ? allData : []); };
  const rp = function (n) { try { return formatRupiah(n || 0); } catch (e) { return "Rp " + Math.round(n || 0).toLocaleString("id-ID"); } };
  const angka = function (n) { const v = parseFloat(n); return isFinite(v) ? Math.round(v).toLocaleString("id-ID") : "0"; };
  const adaAngka = function (n) { return isFinite(parseFloat(n)) && parseFloat(n) > 0; };
  const kunciBulan = function (d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); };
  const namaBulan = function (k) { const p = k.split("-"); return BULAN[+p[1] - 1] + " " + p[0]; };

  let pilihan = { jenis: "bulan", lingkup: "bulan", bulan: null, tahun: null, kec: null, foto: 4, fotoTahun: 1, fotoKec: 4 };

  /* ── data per bulan ── */
  function daftarBulan() {
    // jumlah = asesmen bulan itu; tindak = laporan bulan sebelumnya yang serah terima/monitoringnya jatuh di bulan itu
    const hit = {}, tindak = {};
    data().forEach(function (it, i) {
      if (!it.dateObj || isNaN(it.dateObj)) return;
      const k = kunciBulan(it.dateObj); hit[k] = (hit[k] || 0) + 1;
      let t; try { t = tahapan(it); } catch (e) { return; }
      if (!t.dibantu) return;
      [t.serahTgl, t.monTgl].forEach(function (d) { if (!d) return; const kd = kunciBulan(d); if (kd > k) (tindak[kd] = tindak[kd] || {})[i] = true; });
    });
    return Object.keys(Object.assign({}, hit, tindak)).sort().reverse().map(function (k) {
      return { kunci: k, jumlah: hit[k] || 0, tindak: tindak[k] ? Object.keys(tindak[k]).length : 0 };
    });
  }
  function laporanBulan(k) {
    return data().filter(function (it) { return it.dateObj && !isNaN(it.dateObj) && kunciBulan(it.dateObj) === k; })
      .sort(function (a, b) { return a.dateObj - b.dateObj; });
  }
  function statusOf(it) {
    let d = false, t = false;
    try { d = checkIsDibantu(it); t = checkIsOnlyTerpal(it); } catch (e) {}
    if (d && !t && !it.linkMonitoring) return it.linkSerahTerima ? "monitor" : "salur";
    return "tuntas";
  }
  const STATUS = { salur: ["Menunggu penyaluran", "#CC4430"], monitor: ["Menunggu monitoring", "#C98A12"], tuntas: ["Tuntas", "#2A9384"] };
  function idFoto(u) { const m = String(u || "").match(/\/d\/([-\w]{20,})|[?&]id=([-\w]{20,})/); return m ? (m[1] || m[2]) : null; }
  /* Foto laporan = kolom Link Dokumentasi (foto kerusakan). KTP/KK dan foto
     kegiatan disimpan di kolomnya sendiri, jadi foto dipakai sesuai urutan. */
  function fotoLaporan(it, maks) {
    return (Array.isArray(it.photos) ? it.photos : []).filter(Boolean).slice(0, maks).map(function (u) {
      const id = idFoto(u); return id ? "https://drive.google.com/thumbnail?id=" + id + "&sz=w640" : u;
    });
  }
  function bantuanTeks(it) {
    if (!it.bantuan || typeof it.bantuan !== "object") return [];
    return Object.keys(it.bantuan).filter(function (k) { return parseFloat(it.bantuan[k]) > 0; }).map(function (k) {
      let satuan = ""; try { satuan = (infoMaterial(k) || {}).satuan || ""; } catch (e) {}
      return k + " " + angka(parseFloat(it.bantuan[k])) + (satuan ? " " + satuan : "");
    });
  }

  /* ── tahapan penanganan: pengkajian → serah terima → monitoring ── */
  function tglAman(s) {
    if (!s || s === "-") return null;
    if (s instanceof Date) return isNaN(s) ? null : s;
    const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    try { const d = parseIndonesianDate(s); if (d && !isNaN(d)) return d; } catch (e) {}
    const d = new Date(s); return isNaN(d) ? null : d;
  }
  const hariAntara = function (a, b) {
    const x = new Date(a.getFullYear(), a.getMonth(), a.getDate()), y = new Date(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((y - x) / 864e5);
  };
  const tglPendek = function (d) { return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }); };
  // acuan (opsional): tanggal sudut pandang, mis. akhir bulan laporan. Tahap yang
  // baru terjadi SETELAH acuan dianggap belum terjadi, dan lama menunggu dihitung
  // sampai acuan. Tanpa acuan (dasbor, laporan tahunan) = keadaan hari ini.
  function tahapan(it, acuan) {
    let dibantu = false, terpal = false;
    try { dibantu = checkIsDibantu(it); terpal = checkIsOnlyTerpal(it); } catch (e) {}
    const kaji = it.dateObj, sekarang = new Date();
    // acuan wajib objek Date yang sah - angka (mis. nomor urut dari .map) diabaikan
    const pakaiAcuan = acuan instanceof Date && !isNaN(acuan) && acuan < sekarang;
    const kini = pakaiAcuan ? acuan : sekarang;
    const serahMentah = tglAman(it.tglSerahTerima), monMentah = tglAman(it.tglMonitoring);
    // Tanggal salah ketik (mis. 2002-03-09) atau urutannya mustahil tidak dipakai
    // untuk hitungan hari - tetap ditampilkan dengan tanda "perlu dicek".
    const wajar = function (d, sesudah) { return d && (!sesudah || hariAntara(sesudah, d) >= 0) && hariAntara(d, sekarang) >= 0; };
    const serahSah = wajar(serahMentah, kaji) ? serahMentah : null;
    const monSah = wajar(monMentah, serahSah || kaji) ? monMentah : null;
    const serahNanti = pakaiAcuan && serahSah && hariAntara(kini, serahSah) > 0;
    const monNanti = pakaiAcuan && monSah && hariAntara(kini, monSah) > 0;
    const serah = serahNanti ? null : serahSah, mon = monNanti ? null : monSah;
    const cek = function (d, mentah) { return { k: "selesai", teks: d ? tglPendek(d) : String(mentah), ket: "tanggal perlu dicek" }; };
    const t = { kaji: kaji, serahTgl: serah, monTgl: mon, dibantu: dibantu, terpal: terpal, status: statusOf(it) };
    // tiap langkah: keadaan (selesai | tunggu | lewat), teks utama, keterangan
    const tunggSerah = { k: "tunggu", teks: "Belum disalurkan", ket: kaji ? "menunggu " + hariAntara(kaji, kini) + " hari" : "" };
    if (!dibantu) t.serah = { k: "lewat", teks: "Tanpa bantuan", ket: "" };
    else if (serahNanti) t.serah = tunggSerah;
    else if (serahMentah && !serahSah) t.serah = cek(serahMentah, it.tglSerahTerima);
    else if (serah) t.serah = { k: "selesai", teks: tglPendek(serah), ket: kaji ? hariAntara(kaji, serah) + " hari setelah pengkajian" : "" };
    else if (it.linkSerahTerima) t.serah = { k: "selesai", teks: "Selesai", ket: "tanggal tidak dicatat" };
    else if (monMentah || it.linkMonitoring) t.serah = { k: "selesai", teks: "Selesai", ket: "tanggal tidak dicatat" };
    else if (terpal) t.serah = { k: "selesai", teks: "Terpal", ket: "diserahkan saat pengkajian" };
    else t.serah = tunggSerah;

    const tunggMon = { k: "tunggu", teks: "Belum dimonitor", ket: serah ? "menunggu " + hariAntara(serah, kini) + " hari" : "" };
    if (!dibantu || (terpal && !monMentah && !it.linkMonitoring)) t.mon = { k: "lewat", teks: "Tidak diperlukan", ket: "" };
    else if (monNanti) t.mon = t.serah.k === "selesai" ? tunggMon : { k: "lewat", teks: "Belum", ket: "setelah serah terima" };
    else if (monMentah && !monSah) t.mon = cek(monMentah, it.tglMonitoring);
    else if (mon) t.mon = { k: "selesai", teks: tglPendek(mon), ket: serah ? hariAntara(serah, mon) + " hari setelah serah terima" : "" };
    else if (it.linkMonitoring) t.mon = { k: "selesai", teks: "Selesai", ket: "tanggal tidak dicatat" };
    else if (t.serah.k === "selesai") t.mon = tunggMon;
    else t.mon = { k: "lewat", teks: "Belum", ket: "setelah serah terima" };
    // status per acuan diturunkan dari langkahnya; tanpa acuan tetap sama seperti dasbor
    if (pakaiAcuan) t.status = !dibantu ? "tuntas" : t.serah.k === "tunggu" ? "salur" : t.mon.k === "tunggu" ? "monitor" : "tuntas";
    return t;
  }
  // akhir bulan laporan (atau hari ini bila bulannya belum selesai)
  function acuanBulan(k) {
    const p = k.split("-"), akhir = new Date(+p[0], +p[1], 0, 23, 59, 59), kini = new Date();
    return akhir < kini ? akhir : kini;
  }
  function tahapHtml(it, acuan) {
    const t = tahapan(it, acuan);
    const langkah = function (nama, l) {
      return '<div class="th th-' + l.k + '"><i></i><s>' + nama + "</s><b>" + esc(l.teks) + "</b>" + (l.ket ? "<em>" + esc(l.ket) + "</em>" : "") + "</div>";
    };
    return '<div class="tahap">' +
      langkah("Pengkajian", { k: "selesai", teks: t.kaji ? tglPendek(t.kaji) : "-", ket: "" }) +
      langkah("Serah terima bantuan", t.serah) +
      langkah("Monitoring", t.mon) +
    "</div>";
  }

  /* ── tindak lanjut laporan bulan-bulan sebelumnya ─────────────────────
     Laporan bulanan tidak berhenti pada asesmen bulan itu saja. Laporan dari
     bulan sebelumnya yang serah terima atau monitoringnya JATUH di bulan ini
     diingatkan lagi ("bergerak bulan ini"), begitu juga yang sampai akhir
     bulan masih menunggu. Semua status dihitung PER AKHIR BULAN laporan -
     laporan Oktober tetap menulis "menunggu monitoring" walau monitoringnya
     baru terjadi November. Tahap yang selesai tanpa tanggal dianggap sudah
     (waktunya tidak diketahui), supaya tidak jadi pengingat palsu.
     ──────────────────────────────────────────────────────────────────── */
  function tindakLanjutBulan(k) {
    const p = k.split("-"), awal = new Date(+p[0], +p[1] - 1, 1), akhir = new Date(+p[0], +p[1], 0, 23, 59, 59);
    const kini = new Date(), acuan = akhir < kini ? akhir : kini;
    const diBulan = function (d) { return !!d && d >= awal && d <= akhir; };
    const bergerak = [], menunggu = [];
    let selesaiKemudian = 0;      /* tertunda di akhir bulan, sudah tuntas sekarang */
    data().forEach(function (it) {
      if (!it.dateObj || isNaN(it.dateObj) || it.dateObj >= awal) return;
      let t; try { t = tahapan(it); } catch (e) { return; }
      if (!t.dibantu) return;
      const serahSudah = t.serahTgl ? t.serahTgl <= akhir : t.serah.k === "selesai";
      const monSudah = t.monTgl ? t.monTgl <= akhir : t.mon.k === "selesai";
      const tanpaMonitor = !t.monTgl && t.mon.k === "lewat" && serahSudah;      // terpal: cukup diserahkan
      const status = !serahSudah ? "salur" : (monSudah || tanpaMonitor) ? "tuntas" : "monitor";
      const peristiwa = [];
      if (diBulan(t.serahTgl)) peristiwa.push("serah");
      if (diBulan(t.monTgl)) peristiwa.push("mon");
      if (peristiwa.length) { bergerak.push({ it: it, t: t, peristiwa: peristiwa, status: status }); return; }

      /* Mulai di sini daftarnya bukan potret sejarah lagi, melainkan daftar
         KERJA: yang sampai hari ini benar-benar belum kelar. Jadi yang
         menentukan status SEKARANG - statusOf(), persis yang dipakai dasbor -
         bukan status per akhir bulan.

         Dua-duanya perlu: yang sudah dimonitor sesudah bulan itu tidak lagi
         muncul, dan yang per akhir bulan terlanjur dianggap tuntas padahal
         dasbor bilang belum, sekarang ikut muncul. */
      const stKini = statusOf(it);
      if (stKini === "tuntas") { if (status !== "tuntas") selesaiKemudian++; return; }
      /* Tanpa tanggal serah terima, hitungannya jatuh ke asesmen - lebih
         berguna daripada kolom "-" yang tidak mengatakan apa-apa. */
      const sejak = stKini === "salur" ? t.kaji : (t.serahTgl || t.kaji);
      menunggu.push({ it: it, t: t, status: stKini, sejak: sejak, dariSerah: stKini !== "salur" && !!t.serahTgl,
        hari: sejak ? hariAntara(sejak, kini) : null });
    });
    bergerak.sort(function (a, b) { return a.t.kaji - b.t.kaji; });
    menunggu.sort(function (a, b) { return (b.hari || 0) - (a.hari || 0); });
    return { awal: awal, akhir: akhir, acuan: acuan, kini: kini, bergerak: bergerak, menunggu: menunggu,
      selesaiKemudian: selesaiKemudian, diBulan: diBulan };
  }

  function ringkasTindakLanjut(tl) {
    const nSerah = tl.bergerak.filter(function (x) { return x.peristiwa.indexOf("serah") !== -1; }).length;
    const nMon = tl.bergerak.filter(function (x) { return x.peristiwa.indexOf("mon") !== -1; }).length;
    return { serah: nSerah, mon: nMon };
  }

  function htmlTindakLanjut(tl, k) {
    if (!tl.bergerak.length && !tl.menunggu.length) return "";
    const bln = namaBulan(k);
    const akhirTeks = tl.akhir.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
    const r = ringkasTindakLanjut(tl);
    const chip = function (st) { return '<span class="cip st" style="--c:' + STATUS[st][1] + '">' + STATUS[st][0] + "</span>"; };
    const lokasi = function (it) { return [it.desakelurahan, it.kec].filter(function (x) { return x && x !== "-"; }).map(esc).join(", ") || "-"; };
    const tandaBulanIni = '<span class="tl-bulan-ini">bulan ini</span>';
    const langkah = function (nama, keadaan, teks, ket, lanjutHijau) {
      return '<li class="tl-' + keadaan + (lanjutHijau ? " tl-sambung" : "") + '"><i></i><s>' + nama + "</s><b>" + teks + "</b>" + (ket ? "<em>" + ket + "</em>" : "") + "</li>";
    };

    const kartu = tl.bergerak.map(function (x) {
      const it = x.it, t = x.t;
      // serah terima
      let sK, sT, sE;
      if (t.serahTgl) { sK = tl.diBulan(t.serahTgl) ? "kini" : "selesai"; sT = esc(tglPendek(t.serahTgl)) + (sK === "kini" ? tandaBulanIni : ""); sE = hariAntara(t.kaji, t.serahTgl) + " hari setelah asesmen"; }
      else { sK = "selesai"; sT = esc(t.serah.teks); sE = t.serah.ket ? esc(t.serah.ket) : ""; }
      // monitoring, per akhir bulan
      let mK, mT, mE;
      if (t.monTgl && t.monTgl <= tl.akhir) { mK = tl.diBulan(t.monTgl) ? "kini" : "selesai"; mT = esc(tglPendek(t.monTgl)) + (mK === "kini" ? tandaBulanIni : ""); mE = t.serahTgl ? hariAntara(t.serahTgl, t.monTgl) + " hari setelah serah terima" : ""; }
      else if (x.status === "tuntas") { mK = "lewat"; mT = "Tidak diperlukan"; mE = ""; }
      else { mK = "tunggu"; mT = "Belum"; mE = t.serahTgl ? "menunggu " + hariAntara(t.serahTgl, tl.acuan) + " hari per " + esc(tl.acuan.toLocaleDateString("id-ID", { day: "numeric", month: "short" })) : ""; }
      return '<article class="tl"><header><div><s>Asesmen ' + esc(namaBulan(kunciBulan(t.kaji))) + " · " + esc(it.bencana || "Bencana") + "</s><b>" + esc(it.nama || "-") + "</b><em>" + lokasi(it) + "</em></div>" +
        '<div class="tl-status"><s>Per akhir bulan</s>' + chip(x.status) + "</div></header>" +
        '<ol class="tl-alur">' +
          langkah("Asesmen", "selesai", esc(tglPendek(t.kaji)), "", true) +
          langkah("Serah terima", sK, sT, sE, mK === "selesai" || mK === "kini") +
          langkah("Monitoring", mK, mT, mE, false) +
        "</ol></article>";
    }).join("");

    const baris = tl.menunggu.map(function (x, i) {
      const it = x.it;
      const tahap = x.status === "salur" ? "Penyaluran bantuan" : "Monitoring";
      const dasar = x.dariSerah ? "sejak serah terima" : "sejak asesmen";
      return "<tr><td class=\"n\">" + (i + 1) + "</td><td><b>" + esc(it.nama || "-") + "</b><br><span class=\"redup\">" + esc(it.bencana || "") + "</span></td><td>" + lokasi(it) + "</td>" +
        "<td>" + esc(tglPendek(x.t.kaji)) + "</td><td>" + chip(x.status) + "</td>" +
        "<td class=\"n" + (x.hari > 30 ? " lama" : "") + "\">" + (x.hari === null ? "-" : x.hari + " hari") + "<br><span class=\"redup\">" + dasar + "</span></td></tr>";
    }).join("");

    const angkaTl = function (n, label, warna) { return '<div><b' + (warna ? ' style="color:' + warna + '"' : "") + ">" + n + "</b><s>" + label + "</s></div>"; };
    return '<div class="bab"><h2>Tindak lanjut laporan sebelumnya</h2><span>posisi per ' + esc(akhirTeks) + "</span></div>" +
      '<p class="pengantar">Laporan dari bulan-bulan sebelumnya yang tahap penanganannya berlanjut pada ' + esc(bln) +
        ", serta yang sampai sekarang belum kelar. Kartu <b>Bergerak bulan ini</b> dihitung per akhir bulan laporan — " +
        "itu catatan apa yang terjadi selama " + esc(bln) + ". Tabel <b>Masih menunggu</b> dihitung per hari ini, " +
        "sebab ia daftar kerja: yang sudah dikerjakan sesudah bulan ini tidak lagi dicantumkan.</p>" +
      '<div class="tl-angka">' +
        angkaTl(tl.bergerak.length, "ditindaklanjuti") + angkaTl(r.serah, "serah terima", "#C98A12") +
        angkaTl(r.mon, "monitoring", "#2A9384") + angkaTl(tl.menunggu.length, "masih menunggu", tl.menunggu.length ? "#CC4430" : "") +
        (tl.selesaiKemudian ? angkaTl(tl.selesaiKemudian, "tuntas kemudian", "#2A9384") : "") +
      "</div>" +
      (tl.bergerak.length
        ? '<h3 class="tl-sub">Bergerak bulan ini<span>' + tl.bergerak.length + " laporan</span></h3>" + kartu
        : '<p class="pengantar">Tidak ada serah terima atau monitoring laporan lama pada bulan ini.</p>') +
      (tl.menunggu.length
        ? '<h3 class="tl-sub">Masih menunggu dari bulan sebelumnya<span>' + tl.menunggu.length + " laporan · posisi " +
          esc(tl.kini.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })) + " · urut terlama</span></h3>" +
          '<table class="tl-tabel"><thead><tr><th class="n">No</th><th>Nama KK</th><th>Desa / Kecamatan</th><th>Asesmen</th><th>Tertunda di</th><th class="n">Lama</th></tr></thead><tbody>' + baris + "</tbody></table>"
        : "");
  }

  /* ── grafik SVG (warna cetak, tanpa token tema) ── */
  function grafikTanggal(daftar, k) {
    const p = k.split("-"), hari = new Date(+p[0], +p[1], 0).getDate();
    const jenis = urutJenis(daftar);
    const per = Array.from({ length: hari }, function () { return {}; });
    daftar.forEach(function (it) { const d = it.dateObj.getDate() - 1; const j = it.bencana || "Lainnya"; per[d][j] = (per[d][j] || 0) + 1; });
    const maks = Math.max(1, ...per.map(function (o) { return Object.values(o).reduce(function (a, b) { return a + b; }, 0); }));
    const W = 680, H = 170, kiri = 26, bawah = 22, atas = 10, lebar = (W - kiri) / hari, tinggi = H - bawah - atas;
    const puncak = Math.max(2, Math.ceil(maks / 2) * 2);
    let s = "";
    [0, puncak / 2, puncak].forEach(function (v) {
      const y = atas + tinggi - v / puncak * tinggi;
      s += '<line x1="' + kiri + '" x2="' + W + '" y1="' + y + '" y2="' + y + '" stroke="#E3E7E4" stroke-width="1"/><text x="' + (kiri - 6) + '" y="' + (y + 3) + '" text-anchor="end" class="g-sb">' + v + "</text>";
    });
    per.forEach(function (o, i) {
      let y = atas + tinggi;
      jenis.forEach(function (j, ji) {
        const n = o[j.nama] || 0; if (!n) return;
        const t = n / puncak * tinggi; y -= t;
        s += '<rect x="' + (kiri + i * lebar + lebar * 0.18).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + (lebar * 0.64).toFixed(1) + '" height="' + t.toFixed(1) + '" rx="2" fill="' + WARNA_JENIS[ji % WARNA_JENIS.length] + '"/>';
      });
      if ((i + 1) % (hari > 20 ? 2 : 1) === 1 || i === hari - 1) s += '<text x="' + (kiri + i * lebar + lebar / 2).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" class="g-sb">' + (i + 1) + "</text>";
    });
    return '<svg viewBox="0 0 ' + W + " " + H + '" class="g">' + s + "<\/svg>";
  }
  /* ══ PETA SEBARAN ═════════════════════════════════════════════════
     Proyeksi sederhana: Mercator datar dengan koreksi cos(lintang).
     Pada rentang kurang dari satu derajat, penyimpangannya jauh di bawah
     satu piksel pada ukuran cetak - dan ini peta ikhtisar, bukan peta
     ukur. Hasilnya dihitung sekali lalu disimpan, karena batasnya tidak
     pernah berubah.
     ══════════════════════════════════════════════════════════════════ */
  /* Satu wadah per bingkai: sekabupaten ("_kab") dan satu per kecamatan
     yang pernah disorot. Batasnya tidak pernah berubah, jadi cukup
     dihitung sekali per bingkai. */
  const petaWadah = {};
  function siapkanPeta(fokus) {
    const kunci = fokus ? "f:" + String(fokus).toLowerCase().trim() : "_kab";
    if (petaWadah[kunci] !== undefined) return petaWadah[kunci];
    let geo = null;
    try { geo = typeof BATAS_KECAMATAN !== "undefined" ? BATAS_KECAMATAN : null; } catch (e) {}
    if (!geo || !geo.features || !geo.features.length) { petaWadah[kunci] = false; return false; }

    const telusur = function (koor, f) {
      if (typeof koor[0] === "number") { f(koor); return; }
      koor.forEach(function (k) { telusur(k, f); });
    };

    /* Bingkai: seluruh kabupaten, atau satu kecamatan dengan ruang sisa
       di tepinya supaya tetangganya ikut kelihatan - pembaca perlu tahu
       kecamatan ini duduk di sebelah mana. */
    let pusat = null;
    if (fokus) {
      pusat = geo.features.filter(function (ft) {
        return samaKec(ft.properties.kecamatan, fokus);
      })[0] || null;
      if (!pusat) { petaWadah[kunci] = false; return false; }
    }
    let minX = 1e9, maksX = -1e9, minY = 1e9, maksY = -1e9;
    (pusat ? [pusat] : geo.features).forEach(function (ft) {
      telusur(ft.geometry.coordinates, function (p) {
        if (p[0] < minX) minX = p[0]; if (p[0] > maksX) maksX = p[0];
        if (p[1] < minY) minY = p[1]; if (p[1] > maksY) maksY = p[1];
      });
    });
    if (pusat) {
      const lx = (maksX - minX) * 0.17, ly = (maksY - minY) * 0.17;
      minX -= lx; maksX += lx; minY -= ly; maksY += ly;
    }

    const kx = Math.cos((minY + maksY) / 2 * Math.PI / 180);
    const lebarGeo = (maksX - minX) * kx, tinggiGeo = maksY - minY;
    const W = 680, PAD = 6;
    /* Sekabupaten memakai tinggi tetap; satu kecamatan mengikuti bentuk
       aslinya, dibatasi supaya kecamatan yang sangat panjang atau sangat
       pipih tidak menghasilkan gambar yang tak masuk halaman. */
    const H = pusat
      ? Math.max(340, Math.min(700, Math.round((W - PAD * 2) * tinggiGeo / lebarGeo) + PAD * 2))
      : 548;
    const sk = Math.min((W - PAD * 2) / lebarGeo, (H - PAD * 2) / tinggiGeo);
    const offX = (W - lebarGeo * sk) / 2, offY = (H - tinggiGeo * sk) / 2;
    const px = function (lon, lat) {
      return [(lon - minX) * kx * sk + offX, (maksY - lat) * sk + offY];
    };
    const cincin = function (c) {
      return c.map(function (p, n) {
        const q = px(p[0], p[1]);
        return (n ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1);
      }).join("") + "Z";
    };

    /* Semua kecamatan tetap digambar, juga pada bingkai satu kecamatan:
       yang di luar bingkai dipotong sendiri oleh SVG dan tersisa sebagai
       bentuk pucat di tepi - itulah konteksnya. */
    const kec = geo.features.map(function (ft) {
      const gm = ft.geometry;
      const poli = gm.type === "Polygon" ? [gm.coordinates] : gm.coordinates;
      let sx = 0, sy = 0, n = 0;
      telusur(gm.coordinates, function (p) { const q = px(p[0], p[1]); sx += q[0]; sy += q[1]; n++; });
      return {
        nama: ft.properties.kecamatan,
        d: poli.map(function (q) { return q.map(cincin).join(""); }).join(""),
        cx: +(sx / n).toFixed(1), cy: +(sy / n).toFixed(1)
      };
    });
    petaWadah[kunci] = { W: W, H: H, kec: kec, px: px,
      fokus: pusat ? pusat.properties.kecamatan : "" };
    return petaWadah[kunci];
  }

  function samaKec(a, b) {
    return String(a || "").toLowerCase().trim() === String(b || "").toLowerCase().trim();
  }

  /* Laporan tanpa koordinat TIDAK boleh hilang diam-diam dari peta:
     jumlahnya disebut di bawah gambar. Peta yang membuang 12 dari 37
     titik tanpa berkata apa-apa lebih menyesatkan daripada tidak ada
     peta sama sekali. Hal yang sama berlaku untuk titik yang jatuh di
     luar bingkai - SVG memotongnya tanpa suara, jadi di sini dihitung. */
  function petaSebaran(daftar, jenis, opsi) {
    opsi = opsi || {};
    const P = siapkanPeta(opsi.fokus);
    if (!P) return "";
    const palet = opsi.warna && opsi.warna.length ? opsi.warna : WARNA_JENIS;
    const isiKena = opsi.isiKena || "#EDF2F0";
    const garisKena = opsi.garisKena || "#B9C6C2";

    const warnaJ = {};
    jenis.forEach(function (j, i) { warnaJ[j.nama] = palet[i % palet.length]; });

    const perKec = {};
    let tanpaTitik = 0, luarBingkai = 0;
    const noda = [];
    daftar.forEach(function (it) {
      if (it.kec && it.kec !== "-") perKec[it.kec] = (perKec[it.kec] || 0) + 1;
      const la = parseFloat(it.lat), ln = parseFloat(it.lng);
      if (!isFinite(la) || !isFinite(ln) || (!la && !ln)) { tanpaTitik++; return; }
      const q = P.px(ln, la);
      if (q[0] < 0 || q[0] > P.W || q[1] < 0 || q[1] > P.H) { luarBingkai++; return; }
      noda.push('<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) +
        '" r="' + (P.fokus ? "5" : "3.6") + '" fill="' +
        (warnaJ[it.bencana || "Lainnya"] || "#7A8B83") +
        '" fill-opacity=".9" stroke="#fff" stroke-width="1"/>');
    });

    const bentuk = P.kec.map(function (k) {
      const kena = P.fokus ? samaKec(k.nama, P.fokus) : (perKec[k.nama] || 0) > 0;
      return '<path d="' + k.d + '" fill="' + (kena ? isiKena : "#fff") +
        '" stroke="' + (kena ? garisKena : "#E6ECEA") + '" stroke-width="' +
        (kena ? 0.9 : 0.7) + '" stroke-linejoin="round"/>';
    }).join("");

    /* Nama digambar TERAKHIR supaya halo putihnya menang atas titik.
       Pada bingkai sekabupaten: hanya kecamatan yang cukup banyak
       kejadiannya, agar peta tidak penuh tulisan. Pada bingkai satu
       kecamatan: justru TETANGGANYA yang diberi nama - yang disorot
       sudah disebut di judul bagian, dan menulisnya di tengah gambar
       hanya akan bertumpuk dengan titik. */
    const nama = P.kec.filter(function (k) {
      if (P.fokus) {
        return !samaKec(k.nama, P.fokus) &&
          k.cx > 12 && k.cx < P.W - 12 && k.cy > 12 && k.cy < P.H - 12;
      }
      return (perKec[k.nama] || 0) >= 2;
    }).map(function (k) {
      const tetangga = !!P.fokus;
      return '<text x="' + k.cx + '" y="' + (k.cy - 9) + '" text-anchor="middle" ' +
        'font-size="' + (tetangga ? 7.5 : 8) + '" font-weight="' + (tetangga ? 500 : 600) +
        '" fill="' + (tetangga ? "#9AA6A2" : "#10231F") + '" paint-order="stroke" ' +
        'stroke="#fff" stroke-width="2.6">' + esc(k.nama) + "<\/text>";
    }).join("");

    const catat = [];
    if (tanpaTitik) catat.push(tanpaTitik + " dari " + daftar.length +
      " laporan belum punya koordinat, jadi tidak muncul sebagai titik.");
    if (luarBingkai) catat.push(luarBingkai + " titik jatuh di luar bingkai peta - " +
      "koordinatnya perlu diperiksa.");
    const kaki = catat.length ? '<p class="pt-kaki">' + catat.join(" ") + "<\/p>" : "";

    return '<svg viewBox="0 0 ' + P.W + " " + P.H + '" class="pt" role="img" ' +
      'aria-label="Sebaran kejadian di ' + esc(P.fokus ? "Kecamatan " + P.fokus : "Kabupaten Jember") +
      '">' + bentuk + noda.join("") + nama + "<\/svg>" + kaki;
  }

  function urutJenis(daftar) {
    const hit = {};
    daftar.forEach(function (it) { const j = it.bencana || "Lainnya"; hit[j] = (hit[j] || 0) + 1; });
    return Object.keys(hit).sort(function (a, b) { return hit[b] - hit[a]; }).map(function (n) { return { nama: n, n: hit[n] }; });
  }
  function batangMendatar(baris, warna) {
    const maks = Math.max(1, ...baris.map(function (b) { return b.n; }));
    return '<div class="bm">' + baris.map(function (b, i) {
      const w = typeof warna === "function" ? warna(b, i) : warna;
      return '<div class="bm-b"><span class="bm-n">' + esc(b.nama) + '</span><span class="bm-j"><i style="width:' + (b.n / maks * 100).toFixed(1) + "%;background:" + w + '"></i></span><b>' + b.n + "</b></div>";
    }).join("") + "</div>";
  }

  /* ── dokumen ── */
  /* ══ SAMPUL BULANAN ══════════════════════════════════════════════════
     Sengaja kebalikan sampul tahunan (malam gelap, cahaya berpendar, garis
     tipis, angka tahun raksasa). Sampul bulanan TERANG dan DATAR: kertas
     muda + satu bidang warna pekat berisi motif geometri padat, nama BULAN
     sebagai judul, dan kalender bulan itu dengan tanggal kejadian ditandai.

     Setiap bulan punya warna sendiri (RONA_BULAN - bulan yang berurutan
     dibuat kontras) dan keluarga motif sendiri (MOTIF_BULAN), jadi dua
     bulan tidak pernah bersampul serupa. Rincian motif, nada warna, dan
     tata letak diacak ulang setiap kali "Buat PDF" diklik.
     ════════════════════════════════════════════════════════════════════ */
  const RONA_BULAN = [210, 330, 88, 180, 12, 240, 38, 300, 150, 270, 55, 120];
  const MOTIF_BULAN = ["kolom", "matahari", "ubin", "diagonal", "cincin", "tangga", "ombak", "titik", "truchet", "hujan", "teras", "segitiga"];

  function sampulBulanan(k, daftar, info, benih) {
    const p = k.split("-"), th = +p[0], bl = +p[1] - 1;
    const r = acakBenih(benih);
    const W = 210, H = 297;
    const f1 = function (n) { return (Math.round(n * 10) / 10).toString(); };
    let defs = "", urutId = 0;
    const idBaru = function (x) { return "b" + th + bl + x + (urutId++); };

    /* ── warna: satu rona per bulan, dalam beberapa nada ── */
    const h = RONA_BULAN[bl] + r.antara(-6, 6);
    const kuning = h > 40 && h < 100;                    // kuning & zaitun perlu lebih gelap supaya tidak kusam
    const s = r.antara(34, 46);
    const L = kuning ? r.antara(27, 31) : r.antara(30, 35);
    const DASAR = hsl(h, s, L);
    const MUDA = hsl(h + r.antara(-8, 8), s - 4, L + 12);
    const MUDA2 = hsl(h + r.antara(-8, 8), s - 10, L + 26);
    const GELAP = hsl(h, s + 4, L - 10);
    const PUCAT = hsl(h, 24, 84);
    const dekatJingga = Math.abs(((h - 22 + 540) % 360) - 180) < 42;
    const AKSEN = dekatJingga ? hsl(h + 180, 30, 88) : "#E0600E";
    const KERTAS = hsl(h, 22, 95.5), TINTA = hsl(h, 30, 13), REDUP = hsl(h, 10, 42), GARIS = hsl(h, 14, 84);
    const nada = function () { return r.pilih([MUDA, MUDA, MUDA2, GELAP, GELAP]); };

    // potongan kotak untuk ubin truchet (seperempat lingkaran per sel)
    const idSel = function (x, y, sel) {
      const id = idBaru("t");
      defs += '<clipPath id="' + id + '"><rect x="' + f1(x) + '" y="' + f1(y) + '" width="' + f1(sel + 0.2) + '" height="' + f1(sel + 0.2) + '"/></clipPath>';
      return id;
    };

    /* ── motif: bangun padat di dalam bidang warna ── */
    const MOTIF = {
      kolom: function (b) {
        let g = "", x = b.x - r.antara(0, 8), i = 0;
        const aksen = r.bulat(2, 5);
        while (x < b.x + b.w) {
          const lb = r.antara(12, 30), t = r.antara(b.h * 0.3, b.h * 0.92), y = b.y + b.h - t;
          const c = i === aksen ? AKSEN : nada();
          g += r() < 0.45
            ? '<path d="M' + f1(x) + " " + f1(y + lb / 2) + "A" + f1(lb / 2) + " " + f1(lb / 2) + " 0 0 1 " + f1(x + lb) + " " + f1(y + lb / 2) + "V" + f1(b.y + b.h) + "H" + f1(x) + 'Z" fill="' + c + '"/>'
            : '<rect x="' + f1(x) + '" y="' + f1(y) + '" width="' + f1(lb) + '" height="' + f1(t) + '" fill="' + c + '"/>';
          x += lb + r.antara(0, 2.5); i++;
        }
        return g;
      },
      matahari: function (b) {
        const cx = b.x + b.w * r.antara(0.25, 0.75), cy = b.y + b.h + r.antara(-10, 10), n = r.bulat(5, 8), R = b.w * r.antara(0.6, 0.85);
        const urut = r.kocok([MUDA, MUDA2, GELAP, PUCAT, MUDA]);
        let g = "";
        for (let i = 0; i < n; i++) g += '<circle cx="' + f1(cx) + '" cy="' + f1(cy) + '" r="' + f1(R * (1 - i / n)) + '" fill="' + (i % 2 ? DASAR : urut[i % urut.length]) + '"/>';
        return g + '<circle cx="' + f1(cx) + '" cy="' + f1(cy) + '" r="' + f1(R / n * 0.7) + '" fill="' + AKSEN + '"/>';
      },
      ubin: function (b) {
        const kol = r.bulat(6, 9), sel = b.w / kol, bar = Math.ceil(b.h / sel) + 1;
        let g = "";
        for (let j = 0; j < bar; j++) for (let i = 0; i < kol; i++) {
          const u = r();
          if (u < 0.28) continue;
          const c = u < 0.34 ? AKSEN : u < 0.7 ? MUDA : u < 0.86 ? GELAP : MUDA2;
          g += '<rect x="' + f1(b.x + i * sel + sel * 0.08) + '" y="' + f1(b.y + j * sel + sel * 0.08) + '" width="' + f1(sel * 0.84) + '" height="' + f1(sel * 0.84) + '" rx="' + f1(sel * 0.2) + '" fill="' + c + '"/>';
        }
        return g;
      },
      diagonal: function (b) {
        const sudut = r.pilih([28, -28, 40, -40, 55, -55]), cx = b.x + b.w / 2, cy = b.y + b.h / 2;
        const aksen = r.bulat(3, 8);
        let g = '<g transform="rotate(' + sudut + " " + f1(cx) + " " + f1(cy) + ')">', x = cx - 260, i = 0;
        while (x < cx + 260) {
          const lb = r.antara(8, 24);
          if (r() < 0.75) g += '<rect x="' + f1(x) + '" y="' + f1(cy - 260) + '" width="' + f1(lb) + '" height="520" fill="' + (i === aksen ? AKSEN : nada()) + '"/>';
          x += lb + r.antara(2, 14); i++;
        }
        return g + "</g>";
      },
      cincin: function (b) {
        const pj = r.pilih([[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 1]]);
        const cx = b.x + b.w * pj[0], cy = b.y + b.h * pj[1], n = r.bulat(7, 11), R = Math.hypot(b.w, b.h) * r.antara(0.75, 0.95);
        const urut = [MUDA, GELAP, MUDA2, DASAR];
        let g = "";
        for (let i = 0; i < n; i++) g += '<circle cx="' + f1(cx) + '" cy="' + f1(cy) + '" r="' + f1(R * (1 - i / n)) + '" fill="' + (i === n - 2 ? AKSEN : urut[i % urut.length]) + '"/>';
        return g;
      },
      tangga: function (b) {
        const n = r.bulat(6, 10), lb = b.w / n, naik = r() < 0.5;
        let g = "";
        for (let i = 0; i < n; i++) {
          const k2 = naik ? i : n - 1 - i, t = b.h * (0.18 + 0.78 * (k2 + 1) / n);
          const c = k2 === n - 1 ? AKSEN : [MUDA2, MUDA, GELAP][i % 3];
          g += '<rect x="' + f1(b.x + i * lb) + '" y="' + f1(b.y + b.h - t) + '" width="' + f1(lb + 0.3) + '" height="' + f1(t) + '" fill="' + c + '"/>';
          if (r() < 0.5) g += '<rect x="' + f1(b.x + i * lb) + '" y="' + f1(b.y + b.h - t) + '" width="' + f1(lb + 0.3) + '" height="' + f1(Math.min(t, r.antara(3, 7))) + '" fill="' + PUCAT + '" fill-opacity=".55"/>';
        }
        return g;
      },
      ombak: function (b) {
        const n = r.bulat(4, 7), amp = r.antara(4, 11), fr = r.antara(0.025, 0.05), urut = r.kocok([MUDA, MUDA2, GELAP, PUCAT, MUDA]);
        let g = "";
        for (let i = 0; i < n; i++) {
          const y0 = b.y + b.h * (0.15 + 0.8 * i / n), fase = r.antara(0, 6);
          let d = "M" + f1(b.x - 2) + " " + f1(y0);
          for (let x = b.x - 2; x <= b.x + b.w + 2; x += 3) d += "L" + f1(x) + " " + f1(y0 + Math.sin(x * fr + fase) * amp);
          g += '<path d="' + d + "L" + f1(b.x + b.w + 2) + " " + f1(b.y + b.h + 2) + "L" + f1(b.x - 2) + " " + f1(b.y + b.h + 2) + 'Z" fill="' + (i === n - 1 && r() < 0.6 ? AKSEN : urut[i % urut.length]) + '"/>';
        }
        return g;
      },
      titik: function (b) {
        const jarak = r.antara(6.5, 10), fx = b.x + b.w * r.antara(0, 1), fy = b.y + b.h * r.antara(0, 1), maks = Math.hypot(b.w, b.h);
        const warna = r.pilih([MUDA2, PUCAT, MUDA]);
        let g = "";
        for (let y = b.y + jarak / 2; y < b.y + b.h; y += jarak) for (let x = b.x + jarak / 2; x < b.x + b.w; x += jarak) {
          const rad = jarak * 0.48 * Math.pow(Math.max(0, 1 - Math.hypot(x - fx, y - fy) / maks), 1.6);
          if (rad > 0.35) g += '<circle cx="' + f1(x) + '" cy="' + f1(y) + '" r="' + f1(rad) + '" fill="' + warna + '"/>';
        }
        return g + '<circle cx="' + f1(fx) + '" cy="' + f1(fy) + '" r="' + f1(jarak * 0.9) + '" fill="' + AKSEN + '"/>';
      },
      truchet: function (b) {
        const sel = r.antara(15, 24), kol = Math.ceil(b.w / sel), bar = Math.ceil(b.h / sel);
        let g = "";
        for (let j = 0; j < bar; j++) for (let i = 0; i < kol; i++) {
          const x = b.x + i * sel, y = b.y + j * sel, pj = r.bulat(0, 3);
          const cx = x + (pj === 1 || pj === 2 ? sel : 0), cy = y + (pj >= 2 ? sel : 0);
          const c = r() < 0.06 ? AKSEN : (i + j) % 2 ? MUDA : GELAP;
          g += '<circle cx="' + f1(cx) + '" cy="' + f1(cy) + '" r="' + f1(sel) + '" fill="' + c + '" clip-path="url(#' + idSel(x, y, sel) + ')"/>';
        }
        return g;
      },
      hujan: function (b) {
        const lb = r.antara(3.2, 5.5), jarak = lb + r.antara(2, 5);
        let g = "";
        for (let x = b.x + jarak / 2; x < b.x + b.w; x += jarak) {
          const pj = b.h * r.antara(0.15, 0.85);
          const c = r() < 0.05 ? AKSEN : r.pilih([MUDA, MUDA2, MUDA, GELAP]);
          g += '<line x1="' + f1(x) + '" y1="' + f1(b.y - 5) + '" x2="' + f1(x) + '" y2="' + f1(b.y + pj) + '" stroke="' + c + '" stroke-width="' + f1(lb) + '" stroke-linecap="round"/>';
        }
        return g;
      },
      teras: function (b) {
        const n = r.bulat(6, 10), urut = r.kocok([MUDA, MUDA2, GELAP, PUCAT, MUDA, GELAP]);
        let g = "";
        for (let i = 0; i < n; i++) {
          const y0 = b.y + b.h * (0.08 + 0.9 * i / n), lengk = r.antara(-26, 26), kanan = y0 + r.antara(-14, 14);
          g += '<path d="M' + f1(b.x - 2) + " " + f1(y0) + "Q" + f1(b.x + b.w * r.antara(0.3, 0.7)) + " " + f1(y0 + lengk) + " " + f1(b.x + b.w + 2) + " " + f1(kanan) +
            "V" + f1(b.y + b.h + 2) + "H" + f1(b.x - 2) + 'Z" fill="' + (i === n - 3 ? AKSEN : urut[i % urut.length]) + '"/>';
        }
        return g;
      },
      segitiga: function (b) {
        const sisi = r.antara(18, 30), t = sisi * 0.866;
        let g = "";
        for (let j = 0; j * t < b.h + t; j++) for (let i = -1; i * sisi / 2 < b.w + sisi; i++) {
          const u = r();
          if (u < 0.35) continue;
          const c = u < 0.4 ? AKSEN : u < 0.72 ? MUDA : u < 0.88 ? GELAP : MUDA2;
          const x = b.x + i * sisi / 2, y = b.y + j * t, atas = (i + j) % 2 === 0;
          g += '<path d="' + (atas
            ? "M" + f1(x) + " " + f1(y + t) + "L" + f1(x + sisi / 2) + " " + f1(y) + "L" + f1(x + sisi) + " " + f1(y + t)
            : "M" + f1(x) + " " + f1(y) + "L" + f1(x + sisi) + " " + f1(y) + "L" + f1(x + sisi / 2) + " " + f1(y + t)) + 'Z" fill="' + c + '"/>';
        }
        return g;
      }
    };

    const motif = MOTIF_BULAN[bl];
    const bidang = function (b) {
      const id = idBaru("b");
      defs += '<clipPath id="' + id + '"><rect x="' + f1(b.x) + '" y="' + f1(b.y) + '" width="' + f1(b.w) + '" height="' + f1(b.h) + '"/></clipPath>';
      return '<rect x="' + f1(b.x) + '" y="' + f1(b.y) + '" width="' + f1(b.w) + '" height="' + f1(b.h) + '" fill="' + DASAR + '"/><g clip-path="url(#' + id + ')">' + MOTIF[motif](b) + "</g>";
    };

    /* ── tulisan ── */
    const T = function (x, y, isi, o) {
      o = o || {};
      return '<text x="' + f1(x) + '" y="' + f1(y) + '" font-family="' + (o.font || "Plus Jakarta Sans") + '" font-size="' + (o.size || 3) + '" font-weight="' + (o.w || 400) + '" fill="' + (o.warna || TINTA) + '"' +
        (o.anchor ? ' text-anchor="' + o.anchor + '"' : "") + (o.ls !== undefined ? ' letter-spacing="' + o.ls + '"' : "") + ">" + isi + "</text>";
    };
    const DISP = "Bricolage Grotesque", MONO = "DM Mono";
    const nama = BULAN[bl];
    const ukuranJudul = function (lebar, maks) { return Math.min(maks, lebar / (nama.length * 0.6)); };
    const ringkasRp = function (n) {
      n = parseFloat(n) || 0;
      if (n >= 1e9) return "Rp" + (n / 1e9).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " M";
      if (n >= 1e6) return "Rp" + (n / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " jt";
      return rp(n);
    };
    const kop = function (x, y, warna) {
      return '<circle cx="' + f1(x + 6.3) + '" cy="' + f1(y + 6.3) + '" r="6.9" fill="#fff"/><image href="' + LOGO + '" x="' + f1(x) + '" y="' + f1(y) + '" width="12.6" height="12.6"/>' +
        T(x + 16.5, y + 5.4, "Badan Penanggulangan Bencana Daerah", { size: 3, w: 600, warna: warna }) +
        T(x + 16.5, y + 9.8, "Kabupaten Jember", { size: 3, w: 600, warna: warna });
    };
    // kop di atas bidang bermotif diberi alas warna dasar supaya tetap terbaca
    const kopBidang = function (x, y) {
      return '<rect x="' + f1(x - 4) + '" y="' + f1(y - 4) + '" width="94" height="20.6" rx="10.3" fill="' + DASAR + '"/>' + kop(x, y, "#fff");
    };
    const label = function (x, y, warna) {
      return '<rect x="' + f1(x) + '" y="' + f1(y - 2.4) + '" width="7" height="2" fill="' + AKSEN + '"/>' +
        T(x + 10, y, "LAPORAN BULANAN · E-JITUPASNA", { font: MONO, size: 2.6, w: 500, warna: warna, ls: 0.45 });
    };
    const angkaAngka = [[angka(info.kejadian), "kejadian dikaji"], [angka(info.jiwa), "jiwa terdampak"], [ringkasRp(info.nilai), "taksiran kerusakan"]];

    /* kalender: Senin di kiri, tanggal berkejadian diisi warna bulan */
    const hitung = {};
    daftar.forEach(function (it) { if (it.dateObj && !isNaN(it.dateObj)) { const d = it.dateObj.getDate(); hitung[d] = (hitung[d] || 0) + 1; } });
    const kalender = function (x, y, sel) {
      const geser = (new Date(th, bl, 1).getDay() + 6) % 7, jml = new Date(th, bl + 1, 0).getDate();
      let g = "";
      ["S", "S", "R", "K", "J", "S", "M"].forEach(function (hh, i) {
        g += T(x + i * sel + sel / 2, y, hh, { font: MONO, size: 2.3, w: 500, warna: i === 6 ? AKSEN : REDUP, anchor: "middle" });
      });
      for (let d = 1; d <= jml; d++) {
        const pos = geser + d - 1, cx = x + (pos % 7) * sel, cy = y + 3 + Math.floor(pos / 7) * sel;
        if (hitung[d]) {
          g += '<rect x="' + f1(cx + 0.5) + '" y="' + f1(cy + 0.5) + '" width="' + f1(sel - 1) + '" height="' + f1(sel - 1) + '" rx="' + f1(sel * 0.22) + '" fill="' + DASAR + '"/>' +
            T(cx + sel / 2, cy + sel * 0.66, d, { font: MONO, size: 2.6, w: 500, warna: "#fff", anchor: "middle" });
          if (hitung[d] > 1) g += '<circle cx="' + f1(cx + sel - 1.4) + '" cy="' + f1(cy + 1.4) + '" r="1.5" fill="' + AKSEN + '"/>' +
            T(cx + sel - 1.4, cy + 2.15, hitung[d], { size: 1.9, w: 700, warna: "#fff", anchor: "middle" });
        } else {
          g += T(cx + sel / 2, cy + sel * 0.66, d, { font: MONO, size: 2.5, warna: REDUP, anchor: "middle" });
        }
      }
      const yk = y + 3 + Math.ceil((geser + jml) / 7) * sel + 4;
      return g + '<rect x="' + f1(x + 0.5) + '" y="' + f1(yk - 2.3) + '" width="2.6" height="2.6" rx=".6" fill="' + DASAR + '"/>' +
        T(x + 4.6, yk, "tanggal dengan kejadian", { size: 2.3, warna: REDUP });
    };
    const statistikTegak = function (x, y, lebar) {
      return angkaAngka.map(function (a, i) {
        const yy = y + i * 15;
        return '<line x1="' + f1(x) + '" y1="' + f1(yy) + '" x2="' + f1(x + lebar) + '" y2="' + f1(yy) + '" stroke="' + GARIS + '" stroke-width=".3"/>' +
          T(x, yy + 8.4, a[0], { font: DISP, size: 7.4, w: 800, ls: -0.2 }) + T(x, yy + 12.4, a[1], { size: 2.6, warna: REDUP });
      }).join("");
    };
    const statistikDatar = function (x0, x1, y) {
      const lb = (x1 - x0) / 3;
      return '<line x1="' + f1(x0) + '" y1="' + f1(y) + '" x2="' + f1(x1) + '" y2="' + f1(y) + '" stroke="' + GARIS + '" stroke-width=".3"/>' +
        angkaAngka.map(function (a, i) {
          const x = x0 + i * lb;
          return (i ? '<line x1="' + f1(x - 3) + '" y1="' + f1(y + 3) + '" x2="' + f1(x - 3) + '" y2="' + f1(y + 15) + '" stroke="' + GARIS + '" stroke-width=".3"/>' : "") +
            T(x, y + 10, a[0], { font: DISP, size: 7.4, w: 800, ls: -0.2 }) + T(x, y + 14.4, a[1], { size: 2.6, warna: REDUP });
        }).join("");
    };
    const judulBulan = function (x, y, uk) { return T(x - uk * 0.03, y, nama, { font: DISP, size: f1(uk), w: 800, ls: f1(-uk * 0.04) }); };
    const tahunBaris = function (x, y, uk) {
      return T(x, y, th, { font: DISP, size: uk, w: 800, warna: DASAR, ls: -0.2 }) +
        T(x + uk * 2.5, y, "· periode 1–" + new Date(th, bl + 1, 0).getDate() + " " + nama + " " + th, { font: MONO, size: 2.6, warna: REDUP });
    };
    // blok teks di atas kertas: label, nama bulan, tahun, angka (kiri), kalender (kanan)
    const blokKertas = function (x0, x1, t0) {
      const uk = ukuranJudul(x1 - x0, 42), yJ = t0 + 8 + uk * 0.8, yT = yJ + 11, sel = 7.8, kx = x1 - 7 * sel;
      return label(x0, t0, REDUP) + judulBulan(x0, yJ, uk) + tahunBaris(x0, yT, 10) +
        statistikTegak(x0, yT + 10, kx - x0 - 14) + kalender(kx, yT + 13, sel);
    };

    const tata = r.pilih(["atas", "bawah", "bingkai"]);
    let isi = '<rect width="' + W + '" height="' + H + '" fill="' + KERTAS + '"/>';
    if (tata === "atas") {
      const fh = r.antara(138, 150);
      isi += bidang({ x: 0, y: 0, w: W, h: fh }) + kopBidang(16, 16) + blokKertas(18, 192, fh + 17);
    } else if (tata === "bawah") {
      const fy = r.antara(142, 152), uk = ukuranJudul(174, 44), yJ = 58 + uk * 0.8, sel = 7.4, kw = 7 * sel + 12, kh = 8 * sel + 12;
      isi += bidang({ x: 0, y: fy, w: W, h: H - fy }) + kop(18, 18, TINTA) + label(18, 56, REDUP) +
        judulBulan(18, yJ, uk) + tahunBaris(18, yJ + 12, 11) + statistikDatar(18, 192, yJ + 22) +
        '<rect x="' + f1(198 - kw) + '" y="' + f1(285 - kh) + '" width="' + f1(kw) + '" height="' + f1(kh) + '" rx="3" fill="' + KERTAS + '"/>' +
        kalender(198 - kw + 6, 285 - kh + 8, sel);
    } else {
      const ky = r.antara(128, 142);
      isi += bidang({ x: 0, y: 0, w: W, h: H }) + kopBidang(18, 18) +
        '<rect x="12" y="' + f1(ky) + '" width="186" height="' + f1(285 - ky) + '" rx="4" fill="' + KERTAS + '"/>' +
        blokKertas(22, 188, ky + 14);
    }

    return {
      svg: '<svg class="sampul-svg" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs>' + defs + "</defs>" + isi + "<\/svg>",
      desain: motif + " · " + tata + " · rona " + Math.round(h) + "°"
    };
  }

  /* Kartu satu kejadian - dipakai laporan bulanan dan laporan kecamatan.
     acuan: sudut pandang status (akhir bulan untuk bulanan, hari ini untuk
     kecamatan). nFoto: 0 berarti tanpa foto. */
  function kartuKejadian(it, nomor, acuan, nFoto) {
      const st = tahapan(it, acuan).status;
      const jenisW = KEC_KOTA.indexOf(String(it.kec || "").toLowerCase().trim()) >= 0 ? "Kelurahan" : "Desa";
      const alamat = [it.jalandusun && it.jalandusun !== "-" ? it.jalandusun : "",
        (it.rt && it.rt !== "-") || (it.rw && it.rw !== "-") ? "RT " + (it.rt || "-") + " / RW " + (it.rw || "-") : "",
        it.desakelurahan ? jenisW + " " + it.desakelurahan : "", it.kec ? "Kec. " + it.kec : ""].filter(Boolean).join(", ");
      const la = parseFloat(it.lat), ln = parseFloat(it.lng);
      const bagian = String(it.bagianRusak || "").split(",").map(function (x) { return x.trim(); }).filter(function (x) { return x && x !== "-"; });
      const bantuan = bantuanTeks(it);
      const foto = nFoto ? fotoLaporan(it, nFoto) : [];
      const tanggal = it.dateObj.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) + " · " +
        it.dateObj.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) + " WIB";
      const sel = function (label, isi) { return isi ? '<div class="sel"><s>' + label + "</s><b>" + isi + "</b></div>" : ""; };
      return { foto: foto.length, html: '<article class="kejadian">' +
        '<header><span class="no">' + String(nomor).padStart(2, "0") + '</span><div class="kep-teks"><span class="mata">' + esc(tanggal) + "</span>" +
          "<h3>" + esc(it.nama || "-") + "</h3><p>" + esc(alamat || "-") + (isFinite(la) && isFinite(ln) ? ' <span class="koord">' + la.toFixed(5) + ", " + ln.toFixed(5) + "</span>" : "") + "</p></div>" +
          '<div class="cip-kolom"><span class="cip">' + esc(it.bencana || "-") + '</span><span class="cip st" style="--c:' + STATUS[st][1] + '">' + STATUS[st][0] + "</span></div></header>" +
        '<div class="sel-kisi">' +
          sel("Tingkat kerusakan", esc(it.kerusakan || "-") + (bagian.length ? " · " + esc(bagian.join(", ")) : "")) +
          sel("Konstruksi", esc(it.konstruksi && it.konstruksi !== "-" ? it.konstruksi : "-") + (parseFloat(it.panjang) && parseFloat(it.lebar) ? " · " + it.panjang + " × " + it.lebar + " m" : "")) +
          sel("Taksiran kerusakan", adaAngka(it.nilaiKerusakan) ? rp(parseFloat(it.nilaiKerusakan)) : "-") +
          sel("Taksiran kerugian", adaAngka(it.nilaiKerugian) ? rp(parseFloat(it.nilaiKerugian)) : "-") +
          sel("Jiwa terdampak", adaAngka(it.jumlahKeluarga) ? angka(it.jumlahKeluarga) + " jiwa" : "-") +
          sel("Status rumah", esc(it.statusRumah && it.statusRumah !== "-" ? it.statusRumah : "")) +
        "</div>" +
        tahapHtml(it, acuan) +
        (it.pengkajian && it.pengkajian !== "-" ? '<div class="blok"><s>Pengkajian dampak</s><p>' + esc(it.pengkajian) + "</p></div>" : "") +
        (it.rekomendasi && it.rekomendasi !== "-" ? '<div class="blok"><s>Rekomendasi</s><p>' + esc(it.rekomendasi) + "</p></div>" : "") +
        (bantuan.length ? '<div class="blok"><s>Bantuan</s><div class="cip-daftar">' + bantuan.map(function (b) { return '<span class="cip lembut">' + esc(b) + "</span>"; }).join("") + "</div></div>" : "") +
        (it.personil && it.personil !== "-" && rapikanDaftarNama(it.personil) ? '<div class="blok"><s>Personil</s><p class="kecil">' + esc(rapikanDaftarNama(it.personil)) + "</p></div>" : "") +
        (foto.length ? '<div class="foto foto-' + foto.length + '">' + foto.map(function (src, fi) {
          return '<figure><img src="' + esc(src) + '" alt="Foto ' + (fi + 1) + '" referrerpolicy="no-referrer"><figcaption>Foto ' + (fi + 1) + "</figcaption></figure>";
        }).join("") + "</div>" : "") +
      "</article>" };
  }

  /* Lembar gaya cetak bersama. kaki = tulisan di kiri bawah tiap halaman. */
  function gayaCetak(kaki, tambahan) {
    return `@page{size:A4;margin:14mm 13mm 16mm;
  @top-center{content:""}
  @bottom-left{content:"${kaki}";font:7.5pt "DM Mono",monospace;color:#8A948F}
  @bottom-right{content:"Halaman " counter(page) " dari " counter(pages);font:7.5pt "DM Mono",monospace;color:#8A948F}}
@page sampul{margin:0}
.sampul{page:sampul;width:210mm;height:297mm;margin:16px auto 0;overflow:hidden;break-after:page;background:#fff;box-shadow:0 10px 30px -18px rgba(0,0,0,.4)}
.sampul-svg{display:block;width:210mm;height:297mm}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
html,body{margin:0;background:#E9EDEA;color:#141917;font-family:"Plus Jakarta Sans",system-ui,sans-serif;font-size:9.5pt;line-height:1.5}
.alat{position:sticky;top:0;z-index:5;display:flex;align-items:center;gap:12px;padding:10px 16px;background:#141917;color:#F3F5F2;font-size:13px}
.alat b{font-weight:700}.alat span{flex:1;min-width:0;opacity:.8}
.alat button{height:38px;padding:0 16px;border:0;border-radius:99px;background:#E0600E;color:#fff;font:700 13px "Plus Jakarta Sans",sans-serif;cursor:pointer}
.alat button:disabled{opacity:.55}
.kertas{width:210mm;max-width:100%;margin:16px auto;padding:14mm 13mm;background:#fff;box-shadow:0 10px 30px -18px rgba(0,0,0,.4)}
.halaman-baru{break-before:page}
.kop{display:flex;align-items:center;gap:14px;margin-bottom:14px;padding-bottom:10px;border-bottom:2px solid #141917}
.logo{width:58px;height:58px;object-fit:contain}
.mata{display:block;font-family:"DM Mono",monospace;font-size:7.5pt;letter-spacing:.08em;text-transform:uppercase;color:#E0600E}
h1{margin:4px 0 0;font-family:"Bricolage Grotesque",sans-serif;font-size:24pt;font-weight:800;letter-spacing:-.035em;line-height:1}
.bulan{margin:6px 0 0;font-family:"Bricolage Grotesque",sans-serif;font-size:15pt;font-weight:800;color:#E0600E;letter-spacing:-.02em}
.meta{margin:8px 0 14px;color:#56605B;font-size:8.5pt}
.kpi-kisi{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:12px}
.kpi{padding:9px 10px;border-radius:10px;background:#F1F4F1}
.kpi s{display:block;text-decoration:none;font-family:"DM Mono",monospace;font-size:6.8pt;letter-spacing:.06em;text-transform:uppercase;color:#8A948F}
.kpi b{display:block;margin-top:4px;font-family:"Bricolage Grotesque",sans-serif;font-size:14pt;font-weight:800;letter-spacing:-.02em;line-height:1.05;overflow-wrap:anywhere}
.kpi em{display:block;margin-top:3px;font-style:normal;font-size:7pt;color:#8A948F}
.grafik{break-inside:avoid;margin-bottom:12px;padding:10px 12px;border:1px solid #E3E7E4;border-radius:10px}
.grafik h2{margin:0 0 6px;font-size:9.5pt;font-weight:800}
.grafik h2.sub{margin-top:12px}
.dua{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.g{width:100%;height:auto;display:block}.g-sb{font:6.5pt "DM Mono",monospace;fill:#8A948F}
.pt{width:100%;height:auto;display:block}
.peta-sebar{break-inside:avoid}
.pt-sub{margin:0 0 6px;font-size:8pt;color:#8A948F;line-height:1.45}
.pt-kaki{margin:5px 0 0;font-size:7.4pt;color:#8A948F;line-height:1.45}
.leg{display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:6px;font-size:7.5pt;color:#56605B}
.leg i{display:inline-block;width:8px;height:8px;margin-right:5px;border-radius:2px;vertical-align:0}
.bm{display:flex;flex-direction:column;gap:5px}
.bm-b{display:grid;grid-template-columns:34% 1fr 24px;align-items:center;gap:8px;font-size:8pt}
.bm-n{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#2B322F}
.bm-j{height:9px;border-radius:99px;background:#EEF1EE;overflow:hidden}.bm-j i{display:block;height:100%;border-radius:99px}
.bm-b b{font-family:"DM Mono",monospace;font-weight:500;text-align:right}
.alur{display:flex;gap:3px;height:10px}.alur i{border-radius:99px}
.kosong{padding:40px;text-align:center;color:#8A948F;border:1px dashed #D5DAD6;border-radius:12px}
.bab{display:flex;align-items:baseline;gap:10px;margin:0 0 10px;padding-bottom:6px;border-bottom:2px solid #141917}
.bab h2{margin:0;font-family:"Bricolage Grotesque",sans-serif;font-size:16pt;font-weight:800;letter-spacing:-.03em}
.bab span{font-family:"DM Mono",monospace;font-size:8pt;color:#8A948F}
.kejadian{break-inside:avoid;margin-bottom:10px;padding:11px 12px;border:1px solid #E3E7E4;border-radius:12px}
.kejadian header{display:flex;align-items:flex-start;gap:10px}
.no{flex:0 0 auto;min-width:30px;height:30px;padding:0 6px;border-radius:9px;display:grid;place-items:center;background:#141917;color:#fff;font:600 9pt "DM Mono",monospace}
.kep-teks{flex:1;min-width:0}
.kep-teks .mata{color:#8A948F;letter-spacing:.04em}
.kejadian h3{margin:2px 0 0;font-family:"Bricolage Grotesque",sans-serif;font-size:12.5pt;font-weight:800;letter-spacing:-.02em;line-height:1.15}
.kejadian header p{margin:2px 0 0;font-size:8.2pt;color:#56605B}
.koord{font-family:"DM Mono",monospace;font-size:7.3pt;color:#8A948F;white-space:nowrap}
.cip-kolom{display:flex;flex-direction:column;align-items:flex-end;gap:4px}
.cip{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:99px;background:#F1F4F1;font-size:7.5pt;font-weight:700;white-space:nowrap}
.cip.st{color:var(--c);background:color-mix(in srgb,var(--c) 13%,#fff)}
.cip.st::before{content:"";width:5px;height:5px;border-radius:50%;background:currentColor}
.cip.lembut{font-weight:600;color:#2B322F}
.tahap{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:9px;padding:8px 10px;border-radius:9px;background:#F5F7F5;break-inside:avoid}
.th{position:relative;padding-left:14px;min-width:0}
.th i{position:absolute;left:0;top:4px;width:8px;height:8px;border-radius:50%;background:#2A9384}
.th-tunggu i{background:#fff;box-shadow:inset 0 0 0 2px #C98A12}
.th-lewat i{background:#CDD3CF}
.th s{display:block;text-decoration:none;font-family:"DM Mono",monospace;font-size:6.6pt;letter-spacing:.06em;text-transform:uppercase;color:#8A948F}
.th b{display:block;font-size:8.6pt;font-weight:700;line-height:1.3}
.th-tunggu b{color:#B26F0A}.th-lewat b{color:#8A948F;font-weight:600}
.th em{display:block;font-style:normal;font-size:7pt;color:#8A948F;line-height:1.3}
.sel-kisi{display:grid;grid-template-columns:repeat(3,1fr);gap:5px 12px;margin-top:9px;padding-top:8px;border-top:1px dashed #E3E7E4}
.sel s,.blok s{display:block;text-decoration:none;font-family:"DM Mono",monospace;font-size:6.6pt;letter-spacing:.06em;text-transform:uppercase;color:#8A948F}
.sel b{display:block;font-size:8.6pt;font-weight:700;line-height:1.3}
.blok{margin-top:8px}.blok p{margin:2px 0 0;font-size:8.5pt;line-height:1.55;color:#2B322F;text-align:justify}.blok p.kecil{font-size:8pt;text-align:left}
.cip-daftar{display:flex;flex-wrap:wrap;gap:4px;margin-top:3px}
.foto{display:grid;gap:5px;margin-top:9px}
.foto-1{grid-template-columns:1fr 1fr}.foto-2{grid-template-columns:1fr 1fr}.foto-3{grid-template-columns:repeat(3,1fr)}
.foto-4{grid-template-columns:repeat(4,1fr)}.foto-5,.foto-6{grid-template-columns:repeat(3,1fr)}
.foto figure{position:relative;margin:0;aspect-ratio:4/3;border-radius:8px;overflow:hidden;background:#EEF1EE}
.foto img{width:100%;height:100%;object-fit:cover;display:block}
.foto img.gagal{display:none}
.foto figure:has(img.gagal)::after{content:"Foto tidak dapat dimuat";position:absolute;inset:0;display:grid;place-items:center;font-size:7pt;color:#8A948F}
.foto figcaption{position:absolute;left:5px;bottom:5px;padding:1px 6px;border-radius:99px;background:rgba(0,0,0,.55);color:#fff;font:6.5pt "DM Mono",monospace}
.penutup{margin-top:14px;font-size:7.5pt;color:#8A948F}
/* tindak lanjut laporan sebelumnya */
.tl-catatan{margin:0 0 12px;padding:9px 12px;border-radius:10px;background:#FFF4EB;border:1px solid #F4D5BC;font-size:8.4pt;color:#5C3B22;line-height:1.45}
.tl-catatan b{display:block;margin-bottom:1px;font-size:8.8pt;color:#9A430C}
.pengantar{margin:-2px 0 10px;max-width:160mm;font-size:8.5pt;color:#56605B}
.tl-angka{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:6px;margin-bottom:6px}
.tl-angka div{padding:8px 10px;border-radius:10px;background:#F1F4F1}
.tl-angka b{display:block;font-family:"Bricolage Grotesque",sans-serif;font-size:17pt;font-weight:800;line-height:1;letter-spacing:-.02em}
.tl-angka s{display:block;margin-top:4px;text-decoration:none;font:500 6.8pt "DM Mono",monospace;letter-spacing:.06em;text-transform:uppercase;color:#8A948F}
.tl-sub{display:flex;align-items:baseline;gap:8px;margin:14px 0 7px;font-size:10pt;font-weight:800;break-after:avoid}
.tl-sub span{font:400 7.5pt "DM Mono",monospace;color:#8A948F}
.tl{break-inside:avoid;margin-bottom:7px;padding:10px 12px 11px;border:1px solid #E3E7E4;border-radius:12px}
.tl header{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.tl header s{display:block;text-decoration:none;font:500 6.6pt "DM Mono",monospace;letter-spacing:.06em;text-transform:uppercase;color:#8A948F}
.tl header b{display:block;margin-top:1px;font-family:"Bricolage Grotesque",sans-serif;font-size:11.5pt;font-weight:800;letter-spacing:-.02em;line-height:1.15}
.tl header em{font-style:normal;font-size:8pt;color:#56605B}
.tl-status{display:flex;flex-direction:column;align-items:flex-end;gap:3px;flex:0 0 auto}
.tl-alur{list-style:none;margin:10px 0 0;padding:0;display:grid;grid-template-columns:repeat(3,1fr)}
.tl-alur li{position:relative;padding:14px 10px 0 0;min-width:0}
.tl-alur li::before{content:"";position:absolute;left:5px;right:0;top:4px;height:2px;background:#DDE3E0}
.tl-alur li.tl-sambung::before{background:#2A9384}
.tl-alur li:last-child::before{display:none}
.tl-alur i{position:absolute;left:0;top:0;width:10px;height:10px;border-radius:50%;background:#2A9384;box-shadow:0 0 0 2px #fff}
.tl-alur .tl-kini i{background:#E0600E;box-shadow:0 0 0 2px #fff,0 0 0 4px #FAD9C1}
.tl-alur .tl-tunggu i{background:#fff;box-shadow:inset 0 0 0 2px #C98A12,0 0 0 2px #fff}
.tl-alur .tl-lewat i{background:#CDD3CF}
.tl-alur s{display:block;text-decoration:none;font:500 6.6pt "DM Mono",monospace;letter-spacing:.06em;text-transform:uppercase;color:#8A948F}
.tl-alur b{display:block;margin-top:1px;font-size:8.8pt;font-weight:700;line-height:1.3}
.tl-alur .tl-kini b{color:#B8480C}.tl-alur .tl-tunggu b{color:#B26F0A}.tl-alur .tl-lewat b{color:#8A948F;font-weight:600}
.tl-alur em{display:block;font-style:normal;font-size:7pt;color:#8A948F;line-height:1.35}
.tl-bulan-ini{display:inline-block;margin-left:5px;padding:1px 6px;border-radius:99px;background:#FCE3D0;color:#9A430C;font:600 6.2pt "DM Mono",monospace;letter-spacing:.05em;text-transform:uppercase;vertical-align:1px}
.tl-tabel{width:100%;border-collapse:collapse;font-size:8pt}
.tl-tabel th{padding:5px 6px;border-bottom:1.5px solid #141917;text-align:left;font:500 6.6pt "DM Mono",monospace;letter-spacing:.06em;text-transform:uppercase;color:#8A948F}
.tl-tabel td{padding:6px;border-bottom:1px solid #E3E7E4;vertical-align:top;line-height:1.35}
.tl-tabel tr{break-inside:avoid}
.tl-tabel .n{text-align:right;white-space:nowrap;font-family:"DM Mono",monospace}
.tl-tabel td.lama{color:#CC4430;font-weight:600}
.tl-tabel .redup{font-size:7pt;color:#8A948F;font-weight:400}
@media screen and (max-width:760px){.tl-angka{grid-auto-flow:row;grid-template-columns:repeat(2,1fr)}.tl-alur{grid-template-columns:1fr;gap:6px}.tl-alur li::before{display:none}}
@media print{html,body{background:#fff}.alat{display:none}.kertas{width:auto;margin:0;padding:0;box-shadow:none}.sampul{margin:0;box-shadow:none}}
@media screen and (max-width:760px){.sampul,.sampul-svg{width:100%;height:auto}}
@media screen and (max-width:760px){.alat{gap:10px;padding:8px 12px}.alat b{display:none}.alat span{font-size:11.5px;line-height:1.35}.alat button{height:34px;padding:0 14px}.kertas{padding:5mm}.kpi-kisi{grid-template-columns:repeat(2,1fr)}.dua{grid-template-columns:1fr}.sel-kisi{grid-template-columns:1fr 1fr}}
${tambahan || ""}`;
  }


  /* ══ LAPORAN PER KECAMATAN ═════════════════════════════════════════════
     Bentuknya laporan bulanan: kop, kartu angka, grafik, bab tindak lanjut,
     lalu rincian tiap kejadian memakai kartu yang sama. Bedanya lingkup -
     satu kecamatan, seluruh waktu - dan rinciannya DIKELOMPOKKAN PER DESA,
     dipisah pita desa. Status dihitung per hari ini, bukan per akhir bulan.
     ══════════════════════════════════════════════════════════════════ */
  function namaDesa(it) {
    const d = String(it.desakelurahan == null ? "" : it.desakelurahan).trim();
    return d && d !== "-" ? d : "(desa belum diisi)";
  }
  function sebutanDesa(namaKec) {
    return KEC_KOTA.indexOf(String(namaKec || "").toLowerCase().trim()) >= 0 ? "kelurahan" : "desa";
  }
  /* Aturan gaya yang hanya dipakai laporan kecamatan. Sengaja dipisah
     supaya laporan bulanan dan tahunan tidak ikut membawa aturan ini. */
  const GAYA_KELOMPOK_DESA = `/* laporan per kecamatan: pengelompokan per desa */
.desa-kop{display:flex;align-items:center;gap:12px;margin:0 0 9px;padding:8px 12px;border-radius:10px;background:#141917;color:#fff;break-inside:avoid;break-after:avoid}
.desa-kop h3{margin:0;font-family:"Bricolage Grotesque",sans-serif;font-size:13pt;font-weight:800;letter-spacing:-.025em;line-height:1.1}
.desa-kop .urut{flex:0 0 auto;font:500 6.8pt "DM Mono",monospace;letter-spacing:.08em;text-transform:uppercase;color:#9FB0A9;white-space:nowrap}
.desa-kop .ang{margin-left:auto;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:3px 14px;font:500 7.4pt "DM Mono",monospace;color:#CFDAD5}
.desa-kop .ang b{color:#fff;font-weight:600}
.desa-lanjut{margin:0 0 8px;font:500 7pt "DM Mono",monospace;letter-spacing:.04em;color:#8A948F}
.rekap{width:100%;border-collapse:collapse;font-size:8pt;margin-bottom:12px}
.rekap th{padding:5px 6px;border-bottom:1.5px solid #141917;text-align:left;font:500 6.6pt "DM Mono",monospace;letter-spacing:.06em;text-transform:uppercase;color:#8A948F}
.rekap td{padding:6px;border-bottom:1px solid #E3E7E4;vertical-align:top}
.rekap tr{break-inside:avoid}
.rekap .n{text-align:right;white-space:nowrap;font-family:"DM Mono",monospace}
.rekap tfoot td{border-top:1.5px solid #141917;border-bottom:0;font-weight:800;padding-top:7px}
`;

  /* lingkup: "bulan" (periode "2026-02"), "tahun" (periode "2026"), atau
     tanpa keduanya = seluruh data yang pernah tercatat */
  function dalamLingkup(it, lingkup, periode) {
    if (!periode) return true;
    if (lingkup === "tahun") return String(it.dateObj.getFullYear()) === String(periode);
    if (lingkup === "bulan") return kunciBulan(it.dateObj) === periode;
    return true;
  }
  function daftarKecamatan(lingkup, periode) {
    const hit = {}, desa = {};
    data().forEach(function (it) {
      if (!it.dateObj || isNaN(it.dateObj)) return;
      if (!dalamLingkup(it, lingkup, periode)) return;
      const k = String(it.kec == null ? "" : it.kec).trim();
      if (!k || k === "-") return;
      hit[k] = (hit[k] || 0) + 1;
      (desa[k] = desa[k] || {})[namaDesa(it)] = true;
    });
    return Object.keys(hit).sort(function (a, b) {
      return hit[b] - hit[a] || a.localeCompare(b, "id");
    }).map(function (k) {
      return { kunci: k, jumlah: hit[k], desa: Object.keys(desa[k]).length };
    });
  }
  function laporanKecamatan(nk, lingkup, periode) {
    return data().filter(function (it) {
      return it.dateObj && !isNaN(it.dateObj) && String(it.kec == null ? "" : it.kec).trim() === nk &&
        dalamLingkup(it, lingkup, periode);
    }).sort(function (a, b) { return a.dateObj - b.dateObj; });
  }
  /* Desa diurutkan dari yang paling banyak kejadiannya; di dalam desa, urut tanggal. */
  function kelompokDesa(daftar) {
    const peta = {};
    daftar.forEach(function (it) { const d = namaDesa(it); (peta[d] = peta[d] || []).push(it); });
    return Object.keys(peta).sort(function (a, b) {
      return peta[b].length - peta[a].length || a.localeCompare(b, "id");
    }).map(function (n) {
      const isi = peta[n];
      const jml = function (f) { return isi.reduce(function (t, it) { return t + (parseFloat(it[f]) || 0); }, 0); };
      let tuntas = 0;
      isi.forEach(function (it) { if (tahapan(it).status === "tuntas") tuntas++; });
      return { nama: n, isi: isi, jiwa: jml("jumlahKeluarga"), rusak: jml("nilaiKerusakan"),
        rugi: jml("nilaiKerugian"), tuntas: tuntas };
    });
  }
  /* Laporan yang belum tuntas di satu kecamatan, urut dari yang paling lama. */
  function tunggakanWilayah(daftar) {
    const kini = new Date(), keluar = [];
    daftar.forEach(function (it) {
      const t = tahapan(it);
      if (t.status === "tuntas") return;
      const sejak = t.status === "salur" ? t.kaji : (t.serahTgl || t.kaji);
      keluar.push({ it: it, status: t.status, hari: sejak ? hariAntara(sejak, kini) : null });
    });
    return keluar.sort(function (a, b) { return (b.hari || 0) - (a.hari || 0); });
  }
  /* Batang per bulan sepanjang rentang data kecamatan itu, bertumpuk per jenis. */
  function grafikBulanRentang(daftar) {
    const jenis = urutJenis(daftar);
    let awal = null, akhir = null;
    daftar.forEach(function (it) {
      const t = new Date(it.dateObj.getFullYear(), it.dateObj.getMonth(), 1);
      if (!awal || t < awal) awal = t;
      if (!akhir || t > akhir) akhir = t;
    });
    if (!awal) return "";
    const kunci = [], label = [], per = [];
    for (let d = new Date(awal); d <= akhir; d.setMonth(d.getMonth() + 1)) {
      kunci.push(kunciBulan(d));
      label.push(BLN3[d.getMonth()] + " " + String(d.getFullYear()).slice(2));
      per.push({});
    }
    const urut = {};
    kunci.forEach(function (k, i) { urut[k] = i; });
    daftar.forEach(function (it) {
      const i = urut[kunciBulan(it.dateObj)];
      if (i === undefined) return;
      const j = it.bencana || "Lainnya";
      per[i][j] = (per[i][j] || 0) + 1;
    });
    const n = per.length;
    const maks = Math.max(1, ...per.map(function (o) {
      return Object.keys(o).reduce(function (a, k) { return a + o[k]; }, 0);
    }));
    const W = 680, H = 178, kiri = 26, bawah = 30, atas = 10;
    const lebar = (W - kiri) / n, tinggi = H - bawah - atas;
    const puncak = Math.max(2, Math.ceil(maks / 2) * 2);
    const lompat = n > 26 ? 3 : n > 16 ? 2 : 1;
    let g = "";
    [0, puncak / 2, puncak].forEach(function (v) {
      const y = atas + tinggi - v / puncak * tinggi;
      g += '<line x1="' + kiri + '" x2="' + W + '" y1="' + y + '" y2="' + y + '" stroke="#E3E7E4" stroke-width="1"/>' +
        '<text x="' + (kiri - 6) + '" y="' + (y + 3) + '" text-anchor="end" class="g-sb">' + v + "</text>";
    });
    per.forEach(function (o, i) {
      let y = atas + tinggi;
      jenis.forEach(function (j, ji) {
        const c = o[j.nama] || 0;
        if (!c) return;
        const t = c / puncak * tinggi; y -= t;
        g += '<rect x="' + (kiri + i * lebar + lebar * 0.18).toFixed(1) + '" y="' + y.toFixed(1) +
          '" width="' + (lebar * 0.64).toFixed(1) + '" height="' + t.toFixed(1) +
          '" rx="2" fill="' + WARNA_JENIS[ji % WARNA_JENIS.length] + '"/>';
      });
      if (i % lompat === 0 || i === n - 1) {
        g += '<text x="' + (kiri + i * lebar + lebar / 2).toFixed(1) + '" y="' + (H - 16) +
          '" text-anchor="middle" class="g-sb">' + esc(label[i].split(" ")[0]) + "</text>" +
          '<text x="' + (kiri + i * lebar + lebar / 2).toFixed(1) + '" y="' + (H - 6) +
          '" text-anchor="middle" class="g-sb">' + esc(label[i].split(" ")[1]) + "</text>";
      }
    });
    return '<svg viewBox="0 0 ' + W + " " + H + '" class="g">' + g + "<\/svg>";
  }


  /* ══ SAMPUL KECAMATAN ══════════════════════════════════════════════════
     Bulanan bersampul terang & datar: bidang warna bermotif geometri dan
     kalender. Tahunan bersampul malam gelap berpendar dengan angka tahun
     raksasa. Kecamatan sengaja bukan dua-duanya - sampulnya PETA: titik
     kejadian diplot dari koordinat aslinya, di atas latar bergaris ukur.
     Jadi tiap kecamatan dan tiap periode menghasilkan gambar yang memang
     berlainan dengan sendirinya, bukan sekadar warna yang diacak.

     Rona dan motif latar ditetapkan dari nama kecamatan + periodenya, jadi
     laporan yang sama selalu bersampul sama. Tata letak dan rinciannya
     diacak ulang tiap kali "Buat PDF" ditekan, seperti sampul bulanan.
     ══════════════════════════════════════════════════════════════════ */
  const MOTIF_PETA = ["kontur", "radar", "kisi", "arsir"];

  function benihTeks(t) {
    let n = 2166136261;
    t = String(t);
    for (let i = 0; i < t.length; i++) { n ^= t.charCodeAt(i); n = Math.imul(n, 16777619); }
    return n >>> 0;
  }

  function sampulKecamatan(nk, daftar, info, benih) {
    const tetap = acakBenih(benihTeks(nk + "|" + (info.periode || "")));
    const r = acakBenih(benih);
    const W = 210, H = 297;
    const f1 = function (n) { return (Math.round(n * 10) / 10).toString(); };
    let defs = "", urutId = 0;
    const idBaru = function (p) { return "kp" + p + (urutId++); };

    /* ── warna: kertas terang dengan satu rona tanah ── */
    const h = tetap.antara(0, 360);
    const kuning = h > 40 && h < 95;
    const KERTAS = hsl(h, 18, 96);
    const TINTA = hsl(h, 30, 12);
    const REDUP = hsl(h, 12, 44);
    const GARIS = hsl(h, 16, 85);
    const PANEL = hsl(h, 24, kuning ? 86 : 89);
    const PANEL2 = hsl(h, 28, 79);
    const TUA = hsl(h, 34, kuning ? 32 : 36);
    const dekatJingga = Math.abs(((h - 24 + 540) % 360) - 180) < 40;
    const AKSEN = dekatJingga ? hsl(h + 170, 55, 34) : "#E0600E";
    const MERAH = "#C4441F", HIJAU = hsl(166, 55, 32);

    /* ── titik kejadian ──
       Koordinat di luar Kabupaten Jember dibuang dulu. Tanpa ini satu titik
       keliru - mis. (0,0) yang tersimpan saat GPS gagal - membuat seluruh
       titik lain menyusut jadi sebutir di sudut peta. */
    const kotakJember = (window.OFFLINE && window.OFFLINE.batasJember) ||
      { latMin: -8.85, latMax: -7.95, lonMin: 113.15, lonMax: 114.10 };
    const titik = daftar.map(function (it) {
      const la = parseFloat(it.lat), ln = parseFloat(it.lng);
      if (!isFinite(la) || !isFinite(ln)) return null;
      if (la < kotakJember.latMin || la > kotakJember.latMax ||
        ln < kotakJember.lonMin || ln > kotakJember.lonMax) return null;
      let st = "tuntas";
      try { st = tahapan(it).status; } catch (e) {}
      return { la: la, ln: ln, n: parseFloat(it.nilaiKerusakan) || 0, st: st, desa: namaDesa(it) };
    }).filter(Boolean);

    /* motif dipilih SEKALI di sini - kalau diambil ulang dari pengacak yang
       sama, undiannya sudah berjalan dan hasilnya berbeda dari yang digambar */
    const motifPeta = MOTIF_PETA[tetap.bulat(0, MOTIF_PETA.length - 1)];
    /* b = bidang latar; kotakTitik = daerah yang benar-benar terlihat, tempat
       titik kejadian dipaskan. Keduanya dibedakan karena kartu teks menutup
       sebagian latar pada tata letak tertentu. */
    const peta = function (b, kotakTitik) {
      const kt = kotakTitik || b;
      /* proyeksi: lintang & bujur dipaskan ke dalam kotak, nisbahnya dijaga
         supaya sebaran titiknya tidak gepeng */
      let g = "";
      let px = [], py = [];
      if (titik.length) {
        let laMin = Infinity, laMaks = -Infinity, lnMin = Infinity, lnMaks = -Infinity;
        titik.forEach(function (t) {
          laMin = Math.min(laMin, t.la); laMaks = Math.max(laMaks, t.la);
          lnMin = Math.min(lnMin, t.ln); lnMaks = Math.max(lnMaks, t.ln);
        });
        const tengahLa = (laMin + laMaks) / 2;
        const kor = Math.cos(tengahLa * Math.PI / 180) || 1;
        let lebarDer = Math.max((lnMaks - lnMin) * kor, 0.004);
        let tinggiDer = Math.max(laMaks - laMin, 0.004);
        const isi = 0.82;
        const skala = Math.min(kt.w * isi / lebarDer, kt.h * isi / tinggiDer);
        const cx = kt.x + kt.w / 2, cy = kt.y + kt.h / 2;
        const tengahLn = (lnMin + lnMaks) / 2;
        titik.forEach(function (t) {
          px.push(cx + (t.ln - tengahLn) * kor * skala);
          py.push(cy - (t.la - tengahLa) * skala);
        });
      }

      /* ── latar bidang ── */
      const id = idBaru("p");
      defs += '<clipPath id="' + id + '"><rect x="' + f1(b.x) + '" y="' + f1(b.y) +
        '" width="' + f1(b.w) + '" height="' + f1(b.h) + '"/></clipPath>';
      let isi = '<rect x="' + f1(b.x) + '" y="' + f1(b.y) + '" width="' + f1(b.w) +
        '" height="' + f1(b.h) + '" fill="' + PANEL + '"/>';

      const cx = px.length ? px.reduce(function (a, c) { return a + c; }, 0) / px.length : b.x + b.w / 2;
      const cy = py.length ? py.reduce(function (a, c) { return a + c; }, 0) / py.length : b.y + b.h / 2;
      const jangkau = Math.max(b.w, b.h);
      const motif = motifPeta;
      let latar = "";

      if (motif === "kontur") {
        const fase = [tetap.antara(0, 6.28), tetap.antara(0, 6.28), tetap.antara(0, 6.28)];
        const amp = [tetap.antara(0.07, 0.15), tetap.antara(0.03, 0.09), tetap.antara(0.02, 0.05)];
        const lingkar = function (R) {
          let d = "";
          for (let i = 0; i <= 54; i++) {
            const t = i / 54 * Math.PI * 2;
            const k = 1 + amp[0] * Math.sin(t * 2 + fase[0]) + amp[1] * Math.sin(t * 3 + fase[1]) + amp[2] * Math.sin(t * 5 + fase[2]);
            d += (i ? "L" : "M") + f1(cx + Math.cos(t) * R * k) + " " + f1(cy + Math.sin(t) * R * k * 0.78);
          }
          return d + "Z";
        };
        const n = tetap.bulat(8, 12);
        for (let i = n; i >= 1; i--) {
          const R = jangkau * 0.1 + jangkau * 0.62 * (i / n);
          latar += '<path d="' + lingkar(R) + '" fill="' + (i % 3 === 0 ? PANEL2 : "none") +
            '" fill-opacity=".45" stroke="' + TUA + '" stroke-width=".28" stroke-opacity="' +
            (0.16 + 0.2 * (1 - i / n)).toFixed(2) + '"/>';
        }
      } else if (motif === "radar") {
        const n = tetap.bulat(7, 11);
        for (let i = n; i >= 1; i--) {
          const R = jangkau * 0.72 * (i / n);
          latar += '<circle cx="' + f1(cx) + '" cy="' + f1(cy) + '" r="' + f1(R) + '" fill="' +
            (i % 2 ? "none" : PANEL2) + '" fill-opacity=".4" stroke="' + TUA +
            '" stroke-width=".28" stroke-opacity=".2"/>';
        }
        const jari = tetap.bulat(10, 16);
        for (let i = 0; i < jari; i++) {
          const t = i / jari * Math.PI * 2 + tetap.antara(0, 0.4);
          latar += '<line x1="' + f1(cx) + '" y1="' + f1(cy) + '" x2="' + f1(cx + Math.cos(t) * jangkau) +
            '" y2="' + f1(cy + Math.sin(t) * jangkau) + '" stroke="' + TUA + '" stroke-width=".22" stroke-opacity=".14"/>';
        }
      } else if (motif === "kisi") {
        const sel = tetap.antara(7, 11);
        for (let x = b.x; x <= b.x + b.w + sel; x += sel) {
          const tebal = Math.round((x - b.x) / sel) % 5 === 0;
          latar += '<line x1="' + f1(x) + '" y1="' + f1(b.y) + '" x2="' + f1(x) + '" y2="' + f1(b.y + b.h) +
            '" stroke="' + TUA + '" stroke-width="' + (tebal ? ".35" : ".18") + '" stroke-opacity="' + (tebal ? ".26" : ".13") + '"/>';
        }
        for (let y = b.y; y <= b.y + b.h + sel; y += sel) {
          const tebal = Math.round((y - b.y) / sel) % 5 === 0;
          latar += '<line x1="' + f1(b.x) + '" y1="' + f1(y) + '" x2="' + f1(b.x + b.w) + '" y2="' + f1(y) +
            '" stroke="' + TUA + '" stroke-width="' + (tebal ? ".35" : ".18") + '" stroke-opacity="' + (tebal ? ".26" : ".13") + '"/>';
        }
      } else {
        const sudut = tetap.pilih([30, -30, 45, -45, 60]);
        let x = b.x - b.h, i = 0;
        while (x < b.x + b.w + b.h) {
          const lb = tetap.antara(1.2, 4.5);
          latar += '<rect x="' + f1(x) + '" y="' + f1(b.y - b.h) + '" width="' + f1(lb) + '" height="' + f1(b.h * 3) +
            '" fill="' + (i % 4 === 0 ? PANEL2 : TUA) + '" fill-opacity="' + (i % 4 === 0 ? ".5" : ".09") +
            '" transform="rotate(' + sudut + " " + f1(cx) + " " + f1(cy) + ')"/>';
          x += lb + tetap.antara(2.5, 7); i++;
        }
      }

      /* ── titik kejadian di atas latar ── */
      let tanda = "";
      const maks = Math.max.apply(null, titik.map(function (t) { return t.n; }).concat([1]));
      titik.forEach(function (t, i) {
        const R = 1.0 + 2.1 * Math.sqrt(Math.min(1, t.n / maks));
        const w = t.st === "tuntas" ? HIJAU : t.st === "monitor" ? AKSEN : MERAH;
        tanda += '<circle cx="' + f1(px[i]) + '" cy="' + f1(py[i]) + '" r="' + f1(R * 2.6) +
          '" fill="' + w + '" fill-opacity=".11"/>' +
          '<circle cx="' + f1(px[i]) + '" cy="' + f1(py[i]) + '" r="' + f1(R) + '" fill="' + w + '"/>' +
          '<circle cx="' + f1(px[i]) + '" cy="' + f1(py[i]) + '" r="' + f1(R) +
          '" fill="none" stroke="#fff" stroke-width=".25" stroke-opacity=".8"/>';
      });

      g = isi + '<g clip-path="url(#' + id + ')">' + latar + tanda + "</g>" +
        '<rect x="' + f1(b.x) + '" y="' + f1(b.y) + '" width="' + f1(b.w) + '" height="' + f1(b.h) +
        '" fill="none" stroke="' + TUA + '" stroke-width=".3" stroke-opacity=".3"/>';
      return g;
    };

    /* ── tulisan ── */
    const T = function (x, y, isi, o) {
      o = o || {};
      return '<text x="' + f1(x) + '" y="' + f1(y) + '" font-family="' + (o.font || "Plus Jakarta Sans") +
        '" font-size="' + (o.size || 3) + '" font-weight="' + (o.w || 400) + '" fill="' + (o.warna || TINTA) + '"' +
        (o.anchor ? ' text-anchor="' + o.anchor + '"' : "") +
        (o.ls !== undefined ? ' letter-spacing="' + o.ls + '"' : "") + ">" + esc(isi) + "</text>";
    };
    const DISP = "Bricolage Grotesque", MONO = "DM Mono";
    const ringkasRp = function (n) {
      n = parseFloat(n) || 0;
      if (n >= 1e9) return "Rp" + (n / 1e9).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " M";
      if (n >= 1e6) return "Rp" + (n / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " jt";
      return rp(n);
    };
    const kop = function (x, y, warna) {
      return '<circle cx="' + f1(x + 6.3) + '" cy="' + f1(y + 6.3) + '" r="6.9" fill="#fff"/>' +
        '<image href="' + LOGO + '" x="' + f1(x) + '" y="' + f1(y) + '" width="12.6" height="12.6"/>' +
        T(x + 16.5, y + 5.4, "Badan Penanggulangan Bencana Daerah", { size: 3, w: 600, warna: warna }) +
        T(x + 16.5, y + 9.8, "Kabupaten Jember", { size: 3, w: 600, warna: warna });
    };
    const label = function (x, y) {
      return '<rect x="' + f1(x) + '" y="' + f1(y - 2.4) + '" width="7" height="2" fill="' + AKSEN + '"/>' +
        T(x + 10, y, "LAPORAN KECAMATAN · E-JITUPASNA", { font: MONO, size: 2.6, w: 500, warna: REDUP, ls: 0.45 });
    };
    const angkaAngka = [
      [angka(info.kejadian), "kejadian dikaji"],
      [angka(info.jiwa), "jiwa terdampak"],
      [ringkasRp(info.nilai), "taksiran kerusakan"]
    ];
    const statistik = function (x0, x1, y) {
      const lb = (x1 - x0) / 3;
      return '<line x1="' + f1(x0) + '" y1="' + f1(y) + '" x2="' + f1(x1) + '" y2="' + f1(y) +
        '" stroke="' + GARIS + '" stroke-width=".3"/>' +
        angkaAngka.map(function (a, i) {
          const x = x0 + i * lb;
          return (i ? '<line x1="' + f1(x - 3) + '" y1="' + f1(y + 3) + '" x2="' + f1(x - 3) + '" y2="' + f1(y + 15) +
            '" stroke="' + GARIS + '" stroke-width=".3"/>' : "") +
            T(x, y + 10, a[0], { font: DISP, size: 7.4, w: 800, ls: -0.2 }) +
            T(x, y + 14.4, a[1], { size: 2.6, warna: REDUP });
        }).join("");
    };
    const ukuranJudul = function (lebar, maks) { return Math.min(maks, lebar / (Math.max(4, nk.length) * 0.58)); };
    const judul = function (x, y, uk) {
      return T(x - uk * 0.03, y, nk, { font: DISP, size: f1(uk), w: 800, ls: f1(-uk * 0.04) });
    };
    const barisPeriode = function (x, y) {
      return T(x, y, info.periode || "Seluruh data", { font: DISP, size: 10, w: 800, warna: AKSEN, ls: -0.2 }) +
        T(x, y + 6, info.desa + " " + (info.sebutan || "desa") + " terdampak · " +
          (info.rentang || "-"), { font: MONO, size: 2.6, warna: REDUP });
    };
    /* keterangan warna titik, supaya petanya terbaca */
    const kunciWarna = function (x, y) {
      const baris = [[MERAH, "menunggu penyaluran"], [AKSEN, "menunggu monitoring"], [HIJAU, "tuntas"]];
      return baris.map(function (b, i) {
        const yy = y + i * 4.6;
        return '<circle cx="' + f1(x + 1.4) + '" cy="' + f1(yy - 0.9) + '" r="1.4" fill="' + b[0] + '"/>' +
          T(x + 5, yy, b[1], { font: MONO, size: 2.4, warna: REDUP });
      }).join("");
    };

    const tata = r.pilih(["atas", "bawah", "penuh"]);
    let badan = '<rect width="' + W + '" height="' + H + '" fill="' + KERTAS + '"/>';
    if (tata === "atas") {
      const ph = r.antara(150, 164);
      badan += peta({ x: 0, y: 0, w: W, h: ph }, { x: 8, y: 26, w: W - 16, h: ph - 34 }) +
        '<rect x="12" y="12" width="98" height="20.6" rx="10.3" fill="' + KERTAS + '" fill-opacity=".92"/>' +
        kop(16, 16, TINTA) +
        label(18, ph + 16) + judul(18, ph + 16 + ukuranJudul(174, 38) * 0.85, ukuranJudul(174, 38)) +
        barisPeriode(18, ph + 34 + ukuranJudul(174, 38) * 0.85) +
        statistik(18, 192, ph + 46 + ukuranJudul(174, 38) * 0.85) +
        kunciWarna(18, H - 16);
    } else if (tata === "bawah") {
      const py = r.antara(132, 146);
      const uk = ukuranJudul(174, 40);
      badan += peta({ x: 0, y: py, w: W, h: H - py }, { x: 8, y: py + 8, w: W - 16, h: H - py - 36 }) +
        kop(18, 18, TINTA) + label(18, 56) +
        judul(18, 58 + uk * 0.85, uk) + barisPeriode(18, 76 + uk * 0.85) +
        statistik(18, 192, 88 + uk * 0.85) +
        '<rect x="12" y="' + f1(H - 30) + '" width="86" height="18" rx="9" fill="' + KERTAS + '" fill-opacity=".9"/>' +
        kunciWarna(17, H - 22);
    } else {
      const ky = r.antara(150, 168);
      const uk = ukuranJudul(166, 36);
      badan += peta({ x: 0, y: 0, w: W, h: H }, { x: 10, y: 34, w: W - 20, h: ky - 46 }) +
        '<rect x="12" y="12" width="98" height="20.6" rx="10.3" fill="' + KERTAS + '" fill-opacity=".92"/>' +
        kop(16, 16, TINTA) +
        '<rect x="12" y="' + f1(ky) + '" width="186" height="' + f1(285 - ky) + '" rx="4" fill="' + KERTAS + '"/>' +
        label(22, ky + 14) + judul(22, ky + 14 + uk * 0.85, uk) +
        barisPeriode(22, ky + 32 + uk * 0.85) +
        statistik(22, 188, ky + 44 + uk * 0.85);
    }

    return {
      svg: '<svg class="sampul-svg" viewBox="0 0 ' + W + " " + H +
        '" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs>' + defs + "</defs>" + badan + "<\/svg>",
      desain: motifPeta + " · " + tata + " · rona " + Math.round(h) + "°"
    };
  }

  function susunKecamatan(nk, opsi) {
    opsi = opsi || {};
    const lingkup = opsi.lingkup || "", periode = opsi.periode || "";
    const daftar = laporanKecamatan(nk, lingkup, periode);
    /* pembanding se-kabupaten ikut lingkup yang sama, supaya persentasenya jujur */
    const semua = data().filter(function (it) {
      return it.dateObj && !isNaN(it.dateObj) && dalamLingkup(it, lingkup, periode);
    });
    const labelPeriode = lingkup === "bulan" && periode ? namaBulan(periode)
      : lingkup === "tahun" && periode ? "Tahun " + periode
      : "Seluruh data tercatat";
    const kini = new Date();
    const sebutan = sebutanDesa(nk);
    const kelompok = kelompokDesa(daftar);
    const jml = function (arr, f) { return arr.reduce(function (t, it) { return t + (parseFloat(it[f]) || 0); }, 0); };
    const jiwa = jml(daftar, "jumlahKeluarga"), nilai = jml(daftar, "nilaiKerusakan"), rugi = jml(daftar, "nilaiKerugian");
    const tingkat = { "Rusak Ringan": 0, "Rusak Sedang": 0, "Rusak Berat": 0 };
    daftar.forEach(function (it) { if (tingkat[it.kerusakan] !== undefined) tingkat[it.kerusakan]++; });
    const status = { salur: 0, monitor: 0, tuntas: 0 };
    daftar.forEach(function (it) { status[tahapan(it).status]++; });
    let dibantu = 0;
    daftar.forEach(function (it) { try { if (checkIsDibantu(it)) dibantu++; } catch (e) {} });
    const jenis = urutJenis(daftar);
    const tunggak = tunggakanWilayah(daftar);
    const disusun = kini.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
    const rentang = daftar.length
      ? daftar[0].dateObj.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }) + " – " +
        daftar[daftar.length - 1].dateObj.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })
      : "";
    const persen = function (n) { return Math.round(n / Math.max(1, daftar.length) * 100) + "% dari kejadian"; };
    const bagi = function (a, b) { return b ? Math.round(a / b * 100) + "%" : "0%"; };
    const kpiB = function (label, isi, catatan) {
      return '<div class="kpi"><s>' + label + "</s><b>" + isi + "</b>" +
        (catatan ? "<em>" + catatan + "</em>" : "") + "</div>";
    };
    let jumlahFoto = 0;

    let ringkasan =
      '<header class="kop"><img src="' + LOGO + '" alt="" class="logo"><div>' +
      '<span class="mata">Badan Penanggulangan Bencana Daerah · Kabupaten Jember</span>' +
      "<h1>Laporan Kecamatan<br>Kejadian Bencana</h1>" +
      '<p class="bulan">Kecamatan ' + esc(nk) + " · " + esc(labelPeriode) + "</p></div></header>" +
      '<p class="meta">' + kelompok.length + " " + sebutan + " terdampak" + (rentang ? " · " + esc(rentang) : "") +
      " · disusun " + esc(disusun) + " dari basis data E-JITUPASNA</p>";

    if (!daftar.length) {
      ringkasan += '<div class="kosong">Tidak ada laporan di Kecamatan ' + esc(nk) +
        (lingkup ? " pada " + esc(labelPeriode) : "") + ".</div>";
    } else {
      ringkasan +=
        '<section class="kpi-kisi">' +
        kpiB("Kejadian", angka(daftar.length), bagi(daftar.length, semua.length) + " dari " + angka(semua.length) + " se-kabupaten") +
        kpiB("Jiwa terdampak", angka(jiwa), "rata-rata " + (jiwa / daftar.length).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " per kejadian") +
        kpiB("Taksiran kerusakan", rp(nilai), "total seluruh kejadian") +
        kpiB("Taksiran kerugian", rp(rugi), "total seluruh kejadian") +
        kpiB(sebutan === "kelurahan" ? "Kelurahan terdampak" : "Desa terdampak", angka(kelompok.length), "di kecamatan ini") +
        kpiB("Rusak berat", angka(tingkat["Rusak Berat"]), persen(tingkat["Rusak Berat"])) +
        kpiB("Menerima bantuan", angka(dibantu), persen(dibantu)) +
        kpiB("Penanganan tuntas", angka(status.tuntas), persen(status.tuntas)) +
        "</section>" +
        (tunggak.length
          ? '<section class="tl-catatan"><b>Tindak lanjut</b>' + tunggak.length + " laporan belum tuntas: " +
            [status.salur ? status.salur + " menunggu penyaluran" : "", status.monitor ? status.monitor + " menunggu monitoring" : ""].filter(String).join(" dan ") +
            (tunggak[0] && tunggak[0].hari ? ", tertua " + tunggak[0].hari + " hari" : "") + ". " +
            status.tuntas + " dari " + daftar.length + " laporan sudah tuntas (" + bagi(status.tuntas, daftar.length) +
            "). Rinciannya di bab Tindak lanjut.</section>"
          : '<section class="tl-catatan"><b>Tindak lanjut</b>Seluruh ' + daftar.length +
            " laporan di kecamatan ini sudah tuntas.</section>") +
        '<section class="grafik lebar"><h2>Kejadian per ' + (lingkup === "bulan" ? "tanggal" : "bulan") + "</h2>" +
        (lingkup === "bulan" && periode ? grafikTanggal(daftar, periode) : grafikBulanRentang(daftar)) +
        '<div class="leg">' + jenis.map(function (j, i) {
          return '<span><i style="background:' + WARNA_JENIS[i % WARNA_JENIS.length] + '"></i>' + esc(j.nama) + " (" + j.n + ")</span>";
        }).join("") + "</div></section>" +
        '<div class="dua">' +
        '<section class="grafik"><h2>Jenis bencana</h2>' +
        batangMendatar(jenis, function (b, i) { return WARNA_JENIS[i % WARNA_JENIS.length]; }) + "</section>" +
        '<section class="grafik"><h2>Tingkat kerusakan</h2>' + batangMendatar([
          { nama: "Rusak Ringan", n: tingkat["Rusak Ringan"] },
          { nama: "Rusak Sedang", n: tingkat["Rusak Sedang"] },
          { nama: "Rusak Berat", n: tingkat["Rusak Berat"] }],
          function (b) { return { "Rusak Ringan": "#EFCCC5", "Rusak Sedang": "#CE7462", "Rusak Berat": "#A8321C" }[b.nama]; }) +
        '<h2 class="sub">Status penanganan</h2><div class="alur">' + ["salur", "monitor", "tuntas"].map(function (x) {
          return status[x] ? '<i style="flex:' + status[x] + ";background:" + STATUS[x][1] + '"></i>' : "";
        }).join("") + '</div><div class="leg">' + ["salur", "monitor", "tuntas"].map(function (x) {
          return '<span><i style="background:' + STATUS[x][1] + '"></i>' + STATUS[x][0] + " (" + status[x] + ")</span>";
        }).join("") + "</div></section>" +
        "</div>" +
        (function () {
          const svg = petaSebaran(daftar, jenis, { fokus: nk });
          if (!svg) return "";
          return '<section class="grafik lebar peta-sebar"><h2>Sebaran kejadian</h2>' +
            '<p class="pt-sub">Bingkai dipotong pada Kecamatan ' + esc(nk) +
            '; bentuk pucat di tepinya adalah kecamatan tetangga. Warna titik ' +
            'mengikuti jenis bencana, sama dengan grafik di atas.</p>' + svg +
            '<div class="leg">' + jenis.map(function (j, i) {
              return '<span><i style="background:' + WARNA_JENIS[i % WARNA_JENIS.length] +
                '"></i>' + esc(j.nama) + " (" + j.n + ")</span>";
            }).join("") + "</div></section>";
        })() +
        '<section class="grafik lebar"><h2>' + (sebutan === "kelurahan" ? "Kelurahan" : "Desa/kelurahan") + ' terdampak</h2>' +
        batangMendatar(kelompok.map(function (d) { return { nama: d.nama, n: d.isi.length }; }), "#E0600E") + "</section>";
    }

    /* ── bab tindak lanjut ── */
    const angkaTl = function (n, label, warna) {
      return "<div><b" + (warna && n ? ' style="color:' + warna + '"' : "") + ">" + angka(n) + "</b><s>" + label + "</s></div>";
    };
    const babTl = !daftar.length ? "" :
      '<div class="bab"><h2>Tindak lanjut</h2><span>posisi per ' + esc(disusun) + "</span></div>" +
      '<div class="tl-angka">' + angkaTl(daftar.length, "Kejadian tercatat", "") +
      angkaTl(status.salur, "Menunggu penyaluran", "#CC4430") +
      angkaTl(status.monitor, "Menunggu monitoring", "#C98A12") +
      angkaTl(status.tuntas, "Penanganan tuntas", "#2A9384") + "</div>" +
      (tunggak.length
        ? '<h3 class="tl-sub">Masih menunggu<span>' + tunggak.length + " laporan · urut terlama</span></h3>" +
          '<table class="tl-tabel"><thead><tr><th class="n">No</th><th>Nama</th><th>' +
          (sebutan === "kelurahan" ? "Kelurahan" : "Desa") + "</th><th>Pengkajian</th><th>Tertunda di</th>" +
          '<th class="n">Lama</th></tr></thead><tbody>' +
          tunggak.map(function (t, i) {
            return '<tr><td class="n">' + (i + 1) + "</td><td>" + esc(t.it.nama || "-") + "</td><td>" +
              esc(namaDesa(t.it)) + "</td><td>" + esc(tglPendek(t.it.dateObj)) + "</td><td>" +
              STATUS[t.status][0] + '</td><td class="n lama">' +
              (t.hari === null ? "-" : t.hari + " hari") + "</td></tr>";
          }).join("") + "</tbody></table>"
        : '<p class="pengantar">Tidak ada laporan yang masih menunggu di kecamatan ini.</p>') +
      /* ── rekapitulasi per desa ── */
      '<h3 class="tl-sub">Rekapitulasi per ' + sebutan + "<span>" + kelompok.length + " " + sebutan + "</span></h3>" +
      '<table class="rekap"><thead><tr><th class="n">No</th><th>' +
      (sebutan === "kelurahan" ? "Kelurahan" : "Desa/Kelurahan") +
      '</th><th class="n">Kejadian</th><th class="n">Jiwa</th><th class="n">Kerusakan</th>' +
      '<th class="n">Kerugian</th><th class="n">Tuntas</th></tr></thead><tbody>' +
      kelompok.map(function (d, i) {
        return '<tr><td class="n">' + (i + 1) + "</td><td><b>" + esc(d.nama) + '</b></td><td class="n">' +
          d.isi.length + '</td><td class="n">' + angka(d.jiwa) + '</td><td class="n">' + angka(d.rusak) +
          '</td><td class="n">' + angka(d.rugi) + '</td><td class="n">' + d.tuntas + "/" + d.isi.length + "</td></tr>";
      }).join("") + "</tbody><tfoot><tr><td></td><td>Jumlah</td>" +
      '<td class="n">' + daftar.length + '</td><td class="n">' + angka(jiwa) + '</td><td class="n">' + angka(nilai) +
      '</td><td class="n">' + angka(rugi) + '</td><td class="n">' + status.tuntas + "/" + daftar.length +
      "</td></tr></tfoot></table>" +
      '<p class="penutup" style="margin-top:0">Nilai kerusakan dan kerugian dalam rupiah.</p>';

    /* ── rincian, dikelompokkan per desa ── */
    const rincian = kelompok.map(function (d, di) {
      const kartu = d.isi.map(function (it, i) {
        const kk = kartuKejadian(it, i + 1, null, opsi.foto);
        jumlahFoto += kk.foto;
        return kk.html;
      }).join("");
      const ringkasRp = function (n) {
        n = parseFloat(n) || 0;
        if (n >= 1e9) return "Rp" + (n / 1e9).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " M";
        if (n >= 1e6) return "Rp" + (n / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " jt";
        return rp(n);
      };
      return '<div class="desa-kop"><span class="urut">' + (sebutan === "kelurahan" ? "Kelurahan" : "Desa") + " " +
        (di + 1) + " / " + kelompok.length + "</span><h3>" + esc(d.nama) + "</h3>" +
        '<span class="ang"><span>Kejadian <b>' + d.isi.length + "</b></span>" +
        "<span>Jiwa <b>" + angka(d.jiwa) + "</b></span>" +
        "<span>Kerusakan <b>" + ringkasRp(d.rusak) + "</b></span>" +
        "<span>Tuntas <b>" + d.tuntas + "/" + d.isi.length + "</b></span></span></div>" + kartu;
    }).join("");

    /* benih baru tiap kali dokumen disusun -> tata letak sampul berbeda tiap
       klik "Buat PDF", sementara rona & motifnya tetap per kecamatan+periode */
    const sampulData = sampulKecamatan(nk, daftar, {
      kejadian: daftar.length, jiwa: jiwa, nilai: nilai, desa: kelompok.length,
      sebutan: sebutan, periode: labelPeriode, rentang: rentang || "belum ada kejadian"
    }, opsi.benih !== undefined ? opsi.benih : Math.floor(Math.random() * 4294967295));
    const gaya = gayaCetak("Laporan Kecamatan E-JITUPASNA · Kec. " + nk + " · " + labelPeriode + " · BPBD Kabupaten Jember", GAYA_KELOMPOK_DESA);
    const judul = "Laporan Kecamatan E-JITUPASNA - " + nk + " - " + labelPeriode;
    const html = '<!doctype html><html lang="id"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      "<title>" + esc(judul) + "</title>" +
      '<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet">' +
      "<style>" + gaya + "<\/style><\/head><body>" +
      '<section class="sampul">' + sampulData.svg + '</section><main class="kertas">' + ringkasan +
      (babTl ? '<div class="halaman-baru"></div>' + babTl : "") +
      (daftar.length
        ? '<div class="halaman-baru"></div><div class="bab"><h2>Rincian per ' + sebutan + "</h2><span>" +
          daftar.length + " laporan · " + kelompok.length + " " + sebutan + " · urut tanggal" +
          "</span></div>" + rincian
        : "") +
      '<p class="penutup">Angka taksiran mengikuti rumus pengkajian E-JITUPASNA pada dashboard. Dokumen ini memuat data pribadi penerima - gunakan untuk keperluan dinas.</p>' +
      "</main><\/body><\/html>";
    return { html: html, jumlah: daftar.length, foto: jumlahFoto, desa: kelompok.length,
      periode: labelPeriode, sampul: sampulData.desain };
  }

  function susunDokumen(k, opsi) {
    const daftar = laporanBulan(k);
    const acuan = acuanBulan(k);        // status di laporan bulanan = posisi per akhir bulan
    const p = k.split("-");
    const lalu = kunciBulan(new Date(+p[0], +p[1] - 2, 1));
    const jumlahLalu = laporanBulan(lalu).length;
    const selisih = daftar.length - jumlahLalu;
    const jiwa = daftar.reduce(function (s, it) { return s + (parseFloat(it.jumlahKeluarga) || 0); }, 0);
    const nilai = daftar.reduce(function (s, it) { return s + (parseFloat(it.nilaiKerusakan) || 0); }, 0);
    const rugi = daftar.reduce(function (s, it) { return s + (parseFloat(it.nilaiKerugian) || 0); }, 0);
    const kec = {};
    daftar.forEach(function (it) { if (it.kec && it.kec !== "-") kec[it.kec] = (kec[it.kec] || 0) + 1; });
    const tingkat = { "Rusak Ringan": 0, "Rusak Sedang": 0, "Rusak Berat": 0 };
    daftar.forEach(function (it) { if (tingkat[it.kerusakan] !== undefined) tingkat[it.kerusakan]++; });
    const status = { salur: 0, monitor: 0, tuntas: 0 };
    daftar.forEach(function (it) { status[tahapan(it, acuan).status]++; });
    let dibantu = 0; daftar.forEach(function (it) { try { if (checkIsDibantu(it)) dibantu++; } catch (e) {} });
    const jenis = urutJenis(daftar);
    const disusun = new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
    const judulBulan = namaBulan(k);
    const tl = tindakLanjutBulan(k);
    const tlHtml = htmlTindakLanjut(tl, k);
    let jumlahFoto = 0;
    // benih baru tiap kali dokumen disusun -> sampul berbeda setiap klik "Buat PDF"
    const sampulData = sampulBulanan(k, daftar, { kejadian: daftar.length, jiwa: jiwa, nilai: nilai, disusun: disusun },
      opsi.benih !== undefined ? opsi.benih : Math.floor(Math.random() * 4294967295));

    const persen = function (n) { return Math.round(n / Math.max(1, daftar.length) * 100) + "% dari kejadian"; };
    const kpi = function (label, isi, catatan) { return '<div class="kpi"><s>' + label + "</s><b>" + isi + "</b>" + (catatan ? "<em>" + catatan + "</em>" : "") + "</div>"; };

    let ringkasan =
      '<header class="kop"><img src="' + LOGO + '" alt="" class="logo"><div><span class="mata">Badan Penanggulangan Bencana Daerah · Kabupaten Jember</span>' +
        "<h1>Laporan Bulanan<br>Kejadian Bencana</h1>" +
        '<p class="bulan">' + esc(judulBulan) + "</p></div></header>";

    // catatan singkat di halaman ringkasan yang menunjuk bab tindak lanjut
    const rTl = ringkasTindakLanjut(tl);
    const catatanTl = tlHtml
      ? '<section class="tl-catatan"><b>Tindak lanjut laporan sebelumnya</b>' +
          (tl.bergerak.length ? tl.bergerak.length + " laporan bulan sebelumnya berlanjut bulan ini (" + [rTl.serah ? rTl.serah + " serah terima" : "", rTl.mon ? rTl.mon + " monitoring" : ""].filter(String).join(", ") + ")" : "Tidak ada laporan lama yang berlanjut bulan ini") +
          (tl.menunggu.length ? " · " + tl.menunggu.length + " masih menunggu" : "") + ". Rinciannya di bab Tindak lanjut.</section>"
      : "";
    if (!daftar.length) {
      ringkasan += '<div class="kosong">Tidak ada asesmen baru pada ' + esc(judulBulan) + ".</div>";
    } else {
      ringkasan +=
        '<section class="kpi-kisi">' +
          kpi("Kejadian", angka(daftar.length), (selisih === 0 ? "sama dengan" : (selisih > 0 ? "+" + selisih + " dari" : selisih + " dari")) + " " + esc(namaBulan(lalu)) + " (" + jumlahLalu + ")") +
          kpi("Jiwa terdampak", angka(jiwa), "rata-rata " + (jiwa / daftar.length).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " per kejadian") +
          kpi("Taksiran kerusakan", rp(nilai), "total seluruh kejadian") +
          kpi("Taksiran kerugian", rp(rugi), "total seluruh kejadian") +
          kpi("Kecamatan terdampak", angka(Object.keys(kec).length), "dari 31 kecamatan") +
          kpi("Rusak berat", angka(tingkat["Rusak Berat"]), persen(tingkat["Rusak Berat"])) +
          kpi("Menerima bantuan", angka(dibantu), persen(dibantu)) +
          kpi("Penanganan tuntas", angka(status.tuntas), persen(status.tuntas)) +
        "</section>" + catatanTl +
        '<section class="grafik lebar"><h2>Kejadian per tanggal</h2>' + grafikTanggal(daftar, k) +
          '<div class="leg">' + jenis.map(function (j, i) { return '<span><i style="background:' + WARNA_JENIS[i % WARNA_JENIS.length] + '"></i>' + esc(j.nama) + " (" + j.n + ")</span>"; }).join("") + "</div></section>" +
        '<div class="dua">' +
          '<section class="grafik"><h2>Jenis bencana</h2>' + batangMendatar(jenis, function (b, i) { return WARNA_JENIS[i % WARNA_JENIS.length]; }) + "</section>" +
          '<section class="grafik"><h2>Tingkat kerusakan</h2>' + batangMendatar([
            { nama: "Rusak Ringan", n: tingkat["Rusak Ringan"] }, { nama: "Rusak Sedang", n: tingkat["Rusak Sedang"] }, { nama: "Rusak Berat", n: tingkat["Rusak Berat"] }],
            function (b) { return { "Rusak Ringan": "#EFCCC5", "Rusak Sedang": "#CE7462", "Rusak Berat": "#A8321C" }[b.nama]; }) +
            '<h2 class="sub">Status penanganan</h2><div class="alur">' + ["salur", "monitor", "tuntas"].map(function (s) {
              return status[s] ? '<i style="flex:' + status[s] + ";background:" + STATUS[s][1] + '"></i>' : "";
            }).join("") + '</div><div class="leg">' + ["salur", "monitor", "tuntas"].map(function (s) {
              return '<span><i style="background:' + STATUS[s][1] + '"></i>' + STATUS[s][0] + " (" + status[s] + ")</span>";
            }).join("") + "</div></section>" +
        "</div>" +
        /* Peta sebaran ditaruh TEPAT SEBELUM "Kecamatan terdampak":
           keduanya menjawab pertanyaan yang sama - di mana - jadi mata
           bisa menyeberang dari gambar ke angkanya tanpa membalik halaman.
           Legendanya memakai warna dan urutan yang sama dengan grafik
           "Kejadian per tanggal" di atas. */
        (function () {
          const svg = petaSebaran(daftar, jenis);
          if (!svg) return "";
          return '<section class="grafik lebar peta-sebar"><h2>Sebaran kejadian</h2>' +
            '<p class="pt-sub">Titik diletakkan pada koordinat laporan. ' +
            'Warna mengikuti jenis bencana, sama dengan grafik di atas.</p>' + svg +
            '<div class="leg">' + jenis.map(function (j, i) {
              return '<span><i style="background:' + WARNA_JENIS[i % WARNA_JENIS.length] +
                '"></i>' + esc(j.nama) + " (" + j.n + ")</span>";
            }).join("") + "</div></section>";
        })() +
        '<section class="grafik lebar"><h2>Kecamatan terdampak</h2>' +
          batangMendatar(Object.keys(kec).sort(function (a, b) { return kec[b] - kec[a]; }).map(function (n) { return { nama: n, n: kec[n] }; }), "#2A9384") + "</section>";
    }

    const rincian = daftar.map(function (it, i) {
      const kk = kartuKejadian(it, i + 1, acuan, opsi.foto);
      jumlahFoto += kk.foto;
      return kk.html;
    }).join("");

    const gaya = gayaCetak("Laporan Bulanan E-JITUPASNA · " + judulBulan + " · BPBD Kabupaten Jember");

    const skrip = `
(function(){
  var imgs=[].slice.call(document.images), sisa=imgs.length, total=imgs.length, st=document.getElementById('status'), btn=document.getElementById('cetak');
  function perbarui(){ st.textContent = sisa>0 ? 'Memuat foto ' + (total-sisa) + ' dari ' + total + '…' : 'Siap disimpan. Pilih "Simpan sebagai PDF" di jendela cetak.'; btn.disabled = sisa>0 && !lewat; }
  var lewat=false, sudahCetak=false;
  function selesai(){ sisa--; perbarui(); if(sisa<=0 && !sudahCetak && window.matchMedia('(pointer:fine)').matches){ sudahCetak=true; setTimeout(function(){ window.print(); }, 500); } }
  imgs.forEach(function(im){ if(im.complete && im.naturalWidth){ sisa--; return; } im.addEventListener('load', selesai); im.addEventListener('error', function(){ im.classList.add('gagal'); selesai(); }); });
  setTimeout(function(){ lewat=true; perbarui(); }, 25000);
  btn.addEventListener('click', function(){ window.print(); });
  perbarui();
  if(sisa<=0 && window.matchMedia('(pointer:fine)').matches){ sudahCetak=true; setTimeout(function(){ window.print(); }, 700); }
})();`;

    const html = '<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      "<title>Laporan Bulanan E-JITUPASNA - " + esc(judulBulan) + "</title>" +
      '<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet">' +
      "<style>" + gaya + "</style>" + '<script>if(/firefox/i.test(navigator.userAgent)){var g=document.createElement("style");g.textContent="@page{margin:0}@page sampul{margin:0}@media print{.kertas{padding:14mm 13mm 16mm !important;-webkit-box-decoration-break:clone;box-decoration-break:clone}}";document.head.appendChild(g)}<\/script>' + "<\/head><body>" +
      (opsi.sematkan ? "" : '<div class="alat"><b>Laporan ' + esc(judulBulan) + '</b><span id="status">Menyiapkan…</span><button id="cetak" type="button">Simpan PDF</button></div>') +
      '<section class="sampul">' + sampulData.svg + '</section><main class="kertas">' + ringkasan +
        (tlHtml ? (daftar.length ? '<div class="halaman-baru"></div>' : '') + tlHtml : "") +
        (daftar.length ? '<div class="halaman-baru"></div><div class="bab"><h2>Rincian kejadian</h2><span>' + daftar.length + " laporan · urut tanggal · status per " + esc(acuan.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })) + "</span></div>" + rincian : "") +
        '<p class="penutup">Angka taksiran mengikuti rumus pengkajian E-JITUPASNA pada dashboard. Dokumen ini memuat data pribadi penerima - gunakan untuk keperluan dinas.</p>' +
      "</main>" + (opsi.sematkan ? "" : "<script>" + skrip + "<\/script>") + "<\/body><\/html>";
    return { html: html, jumlah: daftar.length, foto: jumlahFoto, sampul: sampulData.desain };
  }

  /* ══ LAPORAN TAHUNAN ══════════════════════════════════════════════════
     Gaya berbeda dari bulanan: sampul gelap penuh, bab bernomor, dan buku
     besar (tabel) seluruh kejadian dengan tanggal serah terima & monitoring.
     ════════════════════════════════════════════════════════════════════ */
  function daftarTahun() {
    const hit = {};
    data().forEach(function (it) { if (it.dateObj && !isNaN(it.dateObj)) { const k = it.dateObj.getFullYear(); hit[k] = (hit[k] || 0) + 1; } });
    return Object.keys(hit).sort().reverse().map(function (k) { return { kunci: k, jumlah: hit[k] }; });
  }
  function laporanTahun(th) {
    return data().filter(function (it) { return it.dateObj && !isNaN(it.dateObj) && String(it.dateObj.getFullYear()) === String(th); })
      .sort(function (a, b) { return a.dateObj - b.dateObj; });
  }
  function bakuSektor(s) {
    const t = String(s == null ? "" : s).toLowerCase().trim();
    if (!t || t === "-") return "Belum diisi";
    if (t.indexOf("permukiman") !== -1 || t.indexOf("perumahan") !== -1) return "Permukiman";
    if (t.indexOf("infrastruktur") !== -1) return "Infrastruktur";
    if (t.indexOf("sosial") !== -1) return "Sosial";
    if (t.indexOf("ekonomi") !== -1) return "Ekonomi";
    if (t.indexOf("lintas") !== -1) return "Lintas Sektor";
    return "Lainnya";
  }
  const BLN3 = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

  function grafikBulanan(daftar, lalu, jenis, warna) {
    const per = Array.from({ length: 12 }, function () { return {}; });
    daftar.forEach(function (it) { const m = it.dateObj.getMonth(), j = it.bencana || "Lainnya"; per[m][j] = (per[m][j] || 0) + 1; });
    const perLalu = Array(12).fill(0);
    lalu.forEach(function (it) { perLalu[it.dateObj.getMonth()]++; });
    const jumlah = per.map(function (o) { return Object.values(o).reduce(function (a, b) { return a + b; }, 0); });
    const maks = Math.max(1, ...jumlah, ...perLalu);
    const langkah = maks <= 8 ? 2 : maks <= 20 ? 5 : 10, puncak = Math.ceil(maks / langkah) * langkah;
    const W = 680, H = 200, kiri = 28, bawah = 22, atas = 16, lebar = (W - kiri) / 12, tinggi = H - bawah - atas;
    let s = "";
    for (let v = 0; v <= puncak; v += langkah) {
      const y = atas + tinggi - v / puncak * tinggi;
      s += '<line x1="' + kiri + '" x2="' + W + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="#E1E7E5"/><text x="' + (kiri - 6) + '" y="' + (y + 3).toFixed(1) + '" text-anchor="end" class="g-sb">' + v + "</text>";
    }
    per.forEach(function (o, i) {
      let y = atas + tinggi;
      const x = kiri + i * lebar + lebar * 0.22, w = lebar * 0.56;
      jenis.forEach(function (j, ji) {
        const n = o[j.nama] || 0; if (!n) return;
        const t = n / puncak * tinggi; y -= t;
        s += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + t.toFixed(1) + '" fill="' + warna[ji % warna.length] + '"/>';
      });
      if (jumlah[i]) s += '<text x="' + (x + w / 2).toFixed(1) + '" y="' + (y - 4).toFixed(1) + '" text-anchor="middle" class="g-nilai">' + jumlah[i] + "</text>";
      if (lalu.length) {
        const yl = atas + tinggi - perLalu[i] / puncak * tinggi;
        s += '<line x1="' + (x - 3).toFixed(1) + '" x2="' + (x + w + 3).toFixed(1) + '" y1="' + yl.toFixed(1) + '" y2="' + yl.toFixed(1) + '" stroke="#10231F" stroke-width="1.6" stroke-dasharray="3 2"/>';
      }
      s += '<text x="' + (kiri + i * lebar + lebar / 2).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" class="g-sb">' + BLN3[i] + "</text>";
    });
    return '<svg viewBox="0 0 ' + W + " " + H + '" class="g">' + s + "<\/svg>";
  }

  /* ══ SAMPUL TAHUNAN ══════════════════════════════════════════════════
     Dasar gaya tetap: latar gelap penuh satu halaman, kisi halus, cahaya
     lembut, angka tahun besar berwarna, judul putih. Yang berganti tiap
     tahun (tahun = benih acak):
       · rona latar gelap & warna cahaya
       · warna angka tahun (keluarga jingga BPBD, sesekali warna lain)
       · 1-2 lapis bentuk di atas warna: lingkaran garis, pita diagonal,
         matriks titik, busur, siluet bukit, gelombang, segitiga
       · posisi tulisan (6 tata letak)
     Benihnya diacak ulang setiap kali "Buat PDF" diklik, jadi mencetak
     ulang tahun yang sama menghasilkan sampul baru (opsi.benih bisa diisi
     untuk mengulang sampul tertentu).
     ════════════════════════════════════════════════════════════════════ */
  function acakBenih(benih) {
    let a = benih >>> 0;
    const r = function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    r.antara = function (x, y) { return x + (y - x) * r(); };
    r.bulat = function (x, y) { return Math.floor(r.antara(x, y + 1)); };
    r.pilih = function (arr) { return arr[Math.floor(r() * arr.length)]; };
    r.kocok = function (arr) { const b = arr.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = b[i]; b[i] = b[j]; b[j] = t; } return b; };
    return r;
  }
  const hsl = function (h, s, l) {
    h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
    const k = function (n) { const x = (n + h / 30) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(x - 3, 9 - x, 1)); };
    return "#" + [k(0), k(8), k(4)].map(function (v) { return Math.round(v * 255).toString(16).padStart(2, "0"); }).join("");
  };
  const rgbDari = function (hex) { const h = hex.replace("#", ""); return [0, 2, 4].map(function (i) { return parseInt(h.substr(i, 2), 16); }).join(","); };
  const benihTahun = function (th) { return (parseInt(th, 10) || 1) * 9973 + 1709; };

  function paletSampul(th, benih) {
    const r = acakBenih(benih === undefined || benih === null ? benihTahun(th) : benih);
    // latar: gelap & kalem, ronanya bebas
    const hl = r.pilih([r.antara(150, 200), r.antara(200, 235), r.antara(250, 290), r.antara(335, 365), r.antara(15, 35), r.antara(160, 175)]);
    // angka tahun: jingga BPBD paling sering, sesekali warna lain yang tetap menyala di atas gelap
    const aksenH = r.pilih([22, 22, 22, 30, 38, 8, 45, 170, 195, 340]) + r.antara(-5, 5);
    const aksenL = aksenH > 150 && aksenH < 200 ? 55 : 50;
    return {
      r: r, rona: hl, skema: Math.round(aksenH) + "°",
      gelap: hsl(hl, r.antara(30, 48), r.antara(8, 11)),
      gelap2: hsl(hl + r.antara(-12, 12), r.antara(35, 55), r.antara(13, 17)),
      cahaya: hsl(hl + r.antara(-25, 25), r.antara(40, 62), r.antara(28, 36)),
      cahaya2: hsl(aksenH, 70, 32),
      api: hsl(aksenH, 88, aksenL),
      teksLembut: hsl(hl, 14, 72),
      aksen: hsl(aksenH, 80, 40),
      lembut: hsl(aksenH, 60, 94)
    };
  }

  function sampulTahunan(th, daftar, P, info) {
    const r = P.r, W = 210, H = 297;
    const f1 = function (n) { return (Math.round(n * 10) / 10).toString(); };
    let defs = "", urutId = 0;
    const idBaru = function (p) { return "s" + th + p + (urutId++); };
    const PUTIH = "#fff";

    /* ── latar: gelap + cahaya + kisi ── */
    const idCahaya1 = idBaru("c"), idCahaya2 = idBaru("c"), idLatar = idBaru("l");
    const sudutCahaya = r.pilih([[110, -10], [-10, -10], [110, 110], [-10, 110], [50, -20], [120, 50]]);
    const sudutCahaya2 = [100 - sudutCahaya[0], 100 - sudutCahaya[1]];
    defs += '<linearGradient id="' + idLatar + '" x1="0" y1="0" x2="' + f1(r.antara(0.2, 1)) + '" y2="1"><stop offset="0" stop-color="' + P.gelap2 + '"/><stop offset="1" stop-color="' + P.gelap + '"/></linearGradient>' +
      '<radialGradient id="' + idCahaya1 + '" cx="' + sudutCahaya[0] + '%" cy="' + sudutCahaya[1] + '%" r="' + r.bulat(55, 80) + '%"><stop offset="0" stop-color="' + P.cahaya + '" stop-opacity=".95"/><stop offset="1" stop-color="' + P.cahaya + '" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + idCahaya2 + '" cx="' + sudutCahaya2[0] + '%" cy="' + sudutCahaya2[1] + '%" r="' + r.bulat(35, 55) + '%"><stop offset="0" stop-color="' + P.cahaya2 + '" stop-opacity="' + f1(r.antara(0.35, 0.6)) + '"/><stop offset="1" stop-color="' + P.cahaya2 + '" stop-opacity="0"/></radialGradient>';
    let seni = '<rect width="' + W + '" height="' + H + '" fill="url(#' + idLatar + ')"/><rect width="' + W + '" height="' + H + '" fill="url(#' + idCahaya1 + ')"/>' +
      (r() < 0.65 ? '<rect width="' + W + '" height="' + H + '" fill="url(#' + idCahaya2 + ')"/>' : "");
    const kisi = r.pilih([8, 8, 10, 12, 0]);
    if (kisi) {
      let d = "";
      for (let x = kisi; x < W; x += kisi) d += "M" + x + " 0V" + H;
      for (let y = kisi; y < H; y += kisi) d += "M0 " + y + "H" + W;
      seni += '<path d="' + d + '" stroke="#fff" stroke-opacity=".045" stroke-width=".25"/>';
    }

    /* ── bentuk di atas warna ── */
    const BENTUK = {
      lingkaran: function () {
        // pusat di tepi halaman supaya garis tidak memotong logo & judul
        const cx = r() < 0.5 ? r.antara(-30, 25) : r.antara(185, 240), cy = r.antara(40, 240), n = r.bulat(3, 7), jarak = r.antara(9, 22), mulai = r.antara(18, 50);
        let g = "";
        for (let i = 0; i < n; i++) g += '<circle cx="' + f1(cx) + '" cy="' + f1(cy) + '" r="' + f1(mulai + i * jarak) + '" fill="none" stroke="' + (i === 0 && r() < 0.5 ? P.api : PUTIH) + '" stroke-opacity="' + f1(i === 0 ? 0.55 : 0.12) + '" stroke-width="' + f1(i === 0 ? 0.8 : 0.35) + '"/>';
        return g;
      },
      pita: function () {
        const sudut = r.pilih([-35, -25, 25, 35, 55, -55]), n = r.bulat(2, 4);
        let g = '<g transform="rotate(' + sudut + " " + W / 2 + " " + H / 2 + ')">';
        for (let i = 0; i < n; i++) {
          const x = r.antara(-40, W + 20), lb = r.antara(10, 46);
          g += '<rect x="' + f1(x) + '" y="-150" width="' + f1(lb) + '" height="' + (H + 300) + '" fill="' + (i === 0 ? P.api : PUTIH) + '" fill-opacity="' + f1(i === 0 ? r.antara(0.1, 0.18) : r.antara(0.03, 0.07)) + '"/>';
        }
        return g + "</g>";
      },
      titik: function () {
        const x0 = r.antara(0, 120), y0 = r.antara(0, 150), kol = r.bulat(8, 16), bar = r.bulat(8, 18), jarak = r.antara(4.5, 7);
        let g = "";
        for (let i = 0; i < kol; i++) for (let j = 0; j < bar; j++) {
          const pudar = 1 - Math.hypot(i / kol, j / bar) / 1.42;
          g += '<circle cx="' + f1(x0 + i * jarak) + '" cy="' + f1(y0 + j * jarak) + '" r=".6" fill="#fff" fill-opacity="' + f1(0.05 + 0.3 * pudar) + '"/>';
        }
        return g;
      },
      busur: function () {
        const pojok = r.pilih([[W, 0], [0, 0], [W, H * 0.55], [0, H * 0.5]]), n = r.bulat(6, 12), jarak = r.antara(8, 14), mulai = r.antara(30, 70);
        let g = "";
        for (let i = 0; i < n; i++) g += '<circle cx="' + pojok[0] + '" cy="' + f1(pojok[1]) + '" r="' + f1(mulai + i * jarak) + '" fill="none" stroke="' + (i === n - 1 ? P.api : PUTIH) + '" stroke-opacity="' + f1(i === n - 1 ? 0.5 : 0.08 + 0.02 * (n - i) / n) + '" stroke-width=".4"' + (i % 3 === 1 ? ' stroke-dasharray="1 2"' : "") + "/>";
        return g;
      },
      bukit: function () {
        const dasar = r.antara(115, 175), lapis = r.bulat(2, 3);
        let g = "";
        for (let k = 0; k < lapis; k++) {
          let d = "M0 " + f1(dasar + 40 + k * 18);
          let x = 0;
          while (x < W) { const lb = r.antara(22, 60); x += lb; d += "L" + f1(x - lb / 2) + " " + f1(dasar + k * 18 - r.antara(0, 55)) + "L" + f1(Math.min(x, W)) + " " + f1(dasar + 40 + k * 18 - r.antara(0, 18)); }
          g += '<path d="' + d + "L" + W + " " + H + "L0 " + H + 'Z" fill="#000" fill-opacity="' + f1(0.12 + k * 0.08) + '" stroke="' + (k === 0 ? P.api : PUTIH) + '" stroke-opacity="' + (k === 0 ? 0.45 : 0.08) + '" stroke-width=".4" stroke-linejoin="round"/>';
        }
        return g;
      },
      gelombang: function () {
        const y0 = r.antara(40, 200), n = r.bulat(5, 10), amp = r.antara(3, 9), fr = r.antara(0.03, 0.07), jarak = r.antara(3, 6);
        let g = "";
        for (let i = 0; i < n; i++) {
          let d = "";
          for (let x = -2; x <= W + 2; x += 3) d += (x === -2 ? "M" : "L") + x + " " + f1(y0 + i * jarak + Math.sin(x * fr + i * 0.5) * amp);
          g += '<path d="' + d + '" fill="none" stroke="' + (i === 0 ? P.api : PUTIH) + '" stroke-opacity="' + f1(i === 0 ? 0.55 : 0.1) + '" stroke-width=".4"/>';
        }
        return g;
      },
      segitiga: function () {
        let g = "";
        for (let i = 0; i < r.bulat(3, 6); i++) {
          const x = r.antara(-20, W + 20), y = r.antara(-20, H * 0.7), u = r.antara(20, 70), p = r.antara(0, 360);
          g += '<path d="M' + f1(x) + " " + f1(y - u * 0.58) + "L" + f1(x + u / 2) + " " + f1(y + u * 0.29) + "L" + f1(x - u / 2) + " " + f1(y + u * 0.29) + 'Z" transform="rotate(' + f1(p) + " " + f1(x) + " " + f1(y) + ')" fill="' + (i === 0 ? P.api : "#fff") + '" fill-opacity="' + f1(i === 0 ? 0.14 : 0.04) + '" stroke="#fff" stroke-opacity=".12" stroke-width=".35"/>';
        }
        return g;
      }
    };
    const bentuk = r.kocok(Object.keys(BENTUK)).slice(0, r.bulat(1, 2));
    bentuk.forEach(function (b) { seni += BENTUK[b](); });

    /* ── tulisan ── */
    const T = function (x, y, isi, o) {
      o = o || {};
      return '<text x="' + f1(x) + '" y="' + f1(y) + '" font-family="' + (o.font || "Plus Jakarta Sans") + '" font-size="' + (o.size || 3) + '" font-weight="' + (o.w || 400) + '" fill="' + (o.warna || PUTIH) + '"' +
        (o.anchor ? ' text-anchor="' + o.anchor + '"' : "") + (o.ls !== undefined ? ' letter-spacing="' + o.ls + '"' : "") +
        (o.putar ? ' transform="rotate(' + o.putar + " " + f1(x) + " " + f1(y) + ')"' : "") + ">" + isi + "</text>";
    };
    const DISP = "Bricolage Grotesque", MONO = "DM Mono";
    const kop = function (x, y, anchor) {
      const kanan = anchor === "end", tengah = anchor === "middle";
      if (tengah) return '<circle cx="' + f1(x) + '" cy="' + f1(y + 6.5) + '" r="7.6" fill="#fff"/><image href="' + LOGO + '" x="' + f1(x - 6.8) + '" y="' + f1(y - 0.3) + '" width="13.6" height="13.6"/>' +
        T(x, y + 21, "Badan Penanggulangan Bencana Daerah", { size: 3.1, w: 600, warna: P.teksLembut, anchor: "middle" }) + T(x, y + 25.4, "Kabupaten Jember", { size: 3.1, w: 600, warna: P.teksLembut, anchor: "middle" });
      const lx = kanan ? x - 13 : x;
      return '<circle cx="' + f1(lx + 6.5) + '" cy="' + f1(y + 6.5) + '" r="7.1" fill="#fff"/><image href="' + LOGO + '" x="' + f1(lx + 0.2) + '" y="' + f1(y + 0.2) + '" width="12.6" height="12.6"/>' +
        T(kanan ? x - 17 : x + 17, y + 5.6, "Badan Penanggulangan Bencana Daerah", { size: 3.1, w: 600, warna: P.teksLembut, anchor: anchor }) +
        T(kanan ? x - 17 : x + 17, y + 10, "Kabupaten Jember", { size: 3.1, w: 600, warna: P.teksLembut, anchor: anchor });
    };
    const pil = function (x, y, anchor) {
      const lb = 58, x0 = anchor === "end" ? x - lb : anchor === "middle" ? x - lb / 2 : x;
      return '<rect x="' + f1(x0) + '" y="' + f1(y - 4.1) + '" width="' + lb + '" height="6" rx="3" fill="none" stroke="#fff" stroke-opacity=".38" stroke-width=".3"/>' +
        T(x0 + lb / 2, y, "LAPORAN TAHUNAN · E-JITUPASNA", { font: MONO, size: 2.3, w: 500, anchor: "middle", ls: 0.35 });
    };
    const judul = function (x, y, size, anchor) {
      return T(x, y, "Kejadian Bencana", { font: DISP, size: size, w: 800, anchor: anchor, ls: -size * 0.035 }) +
        T(x, y + size * 1.02, "&amp; Penanganannya", { font: DISP, size: size, w: 800, anchor: anchor, ls: -size * 0.035 });
    };
    const tahun = function (x, y, size, anchor, putar) { return T(x, y, esc(th), { font: DISP, size: size, w: 800, warna: P.api, anchor: anchor, ls: -size * 0.06, putar: putar }); };
    const periode = function (x, y, anchor) { return T(x, y, esc(info.periode), { font: MONO, size: 2.9, w: 500, warna: P.teksLembut, anchor: anchor }); };
    const angkaAngka = [[angka(info.kejadian), "kejadian dikaji"], [angka(info.jiwa), "jiwa terdampak"], [rp(info.nilai), "taksiran kerusakan"]];
    const statistik = function (x0, x1, y) {
      const lebar = x1 - x0, kol = [0, lebar * 0.27, lebar * 0.5];
      return '<line x1="' + x0 + '" y1="' + y + '" x2="' + x1 + '" y2="' + y + '" stroke="#fff" stroke-opacity=".25" stroke-width=".3"/>' +
        angkaAngka.map(function (a, i) {
          const x = x0 + kol[i] + (i ? 5 : 0);
          return (i ? '<line x1="' + f1(x0 + kol[i]) + '" y1="' + (y + 3) + '" x2="' + f1(x0 + kol[i]) + '" y2="' + (y + 17) + '" stroke="#fff" stroke-opacity=".25" stroke-width=".3"/>' : "") +
            T(x, y + 10.5, a[0], { font: DISP, size: 7, w: 800, ls: -0.2 }) + T(x, y + 15.5, a[1], { size: 2.8, warna: P.teksLembut });
        }).join("");
    };

    const tata = r.pilih(["bawah-kiri", "atas-kiri", "tengah", "kanan", "tahun-atas", "tahun-tegak"]);
    let teks = "";
    switch (tata) {
      case "bawah-kiri":
        teks = kop(18, 18) + pil(18, 160) + judul(18, 180, 12.5) + tahun(15, 242, 60) + periode(18, 252) + statistik(18, 192, 262); break;
      case "atas-kiri":
        teks = kop(18, 18) + tahun(15, 88, 64) + judul(18, 106, 12.5) + periode(18, 128) + pil(18, 140) + statistik(18, 192, 262); break;
      case "tengah":
        teks = kop(W / 2, 22, "middle") + pil(W / 2, 120, "middle") + tahun(W / 2, 170, 58, "middle") + judul(W / 2, 188, 11.5, "middle") + periode(W / 2, 209, "middle") + statistik(18, 192, 262); break;
      case "kanan":
        teks = kop(192, 18, "end") + pil(192, 150, "end") + judul(192, 170, 12.5, "end") + tahun(194, 233, 60, "end") + periode(192, 243, "end") + statistik(18, 192, 262); break;
      case "tahun-atas":
        teks = kop(18, 18) + tahun(12, 100, 82) + pil(18, 196) + judul(18, 214, 13) + periode(18, 242) + statistik(18, 192, 262); break;
      default:
        teks = kop(18, 18) + tahun(56, 250, 70, null, -90) + pil(78, 150) + judul(78, 168, 11) + periode(78, 190) + statistik(78, 192, 262);
    }

    return {
      svg: '<svg class="sampul-svg" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs>' + defs + "</defs>" + seni + teks + "<\/svg>",
      desain: bentuk.join(" + ") + " · " + tata + " · aksen " + P.skema
    };
  }

  function susunTahunan(th, opsi) {
    // benih baru tiap kali dokumen disusun -> sampul berbeda setiap klik "Buat PDF"
    const P = paletSampul(th, opsi.benih !== undefined ? opsi.benih : Math.floor(Math.random() * 4294967295));
    const daftar = laporanTahun(th);
    const lalu = laporanTahun(+th - 1);
    const kini = new Date();
    const berjalan = String(kini.getFullYear()) === String(th);
    const periode = "1 Januari – " + (berjalan ? kini.toLocaleDateString("id-ID", { day: "numeric", month: "long" }) : "31 Desember") + " " + th;
    const WARNA = [P.aksen, "#E0600E", "#6E8FB5", "#C98A12", "#8A6E55", "#B25C7E", "#7A8B83"];
    const jumlahDari = function (arr, f) { return arr.reduce(function (s, it) { return s + (parseFloat(f(it)) || 0); }, 0); };
    const jiwa = jumlahDari(daftar, function (it) { return it.jumlahKeluarga; });
    const nilai = jumlahDari(daftar, function (it) { return it.nilaiKerusakan; });
    const rugi = jumlahDari(daftar, function (it) { return it.nilaiKerugian; });
    const jenis = urutJenis(daftar);
    const t = daftar.map(function (it) { return tahapan(it); });
    const kec = {};
    daftar.forEach(function (it) { if (it.kec && it.kec !== "-") { (kec[it.kec] = kec[it.kec] || Array(12).fill(0))[it.dateObj.getMonth()]++; } });
    const sektor = {};
    daftar.forEach(function (it) { const k = bakuSektor(it.sektor); sektor[k] = (sektor[k] || 0) + 1; });
    const status = { salur: 0, monitor: 0, tuntas: 0 };
    t.forEach(function (x) { status[x.status]++; });
    const dibantu = t.filter(function (x) { return x.dibantu && !x.terpal; });
    const sudahSerah = dibantu.filter(function (x) { return x.serah.k === "selesai"; });
    const sudahMon = dibantu.filter(function (x) { return x.mon.k === "selesai"; });
    const rata = function (arr) { return arr.length ? Math.round(arr.reduce(function (a, b) { return a + b; }, 0) / arr.length) : null; };
    const hariSerah = dibantu.filter(function (x) { return x.serahTgl && x.kaji; }).map(function (x) { return hariAntara(x.kaji, x.serahTgl); }).filter(function (n) { return n >= 0; });
    const hariMon = dibantu.filter(function (x) { return x.serahTgl && x.monTgl; }).map(function (x) { return hariAntara(x.serahTgl, x.monTgl); }).filter(function (n) { return n >= 0; });
    const selisih = daftar.length - lalu.length;
    let jumlahFoto = 0;

    /* sampul */
    const sampulData = sampulTahunan(th, daftar, P, { periode: periode + (berjalan ? " · tahun berjalan" : ""), kejadian: daftar.length, jiwa: jiwa, nilai: nilai });
    const sampul = '<section class="sampul">' + sampulData.svg + "</section>";

    if (!daftar.length) return { html: bungkus(sampul + '<div class="kosong">Tidak ada laporan pada tahun ' + esc(th) + ".</div>"), jumlah: 0, foto: 0, sampul: sampulData.desain };

    const bab = function (no, judul, sub) { return '<header class="bab-t"><span>' + no + "</span><div><h2>" + judul + "</h2>" + (sub ? "<p>" + sub + "</p>" : "") + "</div></header>"; };
    const angkaBaris = function (label, isi, ket) { return "<div><s>" + label + "</s><b>" + isi + "</b>" + (ket ? "<em>" + ket + "</em>" : "") + "</div>"; };

    /* 1. ringkasan */
    const perBulan = Array.from({ length: 12 }, function (_, i) {
      const b = daftar.filter(function (it) { return it.dateObj.getMonth() === i; });
      const tb = b.map(function (it) { return tahapan(it); });
      return { n: b.length, jiwa: jumlahDari(b, function (it) { return it.jumlahKeluarga; }), nilai: jumlahDari(b, function (it) { return it.nilaiKerusakan; }),
        rugi: jumlahDari(b, function (it) { return it.nilaiKerugian; }), bantu: tb.filter(function (x) { return x.dibantu; }).length, tuntas: tb.filter(function (x) { return x.status === "tuntas"; }).length };
    });
    const bulanTerisi = perBulan.map(function (b, i) { return i; }).filter(function (i) { return perBulan[i].n || !berjalan || i <= kini.getMonth(); });
    const puncakBulan = perBulan.reduce(function (m, b, i) { return b.n > perBulan[m].n ? i : m; }, 0);

    const bab1 =
      '<section class="bagian">' + bab("01", "Ringkasan tahun", esc(periode)) +
        '<div class="deret">' +
          angkaBaris("Kejadian", angka(daftar.length), lalu.length ? (selisih > 0 ? "naik " + selisih : selisih < 0 ? "turun " + (-selisih) : "sama") + " dari " + (+th - 1) + " (" + lalu.length + ")" : "") +
          angkaBaris("Jiwa terdampak", angka(jiwa), "rata-rata " + (jiwa / daftar.length).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " per kejadian") +
          angkaBaris("Taksiran kerusakan", rp(nilai), "total seluruh kejadian") +
          angkaBaris("Taksiran kerugian", rp(rugi), "total seluruh kejadian") +
        "</div>" +
        '<div class="deret">' +
          angkaBaris("Bulan tertinggi", BULAN[puncakBulan], perBulan[puncakBulan].n + " kejadian") +
          angkaBaris("Kecamatan terdampak", angka(Object.keys(kec).length), "dari 31 kecamatan") +
          angkaBaris("Menerima bantuan", angka(t.filter(function (x) { return x.dibantu; }).length), Math.round(t.filter(function (x) { return x.dibantu; }).length / daftar.length * 100) + "% dari kejadian") +
          angkaBaris("Penanganan tuntas", angka(status.tuntas), Math.round(status.tuntas / daftar.length * 100) + "% dari kejadian") +
        "</div>" +
        '<figure class="panel"><figcaption>Kejadian per bulan' + (lalu.length ? '<span class="ket-garis"><i></i>' + (+th - 1) + "</span>" : "") + "</figcaption>" +
          grafikBulanan(daftar, lalu, jenis, WARNA) +
          '<div class="leg">' + jenis.map(function (j, i) { return '<span><i style="background:' + WARNA[i % WARNA.length] + '"></i>' + esc(j.nama) + " " + j.n + "</span>"; }).join("") + "</div></figure>" +
        '<table class="tabel angka-kanan"><thead><tr><th>Bulan</th><th>Kejadian</th><th>Jiwa</th><th>Taksiran kerusakan</th><th>Taksiran kerugian</th><th>Dibantu</th><th>Tuntas</th></tr></thead><tbody>' +
          bulanTerisi.map(function (i) { const b = perBulan[i];
            return "<tr" + (b.n ? "" : ' class="redup"') + "><td>" + BULAN[i] + "</td><td>" + b.n + "</td><td>" + angka(b.jiwa) + "</td><td>" + (b.nilai ? rp(b.nilai) : "-") + "</td><td>" + (b.rugi ? rp(b.rugi) : "-") + "</td><td>" + b.bantu + "</td><td>" + b.tuntas + "</td></tr>"; }).join("") +
        '</tbody><tfoot><tr><td>Total</td><td>' + daftar.length + "</td><td>" + angka(jiwa) + "</td><td>" + rp(nilai) + "</td><td>" + rp(rugi) + "</td><td>" + t.filter(function (x) { return x.dibantu; }).length + "</td><td>" + status.tuntas + "</td></tr></tfoot></table>" +
      "</section>";

    /* 2. sebaran */
    const urutKec = Object.keys(kec).sort(function (a, b) { return kec[b].reduce(function (x, y) { return x + y; }, 0) - kec[a].reduce(function (x, y) { return x + y; }, 0); });
    const maksSel = Math.max(1, ...urutKec.map(function (k) { return Math.max(...kec[k]); }));
    const bab2 =
      '<section class="bagian halaman-baru">' + bab("02", "Sebaran kejadian", "Menurut sektor, jenis bencana, dan kecamatan") +
        '<div class="dua">' +
          '<figure class="panel"><figcaption>Sektor</figcaption>' + batangMendatar(Object.keys(sektor).sort(function (a, b) { return sektor[b] - sektor[a]; }).map(function (n) { return { nama: n, n: sektor[n] }; }), P.aksen) + "</figure>" +
          '<figure class="panel"><figcaption>Jenis bencana</figcaption>' + batangMendatar(jenis, function (b, i) { return WARNA[i % WARNA.length]; }) + "</figure>" +
        "</div>" +
        /* Paletnya WARNA, bukan WARNA_JENIS: satu dokumen hanya boleh
           punya satu sandi warna, dan panel "Jenis bencana" di atasnya
           sudah memakai WARNA.
           Tanahnya sengaja TETAP netral walau dokumen ini punya rona
           sendiri: warna kategori pertama di sini adalah P.aksen, jadi
           tanah dan garis batas berona aksen akan menelan titik jenis
           pertama. Struktur netral, data berwarna. */
        (function () {
          const svg = petaSebaran(daftar, jenis, { warna: WARNA });
          if (!svg) return "";
          return '<figure class="panel peta-sebar"><figcaption>Peta sebaran' +
            '<span class="ket-garis">satu titik = satu kejadian</span></figcaption>' + svg +
            '<div class="leg">' + jenis.map(function (j, i) {
              return '<span><i style="background:' + WARNA[i % WARNA.length] + '"></i>' +
                esc(j.nama) + " " + j.n + "</span>";
            }).join("") + "</div></figure>";
        })() +
        '<figure class="panel"><figcaption>Kecamatan per bulan<span class="ket-garis">warna makin pekat = makin banyak kejadian</span></figcaption>' +
          '<table class="panas"><thead><tr><th>Kecamatan</th>' + BLN3.map(function (b) { return "<th>" + b + "</th>"; }).join("") + "<th>Total</th></tr></thead><tbody>" +
          urutKec.map(function (k) {
            return "<tr><td>" + esc(k) + "</td>" + kec[k].map(function (n) {
              if (!n) return "<td></td>";
              const a = 0.16 + 0.84 * n / maksSel;
              return '<td style="background:rgba(' + rgbDari(P.aksen) + "," + a.toFixed(2) + ");color:" + (a > 0.55 ? "#fff" : "#10231F") + '">' + n + "</td>";
            }).join("") + "<td>" + kec[k].reduce(function (x, y) { return x + y; }, 0) + "</td></tr>";
          }).join("") +
          "</tbody></table></figure>" +
      "</section>";

    /* 3. penanganan bantuan */
    const menunggu = daftar.map(function (it, i) { return { it: it, t: t[i] }; }).filter(function (x) { return x.t.status !== "tuntas"; })
      .sort(function (a, b) { return a.it.dateObj - b.it.dateObj; });
    const alurLangkah = function (label, n, dari, ket) {
      return '<div class="alur-l"><b>' + angka(n) + "</b><s>" + label + "</s><span class=\"alur-j\"><i style=\"width:" + (dari ? Math.round(n / dari * 100) : 0) + '%"></i></span><em>' + ket + "</em></div>";
    };
    const bab3 =
      '<section class="bagian halaman-baru">' + bab("03", "Penanganan bantuan", "Dari pengkajian sampai monitoring") +
        '<div class="alur-t">' +
          alurLangkah("perlu penyaluran bantuan", dibantu.length, dibantu.length, "tidak termasuk bantuan terpal saja") +
          alurLangkah("sudah serah terima", sudahSerah.length, dibantu.length, (dibantu.length ? Math.round(sudahSerah.length / dibantu.length * 100) : 0) + "%" + (rata(hariSerah) != null ? " · rata-rata " + rata(hariSerah) + " hari setelah pengkajian" : "")) +
          alurLangkah("sudah monitoring", sudahMon.length, dibantu.length, (dibantu.length ? Math.round(sudahMon.length / dibantu.length * 100) : 0) + "%" + (rata(hariMon) != null ? " · rata-rata " + rata(hariMon) + " hari setelah serah terima" : "")) +
        "</div>" +
        '<p class="catatan-t">Rata-rata dihitung dari laporan yang tanggal serah terima atau monitoringnya tercatat (' + hariSerah.length + " serah terima, " + hariMon.length + " monitoring). Laporan lama yang hanya berisi tautan berkas ditandai “tanggal tidak dicatat”.</p>" +
        (menunggu.length
          ? "<h3 class=\"sub-t\">Belum tuntas · " + menunggu.length + " laporan</h3>" +
            '<table class="tabel"><thead><tr><th>Tanggal kaji</th><th>Penerima</th><th>Lokasi</th><th>Tahap saat ini</th><th class="kanan">Lama menunggu</th></tr></thead><tbody>' +
            menunggu.map(function (x) {
              const l = x.t.status === "salur" ? x.t.serah : x.t.mon;
              return "<tr><td>" + tglPendek(x.it.dateObj) + "</td><td>" + esc(x.it.nama || "-") + "</td><td>" + esc([x.it.desakelurahan, x.it.kec].filter(Boolean).join(", ")) + '</td><td><span class="pil pil-' + x.t.status + '">' + STATUS[x.t.status][0] + '</span></td><td class="kanan">' + esc((l.ket || "-").replace("menunggu ", "")) + "</td></tr>";
            }).join("") + "</tbody></table>"
          : '<p class="catatan-t">Seluruh laporan tahun ini sudah tuntas.</p>') +
      "</section>";

    /* 4. buku besar kejadian */
    let bulanAktif = -1, no = 0;
    // Foto tidak lagi diselipkan di tabel (terlalu kecil) - dikumpulkan di bab lampiran
    const kolomFoto = false;
    const lampiran = [];
    const sel = function (l) { return '<td class="tl tl-' + l.k + '"><b>' + esc(l.teks) + "</b>" + (l.ket ? "<em>" + esc(l.ket) + "</em>" : "") + "</td>"; };
    const baris = daftar.map(function (it, i) {
      let h = "";
      const m = it.dateObj.getMonth();
      if (m !== bulanAktif) {
        bulanAktif = m;
        h += '<tr class="grup"><td colspan="' + (kolomFoto ? 7 : 6) + '">' + BULAN[m] + " " + th + "<span>" + perBulan[m].n + " kejadian</span></td></tr>";
      }
      no++;
      const jenisW = KEC_KOTA.indexOf(String(it.kec || "").toLowerCase().trim()) >= 0 ? "Kel." : "Desa";
      const lokasi = [it.desakelurahan ? jenisW + " " + it.desakelurahan : "", it.kec ? "Kec. " + it.kec : ""].filter(Boolean).join(", ");
      const foto = opsi.foto > 0 ? fotoLaporan(it, opsi.foto) : [];
      jumlahFoto += foto.length;
      if (foto.length) lampiran.push({ no: no, it: it, foto: foto });
      return h + "<tr>" +
        '<td class="no">' + no + "</td>" +
        "<td><b>" + esc(it.nama || "-") + "</b><em>" + esc(lokasi || "-") + "</em><em>" + tglPendek(it.dateObj) + " · " + esc(bakuSektor(it.sektor)) + "</em></td>" +
        "<td><b>" + esc(it.bencana || "-") + "</b><em>" + esc(it.kerusakan && it.kerusakan !== "-" ? it.kerusakan : "tingkat belum diisi") + "</em><em>" + (adaAngka(it.nilaiKerusakan) ? rp(parseFloat(it.nilaiKerusakan)) : "-") + "</em></td>" +
        sel(t[i].serah) + sel(t[i].mon) +
        '<td><span class="pil pil-' + t[i].status + '">' + STATUS[t[i].status][0] + "</span></td>" +
        (kolomFoto ? '<td class="mini">' + foto.map(function (u) { return '<img src="' + esc(u) + '" alt="" referrerpolicy="no-referrer">'; }).join("") + "</td>" : "") +
      "</tr>";
    }).join("");
    const bab4 =
      '<section class="bagian halaman-baru">' + bab("04", "Daftar kejadian", daftar.length + " laporan, urut tanggal pengkajian") +
        '<table class="buku' + (kolomFoto ? " dg-foto" : "") + '"><thead><tr><th>No</th><th>Penerima &amp; lokasi</th><th>Kejadian</th><th>Serah terima</th><th>Monitoring</th><th>Status</th>' + (kolomFoto ? "<th>Foto</th>" : "") + "</tr></thead><tbody>" + baris + "</tbody></table>" +
        '<p class="catatan-t">Taksiran mengikuti rumus pengkajian E-JITUPASNA. Dokumen memuat data pribadi penerima bantuan - gunakan untuk keperluan dinas.</p>' +
      "</section>";

    const bab5 = !lampiran.length ? "" :
      '<section class="bagian halaman-baru">' + bab("05", "Lampiran dokumentasi", jumlahFoto + " foto · nomor mengikuti daftar kejadian") +
        '<div class="lampiran">' + lampiran.map(function (x) {
          const ket = function (fi) {
            return "<figcaption><b>" + x.no + "</b><span>" + esc(x.it.nama || "-") + "<em>" + tglPendek(x.it.dateObj) + " · " + esc(x.it.desakelurahan || x.it.kec || "") + (x.foto.length > 1 ? " · foto " + (fi + 1) : "") + "</em></span></figcaption>";
          };
          return x.foto.map(function (u, fi) {
            return '<figure><div class="lp-bingkai"><img src="' + esc(u) + '" alt="" referrerpolicy="no-referrer"></div>' + ket(fi) + "</figure>";
          }).join("");
        }).join("") + "</div>" +
      "</section>";

    return { html: bungkus(sampul + bab1 + bab2 + bab3 + bab4 + bab5), jumlah: daftar.length, foto: jumlahFoto, sampul: sampulData.desain };

    function bungkus(isi) {
      const gaya = `
@page{size:A4;margin:15mm 14mm 17mm;
  @top-center{content:""}
  @bottom-left{content:"Laporan Tahunan E-JITUPASNA ${th} · BPBD Kabupaten Jember";font:7pt "DM Mono",monospace;color:#7F8C88}
  @bottom-right{content:counter(page) " / " counter(pages);font:7pt "DM Mono",monospace;color:#7F8C88}}
@page sampul{margin:0}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
html,body{margin:0;background:#fff;color:#10231F;font-family:"Plus Jakarta Sans",system-ui,sans-serif;font-size:9pt;line-height:1.45}
.kertas{width:210mm;margin:0 auto}
@media print{.kertas{width:auto;margin:0}}
.halaman-baru{break-before:page}
:root{--aksen:${P.aksen};--lembut:${P.lembut}}
.sampul{page:sampul;width:210mm;height:297mm;overflow:hidden;break-after:page;background:#0C1714}
.sampul-svg{display:block;width:210mm;height:297mm}
.bagian{padding:0}
.bab-t{display:flex;align-items:flex-end;gap:12px;margin:0 0 12px;padding-bottom:8px;border-bottom:1px solid #10231F}
.bab-t span{font-family:"Bricolage Grotesque",sans-serif;font-size:34pt;font-weight:800;line-height:.8;color:var(--aksen);letter-spacing:-.04em}
.bab-t h2{margin:0;font-family:"Bricolage Grotesque",sans-serif;font-size:17pt;font-weight:800;letter-spacing:-.03em;line-height:1}
.bab-t p{margin:3px 0 0;font:7.5pt "DM Mono",monospace;color:#7F8C88;letter-spacing:.04em}
.deret{display:grid;grid-template-columns:repeat(4,1fr);border-bottom:1px solid #DCE4E1}
.deret div{padding:8px 10px 9px 0}
.deret div + div{padding-left:10px;border-left:1px solid #DCE4E1}
.deret s{display:block;text-decoration:none;font:500 6.6pt "DM Mono",monospace;letter-spacing:.07em;text-transform:uppercase;color:#7F8C88}
.deret b{display:block;margin-top:3px;font-family:"Bricolage Grotesque",sans-serif;font-size:13.5pt;font-weight:800;letter-spacing:-.02em;line-height:1.1}
.deret em{display:block;margin-top:2px;font-style:normal;font-size:7pt;color:#7F8C88}
.panel{margin:12px 0 0;break-inside:avoid}
.panel figcaption{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:6px;font-size:9.5pt;font-weight:800}
.ket-garis{font:500 7pt "DM Mono",monospace;color:#7F8C88}
.ket-garis i{display:inline-block;width:14px;margin-right:5px;border-top:1.6px dashed #10231F;vertical-align:middle}
.g{width:100%;height:auto;display:block}.g-sb{font:6.5pt "DM Mono",monospace;fill:#7F8C88}.g-nilai{font:600 6.8pt "DM Mono",monospace;fill:#10231F}
/* Peta sebaran: vektor, jadi tidak ada gambar yang perlu diunduh dan
   ketajamannya ikut resolusi cetak berapa pun. */
.pt{width:100%;height:auto;display:block}
.peta-sebar{break-inside:avoid}
.pt-sub{margin:0 0 6px;font-size:8pt;color:#7F8C88;line-height:1.45}
.pt-kaki{margin:5px 0 0;font-size:7.4pt;color:#7F8C88;line-height:1.45}
.leg{display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:4px;font-size:7.5pt;color:#44524E}
.leg i{display:inline-block;width:8px;height:8px;margin-right:5px;vertical-align:0}
.dua{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.bm{display:flex;flex-direction:column;gap:5px}
.bm-b{display:grid;grid-template-columns:36% 1fr 26px;align-items:center;gap:8px;font-size:8pt}
.bm-n{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bm-j{height:8px;background:#EDF2F0;overflow:hidden}.bm-j i{display:block;height:100%}
.bm-b b{font-family:"DM Mono",monospace;font-weight:500;text-align:right}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
.tabel{margin-top:12px;font-size:8pt}
.tabel th{padding:5px 6px;text-align:left;font:500 6.6pt "DM Mono",monospace;letter-spacing:.06em;text-transform:uppercase;color:#7F8C88;border-bottom:1px solid #10231F}
.tabel td{padding:4px 6px;border-bottom:1px solid #E6ECEA;vertical-align:top}
.tabel tr{break-inside:avoid}
.angka-kanan th:not(:first-child),.angka-kanan td:not(:first-child),.kanan{text-align:right}
.tabel tfoot td{font-weight:800;border-bottom:0;border-top:1px solid #10231F}
.tabel .redup td{color:#A7B3AF}
.panas{font-size:7.4pt}
.panas th{padding:3px 2px;font:500 6.4pt "DM Mono",monospace;color:#7F8C88;text-transform:uppercase;border-bottom:1px solid #10231F}
.panas th:first-child,.panas td:first-child{text-align:left;padding-left:0;width:24%}
.panas td{height:15px;padding:0 2px;text-align:center;border-bottom:1px solid #fff;border-right:1px solid #fff;font-weight:600}
.panas td:last-child,.panas th:last-child{text-align:right;background:none;font-family:"DM Mono",monospace}
.panas tr{break-inside:avoid}
.alur-t{display:flex;flex-direction:column;gap:10px;margin-top:4px}
.alur-l{display:grid;grid-template-columns:62px 1fr;grid-template-areas:"n l" "n j" "n e";column-gap:12px;align-items:center}
.alur-l b{grid-area:n;font-family:"Bricolage Grotesque",sans-serif;font-size:24pt;font-weight:800;letter-spacing:-.03em;text-align:right;color:var(--aksen)}
.alur-l s{grid-area:l;text-decoration:none;font-weight:700;font-size:9pt}
.alur-j{grid-area:j;height:9px;margin:3px 0;background:#EDF2F0}.alur-j i{display:block;height:100%;background:var(--aksen)}
.alur-l em{grid-area:e;font-style:normal;font-size:7.5pt;color:#7F8C88}
.catatan-t{margin:10px 0 0;font-size:7.5pt;color:#7F8C88}
.sub-t{margin:16px 0 0;font-size:10pt;font-weight:800}
.pil{display:inline-block;padding:1px 7px;border-radius:99px;font-size:7pt;font-weight:700;white-space:nowrap}
.pil-salur{background:#F8E1DC;color:#A73722}.pil-monitor{background:#F6EACD;color:#8A5C08}.pil-tuntas{background:#DDEBE7;color:#1B6B61}
.buku{font-size:7.6pt}
.buku thead{display:table-header-group}
.buku th{padding:5px 5px;text-align:left;font:500 6.4pt "DM Mono",monospace;letter-spacing:.05em;text-transform:uppercase;color:#7F8C88;border-bottom:1px solid #10231F}
.buku td{padding:5px;border-bottom:1px solid #E6ECEA;vertical-align:top}
.buku tr{break-inside:avoid}
.buku td b{display:block;font-weight:700;line-height:1.25}
.buku td em{display:block;font-style:normal;font-size:6.9pt;color:#6B7975;line-height:1.3}
.buku .no{width:22px;font-family:"DM Mono",monospace;color:#7F8C88}
.buku{table-layout:fixed}
.buku th:nth-child(1){width:5%}.buku th:nth-child(2){width:27%}.buku th:nth-child(3){width:21%}.buku th:nth-child(4),.buku th:nth-child(5){width:16%}.buku th:nth-child(6){width:15%}
.buku.dg-foto th:nth-child(2){width:23%}.buku.dg-foto th:nth-child(3){width:18%}.buku.dg-foto th:nth-child(4),.buku.dg-foto th:nth-child(5){width:14%}.buku.dg-foto th:nth-child(6){width:13%}.buku.dg-foto th:nth-child(7){width:13%}
.buku td:nth-child(3) em:last-child{white-space:nowrap}
.buku .pil{white-space:normal;line-height:1.25}
.buku .grup td{padding:9px 0 4px;border-bottom:1px solid var(--aksen);font-family:"Bricolage Grotesque",sans-serif;font-size:10pt;font-weight:800;color:var(--aksen);break-after:avoid}
.buku .grup span{margin-left:8px;font:500 6.8pt "DM Mono",monospace;color:#7F8C88}
.buku td.tl{border-left:2px solid transparent}
.tl-selesai b{color:#10231F}.tl-tunggu b{color:#A73722}.tl-lewat b{color:#9AA7A3;font-weight:500}
.buku td.mini{}
.buku .mini img{width:40px;height:32px;object-fit:cover;margin:0 2px 2px 0;border-radius:3px;background:#EDF2F0;vertical-align:top}
.kosong{padding:40px;text-align:center;color:#7F8C88}
.lampiran{display:grid;grid-template-columns:repeat(3,1fr);gap:12px 10px}
.lampiran figure{margin:0;break-inside:avoid}
.lp-bingkai{aspect-ratio:4/3;overflow:hidden;background:#EDF2F0}
.lp-bingkai img{width:100%;height:100%;object-fit:cover;display:block}
.lp-bingkai img.gagal{display:none}
.lampiran figcaption{display:flex;gap:7px;align-items:flex-start;margin-top:5px;font-size:7.8pt;line-height:1.25}
.lampiran figcaption b{flex:0 0 auto;min-width:20px;padding:1px 4px;background:#10231F;color:#fff;font:600 7pt "DM Mono",monospace;text-align:center}
.lampiran figcaption span{min-width:0;font-weight:700}
.lampiran figcaption em{display:block;font-style:normal;font-weight:400;font-size:6.9pt;color:#6B7975}
@media screen{body{background:#E4EAE8}.kertas{background:#fff}.bagian{padding:14mm}}`;
      return '<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
        "<title>Laporan Tahunan E-JITUPASNA - " + esc(th) + "</title>" +
        '<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet">' +
        "<style>" + gaya + "</style>" + '<script>if(/firefox/i.test(navigator.userAgent)){var g=document.createElement("style");g.textContent="@page{margin:0}@page sampul{margin:0}@media print{.kertas{padding:15mm 14mm 17mm !important;-webkit-box-decoration-break:clone;box-decoration-break:clone}}";document.head.appendChild(g)}<\/script>' + '<\/head><body><main class="kertas">' + isi + "</main><\/body><\/html>";
    }
  }

  /* ── dialog pilih jenis & periode ── */
  const tahunan = function () { return pilihan.jenis === "tahun"; };
  const perKec = function () { return pilihan.jenis === "wilayah"; };
  const lingkupKec = function () { return pilihan.lingkup === "tahun" ? "tahun" : "bulan"; };
  /* benar untuk pilihan tahun: laporan tahunan, dan laporan kecamatan berlingkup tahun */
  const pakaiTahun = function () { return tahunan() || (perKec() && lingkupKec() === "tahun"); };
  const periodeKini = function () { return pakaiTahun() ? pilihan.tahun : pilihan.bulan; };
  const periodeAktif = function () { return perKec() ? (pilihan.kec && periodeKini() ? pilihan.kec : null) : periodeKini(); };
  const fotoKini = function () { return tahunan() ? pilihan.fotoTahun : perKec() ? pilihan.fotoKec : pilihan.foto; };
  function pastikanDialog() {
    let l = $("rlb");
    if (l) return l;
    l = document.createElement("div");
    l.id = "rlb"; l.hidden = true;
    l.setAttribute("role", "dialog"); l.setAttribute("aria-modal", "true"); l.setAttribute("aria-labelledby", "rlb-judul");
    l.innerHTML = '<div class="rlb-kotak">' +
      '<span class="rlb-mata">Laporan · PDF</span><h3 id="rlb-judul">Pilih periode laporan.</h3>' +
      '<div class="rlb-seg" id="rlb-jenis"><button type="button" data-j="bulan">Bulanan</button>' +
      '<button type="button" data-j="tahun">Tahunan</button>' +
      '<button type="button" data-j="wilayah">Kecamatan</button></div>' +
      '<div class="rlb-blok" id="rlb-blok-lingkup" hidden><span class="rlb-label">Lingkup laporan</span>' +
      '<div class="rlb-seg" id="rlb-lingkup"><button type="button" data-l="bulan">Bulanan</button>' +
      '<button type="button" data-l="tahun">Tahunan</button></div></div>' +
      '<label class="rlb-label" for="rlb-bulan" id="rlb-label-periode">Bulan</label><select id="rlb-bulan" class="rlb-pilih"></select>' +
      '<div class="rlb-blok" id="rlb-blok-wil" hidden><label class="rlb-label" for="rlb-wil">Kecamatan</label>' +
      '<select id="rlb-wil" class="rlb-pilih"></select></div>' +
      '<span class="rlb-label">Foto per kejadian</span><div class="rlb-seg" id="rlb-foto"></div>' +
      '<div class="rlb-ringkas" id="rlb-ringkas"></div>' +
      '<div class="rlb-kaki"><button type="button" class="rlb-hantu" data-rlb="tutup">Batal</button>' +
        '<button type="button" class="rlb-utama" data-rlb="buat"><span class="material-symbols-outlined" aria-hidden="true">picture_as_pdf</span>Buat PDF</button></div>' +
    "</div>";
    document.body.appendChild(l);
    l.addEventListener("click", function (e) {
      if (e.target === l || e.target.closest('[data-rlb="tutup"]')) { batalkan(); tutup(); return; }
      if (menyiapkan) return;
      const j = e.target.closest("#rlb-jenis button");
      if (j) { pilihan.jenis = j.dataset.j; isiPeriode(); return; }
      const g2 = e.target.closest("#rlb-lingkup button");
      if (g2) { pilihan.lingkup = g2.dataset.l; isiPeriode(); return; }
      const f = e.target.closest("#rlb-foto button");
      if (f) {
        if (tahunan()) pilihan.fotoTahun = +f.dataset.n;
        else if (perKec()) pilihan.fotoKec = +f.dataset.n;
        else pilihan.foto = +f.dataset.n;
        segarkan(); return;
      }
      if (e.target.closest('[data-rlb="buat"]')) buat();
    });
    l.querySelector("#rlb-bulan").addEventListener("change", function () {
      if (pakaiTahun()) pilihan.tahun = this.value; else pilihan.bulan = this.value;
      /* daftar kecamatan ikut periodenya, jadi harus diisi ulang */
      if (perKec()) isiWilayah();
      segarkan();
    });
    l.querySelector("#rlb-wil").addEventListener("change", function () { pilihan.kec = this.value; segarkan(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !l.hidden) tutup(); });
    return l;
  }
  /* daftar kecamatan selalu mengikuti periode yang sedang dipilih, dan yang
     tanpa kejadian pada periode itu tidak ditawarkan sama sekali */
  function isiWilayah() {
    const sel = $("rlb-wil");
    if (!sel) return;
    const dk = daftarKecamatan(lingkupKec(), periodeKini());
    sel.innerHTML = dk.length
      ? dk.map(function (b) {
          return '<option value="' + esc(b.kunci) + '">Kec. ' + esc(b.kunci) + " · " + b.jumlah +
            " kejadian · " + b.desa + " desa/kelurahan</option>";
        }).join("")
      : '<option value="">Tidak ada kejadian pada periode ini</option>';
    if (!pilihan.kec || !dk.some(function (b) { return b.kunci === pilihan.kec; })) pilihan.kec = dk.length ? dk[0].kunci : null;
    sel.value = pilihan.kec || "";
    try { if (window.rkKontrol) window.rkKontrol.sinkron(sel); } catch (e) {}
  }
  function isiPeriode() {
    const l = pastikanDialog();
    const sel = $("rlb-bulan");
    const tahun = pakaiTahun();
    const daftar = tahun ? daftarTahun() : daftarBulan();
    sel.innerHTML = daftar.map(function (b) {
      const isi = tahun ? b.jumlah + " kejadian"
        : (b.jumlah ? b.jumlah + " kejadian" : "tanpa asesmen baru") + (b.tindak ? " · " + b.tindak + " tindak lanjut" : "");
      const nama = tahun ? "Tahun " + b.kunci : namaBulan(b.kunci);
      return '<option value="' + esc(b.kunci) + '">' + esc(nama) + " · " + isi + "</option>";
    }).join("");
    const kunci = tahun ? "tahun" : "bulan";
    if (!pilihan[kunci] || !daftar.some(function (b) { return b.kunci === pilihan[kunci]; })) pilihan[kunci] = daftar.length ? daftar[0].kunci : null;
    sel.value = pilihan[kunci];
    $("rlb-label-periode").textContent = tahun ? "Tahun" : "Bulan";
    $("rlb-blok-lingkup").hidden = !perKec();
    $("rlb-blok-wil").hidden = !perKec();
    l.querySelectorAll("#rlb-lingkup button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.l === lingkupKec())); });
    l.querySelectorAll("#rlb-jenis button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.j === pilihan.jenis)); });
    $("rlb-foto").innerHTML = (tahunan() ? [0, 1, 2] : [0, 2, 4, 6]).map(function (n) { return '<button type="button" data-n="' + n + '">' + (n ? n + " foto" : "Tanpa foto") + "</button>"; }).join("");
    if (perKec()) isiWilayah();
    try { if (window.rkKontrol) { window.rkKontrol.pasang(l); window.rkKontrol.sinkron(sel); if (perKec()) window.rkKontrol.sinkron($("rlb-wil")); } } catch (e) {}
    segarkan();
  }
  function segarkan() {
    const l = pastikanDialog();
    const nFoto = fotoKini();
    l.querySelectorAll("#rlb-foto button").forEach(function (b) { b.setAttribute("aria-pressed", String(+b.dataset.n === nFoto)); });
    const daftar = !periodeAktif() ? [] : tahunan() ? laporanTahun(pilihan.tahun)
      : perKec() ? laporanKecamatan(pilihan.kec, lingkupKec(), periodeKini())
      : laporanBulan(pilihan.bulan);
    const foto = daftar.reduce(function (s, it) { return s + Math.min(nFoto, (it.photos || []).filter(Boolean).length); }, 0);
    const nDesa = perKec() && periodeAktif() ? kelompokDesa(daftar).length : 0;
    const halaman = !daftar.length ? 1 : tahunan()
      ? 4 + Math.ceil(daftar.length / 22) + Math.ceil(foto / 12)
      : perKec()
      ? 3 + Math.ceil(daftar.length / (nFoto ? 2.3 : 3.5)) + Math.ceil(nDesa / 8)
      : 1 + Math.ceil(daftar.length / (nFoto ? 2.3 : 3.5));
    const isi = tahunan()
      ? "Sampul, ringkasan per bulan, sebaran, penanganan bantuan, daftar seluruh kejadian dengan tanggal serah terima &amp; monitoring" + (nFoto ? ", lalu lampiran foto ukuran besar." : ".")
      : perKec()
      ? "Sampul peta titik kejadian, ringkasan kecamatan, tindak lanjut, rekapitulasi per desa, lalu rincian tiap laporan yang dikelompokkan per desa."
      : "Grafik kejadian dan rincian tiap laporan, termasuk tanggal serah terima &amp; monitoring.";
    const tl = (!tahunan() && !perKec() && periodeAktif()) ? tindakLanjutBulan(pilihan.bulan) : null;
    const nTl = tl ? tl.bergerak.length : 0, nTunggu = tl ? tl.menunggu.length : 0;
    const teksTl = nTl || nTunggu ? "Tindak lanjut laporan sebelumnya: " + [nTl ? nTl + " berlanjut bulan ini" : "", nTunggu ? nTunggu + " masih menunggu" : ""].filter(String).join(", ") + "." : "";
    $("rlb-ringkas").innerHTML = daftar.length
      ? "<b>" + daftar.length + " kejadian</b>" + (perKec() ? " di " + nDesa + " desa/kelurahan" : "") + " · " +
        (nFoto ? foto + " foto" : "tanpa foto") + " · sekitar " + (halaman + (teksTl ? 1 : 0)) + " halaman.<br>" + isi + (teksTl ? "<br>" + teksTl : "")
      : nTl ? "<b>Tanpa asesmen baru</b> · sekitar 2 halaman.<br>" + teksTl
      : "Tidak ada laporan pada periode ini.";
    l.querySelector('[data-rlb="buat"]').disabled = !daftar.length && !nTl;
  }
  function buka() {
    if (!admin()) {
      Promise.resolve(typeof customConfirm === "function" ? customConfirm("Laporan memuat nama, alamat, dan foto korban, jadi hanya bisa dibuat petugas. Masuk sekarang?", "Perlu masuk") : false)
        .then(function (ya) { if (ya) { const m = $("auth-modal"); if (m) { m.classList.remove("hidden"); setTimeout(function () { const p = $("login-password"); if (p) p.focus(); }, 120); } } });
      return;
    }
    if (!daftarBulan().length) { customAlert("Belum ada laporan bertanggal.", "info"); return; }
    const l = pastikanDialog();
    isiPeriode();
    l.hidden = false;
    requestAnimationFrame(function () { requestAnimationFrame(function () { l.classList.add("buka"); }); });
  }
  function tutup() {
    const l = $("rlb"); if (!l || l.hidden) return;
    l.classList.remove("buka");
    setTimeout(function () { l.hidden = true; }, 240);
  }
  /* Dokumen disusun di iframe tersembunyi di halaman ini lalu dicetak dari sana -
     tidak ada tab baru. Foto ditunggu dulu supaya tidak tercetak kosong. */
  let menyiapkan = false, giliran = 0;
  function batalkan() { giliran++; menyiapkan = false; aturTombol(null); }
  function aturTombol(teks) {
    const l = $("rlb"); if (!l) return;
    const b = l.querySelector('[data-rlb="buat"]');
    l.classList.toggle("rlb-sibuk", !!teks);
    b.disabled = !!teks;
    b.innerHTML = teks
      ? '<span class="material-symbols-outlined rlb-putar" aria-hidden="true">progress_activity</span>' + esc(teks)
      : '<span class="material-symbols-outlined" aria-hidden="true">picture_as_pdf</span>Buat PDF';
  }
  function buat() {
    if (!periodeAktif() || menyiapkan) return;
    const ini = ++giliran;
    menyiapkan = true;
    susunDanCetak(ini);
  }
  function susunDanCetak(ini) {
    aturTombol("Menyiapkan…");
    let d;
    try {
      d = tahunan() ? susunTahunan(pilihan.tahun, { foto: pilihan.fotoTahun })
        : perKec() ? susunKecamatan(pilihan.kec, { foto: pilihan.fotoKec, lingkup: lingkupKec(), periode: periodeKini() })
        : susunDokumen(pilihan.bulan, { foto: pilihan.foto, sematkan: true });
    } catch (e) {
      console.error("[laporan] gagal menyusun:", e);
      batalkan();
      customAlert("Laporan gagal disusun: " + (e && e.message ? e.message : e) + ". Coba muat ulang halaman; kalau tetap gagal, kirim pesan ini ke pengelola.", "warning");
      return;
    }
    const namaBerkas = tahunan() ? "Laporan Tahunan E-JITUPASNA - " + pilihan.tahun
      : perKec() ? "Laporan Kecamatan E-JITUPASNA - " + pilihan.kec + " - " +
        (lingkupKec() === "tahun" ? "Tahun " + pilihan.tahun : namaBulan(pilihan.bulan))
      : "Laporan Bulanan E-JITUPASNA - " + namaBulan(pilihan.bulan);
    const lama = $("rlb-cetak"); if (lama) lama.remove();
    const fr = document.createElement("iframe");
    fr.id = "rlb-cetak";
    fr.setAttribute("aria-hidden", "true"); fr.tabIndex = -1;
    // 794px = lebar A4; di luar layar tapi tetap dirender supaya foto dimuat
    fr.style.cssText = "position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0;opacity:0;pointer-events:none";
    document.body.appendChild(fr);
    const doc = fr.contentDocument;
    doc.open(); doc.write(d.html); doc.close();

    /* Uraian dokumen ditunggu dulu. Kalau fotonya dihitung sebelum ini,
       doc.images masih kosong dan seluruh penantian foto terlewat. */
    const uraiSelesai = new Promise(function (ok) {
      let putar = 0;
      const cek = function () {
        if (doc.readyState !== "loading" || ++putar > 200) return ok();   // maks ~10 detik
        setTimeout(cek, 50);
      };
      cek();
    });

    uraiSelesai.then(function () {
      const imgs = Array.prototype.slice.call(doc.images);
      let sisa = imgs.length;
      const tulis = function () { if (ini === giliran && sisa > 0) aturTombol("Memuat foto " + Math.round((imgs.length - sisa) / imgs.length * 100) + "%"); };
      const siap = new Promise(function (ok) {
        if (!sisa) return ok();
        imgs.forEach(function (im) {
          const beres = function () { sisa--; tulis(); if (sisa <= 0) ok(); };
          if (im.complete && im.naturalWidth) { beres(); return; }
          im.addEventListener("load", beres, { once: true });
          im.addEventListener("error", function () { im.classList.add("gagal"); beres(); }, { once: true });
        });
        /* Batas waktu ikut banyaknya foto: satu laporan bulanan bisa memuat
           ratusan gambar dari Drive, dan 30 detik yang dipatok dulu terlalu
           pendek untuk itu. Foto yang benar-benar macet tetap tidak menahan
           cetak selamanya. */
        setTimeout(ok, Math.min(180000, Math.max(30000, imgs.length * 700)));
      });
      tulis();
      return Promise.all([siap, (doc.fonts && doc.fonts.ready) || Promise.resolve()]);
    }).then(function () {
      return new Promise(function (ok) { setTimeout(ok, 400); });
    }).then(function () {
      if (ini !== giliran) { fr.remove(); return; }
      menyiapkan = false;
      aturTombol(null);
      tutup();
      // judul halaman dipakai browser sebagai nama file PDF
      const judulAsli = document.title;
      document.title = namaBerkas;
      const pulihkan = function () { document.title = judulAsli; };
      fr.contentWindow.addEventListener("afterprint", pulihkan, { once: true });
      setTimeout(function () {
        try { fr.contentWindow.focus(); fr.contentWindow.print(); }
        catch (e) { pulihkan(); customAlert("Jendela cetak tidak bisa dibuka di browser ini.", "warning"); }
        setTimeout(pulihkan, 1500);
      }, 260);
    });
  }

  /* ── tombol ── */
  function pasangTombol() {
    const kep = document.querySelector("#reports-view .rkr-kep");
    if (kep && !kep.querySelector(".rlb-tombol")) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "rlb-tombol";
      b.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">picture_as_pdf</span>Laporan PDF';
      b.addEventListener("click", buka);
      kep.appendChild(b);
    }
    const analisis = document.querySelector('#sk-hal-analisis [data-aksi="laporan-lengkap"]');
    if (analisis && !analisis.parentNode.querySelector("[data-lapbul]")) {
      const t = document.createElement("button");
      t.type = "button"; t.className = "sk-tautan"; t.setAttribute("data-lapbul", "");
      t.innerHTML = '<svg class="sk-i"><use href="#sk-i-cetak"/><\/svg><span>Laporan PDF<s>Bulanan, tahunan, atau per kecamatan - dikelompokkan per desa</s></span><svg class="sk-i"><use href="#sk-i-kanan"/><\/svg>';
      analisis.parentNode.appendChild(t);
    }
    return !!kep;
  }
  document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("[data-lapbul]")) buka(); });
  const halAnalisis = $("sk-hal-analisis");
  if (halAnalisis) new MutationObserver(pasangTombol).observe(halAnalisis, { childList: true, subtree: true });
  if (!pasangTombol()) {
    let sisa = 60;
    const jam = setInterval(function () { if (pasangTombol() || --sisa <= 0) clearInterval(jam); }, 300);
  }
  window.rkLaporanBulanan = { buka: buka, susun: susunDokumen, susunTahunan: susunTahunan,
    susunKecamatan: susunKecamatan, bulan: daftarBulan, tahun: daftarTahun,
    kecamatan: daftarKecamatan, tahapan: tahapan };
})();
