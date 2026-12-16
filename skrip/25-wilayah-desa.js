
(function () {
  "use strict";
  const $ = function (id) { return document.getElementById(id); };
  const esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  const ikon = function (n, kelas) { return '<span class="material-symbols-outlined' + (kelas ? " " + kelas : "") + '" aria-hidden="true">' + n + "</span>"; };

  /* ── kecamatan: titik di dalam poligon ── */
  function diCincin(x, y, cincin) {
    let dalam = false;
    for (let i = 0, j = cincin.length - 1; i < cincin.length; j = i++) {
      const xi = cincin[i][0], yi = cincin[i][1], xj = cincin[j][0], yj = cincin[j][1];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) dalam = !dalam;
    }
    return dalam;
  }
  function diPoligon(x, y, poligon) {
    if (!diCincin(x, y, poligon[0])) return false;
    for (let h = 1; h < poligon.length; h++) if (diCincin(x, y, poligon[h])) return false;   // lubang
    return true;
  }
  function jarakM(lat1, lng1, lat2, lng2) {
    const R = 6371000, r = Math.PI / 180;
    const a = Math.sin((lat2 - lat1) * r / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin((lng2 - lng1) * r / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }
  function cariKecamatan(lat, lng) {
    let batas = null;
    try { batas = BATAS_KECAMATAN; } catch (e) { return null; }
    let terdekat = null, jarakMin = Infinity;
    for (const f of batas.features) {
      const g = f.geometry, daftar = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
      for (const poli of daftar) {
        if (diPoligon(lng, lat, poli)) return { nama: f.properties.kecamatan, pasti: true };
        // cadangan: titik tepat di garis batas / di tepi hasil penyederhanaan
        for (const t of poli[0]) {
          const d = jarakM(lat, lng, t[1], t[0]);
          if (d < jarakMin) { jarakMin = d; terdekat = f.properties.kecamatan; }
        }
      }
    }
    return jarakMin <= 700 ? { nama: terdekat, pasti: false, jarak: Math.round(jarakMin) } : null;
  }

  /* ── desa / kelurahan ── */
  // Tiga kecamatan kota berbentuk kelurahan; sama dengan aturan cetak PDF.
  const KEC_KOTA = ["kaliwates", "patrang", "sumbersari"];
  const jenisWilayah = function (kec) { return KEC_KOTA.indexOf(String(kec || "").toLowerCase().trim()) >= 0 ? "Kelurahan" : "Desa"; };
  const normal = function (t) {
    return String(t || "").toLowerCase().replace(/\b(desa|kelurahan|kel|ds|dusun|kec|kecamatan)\b\.?/g, "").replace(/[^a-z]/g, "");
  };
  function levenshtein(a, b) {
    const m = a.length, n = b.length, d = [];
    for (let i = 0; i <= m; i++) { d[i] = [i]; }
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  }
  function cocokkanDesa(kec, kandidat) {
    const daftar = (window.dataJember && window.dataJember[kec]) || [];
    for (const calon of kandidat) {
      const c = normal(calon);
      if (!c) continue;
      const tepat = daftar.find(function (d) { return normal(d) === c; });
      if (tepat) return tepat;
      const mirip = daftar.map(function (d) { return { d: d, s: levenshtein(normal(d), c) }; })
        .filter(function (x) { return x.s <= Math.max(1, Math.floor(c.length / 6)); })
        .sort(function (a, b) { return a.s - b.s; })[0];
      if (mirip) return mirip.d;
    }
    return null;
  }
  async function desaOSM(lat, lng) {
    if (!navigator.onLine) return null;
    const henti = new AbortController();
    const jam = setTimeout(function () { henti.abort(); }, 7000);
    try {
      const res = await fetch("https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&addressdetails=1&accept-language=id&lat=" +
        encodeURIComponent(lat) + "&lon=" + encodeURIComponent(lng), { signal: henti.signal, headers: { "Accept": "application/json" } });
      if (!res.ok) return null;
      const j = await res.json();
      const a = j.address || {};
      return [a.village, a.suburb, a.hamlet, a.neighbourhood, a.quarter, a.town, a.city_district, a.municipality].filter(Boolean);
    } catch (e) { return null; }
    finally { clearTimeout(jam); }
  }
  /* Desa dari laporan-laporan terdekat di kecamatan yang sama (suara berbobot
     jarak). Diuji pada 218 laporan: 3 laporan terdekat ≤800 m benar 90%,
     lebih tepat dari OpenStreetMap (±67%) - tapi hanya ada di wilayah yang
     sudah pernah dilaporkan. */
  function desaSekitar(kec, lat, lng, k, batas) {
    const sumber = Array.isArray(window.rkDataAsli) ? window.rkDataAsli : (typeof allData !== "undefined" ? allData : []);
    const tetangga = [];
    sumber.forEach(function (it) {
      if (it.kec !== kec || !it.desakelurahan) return;
      const la = parseFloat(it.lat), ln = parseFloat(it.lng);
      if (!isFinite(la) || !isFinite(ln)) return;
      const d = jarakM(lat, lng, la, ln);
      if (d > batas) return;
      const desa = cocokkanDesa(kec, [it.desakelurahan]);
      if (desa) tetangga.push({ desa: desa, jarak: d });
    });
    if (!tetangga.length) return null;
    tetangga.sort(function (a, b) { return a.jarak - b.jarak; });
    const suara = {};
    tetangga.slice(0, k).forEach(function (t, i) { suara[t.desa] = (suara[t.desa] || 0) + 1 / (1 + i * 0.3); });
    const pilih = Object.keys(suara).sort(function (a, b) { return suara[b] - suara[a]; })[0];
    return { desa: pilih, jarak: Math.round(tetangga[0].jarak), jumlah: Math.min(k, tetangga.length) };
  }

  /* ── mengisi formulir ── */
  function setSelect(el, nilai) {
    if (!el) return;
    el.value = nilai;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function isiWilayah(kec, desa) {
    const sk = $("alamatKecamatan"), sd = $("alamatDesa");
    if (!sk || !sd) return;
    if (sk.value !== kec) setSelect(sk, kec);            // 'change' mengisi ulang daftar desa
    if (desa && Array.prototype.some.call(sd.options, function (o) { return o.value === desa; })) setSelect(sd, desa);
  }

  function wadahStatus() {
    let el = $("rkw2");
    if (el) return el;
    const tombol = $("getLocationBtn");
    if (!tombol) return null;
    el = document.createElement("div");
    el.id = "rkw2";
    el.className = "rkw2";
    el.hidden = true;
    el.setAttribute("aria-live", "polite");
    const induk = tombol.closest(".rkf-medan") || tombol.parentElement;
    induk.parentNode.insertBefore(el, induk.nextSibling);
    if (induk.parentNode.classList && induk.parentNode.classList.contains("rkf-kisi")) el.classList.add("s6");
    return el;
  }
  function status(kelas, html, aksi) {
    const el = wadahStatus(); if (!el) return;
    el.className = "rkw2 " + (kelas || "") + (el.parentNode && el.parentNode.classList && el.parentNode.classList.contains("rkf-kisi") ? " s6" : "");
    el.innerHTML = html;
    el.hidden = false;
    if (aksi) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = aksi.teks;
      b.addEventListener("click", function () { aksi.fn(); });
      el.appendChild(b);
    }
  }

  let urutan = 0, terakhir = "";
  async function tentukan(lat, lng) {
    if (!isFinite(lat) || !isFinite(lng)) return;
    const kunci = lat.toFixed(6) + "," + lng.toFixed(6);
    if (kunci === terakhir) return;
    terakhir = kunci;
    const nomor = ++urutan;

    const kec = cariKecamatan(lat, lng);
    if (!kec) { status("gagal", ikon("wrong_location") + "<span>Titik berada di luar Kabupaten Jember. Pilih kecamatan & desa/kelurahan secara manual.</span>"); return; }

    const sk = $("alamatKecamatan"), sd = $("alamatDesa");
    const kecLama = sk ? sk.value : "", desaLama = sd ? sd.value : "";
    status("", ikon("progress_activity", "rka-putar") + "<span>Kec. <b>" + esc(kec.nama) + "</b> · mencari " + jenisWilayah(kec.nama).toLowerCase() + "…</span>");

    const sekitar = desaSekitar(kec.nama, lat, lng, 3, 800) || desaSekitar(kec.nama, lat, lng, 1, 1200);
    const osm = await desaOSM(lat, lng);
    if (nomor !== urutan) return;
    const desaOsm = osm && osm.length ? cocokkanDesa(kec.nama, osm) : null;

    let desa = null, sumber = "", alternatif = null;
    if (sekitar && desaOsm && sekitar.desa === desaOsm) { desa = desaOsm; sumber = "sepakat"; }
    else if (sekitar) { desa = sekitar.desa; sumber = "laporan"; alternatif = desaOsm; }
    else if (desaOsm) { desa = desaOsm; sumber = "osm"; }

    const yakin = kec.pasti && sumber === "sepakat";
    const J = jenisWilayah(kec.nama), j = J.toLowerCase();
    const judul = function (d) { return "<span>Kec. <b>" + esc(kec.nama) + "</b>" + (d ? " · " + J + " <b>" + esc(d) + "</b>" : "") + "</span>"; };
    const catatan = function () {
      let t = "";
      if (!kec.pasti) t += "<s>titik di dekat garis batas kecamatan (" + kec.jarak + " m) - periksa kembali</s>";
      if (sumber === "sepakat") t += "<s>" + j + " sesuai OpenStreetMap & laporan di sekitarnya</s>";
      else if (sumber === "laporan") t += "<s>" + j + " diperkirakan dari " + (sekitar.jumlah > 1 ? sekitar.jumlah + " laporan" : "laporan") + " terdekat (" + sekitar.jarak + " m) - periksa kembali</s>";
      else if (sumber === "osm") t += "<s>" + j + " dari OpenStreetMap - periksa kembali</s>";
      else t += "<s>" + (navigator.onLine ? j + " tidak bisa ditentukan otomatis" : "offline - " + j + " belum bisa ditentukan") + ", pilih manual</s>";
      return t;
    };
    const tampilkanHasil = function (d) {
      const aksi = (alternatif && alternatif !== d)
        ? { teks: "Pakai " + J + " " + alternatif + " (OpenStreetMap)", fn: function () { isiWilayah(kec.nama, alternatif); sumber = "osm"; alternatif = null; tampilkanHasil(alternatif || $("alamatDesa").value); } }
        : null;
      status(yakin ? "" : "perkiraan", ikon(yakin ? "check_circle" : "help") + judul(d) + catatan(), aksi);
    };

    // isian sudah dipilih petugas & berbeda -> tawarkan, jangan timpa
    const bedaKec = kecLama && kecLama !== kec.nama;
    const bedaDesa = !bedaKec && desaLama && desa && desaLama !== desa;
    if (bedaKec || bedaDesa) {
      status("beda", ikon("swap_horiz") + "<span>Koordinat menunjuk Kec. <b>" + esc(kec.nama) + "</b>" + (desa ? " · " + J + " <b>" + esc(desa) + "</b>" : "") + "</span>" +
        "<s>isian sekarang: Kec. " + esc(kecLama) + (desaLama ? " · " + jenisWilayah(kecLama) + " " + esc(desaLama) : "") + "</s>",
        { teks: "Ganti ke " + (bedaKec ? "Kec. " + kec.nama : J + " " + desa), fn: function () { isiWilayah(kec.nama, desa); tampilkanHasil(desa); } });
      return;
    }
    isiWilayah(kec.nama, desa || (kecLama === kec.nama ? desaLama : ""));
    tampilkanHasil(desa);
  }

  function bacaKoordinat() {
    const la = parseFloat(($("latitude") || {}).value), ln = parseFloat(($("longitude") || {}).value);
    return (isFinite(la) && isFinite(ln)) ? [la, ln] : null;
  }

  function pasang() {
    const tombol = $("getLocationBtn"), la = $("latitude"), ln = $("longitude");
    if (!tombol || !la || !ln || !window.dataJember) return false;
    if (tombol.__wilayah) return true;
    tombol.__wilayah = true;

    // Pesan bawaan (#locationStatus) disembunyikan; isinya dibaca dan ditampilkan ulang bergaya tema
    const pesanLama = $("locationStatus");
    if (pesanLama) new MutationObserver(function () {
      const t = (pesanLama.textContent || "").trim();
      if (!t) return;
      if (/mencari/i.test(t)) status("", ikon("progress_activity", "rka-putar") + "<span>Mencari lokasi GPS…</span><s>pastikan GPS perangkat menyala</s>");
      else if (/berhasil/i.test(t)) { /* hasilnya ditulis tentukan() */ }
      else status("gagal", ikon("location_off") + "<span>" + esc(t.replace(/^[^A-Za-z]+/, "")) + "</span>");
    }).observe(pesanLama, { childList: true, subtree: true, characterData: true });

    // deteksi GPS mengisi latitude/longitude tanpa memicu event - diamati sesudah tombol ditekan
    tombol.addEventListener("click", function () {
      const awal = (la.value || "") + "|" + (ln.value || "");
      const mulai = Date.now();
      const jam = setInterval(function () {
        const kini = (la.value || "") + "|" + (ln.value || "");
        if (kini !== awal) { clearInterval(jam); const k = bacaKoordinat(); if (k) { terakhir = ""; tentukan(k[0], k[1]); } }
        else if (Date.now() - mulai > 30000 || !tombol.disabled && Date.now() - mulai > 1500 && /gagal|tolak|tidak/i.test((($("locationStatus") || {}).textContent) || "")) clearInterval(jam);
      }, 300);
    });
    // koordinat diketik / ditempel manual
    [la, ln].forEach(function (el) {
      el.addEventListener("change", function () { const k = bacaKoordinat(); if (k) tentukan(k[0], k[1]); });
    });
    const form = $("assessmentForm");
    if (form) form.addEventListener("reset", function () { terakhir = ""; urutan++; const el = $("rkw2"); if (el) el.hidden = true; });
    /* jenis & jenisPendek diekspor supaya modul lain tidak perlu menyalin
       KEC_KOTA lagi - daftar kecamatan kota sudah terlalu sering ditulis
       ulang di berkas ini, dan tiap salinan adalah satu tempat baru yang
       bisa ketinggalan. */
    window.rkWilayah = { tentukan: function (a, b) { terakhir = ""; return tentukan(a, b); },
      cariKecamatan: cariKecamatan, cocokkanDesa: cocokkanDesa,
      jenis: jenisWilayah,
      jenisPendek: function (kec) { return jenisWilayah(kec) === "Kelurahan" ? "Kel." : "Ds."; } };
    return true;
  }
  if (!pasang()) {
    let sisa = 60;
    const jam = setInterval(function () { if (pasang() || --sisa <= 0) clearInterval(jam); }, 300);
  }
})();
