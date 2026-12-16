
/* Loncatan bagian, penanda bagian aktif, dan nama berkas terpilih. */
(function () {
  const fv = document.getElementById("form-view");
  const form = document.getElementById("assessmentForm");
  if (!fv || !form) return;
  const tombol = Array.from(fv.querySelectorAll(".rkf-loncat button[data-ke]"));
  const bagian = Array.from(fv.querySelectorAll(".rkf-bagian"));

  tombol.forEach(function (b) {
    b.addEventListener("click", function () {
      const s = document.getElementById(b.dataset.ke);
      if (s) s.scrollIntoView({ block: "start" });
    });
  });

  function tandai() {
    if (!bagian.length) return;
    let aktif = bagian[0].id;
    // Tinggi kepala berubah menurut lebar layar (keterangannya bisa terlipat),
    // jadi diukur, bukan ditebak - dipakai juga sebagai scroll-margin bagian.
    const kepala = fv.querySelector(".rkf-kep");
    const tinggi = kepala ? kepala.offsetHeight : 118;
    fv.style.setProperty("--rkf-kepala", tinggi + "px");
    const batas = fv.getBoundingClientRect().top + tinggi + 48;
    bagian.forEach(function (s) { if (s.getBoundingClientRect().top <= batas) aktif = s.id; });
    if (fv.scrollTop + fv.clientHeight >= fv.scrollHeight - 4) aktif = bagian[bagian.length - 1].id;
    tombol.forEach(function (b) {
      const ini = b.dataset.ke === aktif;
      if (ini && b.getAttribute("aria-current") !== "true") {
        // di layar sempit deretan chip menggulir mendatar - bawa yang aktif ke tampilan
        const nav = b.parentElement;
        if (nav && nav.scrollWidth > nav.clientWidth) {
          nav.scrollLeft = b.offsetLeft - (nav.clientWidth - b.offsetWidth) / 2;
        }
      }
      b.setAttribute("aria-current", String(ini));
    });
  }
  let jadwal = 0;
  fv.addEventListener("scroll", function () {
    if (jadwal) return;
    jadwal = requestAnimationFrame(function () { jadwal = 0; tandai(); });
  }, { passive: true });
  tandai();

  /* ── bagian 08 Berkas ──────────────────────────────────────────────
     Satu pintu masuk: golongan dipilih lewat pil, fotonya boleh dijatuhkan
     atau dipilih, lalu tampil sebagai pratinjau yang bisa dibuang satu-satu.
     Sumber kebenarannya tetap <input type="file"> yang sama seperti dulu -
     id-nya tidak berubah, dan isinya ditulis ulang lewat DataTransfer -
     supaya jalur kirim formulir tidak perlu diubah sama sekali. */
  (function () {
    const JEN = {
      dokumentasi: { id: "filesDokumentasi", nama: "Kerusakan", panjang: "foto kerusakan", maks: 8 },
      identitas:   { id: "filesIdentitas",  nama: "KTP / KK",  panjang: "foto KTP/KK",    maks: 4 },
      kegiatan:    { id: "filesKegiatan",   nama: "Kegiatan",  panjang: "foto kegiatan",  maks: 4 }
    };
    const URUT = ["dokumentasi", "identitas", "kegiatan"];
    const $ = function (x) { return document.getElementById(x); };
    const esc = function (v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
    const kabar = function (t) { try { if (typeof showNotification === "function") showNotification(t); } catch (e) {} };
    if (!$("rkb-daftar")) return;

    let aktif = "dokumentasi";
    const simpan = { dokumentasi: [], identitas: [], kegiatan: [] };
    let alamat = [];   /* object URL yang sedang dipakai pratinjau */

    function tulisInput(j) {
      const e = $(JEN[j].id);
      if (!e) return;
      try {
        const dt = new DataTransfer();
        simpan[j].forEach(function (f) { dt.items.add(f); });
        e.files = dt.files;
      } catch (err) { console.warn("[berkas] DataTransfer:", err.message); }
    }
    function tambah(j, berkas) {
      const semua = Array.prototype.slice.call(berkas || []);
      const masuk = semua.filter(function (f) { return /^image\//.test(f.type); });
      const ditolak = semua.length - masuk.length;
      const sisa = Math.max(0, JEN[j].maks - simpan[j].length);
      const ambil = masuk.slice(0, sisa);
      if (ambil.length) simpan[j] = simpan[j].concat(ambil);
      /* Selalu ditulis ulang - termasuk saat tidak ada yang diterima -
         supaya berkas yang ditolak tidak tertinggal di dalam input. */
      tulisInput(j);
      gambar();
      if (!masuk.length && ditolak) kabar("Yang bisa dimasukkan ke sini hanya foto (JPG/PNG).");
      else if (masuk.length && !sisa) kabar(JEN[j].nama + " sudah " + JEN[j].maks + " foto - buang dulu salah satunya.");
      else if (masuk.length > ambil.length) kabar("Hanya " + ambil.length + " foto yang masuk; batas " + JEN[j].nama + " " + JEN[j].maks + " foto.");
      else if (ditolak) kabar(ditolak + " berkas dilewati karena bukan foto.");
    }
    function hapus(j, i) {
      if (!JEN[j] || !simpan[j][i]) return;
      simpan[j].splice(i, 1);
      tulisInput(j);
      gambar();
    }
    function jenis(tombol) {
      const j = tombol.getAttribute("data-jenis");
      if (JEN[j]) { aktif = j; gambar(); }
    }
    function bukaPdf() { const e = $("fileDisposisi"); if (e) e.click(); }
    function hapusPdf() {
      const e = $("fileDisposisi");
      if (!e) return;
      try { e.value = ""; } catch (err) {}
      gambar();
    }

    function gambar() {
      alamat.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} });
      alamat = [];
      document.querySelectorAll(".rkb-pil button").forEach(function (b) {
        const j = b.getAttribute("data-jenis"), n = (simpan[j] || []).length, on = j === aktif;
        b.classList.toggle("pilih", on);
        b.classList.toggle("ada", n > 0);
        b.setAttribute("aria-selected", on ? "true" : "false");
        const i = b.querySelector("i");
        if (i) i.textContent = n + "/" + JEN[j].maks;
      });
      const tombol = $("rkb-pilih");
      if (tombol) tombol.textContent = "Pilih " + JEN[aktif].panjang;
      const wadah = $("rkb-daftar");
      if (wadah) {
        let h = "";
        URUT.forEach(function (j) {
          const a = simpan[j];
          if (!a.length) return;
          h += '<div class="rkb-gol"><div class="rkb-gol-kep"><b>' + esc(JEN[j].nama) + "</b><i>" +
            a.length + " foto" + (j === "dokumentasi" ? " &middot; masuk laporan PDF" : "") + "</i></div>" +
            '<div class="rkb-deret">';
          a.forEach(function (f, i) {
            const u = URL.createObjectURL(f);
            alamat.push(u);
            h += '<span class="rkb-mini"><img src="' + u + '" alt="' + esc(f.name) + '">' +
              '<span class="rkb-no">' + (i + 1) + "</span>" +
              '<button type="button" class="rkb-x" title="Buang ' + esc(f.name) + '" aria-label="Buang ' + esc(f.name) + '"' +
              ' onclick="rkFormBerkas.hapus(\'' + j + "', " + i + ')"><span class="material-symbols-outlined">close</span></button></span>';
          });
          h += "</div></div>";
        });
        wadah.innerHTML = h;
      }
      const pdf = $("rkb-pdf"), ep = $("fileDisposisi");
      const fp = ep && ep.files && ep.files[0];
      if (pdf) {
        pdf.innerHTML = '<div class="rkb-gol-kep"><b>Laporan Kejadian</b><i>PDF &middot; opsional</i></div>' +
          (fp
            ? '<span class="rkb-cip"><span class="material-symbols-outlined">description</span>' +
              '<span class="nm">' + esc(fp.name) + '</span>' +
              '<button type="button" title="Buang berkas" aria-label="Buang berkas" onclick="rkFormBerkas.hapusPdf()">' +
              '<span class="material-symbols-outlined">close</span></button></span>'
            : '<button type="button" class="rkb-tombol kecil" onclick="rkFormBerkas.bukaPdf()">' +
              '<span class="material-symbols-outlined">upload_file</span> Pilih berkas PDF</button>');
      }
    }

    /* Dialog berkas hanya mengganti isi input, tidak menambah - maka
       isinya dibaca lalu digabung ke simpanan, baru ditulis balik. */
    URUT.forEach(function (j) {
      const e = $(JEN[j].id);
      if (!e) return;
      e.addEventListener("change", function () {
        const baru = Array.prototype.slice.call(this.files || []);
        tambah(j, baru);
      });
    });
    const ep = $("fileDisposisi");
    if (ep) ep.addEventListener("change", gambar);

    const pilih = $("rkb-pilih");
    if (pilih) pilih.addEventListener("click", function (e) { e.stopPropagation(); const t = $(JEN[aktif].id); if (t) t.click(); });
    const lempar = $("rkb-lempar");
    if (lempar) {
      lempar.addEventListener("click", function () { const t = $(JEN[aktif].id); if (t) t.click(); });
      ["dragenter", "dragover"].forEach(function (n) {
        lempar.addEventListener(n, function (e) { e.preventDefault(); lempar.classList.add("sambut"); });
      });
      ["dragleave", "dragend"].forEach(function (n) {
        lempar.addEventListener(n, function () { lempar.classList.remove("sambut"); });
      });
      lempar.addEventListener("drop", function (e) {
        e.preventDefault();
        lempar.classList.remove("sambut");
        if (e.dataTransfer && e.dataTransfer.files) tambah(aktif, e.dataTransfer.files);
      });
    }
    form.addEventListener("reset", function () {
      setTimeout(function () {
        URUT.forEach(function (j) { simpan[j] = []; tulisInput(j); });
        aktif = "dokumentasi";
        gambar();
      }, 0);
    });
    /* BUKAN "rkBerkas": nama itu sudah dipakai modul tata letak berkas. */
    window.rkFormBerkas = { jenis: jenis, hapus: hapus, bukaPdf: bukaPdf, hapusPdf: hapusPdf, gambar: gambar };
    gambar();
  })();

  // Tiap kali formulir dibuka, mulai dari bagian pertama
  const asli = window.toggleFormView;
  if (typeof asli === "function") {
    window.toggleFormView = function () {
      const r = asli.apply(this, arguments);
      setTimeout(function () {
        if (!fv.classList.contains("hidden")) {
          fv.style.scrollBehavior = "auto"; fv.scrollTop = 0; fv.style.scrollBehavior = "";
          tandai();
        }
      }, 330);
      return r;
    };
  }
})();
