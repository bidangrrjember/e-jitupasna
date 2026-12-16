
/* =========================================================================
   RUMUS KERUSAKAN, KALKULATOR PANEL EDIT, DAN TUNGGAKAN
   -------------------------------------------------------------------------
   Tingkat dan taksiran kerusakan TIDAK diketik. Keduanya hasil rumus dari
   ukuran rumah, jenis konstruksi, dan kerusakan tiap komponen:
     persen  = jumlah persen komponen (angka dalam kurung di teks pilihan,
               mis. "Tulangan tertekuk (15%)")
     tingkat = 1-29% Rusak Ringan, 30-70% Rusak Sedang, >70% Rusak Berat
     nilai   = panjang x lebar x persen x harga per m2 menurut konstruksi
   Formulir Laporan Baru dan kalkulator di panel Edit memakai fungsi yang
   sama (rkHitungKerusakan), jadi hasilnya tidak mungkin berbeda.
   ========================================================================= */
(function () {
  "use strict";
  const HARGA_KONSTRUKSI = { "Non Permanen": 470000, "Semi Permanen": 950000, "Permanen": 2250000 };
  const KOMPONEN = [
    { kolom: "Kerusakan Pondasi", kunci: "rusakPondasi", form: "kerusakanPondasi", label: "Pondasi", bagian: "Pondasi" },
    { kolom: "Kerusakan Rangka Struktur", kunci: "rusakRangkaStruktur", form: "kerusakanRangkaStruktur", label: "Rangka struktur (kolom/balok)", bagian: "Dinding" },
    { kolom: "Kerusakan Rangka Atap", kunci: "rusakRangkaAtap", form: "kerusakanRangkaAtap", label: "Rangka atap / kuda-kuda", bagian: "Atap" },
    { kolom: "Kerusakan Penutup Atap", kunci: "rusakPenutupAtap", form: "kerusakanPenutupAtap", label: "Penutup atap / genteng", bagian: "Atap" },
    { kolom: "Kerusakan Plafon", kunci: "rusakPlafon", form: "kerusakanLangit", label: "Plafon / langit-langit", bagian: "Atap" },
    { kolom: "Kerusakan Dinding", kunci: "rusakDinding", form: "kerusakanDinding", label: "Dinding", bagian: "Dinding" },
    { kolom: "Kerusakan Lantai", kunci: "rusakLantai", form: "kerusakanLantai", label: "Lantai", bagian: "Lantai" }
  ];
  const BAGIAN_BAKU = ["Pondasi", "Dinding", "Atap", "Lantai"];

  const persenDari = function (v) { const m = String(v || "").match(/\((\d+)%\)/); return m ? parseInt(m[1], 10) : 0; };
  function hitung(o) {
    const persen = (o.komponen || []).reduce(function (s, v) { return s + persenDari(v); }, 0);
    let tingkat = "-";
    if (persen > 0) tingkat = persen <= 29 ? "Rusak Ringan" : persen <= 70 ? "Rusak Sedang" : "Rusak Berat";
    const harga = HARGA_KONSTRUKSI[o.konstruksi] || 0;
    const luas = (parseFloat(o.panjang) || 0) * (parseFloat(o.lebar) || 0);
    return { persen: persen, tingkat: tingkat, harga: harga, luas: luas, nilai: Math.round(luas * (persen / 100) * harga) };   // rupiah penuh
  }
  window.rkHitungKerusakan = hitung;

  const esc = function (v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  const rp = function (n) { try { return formatRupiah(n); } catch (e) { return "Rp " + Math.round(n || 0).toLocaleString("id-ID"); } };
  const angkaTeks = function (v) { const n = parseFloat(v); return isFinite(n) && n > 0 ? String(n) : ""; };
  const isian = function (v) { v = String(v == null ? "" : v).trim(); return v && v !== "-" ? v : ""; };

  function opsiDari(idForm, nilai, kosong) {
    const sel = document.getElementById(idForm);
    const daftar = [];
    if (sel) Array.prototype.forEach.call(sel.options, function (o) { if (o.value && daftar.indexOf(o.value) === -1) daftar.push(o.value); });
    const v = isian(nilai);
    if (v && daftar.indexOf(v) === -1) daftar.unshift(v);
    return '<option value="">' + kosong + "</option>" + daftar.map(function (x) {
      return '<option value="' + esc(x) + '"' + (x === v ? " selected" : "") + ">" + esc(x) + "</option>";
    }).join("");
  }

  function hasilHtml(h, simpan) {
    return "<div><s>Persentase</s><b>" + h.persen + "%</b></div>" +
      "<div><s>Tingkat</s><b>" + esc(h.tingkat === "-" ? "Belum ada kerusakan" : h.tingkat) + "</b></div>" +
      "<div><s>Taksiran kerusakan</s><b>" + rp(h.nilai) + "</b></div>" +
      "<em>" + (h.harga ? esc(String(Math.round(h.luas * 100) / 100).replace(".", ",")) + " m² × " + h.persen + "% × " + rp(h.harga) + "/m²" : "Pilih jenis konstruksi untuk menghitung nilai") +
      (simpan ? " · tersimpan sekarang: " + esc(simpan) : "") + "</em>";
  }

  // HTML kalkulator untuk satu laporan (hanya dipanggil untuk petugas yang login)
  window.rkKalkulatorKerusakan = function (data) {
    const adaKomponen = KOMPONEN.some(function (k) { return isian(data[k.kunci]); });
    const awal = { p: angkaTeks(data.panjang), l: angkaTeks(data.lebar), k: isian(data.konstruksi) };
    const h = hitung({ panjang: awal.p, lebar: awal.l, konstruksi: awal.k, komponen: KOMPONEN.map(function (k) { return data[k.kunci]; }) });
    const simpan = [isian(data.kerusakan), isFinite(parseFloat(data.nilaiKerusakan)) ? rp(parseFloat(data.nilaiKerusakan)) : ""].filter(Boolean).join(" · ");
    const pilihKonstruksi = (function () {
      const daftar = Object.keys(HARGA_KONSTRUKSI);
      if (awal.k && daftar.indexOf(awal.k) === -1) daftar.unshift(awal.k);
      return '<option value="">Pilih...</option>' + daftar.map(function (x) { return '<option value="' + esc(x) + '"' + (x === awal.k ? " selected" : "") + ">" + esc(x) + "</option>"; }).join("");
    })();
    return '<div class="rkd-kalk" data-bagian-lama="' + esc(data.bagianRusak || "") + '" data-ada-komponen="' + (adaKomponen ? 1 : 0) + '" data-simpan="' + esc(simpan) + '">' +
      '<div class="rkd-kalk-kep"><span class="material-symbols-outlined">calculate</span><div><b>Tingkat &amp; taksiran kerusakan</b>' +
        "<s>Tidak diketik, tetapi dihitung dari ukuran rumah, jenis konstruksi, dan kerusakan tiap komponen - rumus yang sama dengan formulir laporan.</s></div></div>" +
      (adaKomponen ? "" : '<p class="rkd-kalk-catatan">Rincian komponen laporan ini belum tercatat. Kalau ada yang diubah di sini, pilih <b>semua</b> komponen yang rusak supaya hasilnya benar.</p>') +
      '<div class="rkd-kalk-kisi">' +
        '<label><span>Panjang (m)</span><input type="number" step="0.01" min="0" inputmode="decimal" class="rkd-input" data-k="Panjang (m)" data-awal="' + esc(awal.p) + '" value="' + esc(awal.p) + '"></label>' +
        '<label><span>Lebar (m)</span><input type="number" step="0.01" min="0" inputmode="decimal" class="rkd-input" data-k="Lebar (m)" data-awal="' + esc(awal.l) + '" value="' + esc(awal.l) + '"></label>' +
        '<label class="lebar"><span>Jenis konstruksi</span><select class="rkd-input" data-k="Jenis Konstruksi" data-awal="' + esc(awal.k) + '">' + pilihKonstruksi + "</select></label>" +
        KOMPONEN.map(function (k) {
          const v = isian(data[k.kunci]);
          return '<label class="lebar"><span>' + esc(k.label) + '</span><select class="rkd-input" data-k="' + esc(k.kolom) + '" data-awal="' + esc(v) + '">' + opsiDari(k.form, v, "Tidak rusak") + "</select></label>";
        }).join("") +
      "</div>" +
      '<div class="rkd-kalk-hasil" aria-live="polite">' + hasilHtml(h, simpan) + "</div></div>";
  };

  function baca(kalk) {
    const nilai = function (k) { const el = kalk.querySelector('[data-k="' + k + '"]'); return el ? el.value : ""; };
    const komp = KOMPONEN.map(function (k) { return nilai(k.kolom); });
    return { p: nilai("Panjang (m)"), l: nilai("Lebar (m)"), k: nilai("Jenis Konstruksi"), komp: komp,
      h: hitung({ panjang: nilai("Panjang (m)"), lebar: nilai("Lebar (m)"), konstruksi: nilai("Jenis Konstruksi"), komponen: komp }) };
  }
  function berubah(kalk) {
    return Array.prototype.some.call(kalk.querySelectorAll("[data-k]"), function (el) { return el.value !== (el.dataset.awal || ""); });
  }
  function perbarui(kalk) {
    const b = baca(kalk);
    kalk.classList.toggle("berubah", berubah(kalk));
    const hasil = kalk.querySelector(".rkd-kalk-hasil");
    if (hasil) hasil.innerHTML = hasilHtml(b.h, kalk.dataset.simpan);
  }
  document.addEventListener("input", function (e) { const k = e.target.closest && e.target.closest(".rkd-kalk"); if (k) perbarui(k); });
  document.addEventListener("change", function (e) { const k = e.target.closest && e.target.closest(".rkd-kalk"); if (k) perbarui(k); });

  // Dipanggil simpanEditSemua: hanya mengirim bila ada yang diubah di kalkulator.
  window.rkBacaKalkulator = function (kalk) {
    if (!berubah(kalk)) return { berubah: false };
    const b = baca(kalk);
    const p = parseFloat(b.p), l = parseFloat(b.l);
    if (!(p > 0) || !(l > 0)) return { berubah: true, galat: "panjang dan lebar rumah harus diisi (lebih dari 0)" };
    if (!HARGA_KONSTRUKSI[b.k]) return { berubah: true, galat: "pilih jenis konstruksi untuk menghitung kerusakan" };
    if (!(b.h.persen > 0)) return { berubah: true, galat: "pilih minimal satu komponen yang rusak - tanpa itu tingkat kerusakan tidak bisa dihitung" };
    // Bagian kerusakan mengikuti komponen yang rusak; bagian "lainnya" yang diketik manual dipertahankan
    const bagian = [];
    KOMPONEN.forEach(function (k, i) { if (persenDari(b.komp[i]) > 0 && bagian.indexOf(k.bagian) === -1) bagian.push(k.bagian); });
    String(kalk.dataset.bagianLama || "").split(",").map(function (x) { return x.trim(); })
      .filter(function (x) { return x && x !== "-" && BAGIAN_BAKU.indexOf(x) === -1 && bagian.indexOf(x) === -1; })
      .forEach(function (x) { bagian.push(x); });
    const teksBagian = bagian.join(", ");
    const updates = { "Panjang (m)": p, "Lebar (m)": l, "Jenis Konstruksi": b.k, "Tingkat Kerusakan": b.h.tingkat, "Nilai Kerusakan (Rp)": b.h.nilai, "Bagian Kerusakan": teksBagian };
    const lokal = { panjang: p, lebar: l, konstruksi: b.k, kerusakan: b.h.tingkat, nilaiKerusakan: b.h.nilai, bagianRusak: teksBagian };
    KOMPONEN.forEach(function (k, i) { updates[k.kolom] = b.komp[i] || "-"; lokal[k.kunci] = b.komp[i] || "-"; });
    return { berubah: true, updates: updates, lokal: lokal, hasil: b.h };
  };

  // Buka/batal Edit: kalkulator selalu mulai dari nilai tersimpan
  ["bukaEditSemua", "batalEditSemua"].forEach(function (nama) {
    const asli = window[nama];
    if (typeof asli !== "function") return;
    window[nama] = function () {
      const r = asli.apply(this, arguments);
      document.querySelectorAll("#sidebar .rkd-kalk").forEach(function (kalk) {
        kalk.querySelectorAll("[data-k]").forEach(function (el) { el.value = el.dataset.awal || ""; });
        perbarui(kalk);
      });
      return r;
    };
  });

  /* ── tunggakan: lama menunggu yang benar + tanggal yang belum diisi ──
     salur   : sejak asesmen
     monitor : sejak serah terima (bila tanggalnya tercatat), selain itu sejak asesmen
     telat   : menunggu lebih dari BATAS hari
     tglKosong: berkas serah terima/monitoring ada, tanggalnya belum diisi */
  const BATAS = 30;
  const tglDari = function (v) {
    if (!v || v === "-") return null;
    if (v instanceof Date) return isNaN(v) ? null : v;
    const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    const d = new Date(v); return isNaN(d) ? null : d;
  };
  window.rkTunggakan = function (it) {
    if (!it) return null;
    let dibantu = false, terpal = false;
    try { dibantu = checkIsDibantu(it); terpal = checkIsOnlyTerpal(it); } catch (e) {}
    if (!dibantu) return null;
    const kini = new Date();
    const kaji = it.dateObj && !isNaN(it.dateObj) ? it.dateObj : null;
    const hariDari = function (d) { return d ? Math.max(0, Math.floor((kini - d) / 864e5)) : 0; };
    const serah = tglDari(it.tglSerahTerima), mon = tglDari(it.tglMonitoring);
    const awalKaji = kaji ? new Date(kaji.getFullYear(), kaji.getMonth(), kaji.getDate()) : null;
    const serahSah = serah && serah <= kini && (!awalKaji || serah >= awalKaji) ? serah : null;
    let st = null;
    if (!terpal && !it.linkSerahTerima && !it.linkMonitoring) st = "salur";
    else if (!terpal && it.linkSerahTerima && !it.linkMonitoring) st = "monitor";
    const dariSerah = st === "monitor" && !!serahSah;
    const hari = dariSerah ? hariDari(serahSah) : hariDari(kaji);
    const tglKosong = [];
    if (!terpal) {
      if (it.linkSerahTerima && !serah) tglKosong.push("serah terima");
      if (it.linkMonitoring && !mon) tglKosong.push("monitoring");
    }
    return { st: st, hari: hari, sejak: dariSerah ? "serah terima" : "asesmen", telat: !!st && hari > BATAS, tglKosong: tglKosong };
  };
  window.rkTunggakan.BATAS = BATAS;

  // Bingkai panel detail (#sidebar) tidak pernah boleh ikut tergulir - yang
  // bergulir hanya isinya (#sidebar-content). scrollIntoView/focus pada elemen
  // di dalamnya bisa menggeser bingkai ini sehingga kepala panel hilang.
  const bingkai = document.getElementById("sidebar");
  if (bingkai) bingkai.addEventListener("scroll", function () { if (bingkai.scrollTop || bingkai.scrollLeft) { bingkai.scrollTop = 0; bingkai.scrollLeft = 0; } });
})();
