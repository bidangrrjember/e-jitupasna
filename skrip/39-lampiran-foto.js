
(function () {
  "use strict";

  /* Peta kategori -> kunci data & judulnya, sama persis dengan modul galeri
     supaya urutan fotonya identik dengan yang tampil di panel detail. */
  const JENIS = {
    kerusakan: { kunci: "photos",         judul: "Foto Kerusakan",  tab: "Kerusakan" },
    kegiatan:  { kunci: "fotoKegiatan",   judul: "Foto Kegiatan",   tab: "Kegiatan"  },
    identitas: { kunci: "fotoIdentitas",  judul: "Foto KTP / KK",   tab: "KTP/KK"    }
  };
  const URUT = ["kerusakan", "kegiatan", "identitas"];

  let lembar = null, keadaan = null;
  let skala = 1, geserX = 0, geserY = 0, seret = null;
  let seri = 0;
  /* Diisi penangkap klik sesaat sebelum openImagePreview dipanggil. */
  let konteksKlik = null;

  const esc = function (t) {
    return String(t == null ? "" : t).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  };
  const isi = function (v) {
    v = String(v == null ? "" : v).trim();
    return v && v !== "-" ? v : "";
  };
  const angka = function (v) {
    const n = parseFloat(v);
    return isFinite(n) ? n.toLocaleString("id-ID") : "";
  };
  const rupiah = function (v) {
    const n = parseFloat(v);
    return isFinite(n) && n > 0 ? "Rp " + n.toLocaleString("id-ID") : "";
  };
  const semuaData = function () {
    /* allData sudah disamarkan untuk tamu - itu yang dipakai, bukan rkDataAsli */
    try { if (Array.isArray(allData)) return allData; } catch (e) {}
    return [];
  };
  const kecil = function (u) {
    try { return typeof getDriveImgUrl === "function" ? getDriveImgUrl(u) : u; } catch (e) { return u; }
  };
  const besar = function (u) {
    let s = kecil(u);
    if (s.indexOf("google.com/thumbnail") >= 0) s = s.replace("sz=s1000", "sz=s3000");
    return s;
  };
  const berkasId = function (u) {
    const m = String(u || "").match(/\/d\/([-\w]{20,})|[?&]id=([-\w]{20,})/);
    return m ? (m[1] || m[2]) : "";
  };

  /* ── rangka ── */
  function rangka() {
    if (lembar) return lembar;
    lembar = document.createElement("div");
    lembar.id = "rkv";
    lembar.hidden = true;
    lembar.setAttribute("role", "dialog");
    lembar.setAttribute("aria-modal", "true");
    lembar.setAttribute("aria-label", "Penampil foto laporan");
    lembar.innerHTML =
      '<div class="rkv-kiri">' +
        '<div class="rkv-atas">' +
          '<span class="rkv-no" data-rkv="no">1 / 1</span>' +
          '<span class="rkv-cip" data-rkv="cip" hidden><i></i><span></span></span>' +
          '<div class="rkv-tutup-kiri"><button type="button" class="rkv-tbl bulat" data-rkv="tutup" aria-label="Tutup">' +
            '<span class="material-symbols-outlined">close</span></button></div>' +
        '</div>' +
        '<div class="rkv-pang">' +
          '<img id="rkv-gbr" alt="" referrerpolicy="no-referrer">' +
          '<button type="button" class="rkv-panah kiri" data-rkv="mundur" aria-label="Foto sebelumnya">' +
            '<span class="material-symbols-outlined">chevron_left</span></button>' +
          '<button type="button" class="rkv-panah kanan" data-rkv="maju" aria-label="Foto berikutnya">' +
            '<span class="material-symbols-outlined">chevron_right</span></button>' +
        '</div>' +
        '<div class="rkv-bawah"><div class="rkv-strip" data-rkv="strip"></div></div>' +
      '</div>' +
      '<aside class="rkv-kanan">' +
        '<header><span class="rkv-mata" data-rkv="mata"></span>' +
          '<h2 data-rkv="nama"></h2><p class="rkv-alamat" data-rkv="alamat"></p></header>' +
        '<div class="rkv-kisi" data-rkv="kisi"></div>' +
        '<div class="rkv-tab" data-rkv="tab"></div>' +
        '<div class="rkv-petak" data-rkv="petak"></div>' +
        '<div class="rkv-kaki">' +
          '<a class="rkv-tbl" data-rkv="unduh" target="_blank" rel="noopener">' +
            '<span class="material-symbols-outlined">download</span>Unduh</a>' +
          '<button type="button" class="rkv-tbl bulat" data-rkv="tutup" aria-label="Tutup">' +
            '<span class="material-symbols-outlined">close</span></button>' +
        '</div>' +
      '</aside>';
    document.body.appendChild(lembar);

    lembar.addEventListener("click", function (e) {
      if (e.target.closest('[data-rkv="tutup"]')) { tutup(); return; }
      if (e.target.closest('[data-rkv="mundur"]')) { pindah(-1); return; }
      if (e.target.closest('[data-rkv="maju"]')) { pindah(1); return; }
      const t = e.target.closest("[data-rkv-tab]");
      if (t) { gantiJenis(t.getAttribute("data-rkv-tab")); return; }
      const g = e.target.closest("[data-rkv-i]");
      if (g) { ke(parseInt(g.getAttribute("data-rkv-i"), 10)); return; }
      /* klik di ruang kosong sekitar foto menutup penampil */
      if (e.target.classList.contains("rkv-kiri") || e.target.classList.contains("rkv-pang")) tutup();
    });

    pasangZoom();
    return lembar;
  }

  /* ── perbesar & geser ── */
  function pasangZoom() {
    const g = lembar.querySelector("#rkv-gbr");

    g.addEventListener("click", function (e) {
      e.stopPropagation();
      if (seret && seret.pindah) return;        // habis menggeser, bukan mengetuk
      pasangSkala(skala > 1 ? 1 : 2.4);
    });

    g.addEventListener("wheel", function (e) {
      e.preventDefault();
      pasangSkala(skala * (e.deltaY < 0 ? 1.18 : 1 / 1.18));
    }, { passive: false });

    g.addEventListener("pointerdown", function (e) {
      if (skala <= 1) return;
      seret = { x: e.clientX, y: e.clientY, ax: geserX, ay: geserY, pindah: false };
      lembar.classList.add("rkv-seret");
      try { g.setPointerCapture(e.pointerId); } catch (err) {}
    });
    g.addEventListener("pointermove", function (e) {
      if (!seret) return;
      const dx = e.clientX - seret.x, dy = e.clientY - seret.y;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) seret.pindah = true;
      geserX = seret.ax + dx; geserY = seret.ay + dy;
      terapkan();
    });
    const lepas = function () {
      if (!seret) return;
      lembar.classList.remove("rkv-seret");
      /* ditunda supaya klik yang mengikuti seretan tidak dianggap ketukan */
      setTimeout(function () { seret = null; }, 0);
    };
    g.addEventListener("pointerup", lepas);
    g.addEventListener("pointercancel", lepas);
  }
  function pasangSkala(n) {
    skala = Math.min(6, Math.max(1, n));
    if (skala === 1) { geserX = 0; geserY = 0; }
    lembar.classList.toggle("rkv-besar", skala > 1);
    terapkan();
  }
  function terapkan() {
    const g = lembar.querySelector("#rkv-gbr");
    g.style.transform = "translate(" + Math.round(geserX) + "px," + Math.round(geserY) + "px) scale(" + skala + ")";
  }

  /* ── konteks: laporan mana, kategori apa, foto ke berapa ──
     Diambil dari DOM saat diklik, bukan dari URL - lebih tepat, dan tidak
     satu pun markup lama perlu diubah. */
  document.addEventListener("click", function (e) {
    const kotak = e.target.closest ? e.target.closest(".rkd-foto") : null;
    konteksKlik = null;
    if (!kotak || kotak.classList.contains("rkd-foto-tambah")) return;
    const bagian = kotak.closest("[data-galeri]");
    if (!bagian) return;
    const daftar = Array.prototype.filter.call(
      bagian.querySelectorAll(".rkd-foto"),
      function (x) { return !x.classList.contains("rkd-foto-tambah"); });
    konteksKlik = {
      idx: bagian.getAttribute("data-idx"),
      jenis: bagian.getAttribute("data-galeri"),
      i: Math.max(0, Array.prototype.indexOf.call(daftar, kotak))
    };
  }, true);

  function fotoDari(it, jenis) {
    const k = JENIS[jenis] && JENIS[jenis].kunci;
    if (!k || !it) return [];
    return (Array.isArray(it[k]) ? it[k] : []).filter(function (u) { return u && String(u).trim(); });
  }
  function laporanDari(idx) {
    const d = semuaData();
    for (let i = 0; i < d.length; i++) if (String(d[i].idx) === String(idx)) return d[i];
    return null;
  }

  /* ── buka ── */
  function buka(url) {
    rangka();
    const kk = konteksKlik;
    const it = kk ? laporanDari(kk.idx) : null;

    if (it && kk && JENIS[kk.jenis]) {
      const daftar = fotoDari(it, kk.jenis);
      keadaan = {
        it: it, jenis: kk.jenis, daftar: daftar,
        i: Math.min(Math.max(0, kk.i), Math.max(0, daftar.length - 1))
      };
      if (!daftar.length) keadaan = { it: it, jenis: kk.jenis, daftar: [url], i: 0 };
      lembar.classList.remove("rkv-polos");
    } else {
      /* tanpa konteks (mis. foto dokumen): tampilkan apa adanya */
      keadaan = { it: null, jenis: null, daftar: [url], i: 0 };
      lembar.classList.add("rkv-polos");
    }

    lembar.hidden = false;
    document.body.style.overflow = "hidden";
    requestAnimationFrame(function () { lembar.classList.add("tampil"); });
    gambar();
    document.addEventListener("keydown", tombol, true);
    window.addEventListener("resize", pasKotak);
  }

  /* Foto ditarik sampai memenuhi panggung, tanpa dipotong. */
  function pasKotak() {
    if (!lembar || lembar.hidden) return;
    const g = lembar.querySelector("#rkv-gbr");
    const p = lembar.querySelector(".rkv-pang");
    if (!g || !p || !g.naturalWidth || !g.naturalHeight) return;
    const r = p.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const s = Math.min(r.width / g.naturalWidth, r.height / g.naturalHeight);
    g.style.width = Math.round(g.naturalWidth * s) + "px";
    g.style.height = Math.round(g.naturalHeight * s) + "px";
  }

  function tutup() {
    if (!lembar || lembar.hidden) return;
    lembar.classList.remove("tampil");
    window.removeEventListener("resize", pasKotak);
    document.removeEventListener("keydown", tombol, true);
    document.body.style.overflow = "";
    setTimeout(function () {
      lembar.hidden = true;
      const g = lembar.querySelector("#rkv-gbr");
      g.src = "";
      g.style.width = ""; g.style.height = "";
      pasangSkala(1);
      keadaan = null;
    }, 180);
  }

  function tombol(e) {
    if (lembar.hidden) return;
    if (e.key === "Escape") { e.stopPropagation(); tutup(); return; }
    if (e.key === "ArrowRight") { e.preventDefault(); pindah(1); return; }
    if (e.key === "ArrowLeft") { e.preventDefault(); pindah(-1); return; }
    if (e.key === "+" || e.key === "=") { pasangSkala(skala * 1.25); return; }
    if (e.key === "-") { pasangSkala(skala / 1.25); return; }
    if (e.key === "0") { pasangSkala(1); return; }
  }

  function pindah(arah) {
    if (!keadaan || keadaan.daftar.length < 2) return;
    ke(keadaan.i + arah);
  }
  function ke(i) {
    if (!keadaan) return;
    const n = keadaan.daftar.length;
    if (i < 0 || i >= n || i === keadaan.i) return;
    keadaan.i = i;
    pasangSkala(1);
    gambar();
  }
  function gantiJenis(j) {
    if (!keadaan || !keadaan.it || j === keadaan.jenis) return;
    const daftar = fotoDari(keadaan.it, j);
    if (!daftar.length) return;
    keadaan.jenis = j; keadaan.daftar = daftar; keadaan.i = 0;
    pasangSkala(1);
    gambar();
  }

  /* ── gambar ulang ── */
  function gambar() {
    if (!keadaan) return;
    const $ = function (n) { return lembar.querySelector('[data-rkv="' + n + '"]'); };
    const url = keadaan.daftar[keadaan.i] || "";
    const g = lembar.querySelector("#rkv-gbr");
    const id = berkasId(url);

    const kcl = kecil(url), bsr = besar(url), ini = ++seri;
    g.setAttribute("data-cadangan", "0");
    g.onerror = function () {
      /* thumbnail Drive kadang menolak; dicoba lewat jalur lain sebelum menyerah */
      if (this.getAttribute("data-cadangan") === "1") { this.onerror = null; this.classList.remove("rkv-muat"); return; }
      this.setAttribute("data-cadangan", "1");
      this.src = id ? "https://lh3.googleusercontent.com/d/" + id + "=w2000" : url;
    };
    g.onload = function () { g.classList.remove("rkv-muat"); pasKotak(); };
    g.src = kcl;
    /* kalau ukuran kecilnya sudah tersinggah, onload tidak menyala lagi -
       jadi ukurannya dipaskan langsung di sini */
    if (g.complete && g.naturalWidth) { g.classList.remove("rkv-muat"); pasKotak(); }
    else g.classList.add("rkv-muat");

    if (bsr !== kcl) {
      const penuh = new Image();
      penuh.referrerPolicy = "no-referrer";
      penuh.onload = function () {
        if (ini !== seri || !lembar || lembar.hidden) return;   // sudah pindah foto
        g.src = bsr;
        g.classList.remove("rkv-muat");
        pasKotak();
      };
      penuh.src = bsr;
    }
    g.alt = (JENIS[keadaan.jenis] ? JENIS[keadaan.jenis].judul : "Foto") + " " + (keadaan.i + 1);

    $("no").textContent = (keadaan.i + 1) + " / " + keadaan.daftar.length;

    const cip = $("cip"), it0 = keadaan.it;
    const tingkat = it0 ? [isi(it0.kerusakan), isi(it0.bagianRusak)].filter(Boolean).join(" · ") : "";
    cip.hidden = !tingkat;
    if (tingkat) cip.querySelector("span").textContent = tingkat;
    lembar.querySelector('[data-rkv="mundur"]').disabled = keadaan.i <= 0;
    lembar.querySelector('[data-rkv="maju"]').disabled = keadaan.i >= keadaan.daftar.length - 1;

    const adaPanah = keadaan.daftar.length > 1;
    lembar.querySelector('[data-rkv="mundur"]').hidden = !adaPanah;
    lembar.querySelector('[data-rkv="maju"]').hidden = !adaPanah;

    /* pita gambar kecil di bawah foto */
    $("strip").innerHTML = keadaan.daftar.map(function (u, i) {
      return '<button type="button" data-rkv-i="' + i + '" class="' + (i === keadaan.i ? "on" : "") +
        '" aria-label="Foto ' + (i + 1) + '"><img src="' + esc(kecil(u)) + '" alt="" referrerpolicy="no-referrer"></button>';
    }).join("");
    const aktif = $("strip").querySelector("button.on");
    if (aktif && aktif.scrollIntoView) aktif.scrollIntoView({ block: "nearest", inline: "center" });

    const pautUnduh = $("unduh");
    pautUnduh.href = id ? "https://drive.google.com/uc?export=download&id=" + id : (url || "#");

    if (keadaan.it) isiKanan(); else $("strip").parentNode.style.display = "";
  }

  function isiKanan() {
    const $ = function (n) { return lembar.querySelector('[data-rkv="' + n + '"]'); };
    const it = keadaan.it;

    const bencana = isi(it.bencana), kec = isi(it.kec);
    $("mata").textContent = [bencana, kec ? "Kec. " + kec : ""].filter(Boolean).join(" · ") || "Laporan";
    $("nama").textContent = isi(it.nama) || "-";

    const baris1 = isi(it.jalandusun);
    const desa = isi(it.desakelurahan);
    /* "Desa" vs "Kelurahan" menurut kecamatannya, lihat rkWilayah */
    const jenisDesa = (window.rkWilayah && rkWilayah.jenis) ? rkWilayah.jenis(it.kec) : "Desa";
    const baris2 = [desa ? jenisDesa + " " + desa : "", isi(it.tanggalWaktu)].filter(Boolean).join(" · ");
    $("alamat").innerHTML = [esc(baris1), esc(baris2)].filter(Boolean).join("<br>") || "-";

    const ukuran = (parseFloat(it.panjang) && parseFloat(it.lebar))
      ? it.panjang + " × " + it.lebar + " m" : "";
    const konstruksi = [isi(it.konstruksi), ukuran].filter(Boolean).join(" · ");
    const jiwa = angka(it.jumlahKeluarga);

    const sel = function (s, b) {
      return "<div><s>" + esc(s) + "</s><b>" + esc(b || "-") + "</b></div>";
    };
    $("kisi").innerHTML =
      sel("Tingkat kerusakan", isi(it.kerusakan)) +
      sel("Bagian rusak", isi(it.bagianRusak)) +
      sel("Konstruksi", konstruksi) +
      sel("Jiwa terdampak", jiwa ? jiwa + " jiwa" : "") +
      sel("Taksiran kerusakan", rupiah(it.nilaiKerusakan)) +
      sel("Taksiran kerugian", rupiah(it.nilaiKerugian));

    /* Tab hanya untuk kategori yang benar-benar ditampilkan di panel detail -
       KTP/KK memang disembunyikan dari tamu, jadi tidak boleh bocor di sini. */
    const terlihat = {};
    document.querySelectorAll("#sidebar-content [data-galeri]").forEach(function (b) {
      terlihat[b.getAttribute("data-galeri")] = true;
    });
    $("tab").innerHTML = URUT.filter(function (j) {
      return terlihat[j] || j === keadaan.jenis;
    }).map(function (j) {
      const n = fotoDari(it, j).length;
      return '<button type="button" data-rkv-tab="' + j + '"' + (n ? "" : " disabled") +
        ' class="' + (j === keadaan.jenis ? "on" : "") + '">' + JENIS[j].tab + " " + n + "</button>";
    }).join("");

    $("petak").innerHTML = keadaan.daftar.length
      ? keadaan.daftar.map(function (u, i) {
          return '<button type="button" data-rkv-i="' + i + '" class="' + (i === keadaan.i ? "on" : "") +
            '" aria-label="Foto ' + (i + 1) + '"><img src="' + esc(kecil(u)) + '" alt="" loading="lazy" referrerpolicy="no-referrer"></button>';
        }).join("")
      : '<p class="rkv-kosong">Belum ada foto di kategori ini.</p>';
  }

  /* ── penampil lama diganti, tapi namanya dipertahankan ──
     Semua pemanggil lama (galeri foto, grid dokumen) tetap memakai
     openImagePreview(url) apa adanya. */
  const bukaLama = window.openImagePreview;
  window.openImagePreview = function (url) {
    if (!url) return;
    try {
      buka(url);
      return;
    } catch (e) {
      console.error("[foto] penampil baru gagal, kembali ke yang lama:", e);
      try { if (typeof bukaLama === "function") bukaLama.apply(this, arguments); } catch (e2) {}
    }
  };

  const tutupLama = window.closeImagePreview;
  window.closeImagePreview = function () {
    try { tutup(); } catch (e) {}
    try { if (typeof tutupLama === "function") tutupLama.apply(this, arguments); } catch (e) {}
  };

  window.rkFoto = { buka: buka, tutup: tutup };
})();
