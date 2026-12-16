
(function () {
  "use strict";
  const JENIS = {
    kerusakan: { judul: "Foto Kerusakan", pendek: "Kerusakan", ikon: "photo_library", kunci: "photos", unggah: "dokumentasi", maks: 8, kosong: "Belum ada foto kerusakan." },
    identitas: { judul: "Foto KTP / KK", pendek: "KTP/KK", ikon: "badge", kunci: "fotoIdentitas", unggah: "identitas", maks: 4, kosong: "Belum ada foto KTP/KK." },
    kegiatan: { judul: "Foto Kegiatan", pendek: "Kegiatan", ikon: "groups", kunci: "fotoKegiatan", unggah: "kegiatan", maks: 4, kosong: "Belum ada foto kegiatan." }
  };
  const escA = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  const escJs = function (s) { return String(s).replace(/\\/g, "\\\\").replace(/'/g, "\\'"); };
  const masuk = function () { return typeof isLoggedIn !== "undefined" && isLoggedIn === true; };
  const daftar = function (data, j) { return (Array.isArray(data[JENIS[j].kunci]) ? data[JENIS[j].kunci] : []).filter(function (u) { return u && String(u).trim(); }); };

  /* Tiga tile (kerusakan, KTP/KK, kegiatan) dilebur jadi satu tile "Foto"
     berisi tab. Ketiga kisinya tetap ada di DOM - yang tidak aktif hanya
     disembunyikan - karena penampil foto layar penuh menyusun tab
     kategorinya dari [data-galeri] yang ada di panel. */
  const URUTAN = ["kerusakan", "identitas", "kegiatan"];
  const pilihan = {};   // jenis yang sedang dibuka, per laporan

  /* Foto mana yang sedang dibesarkan, per laporan + golongan. */
  const terpilih = {};
  /* Kajian foto otomatis di server hanya membaca empat foto pertama
     (FOTO_MAKS_ di GAS GABUNGAN), padahal yang boleh diunggah delapan. */
  const PITA = {
    kerusakan: "Hanya foto kerusakan yang masuk laporan PDF. Empat pertama juga yang dibaca kajian foto otomatis.",
    identitas: "Tersimpan di arsip laporan, tidak ikut dicetak.",
    kegiatan: "Tersimpan di arsip laporan, tidak ikut dicetak."
  };

  function kisi(data, j) {
    const J = JENIS[j];
    const foto = daftar(data, j);
    const tambahId = j === "kerusakan" ? "add-photo-btn" : "add-photo-btn-" + j;
    const buka = 'document.getElementById(\'file-' + J.unggah + '-input\').click()';
    const kunci = String(data.idx) + "|" + j;
    let ke = terpilih[kunci];
    if (!(ke >= 0) || ke >= foto.length) ke = 0;
    terpilih[kunci] = ke;
    let h = "";
    if (foto.length) {
      h += '<p class="rkg-pita' + (j === "kerusakan" ? " utama" : "") + '">' +
        '<span class="material-symbols-outlined">' + (j === "kerusakan" ? "print" : "inventory_2") + "</span>" + PITA[j] + "</p>";
      /* Di kisi tiga kolom tiap foto cuma sekitar 72 px - terlalu kecil
         untuk menilai kerusakan. Satu ditampilkan besar, sisanya deret. */
      h += '<div class="rkg-besar" onclick="rkGaleriFoto.besar(this)" title="Lihat foto layar penuh">' +
        '<span class="material-symbols-outlined rkd-foto-latar">image</span>' +
        '<img src="' + escA(getDriveImgUrl(foto[ke])) + '" alt="' + escA(J.judul) + " " + (ke + 1) + '" loading="lazy" onerror="this.style.display=\'none\'">' +
        '<span class="rkg-besar-no">' + (ke + 1) + " dari " + foto.length + "</span>" +
        '<span class="material-symbols-outlined rkg-besar-lihat">zoom_in</span>' +
      "</div>";
    }
    if (foto.length) {
      h += '<div class="sidebar-gallery rkd-film">';
      /* di depan, bukan di ujung: deret ini bergulir, dan ujung kanannya
         tidak terlihat begitu fotonya lebih dari tiga */
      if (masuk() && foto.length < J.maks) {
        h += '<div id="' + tambahId + '" onclick="' + buka + '" class="rkd-foto rkd-foto-tambah">' +
          '<span class="material-symbols-outlined">add_a_photo</span><span>Tambah</span></div>';
      }
      foto.forEach(function (url, i) {
        h += '<div class="rkd-foto' + (i === ke ? " on" : "") + '" data-url="' + escA(url) + '" data-src="' + escA(getDriveImgUrl(url)) + '"' +
          ' onclick="rkGaleriFoto.pilih(this)" title="Foto ' + (i + 1) + '">' +
          '<span class="material-symbols-outlined rkd-foto-latar">image</span>' +
          '<img src="' + escA(getDriveImgUrl(url)) + '" class="opacity-0" alt="' + escA(J.judul) + " " + (i + 1) + '" loading="lazy" onload="this.classList.remove(\'opacity-0\')" onerror="this.style.display=\'none\'">' +
          '<span class="rkd-foto-no">' + (i + 1) + "</span>" +
          (masuk() ? '<button type="button" class="rkd-foto-pindah" title="Pindahkan atau hapus foto" aria-label="Pindahkan atau hapus foto ' + (i + 1) + '" onclick="event.stopPropagation(); rkGaleriFoto.menu(this, \'' + escJs(data.idx) + "', '" + escJs(url) + "', '" + j + '\')"><span class="material-symbols-outlined">more_horiz</span></button>' : "") +
        "</div>";
      });
      h += "</div>";
    } else if (masuk()) {
      /* Belum ada foto: satu garis, bukan kotak sebesar kartu. */
      h += '<button type="button" id="' + tambahId + '" onclick="' + buka + '" class="rkd-foto-strip">' +
        '<span class="material-symbols-outlined">add_a_photo</span>Tambah foto<i>maks ' + J.maks + '</i></button>';
    } else {
      h += '<p class="rkd-kosong rkd-lebar">' + J.kosong + "</p>";
    }
    h +=
      (j === "kerusakan" && masuk() ? '<p class="rkg-catatan rkg-catatan-edit">Foto KTP/KK atau kegiatan yang tercampur di sini, atau foto yang salah? Pindahkan atau hapus lewat tombol ••• di pojok foto - hanya foto kerusakan yang masuk laporan PDF.</p>' : "") +
      '<input type="file" id="file-' + J.unggah + '-input" accept="image/*" multiple class="hidden" onchange="handleSidebarUpload(\'' + J.unggah + "', '" + escJs(data.idx) + '\')">';
    return h;
  }

  function html(data) {
    const tampil = URUTAN.filter(function (j) { return j !== "identitas" || masuk(); });   // tamu: tanpa KTP/KK
    const jumlah = {};
    let total = 0;
    tampil.forEach(function (j) { jumlah[j] = daftar(data, j).length; total += jumlah[j]; });
    const idx = String(data.idx);
    let aktif = pilihan[idx];
    if (tampil.indexOf(aktif) < 0) {
      aktif = tampil.filter(function (j) { return jumlah[j]; })[0] || tampil[0];
    }
    pilihan[idx] = aktif;
    let h = '<section class="rkd-bagian rkd-fotile" data-galeri="foto" data-idx="' + escA(data.idx) + '">' +
      '<header class="rkd-bagian-kep"><span class="material-symbols-outlined">photo_library</span><h4>Foto</h4>' +
        '<div class="rkd-aksi"><span class="rkd-hitung">' + (total ? total + " foto" : "Belum ada") + "</span></div></header>" +
      '<div class="rkd-galtab" role="tablist">' +
        tampil.map(function (j) {
          return '<button type="button" role="tab" data-jenis="' + j + '" aria-selected="' + (j === aktif ? "true" : "false") + '"' +
            (j === aktif ? ' class="pilih"' : "") + ' onclick="rkGaleriFoto.tab(this)">' +
            "<b>" + JENIS[j].pendek + "</b><s>" + jumlah[j] + "/" + JENIS[j].maks + "</s></button>";
        }).join("") +
      "</div>";
    tampil.forEach(function (j) {
      h += '<div class="rkd-gal-isi" data-galeri="' + j + '" data-idx="' + escA(data.idx) + '"' + (j === aktif ? "" : " hidden") + ">" +
        kisi(data, j) + "</div>";
    });
    return h + "</section>";
  }

  /* Memilih foto yang dibesarkan. Deret kecil tetap yang jadi acuan urutan:
     penampil layar penuh menyusun daftarnya dari .rkd-foto di dalam
     pembungkus golongan, jadi foto besar sengaja BUKAN .rkd-foto. */
  function pilih(el) {
    const isi = el.closest(".rkd-gal-isi");
    if (!isi) return;
    const semua = Array.prototype.slice.call(isi.querySelectorAll(".rkd-film .rkd-foto:not(.rkd-foto-tambah)"));
    const i = semua.indexOf(el);
    if (i < 0) return;
    terpilih[String(isi.getAttribute("data-idx")) + "|" + isi.getAttribute("data-galeri")] = i;
    semua.forEach(function (x, k) { x.classList.toggle("on", k === i); });
    const besarEl = isi.querySelector(".rkg-besar");
    if (!besarEl) return;
    const img = besarEl.querySelector("img"), src = el.getAttribute("data-src");
    if (img && src) { img.style.display = ""; img.src = src; }
    const no = besarEl.querySelector(".rkg-besar-no");
    if (no) no.textContent = (i + 1) + " dari " + semua.length;
  }

  /* Foto besar ditekan: klik diteruskan ke foto kecil yang sedang terpilih
     lebih dulu, supaya penampil layar penuh mendapat konteks yang benar
     (laporan mana, golongan apa, foto ke berapa). */
  function besar(el) {
    const isi = el.closest(".rkd-gal-isi");
    if (!isi) return;
    const t = isi.querySelector(".rkd-film .rkd-foto.on") ||
              isi.querySelector(".rkd-film .rkd-foto:not(.rkd-foto-tambah)");
    if (!t) return;
    t.click();
    const u = t.getAttribute("data-url");
    if (u) { try { openImagePreview(u); } catch (e) { console.error("[galeri] buka foto:", e); } }
  }

  /* Pindah tab: kisinya tidak dibuang, hanya disembunyikan - supaya penampil
     foto layar penuh tetap tahu kategori apa saja yang ada di laporan ini. */
  function tab(tombol) {
    const sek = tombol.closest(".rkd-fotile");
    if (!sek) return;
    const j = tombol.getAttribute("data-jenis");
    pilihan[String(sek.getAttribute("data-idx"))] = j;
    sek.querySelectorAll(".rkd-galtab button").forEach(function (b) {
      const on = b === tombol;
      b.classList.toggle("pilih", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    sek.querySelectorAll(".rkd-gal-isi").forEach(function (d) {
      d.hidden = d.getAttribute("data-galeri") !== j;
    });
  }

  /* ── pindah foto ── */
  let menuEl = null;
  function tutupMenu() { if (menuEl) menuEl.hidden = true; }
  function menu(tombol, idx, url, dari) {
    if (!menuEl) {
      menuEl = document.createElement("div");
      menuEl.id = "rkg-menu"; menuEl.hidden = true; menuEl.setAttribute("role", "menu");
      document.body.appendChild(menuEl);
      document.addEventListener("click", function (e) { if (!menuEl.hidden && !menuEl.contains(e.target) && !e.target.closest(".rkd-foto-pindah")) tutupMenu(); });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape") tutupMenu(); });
      window.addEventListener("scroll", tutupMenu, true);
    }
    menuEl.innerHTML =
      '<s>Ubah foto</s><button type="button" role="menuitem" data-edit="1">' +
        '<span class="material-symbols-outlined">crop_rotate</span>Putar &amp; potong</button><hr>' +
      "<s>Pindahkan ke</s>" + Object.keys(JENIS).filter(function (k) { return k !== dari; }).map(function (k) {
      return '<button type="button" role="menuitem" data-ke="' + k + '"><span class="material-symbols-outlined">' + JENIS[k].ikon + "</span>" + JENIS[k].judul + "</button>";
    }).join("") +
      '<hr><button type="button" role="menuitem" class="rkg-bahaya" data-hapus="1"><span class="material-symbols-outlined">delete</span>Hapus foto</button>';
    menuEl.onclick = function (e) {
      const ed = e.target.closest("button[data-edit]");
      if (ed) {
        tutupMenu();
        const cari = function (arr) { return Array.isArray(arr) ? arr.find(function (x) { return String(x.idx) === String(idx); }) : null; };
        const item = cari(window.rkDataAsli) || cari(typeof allData !== "undefined" ? allData : null);
        if (!item || !window.rkEditFoto) return;
        rkEditFoto.buka({ url: url, laporanId: item.timestamp, nama: item.nama,
          selesai: function (data) {
            [cari(window.rkDataAsli), cari(typeof allData !== "undefined" ? allData : null)].forEach(function (it) {
              if (!it) return;
              it.photos = data.photos; it.fotoIdentitas = data.fotoIdentitas; it.fotoKegiatan = data.fotoKegiatan;
              it.linkDokumentasi = data.photos.join(", ");
              it.linkFotoIdentitas = data.fotoIdentitas.join(", ");
              it.linkFotoKegiatan = data.fotoKegiatan.join(", ");
            });
            segarkan(item);
          } });
        return;
      }
      const h = e.target.closest("button[data-hapus]");
      if (h) { tutupMenu(); hapus(idx, url, dari, tombol.closest(".rkd-foto")); return; }
      const b = e.target.closest("button[data-ke]"); if (!b) return;
      tutupMenu();
      pindah(idx, url, dari, b.dataset.ke, tombol.closest(".rkd-foto"));
    };
    menuEl.hidden = false;
    const r = tombol.getBoundingClientRect(), m = menuEl.getBoundingClientRect();
    menuEl.style.left = Math.max(8, Math.min(window.innerWidth - m.width - 8, r.right - m.width)) + "px";
    menuEl.style.top = (r.bottom + 6 + m.height > window.innerHeight ? Math.max(8, r.top - m.height - 6) : r.bottom + 6) + "px";
    const pertama = menuEl.querySelector("button"); if (pertama) pertama.focus();
  }

  async function pindah(idx, url, dari, ke, kotak) {
    const cari = function (arr) { return Array.isArray(arr) ? arr.find(function (x) { return String(x.idx) === String(idx); }) : null; };
    const item = cari(window.rkDataAsli) || cari(typeof allData !== "undefined" ? allData : null);
    if (!item) return;
    if (kotak) kotak.classList.add("rkg-sibuk");
    try {
      const res = await fetch(DATA_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "pindahFoto", laporanId: item.timestamp, url: url, ke: ke }) });
      const j = await res.json();
      if (!j || j.status !== "success" || !j.data) {
        const pesan = (j && j.message) || "Tidak ada jawaban dari server.";
        throw new Error(/tidak dikenal/i.test(pesan) ? "Server belum mendukung pindah foto. Deploy ulang GAS GABUNGAN." : pesan);
      }
      // perbarui salinan data di browser (data asli & tampilan admin bisa objek yang sama)
      [cari(window.rkDataAsli), cari(typeof allData !== "undefined" ? allData : null)].forEach(function (it) {
        if (!it) return;
        it.photos = j.data.photos; it.fotoIdentitas = j.data.fotoIdentitas; it.fotoKegiatan = j.data.fotoKegiatan;
        it.linkDokumentasi = j.data.photos.join(", ");
        it.linkFotoIdentitas = j.data.fotoIdentitas.join(", ");
        it.linkFotoKegiatan = j.data.fotoKegiatan.join(", ");
      });
      segarkan(item);
      try { showNotification("Foto dipindah ke " + JENIS[ke].judul + "."); } catch (e) {}
    } catch (e) {
      if (kotak) kotak.classList.remove("rkg-sibuk");
      try { customAlert("Foto belum dipindah: " + e.message, "error"); } catch (x) {}
    }
  }

  // Hapus satu foto: konfirmasi dulu, pratinjau foto ikut ditampilkan supaya tidak salah pilih.
  async function hapus(idx, url, dari, kotak) {
    const cari = function (arr) { return Array.isArray(arr) ? arr.find(function (x) { return String(x.idx) === String(idx); }) : null; };
    const item = cari(window.rkDataAsli) || cari(typeof allData !== "undefined" ? allData : null);
    if (!item) return;
    const ya = typeof customConfirm === "function"
      ? await customConfirm("Foto ini akan dihapus dari " + JENIS[dari].judul.toLowerCase() + " laporan " + (item.nama || "ini") + ". Berkasnya dipindah ke Sampah Google Drive dan masih bisa dipulihkan dari sana selama 30 hari.", "Hapus foto?")
      : confirm("Hapus foto ini?");
    if (!ya) return;
    if (kotak) kotak.classList.add("rkg-sibuk", "rkg-menghapus");
    try {
      const res = await fetch(DATA_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "hapusFoto", laporanId: item.timestamp, url: url }) });
      const j = await res.json();
      if (!j || j.status !== "success" || !j.data) {
        const pesan = (j && j.message) || "Tidak ada jawaban dari server.";
        throw new Error(/tidak dikenal/i.test(pesan) ? "Server belum mendukung hapus foto. Deploy ulang GAS GABUNGAN." : pesan);
      }
      [cari(window.rkDataAsli), cari(typeof allData !== "undefined" ? allData : null)].forEach(function (it) {
        if (!it) return;
        it.photos = j.data.photos; it.fotoIdentitas = j.data.fotoIdentitas; it.fotoKegiatan = j.data.fotoKegiatan;
        it.linkDokumentasi = j.data.photos.join(", ");
        it.linkFotoIdentitas = j.data.fotoIdentitas.join(", ");
        it.linkFotoKegiatan = j.data.fotoKegiatan.join(", ");
      });
      if (kotak) { kotak.classList.add("rkg-hilang"); await new Promise(function (ok) { setTimeout(ok, 260); }); }
      segarkan(item);
      try { showNotification(j.sampah === false ? "Foto dihapus dari laporan (berkas Drive tidak bisa dipindah ke Sampah)." : "Foto dihapus. Berkasnya ada di Sampah Google Drive selama 30 hari."); } catch (e) {}
    } catch (e) {
      if (kotak) kotak.classList.remove("rkg-sibuk", "rkg-menghapus");
      try { customAlert("Foto belum dihapus: " + e.message, "error"); } catch (x) {}
    }
  }

  function segarkan(item) {
    document.querySelectorAll('#sidebar section.rkd-fotile[data-idx="' + String(item.idx).replace(/"/g, "") + '"]').forEach(function (sek) {
      const wadah = document.createElement("div");
      wadah.innerHTML = html(item);
      const baru = wadah.firstElementChild;
      if (baru) sek.replaceWith(baru); else sek.remove();
    });
  }

  window.rkGaleriFoto = { html: html, tab: tab, pilih: pilih, besar: besar, menu: menu, pindah: pindah, hapus: hapus, segarkan: segarkan };

})();
