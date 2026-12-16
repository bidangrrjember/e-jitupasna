
(function () {
  "use strict";
  const $ = function (id) { return document.getElementById(id); };
  const esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  const ikon = function (n, kelas) { return '<span class="material-symbols-outlined' + (kelas ? " " + kelas : "") + '" aria-hidden="true">' + n + "</span>"; };
  const FOTO_MAKS = 4, SISI_MAKS = 1024, MUTU = 0.78;

  let sibuk = false, menerapkan = false, tungguPilihFoto = false, hasilTerakhir = null, pratinjau = [];

  /* ═══ daftar komponen langsung dari formulir (satu sumber kebenaran) ═══ */
  function bacaKomponen() {
    return Array.prototype.map.call(document.querySelectorAll("#rkf-kerusakan .kerusakan-fisik-group select"), function (sel) {
      const grup = sel.closest(".kerusakan-fisik-group");
      const label = grup && grup.querySelector("label");
      return {
        kunci: sel.id,
        label: label ? label.textContent.trim() : sel.id,
        kategori: grup ? grup.dataset.category : "",
        pilihan: Array.prototype.filter.call(sel.options, function (o) { return o.value; }).map(function (o) { return o.value; })
      };
    }).filter(function (k) { return k.kunci && k.pilihan.length; });
  }
  function persen(teks) { const m = String(teks || "").match(/\((\d+(?:[.,]\d+)?)%\)/); return m ? parseFloat(m[1].replace(",", ".")) : 0; }
  function kategori(total) { return total <= 0 ? "-" : (total <= 29 ? "Rusak Ringan" : (total <= 70 ? "Rusak Sedang" : "Rusak Berat")); }

  /* ═══ foto: kecilkan di perangkat ═══ */
  function muatGambar(file) {
    return new Promise(function (ok, gagal) {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = function () { ok({ img: img, url: url }); };
      img.onerror = function () { URL.revokeObjectURL(url); gagal(new Error("Foto " + file.name + " tidak bisa dibaca (format HEIC belum didukung browser).")); };
      img.src = url;
    });
  }
  async function kecilkan(file) {
    const m = await muatGambar(file);
    const w = m.img.naturalWidth, h = m.img.naturalHeight;
    const skala = Math.min(1, SISI_MAKS / Math.max(w, h));
    const kanvas = document.createElement("canvas");
    kanvas.width = Math.round(w * skala); kanvas.height = Math.round(h * skala);
    kanvas.getContext("2d").drawImage(m.img, 0, 0, kanvas.width, kanvas.height);
    URL.revokeObjectURL(m.url);
    const dataUrl = kanvas.toDataURL("image/jpeg", MUTU);
    return { mime: "image/jpeg", data: dataUrl.split(",")[1], pratinjau: dataUrl };
  }
  function fotoTerpilih() {
    const input = $("filesDokumentasi");
    return input ? Array.prototype.filter.call(input.files || [], function (f) { return /^image\//.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name); }) : [];
  }

  /* ═══ kartu di langkah Kerusakan ═══ */
  function pasangKartu() {
    const bagian = $("rkf-kerusakan");
    const kisi = bagian && bagian.querySelector(".rkf-kisi");
    if (!kisi || $("rka-kartu")) return !!kisi;
    const kartu = document.createElement("div");
    kartu.className = "rka-kartu rkf-medan s6";
    kartu.id = "rka-kartu";
    kartu.innerHTML =
      '<div class="rka-ikon">' + ikon("photo_camera") + "</div>" +
      '<div class="rka-teks"><b>Asisten foto kerusakan</b><s id="rka-status"></s></div>' +
      '<button type="button" class="rka-tombol" id="rka-tombol">' + ikon("auto_awesome") + "<span>Analisis dari foto</span></button>";
    kisi.insertBefore(kartu, kisi.firstChild);
    $("rka-tombol").addEventListener("click", mulai);
    const input = $("filesDokumentasi");
    if (input) input.addEventListener("change", function () {
      segarkanStatus();
      if (tungguPilihFoto) { tungguPilihFoto = false; if (fotoTerpilih().length) mulai(); }
    });
    segarkanStatus();
    return true;
  }
  function segarkanStatus() {
    const st = $("rka-status"); if (!st) return;
    const n = fotoTerpilih().length;
    st.textContent = n
      ? n + " foto dokumentasi terpilih" + (n > FOTO_MAKS ? " · " + FOTO_MAKS + " foto pertama yang dianalisis" : "") + ". Hasilnya berupa usulan - Anda yang memutuskan."
      : "Pilih foto kerusakan, AI mengusulkan isian rincian kerusakan. Anda yang memutuskan.";
  }
  function aturTombol(teks, putar) {
    const b = $("rka-tombol"); if (!b) return;
    b.disabled = !!putar;
    b.innerHTML = ikon(putar ? "progress_activity" : "auto_awesome", putar ? "rka-putar" : "") + "<span>" + esc(teks) + "</span>";
  }

  /* ═══ alur analisis ═══ */
  async function mulai() {
    if (sibuk) return;
    if (!navigator.onLine) { customAlert("Asisten foto butuh koneksi internet. Isi rincian kerusakan secara manual dulu, atau coba lagi saat ada sinyal.", "warning", "Sedang offline"); return; }
    if (location.protocol === "file:") { customAlert("Asisten foto tidak bisa dipakai saat halaman dibuka langsung dari berkas. Buka lewat alamat web (http/https).", "warning"); return; }
    const berkas = fotoTerpilih();
    if (!berkas.length) {
      const input = $("filesDokumentasi");
      if (!input) return;
      tungguPilihFoto = true;
      input.click();
      return;
    }
    const komponen = bacaKomponen();
    if (!komponen.length) { customAlert("Rincian kerusakan di formulir tidak ditemukan.", "error"); return; }

    sibuk = true;
    try {
      aturTombol("Mengecilkan foto…", true);
      const foto = [];
      for (const f of berkas.slice(0, FOTO_MAKS)) foto.push(await kecilkan(f));
      pratinjau = foto.map(function (f) { return f.pratinjau; });

      aturTombol("AI sedang menilai…", true);
      const henti = new AbortController();
      const jam = setTimeout(function () { henti.abort(); }, 90000);
      let jawab;
      try {
        const res = await fetch(DATA_URL, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({
            action: "analisisFoto",
            bencana: ($("jenisBencana") || {}).value || "",
            konstruksi: ($("jenisKonstruksi") || {}).value || "",
            komponen: komponen,
            foto: foto.map(function (f) { return { mime: f.mime, data: f.data }; })
          }),
          signal: henti.signal
        });
        jawab = await res.json();
      } finally { clearTimeout(jam); }

      if (!jawab || jawab.status !== "success" || !jawab.data) {
        const pesan = (jawab && jawab.message) || "Tidak ada jawaban dari server.";
        const belumDeploy = /tidak dikenal|unknown|invalid action|action/i.test(pesan) && !/AI/.test(pesan);
        throw new Error(belumDeploy ? "Server belum mendukung asisten foto. Deploy ulang GAS GABUNGAN versi terbaru." : pesan);
      }
      hasilTerakhir = jawab.data;
      tampilkan(jawab.data, komponen);
    } catch (e) {
      const pesan = e.name === "AbortError" ? "AI terlalu lama menjawab. Coba lagi, atau kurangi jumlah foto." : (e.message || "Analisis gagal.");
      customAlert(pesan, "error", "Asisten foto");
    } finally {
      sibuk = false;
      aturTombol("Analisis dari foto", false);
    }
  }

  /* ═══ lembar usulan ═══ */
  function pastikanLembar() {
    let l = $("rka-lembar");
    if (l) return l;
    l = document.createElement("div");
    l.id = "rka-lembar";
    l.hidden = true;
    l.setAttribute("role", "dialog");
    l.setAttribute("aria-modal", "true");
    l.setAttribute("aria-labelledby", "rka-judul");
    l.innerHTML = '<div class="rka-kotak"></div>';
    l.addEventListener("click", function (e) { if (e.target === l) tutup(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !l.hidden) tutup(); });
    document.body.appendChild(l);
    return l;
  }
  function buka() {
    const l = pastikanLembar();
    l.hidden = false;
    requestAnimationFrame(function () { requestAnimationFrame(function () { l.classList.add("buka"); }); });
  }
  function tutup() {
    const l = $("rka-lembar"); if (!l || l.hidden) return;
    l.classList.remove("buka");
    setTimeout(function () { l.hidden = true; }, 260);
  }

  /* opsi (dipakai untuk laporan yang sudah masuk; tanpa opsi = formulir Laporan Baru):
       pratinjau  [src]            gambar kecil foto yang dinilai
       nomorFoto  [n]              nomor foto di laporan untuk tiap gambar (mulai 1)
       sumber     fn(kunci)        nilai yang berlaku sekarang (bawaan: isian formulir)
       konstruksi string           jenis konstruksi yang berlaku sekarang
       terapkan   fn(dicentang)    penyimpan; bawaan mengisi formulir */
  function tampilkan(d, komponen, opsi) {
    opsi = opsi || {};
    const modeLaporan = typeof opsi.terapkan === "function";
    const sumber = opsi.sumber || function (k) { const el = $(k); return el ? el.value : ""; };
    const gambarKecil = opsi.pratinjau || pratinjau;
    const nomor = opsi.nomorFoto || gambarKecil.map(function (_, i) { return i + 1; });
    const keNomor = function (arr) { return (arr || []).map(function (n) { return nomor[n - 1] || n; }); };

    const l = pastikanLembar();
    const kotak = l.querySelector(".rka-kotak");
    const peta = {}; komponen.forEach(function (k) { peta[k.kunci] = k; });
    const usulanSemua = d.komponen.filter(function (h) { return h.terlihat && h.pilihan && peta[h.kunci]; });
    const usulan = usulanSemua.filter(function (h) { return !modeLaporan || sumber(h.kunci) !== h.pilihan; });
    const sesuai = usulanSemua.filter(function (h) { return modeLaporan && sumber(h.kunci) === h.pilihan; });
    const tanpaRusak = d.komponen.filter(function (h) { return h.terlihat && !h.pilihan && peta[h.kunci]; });
    const takTerlihat = d.komponen.filter(function (h) { return !h.terlihat && peta[h.kunci]; });
    const konsSekarang = modeLaporan ? (opsi.konstruksi || "") : (($("jenisKonstruksi") || {}).value || "");
    const usulKons = d.konstruksi && d.konstruksi !== konsSekarang ? d.konstruksi : null;
    const catatanTercatat = function (h) {
      const v = sumber(h.kunci);
      return modeLaporan && v ? ' <span style="opacity:.8">(tercatat: ' + esc(v) + ")</span>" : "";
    };

    const fotoHtml = '<div class="rka-foto">' + gambarKecil.map(function (src, i) {
      return '<figure><img src="' + esc(src) + '" alt="Foto ' + nomor[i] + '" referrerpolicy="no-referrer"><figcaption>' + nomor[i] + "</figcaption></figure>";
    }).join("") + "</div>";

    let isi = fotoHtml;
    if (!d.fotoLayak) {
      isi += '<div class="rka-catatan rka-galat">' + ikon("image_not_supported") + "<div><b>Foto belum bisa dinilai.</b> " + esc(d.catatanFoto || d.ringkasan || "Pastikan foto memperlihatkan bangunan dan tidak buram.") + "</div></div>";
    } else {
      if (modeLaporan && d.fotoTotal > gambarKecil.length) {
        isi += '<div class="rka-catatan">' + ikon("photo_library") + "<div>Dinilai dari " + gambarKecil.length + " dari " + d.fotoTotal + " foto dokumentasi (foto " + nomor.join(", ") + ").</div></div>";
      }
      if (d.ringkasan) isi += '<p class="rka-ringkas">' + esc(d.ringkasan) + "</p>";
      if (d.catatanFoto) isi += '<div class="rka-catatan">' + ikon("tips_and_updates") + "<div>" + esc(d.catatanFoto) + "</div></div>";
      if (usulan.length || usulKons) {
        isi += '<div class="rka-judul">' + (modeLaporan ? "Berbeda dari catatan" : "Usulan isian") + "</div>";
        if (usulKons) {
          isi += barisHtml("konstruksi", "Jenis Konstruksi", usulKons, "", konsSekarang ? "sedang" : "tinggi", [], !konsSekarang,
            konsSekarang ? (modeLaporan ? "Tercatat " : "Petugas memilih ") + konsSekarang + "; dari foto terlihat " + usulKons + "." : "Perkiraan dari bahan dinding dan rangka yang terlihat.",
            modeLaporan ? konsSekarang : null);
        }
        usulan.forEach(function (h) {
          const k = peta[h.kunci];
          isi += barisHtml(h.kunci, k.label, h.pilihan, k.kategori, h.yakin, keNomor(h.foto), h.yakin !== "rendah", h.alasan,
            modeLaporan ? (sumber(h.kunci) || "kosong") : null);
        });
      } else {
        isi += '<div class="rka-catatan">' + ikon("check_circle") + "<div>" +
          (modeLaporan ? "Penilaian dari foto tidak berbeda dari yang tercatat." : "Tidak ada kerusakan yang cocok dengan pilihan resmi terlihat di foto.") + "</div></div>";
      }
      if (sesuai.length) {
        isi += '<div class="rka-judul">Sama dengan catatan</div><ul class="rka-kecil">' +
          sesuai.map(function (h) { return "<li>" + esc(peta[h.kunci].label) + " · " + esc(h.pilihan) + "</li>"; }).join("") + "</ul>";
      }
      if (tanpaRusak.length) {
        isi += '<div class="rka-judul">Terlihat, tanpa kerusakan yang cocok</div><ul class="rka-kecil">' +
          tanpaRusak.map(function (h) { return "<li>" + esc(peta[h.kunci].label) + catatanTercatat(h) + "</li>"; }).join("") + "</ul>";
      }
      if (takTerlihat.length) {
        isi += '<div class="rka-judul">Tidak terlihat di foto · ' + (modeLaporan ? "tidak diubah" : "isi manual") + '</div><ul class="rka-kecil">' +
          takTerlihat.map(function (h) { return "<li>" + esc(peta[h.kunci].label) + catatanTercatat(h) + "</li>"; }).join("") + "</ul>";
      }
    }

    const judul = !d.fotoLayak ? "Foto perlu diganti." :
      (modeLaporan ? "Penilaian ulang dari " + d.jumlahFoto + " foto." : "Usulan dari " + d.jumlahFoto + " foto.");
    kotak.innerHTML =
      '<div class="rka-kep"><div><span class="rka-mata">Asisten foto · ' + (modeLaporan ? "laporan tercatat" : "usulan") + '</span><h3 id="rka-judul">' + judul + "</h3></div>" +
        '<button type="button" class="rka-tutup" aria-label="Tutup">' + ikon("close") + "</button></div>" +
      '<div class="rka-isi">' + isi + "</div>" +
      '<div class="rka-kaki">' +
        '<div class="rka-perkiraan"' + (d.fotoLayak ? ' id="rka-perkiraan"' : "") + "></div>" +
        '<button type="button" class="rka-hantu" data-rka="tutup">' + (d.fotoLayak ? "Batal" : "Tutup") + "</button>" +
        (d.fotoLayak ? '<button type="button" class="rka-utama" data-rka="terapkan">Terapkan</button>'
                     : (modeLaporan ? "" : '<button type="button" class="rka-utama" data-rka="ganti">Pilih foto lain</button>')) +
      "</div>";

    kotak.querySelector(".rka-tutup").addEventListener("click", tutup);
    kotak.querySelector('[data-rka="tutup"]').addEventListener("click", tutup);
    const ganti = kotak.querySelector('[data-rka="ganti"]');
    if (ganti) ganti.addEventListener("click", function () { tutup(); const input = $("filesDokumentasi"); if (input) { tungguPilihFoto = true; input.click(); } });
    const terapkan = kotak.querySelector('[data-rka="terapkan"]');
    if (terapkan) {
      terapkan.addEventListener("click", function () {
        if (!modeLaporan) { terapkanUsulan(kotak, peta); return; }
        const dicentang = Array.prototype.filter.call(kotak.querySelectorAll('input[type="checkbox"]'), function (c) { return c.checked; })
          .map(function (c) { return { kunci: c.dataset.kunci, nilai: c.dataset.nilai, kategori: c.dataset.kategori }; });
        opsi.terapkan(dicentang, terapkan);
      });
      kotak.addEventListener("change", function () { hitungPerkiraan(kotak, peta, sumber, modeLaporan); });
      hitungPerkiraan(kotak, peta, sumber, modeLaporan);
    }
    buka();
    setTimeout(function () { const b = kotak.querySelector(".rka-utama"); if (b) b.focus({ preventScroll: true }); }, 280);
  }

  function barisHtml(kunci, label, pilihan, kategoriBagian, yakin, foto, centang, alasan, tercatat) {
    const namaYakin = { tinggi: "Yakin", sedang: "Cukup yakin", rendah: "Kurang yakin" }[yakin] || yakin;
    return '<label class="rka-baris">' +
      '<span class="rka-cek"><input type="checkbox" data-kunci="' + esc(kunci) + '" data-nilai="' + esc(pilihan) + '" data-kategori="' + esc(kategoriBagian) + '"' + (centang ? " checked" : "") + "><i></i></span>" +
      '<span class="rka-rinci"><b>' + esc(label) + "</b>" +
        (tercatat != null ? '<span class="rka-alasan" style="margin-top:2px">Tercatat: ' + esc(tercatat) + "</span>" : "") +
        '<span class="rka-pilihan">' + (tercatat != null ? "Usulan: " : "") + esc(pilihan) + "</span>" +
        (alasan ? '<span class="rka-alasan">' + esc(alasan) + "</span>" : "") +
        '<span class="rka-lencana"><span class="rka-cip ' + esc(yakin) + '">' + esc(namaYakin) + "</span>" +
          (foto && foto.length ? '<span class="rka-cip foto">Foto ' + foto.join(", ") + "</span>" : "") + "</span>" +
      "</span></label>";
  }

  function hitungPerkiraan(kotak, peta, sumber, modeLaporan) {
    sumber = sumber || function (k) { const el = $(k); return el ? el.value : ""; };
    const nilai = {};
    Object.keys(peta).forEach(function (k) { nilai[k] = sumber(k) || ""; });
    const totalAwal = Object.keys(nilai).reduce(function (s, k) { return s + persen(nilai[k]); }, 0);
    let jumlah = 0;
    kotak.querySelectorAll('input[type="checkbox"]').forEach(function (c) {
      if (!c.checked) return;
      jumlah++;
      if (c.dataset.kunci !== "konstruksi") nilai[c.dataset.kunci] = c.dataset.nilai;
    });
    const total = Object.keys(nilai).reduce(function (s, k) { return s + persen(nilai[k]); }, 0);
    const el = $("rka-perkiraan");
    if (el) el.innerHTML = modeLaporan
      ? "Tercatat " + Math.round(totalAwal) + "% · " + esc(kategori(totalAwal)) + "<b>Menjadi " + Math.round(total) + "% · " + esc(kategori(total)) + "</b>"
      : "Perkiraan setelah diterapkan<b>" + Math.round(total) + "% · " + esc(kategori(total)) + "</b>";
    const b = kotak.querySelector('[data-rka="terapkan"]');
    if (b && !b.dataset.sibuk) { b.disabled = jumlah === 0; b.textContent = jumlah ? (modeLaporan ? "Simpan " + jumlah + " perubahan" : "Terapkan " + jumlah + " usulan") : "Pilih usulan"; }
  }

  function setNilai(el, nilai) {
    if (!el) return;
    el.value = nilai;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function pastikanBagian(nama) {
    const wadah = $("bagianKerusakanListContainer");
    if (!wadah || !nama) return;
    const ada = Array.prototype.some.call(wadah.querySelectorAll("li"), function (li) { return li.dataset.value === nama; });
    if (ada) return;
    const li = document.createElement("li");
    li.dataset.value = nama;
    li.innerHTML = '<span class="truncate">' + esc(nama) + '</span> <span class="remove-item material-symbols-outlined" onclick="this.parentElement.remove(); updateHiddenInputs(\'bagianKerusakan\')">close</span>';
    wadah.appendChild(li);
  }

  function terapkanUsulan(kotak) {
    let n = 0;
    menerapkan = true;
    const dicentang = Array.prototype.filter.call(kotak.querySelectorAll('input[type="checkbox"]'), function (c) { return c.checked; });
    // bagian dulu, supaya pertanyaan rinciannya tampil sebelum diisi
    dicentang.forEach(function (c) { if (c.dataset.kategori) pastikanBagian(c.dataset.kategori); });
    try { updateHiddenInputs("bagianKerusakan"); } catch (e) {}
    dicentang.forEach(function (c) {
      if (c.dataset.kunci === "konstruksi") {
        const kons = $("jenisKonstruksi");
        setNilai(kons, c.dataset.nilai);
        n++;
        return;
      }
      const el = $(c.dataset.kunci);
      if (!el) return;
      setNilai(el, c.dataset.nilai);
      const grup = el.closest(".kerusakan-fisik-group");
      if (grup) { grup.classList.add("rka-diusulkan"); grup.style.display = "block"; }
      n++;
    });
    menerapkan = false;
    tutup();
    if (typeof showNotification === "function") showNotification(n + " usulan diterapkan. Periksa kembali sebelum mengirim laporan.");
  }

  // Tanda "usulan foto" hilang begitu petugas mengubah isiannya sendiri
  // (termasuk lewat pemilih kustom, yang mengubah nilai lewat kode).
  document.addEventListener("change", function (e) {
    if (menerapkan) return;
    const grup = e.target && e.target.closest && e.target.closest(".kerusakan-fisik-group.rka-diusulkan");
    if (grup) grup.classList.remove("rka-diusulkan");
  }, true);

  function pasang() {
    if (!pasangKartu()) return false;
    const form = $("assessmentForm");
    if (form) form.addEventListener("reset", function () {
      setTimeout(function () {
        document.querySelectorAll(".kerusakan-fisik-group.rka-diusulkan").forEach(function (g) { g.classList.remove("rka-diusulkan"); });
        segarkanStatus();
      }, 0);
    });
    window.rkAsistenFoto = { mulai: mulai, tampilkan: tampilkan, tutup: tutup, bacaKomponen: bacaKomponen, hasil: function () { return hasilTerakhir; } };
    return true;
  }
  if (!pasang()) {
    let sisa = 60;
    const jam = setInterval(function () { if (pasang() || --sisa <= 0) clearInterval(jam); }, 300);
  }
})();
