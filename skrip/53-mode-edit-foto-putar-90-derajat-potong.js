
/* ══════════════════════════════════════════════════════════════════════
   MODE EDIT FOTO - putar 90 derajat & potong
   ══════════════════════════════════════════════════════════════════════
   Kenapa bitanya diminta dari server, bukan dibaca dari gambar yang sudah
   tampil di layar: foto Drive disajikan TANPA izin CORS (diuji langsung -
   drive.google.com dan lh3.googleusercontent.com dua-duanya menolak,
   sementara tile.openstreetmap.org mengizinkan). Gambarnya boleh DIGAMBAR
   ke kanvas, tapi kanvasnya jadi ternoda dan toBlob() melempar galat.
   Jadi tidak ada jalan memutar-potong di peramban dari url Drive langsung.

   Dua aksi GAS yang dipakai - keduanya harus ada di GAS GABUNGAN:

     { action: "bacaFoto", laporanId, url }
       -> { status:"success", data:{ fileData: <base64 tanpa awalan>,
                                     fileType: "image/jpeg", fileName } }

     { action: "gantiFoto", laporanId, url, fileData, fileType, fileName }
       -> { status:"success", data:{ photos, fotoIdentitas, fotoKegiatan } }

   gantiFoto sengaja SATU aksi, bukan unggah-lalu-hapus: kalau dipisah,
   foto hasil edit masuk ke ujung daftar dan urutannya di halaman
   dokumentasi berubah - dan ada jeda saat keduanya ada atau tidak ada
   sama sekali. Satu aksi menukar di tempat.
   ══════════════════════════════════════════════════════════════════════ */
window.rkEditFoto = (function () {
  const SUDUT = ["nw", "ne", "sw", "se"];
  const NISBAH = [["bebas", "Bebas", null], ["4:3", "4:3", 4 / 3], ["1:1", "1:1", 1]];
  let el = null, gbr = null, tirai = null, panggung = null, bingkai = null;
  let asli = null;              /* Image sumber, dari data URI */
  let rot = 0, nisbah = 4 / 3;  /* potongan bawaan lanskap - bingkai laporan memang lanskap */
  let potong = null;            /* {x,y,w,h} dalam piksel gambar TERPUTAR */
  let opsi = null, sibuk = false;

  const alamat = function () {
    try { if (typeof DATA_URL === "string" && DATA_URL) return DATA_URL; } catch (e) {}
    return null;
  };
  /* ukuran gambar sesudah diputar */
  function ukuranPutar() {
    if (!asli) return { w: 0, h: 0 };
    return (rot % 180 === 0) ? { w: asli.naturalWidth, h: asli.naturalHeight }
                             : { w: asli.naturalHeight, h: asli.naturalWidth };
  }
  /* kanvas berisi gambar utuh yang sudah diputar */
  function kanvasPutar() {
    const u = ukuranPutar();
    const c = document.createElement("canvas");
    c.width = u.w; c.height = u.h;
    const k = c.getContext("2d");
    k.translate(u.w / 2, u.h / 2);
    k.rotate(rot * Math.PI / 180);
    k.drawImage(asli, -asli.naturalWidth / 2, -asli.naturalHeight / 2);
    return c;
  }
  /* potongan terbesar yang muat, di tengah, menuruti nisbah */
  function potongBawaan() {
    const u = ukuranPutar();
    if (!nisbah) return { x: 0, y: 0, w: u.w, h: u.h };
    let w = u.w, h = w / nisbah;
    if (h > u.h) { h = u.h; w = h * nisbah; }
    return { x: Math.round((u.w - w) / 2), y: Math.round((u.h - h) / 2),
             w: Math.round(w), h: Math.round(h) };
  }
  function skala() {
    const u = ukuranPutar();
    return u.w ? gbr.clientWidth / u.w : 1;
  }
  function gambarTirai() {
    if (!potong) return;
    const sk = skala();
    tirai.style.left = Math.round(potong.x * sk) + "px";
    tirai.style.top = Math.round(potong.y * sk) + "px";
    tirai.style.width = Math.round(potong.w * sk) + "px";
    tirai.style.height = Math.round(potong.h * sk) + "px";
    const ket = el.querySelector(".ef-ket");
    if (ket) ket.textContent = "Hasil: " + potong.w + " \u00d7 " + potong.h + " piksel" +
      (potong.w >= potong.h ? " (lanskap)" : " (potret)");
  }
  function pasangGambar() {
    const c = kanvasPutar();
    gbr.src = c.toDataURL("image/png");
    gbr.onload = function () { potong = potongBawaan(); gambarTirai(); };
  }

  /* ── seret: badan kotak atau salah satu sudutnya ── */
  function pasangSeret() {
    let mode = null, awal = null, mulai = null;
    tirai.addEventListener("pointerdown", function (e) {
      const h = e.target.closest("i[data-sudut]");
      mode = h ? h.getAttribute("data-sudut") : "geser";
      awal = { x: e.clientX, y: e.clientY };
      mulai = Object.assign({}, potong);
      tirai.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    tirai.addEventListener("pointermove", function (e) {
      if (!mode || !mulai) return;
      const sk = skala(), u = ukuranPutar();
      const dx = (e.clientX - awal.x) / sk, dy = (e.clientY - awal.y) / sk;
      let p = Object.assign({}, mulai);
      if (mode === "geser") {
        p.x = Math.min(u.w - p.w, Math.max(0, mulai.x + dx));
        p.y = Math.min(u.h - p.h, Math.max(0, mulai.y + dy));
      } else {
        const kiri = mode === "nw" || mode === "sw", atas = mode === "nw" || mode === "ne";
        let w = mulai.w + (kiri ? -dx : dx);
        let h = nisbah ? w / nisbah : mulai.h + (atas ? -dy : dy);
        w = Math.max(40, w); h = Math.max(40, h);
        if (nisbah) w = h * nisbah;
        p.x = kiri ? mulai.x + mulai.w - w : mulai.x;
        p.y = atas ? mulai.y + mulai.h - h : mulai.y;
        p.w = w; p.h = h;
        /* ditahan di dalam gambar - memotong di luar bingkai cuma
           menghasilkan pinggiran kosong di laporan */
        if (p.x < 0) { p.w += p.x; p.x = 0; if (nisbah) p.h = p.w / nisbah; }
        if (p.y < 0) { p.h += p.y; p.y = 0; if (nisbah) p.w = p.h * nisbah; }
        if (p.x + p.w > u.w) { p.w = u.w - p.x; if (nisbah) p.h = p.w / nisbah; }
        if (p.y + p.h > u.h) { p.h = u.h - p.y; if (nisbah) p.w = p.h * nisbah; }
      }
      potong = { x: Math.round(p.x), y: Math.round(p.y),
                 w: Math.round(p.w), h: Math.round(p.h) };
      gambarTirai();
    });
    const lepas = function () { mode = null; mulai = null; };
    tirai.addEventListener("pointerup", lepas);
    tirai.addEventListener("pointercancel", lepas);
  }

  function bangun() {
    el = document.createElement("div");
    el.id = "rk-ef";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", "Putar dan potong foto");
    el.innerHTML =
      '<div class="ef-kep"><span class="material-symbols-outlined" aria-hidden="true">crop_rotate</span>' +
        "<b></b>" +
        '<button type="button" class="ef-tutup" aria-label="Tutup">' +
          '<span class="material-symbols-outlined" aria-hidden="true">close</span></button></div>' +
      '<div class="ef-panggung"><div class="ef-bingkai" hidden>' +
        '<img class="ef-gbr" alt="">' +
        '<div class="ef-tirai">' + SUDUT.map(function (k) {
          return '<i data-sudut="' + k + '"></i>'; }).join("") + "</div>" +
      '</div><div class="ef-muat">Mengambil foto dari server\u2026</div></div>' +
      '<div class="ef-kaki">' +
        '<div class="ef-grup">' +
          '<button type="button" data-putar="-90"><span class="material-symbols-outlined">rotate_left</span>Kiri</button>' +
          '<button type="button" data-putar="90"><span class="material-symbols-outlined">rotate_right</span>Kanan</button>' +
        "</div>" +
        '<div class="ef-grup">' + NISBAH.map(function (n) {
          return '<button type="button" data-nisbah="' + n[0] + '"' +
            (n[2] === 4 / 3 ? ' aria-pressed="true"' : ' aria-pressed="false"') + ">" + n[1] + "</button>";
        }).join("") + "</div>" +
        '<button type="button" class="ef-simpan" disabled>' +
          '<span class="material-symbols-outlined" aria-hidden="true">check</span>Simpan &amp; ganti</button>' +
        '<p class="ef-ket"></p>' +
      "</div>";
    document.body.appendChild(el);
    gbr = el.querySelector(".ef-gbr");
    tirai = el.querySelector(".ef-tirai");
    panggung = el.querySelector(".ef-panggung");
    bingkai = el.querySelector(".ef-bingkai");

    el.querySelector(".ef-tutup").addEventListener("click", tutup);
    el.addEventListener("keydown", function (e) { if (e.key === "Escape") tutup(); });
    el.querySelectorAll("button[data-putar]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (!asli) return;
        rot = (rot + parseInt(b.getAttribute("data-putar"), 10) + 360) % 360;
        pasangGambar();
      });
    });
    el.querySelectorAll("button[data-nisbah]").forEach(function (b) {
      b.addEventListener("click", function () {
        const n = NISBAH.find(function (x) { return x[0] === b.getAttribute("data-nisbah"); });
        nisbah = n ? n[2] : null;
        el.querySelectorAll("button[data-nisbah]").forEach(function (x) {
          x.setAttribute("aria-pressed", x === b ? "true" : "false");
        });
        potong = potongBawaan();
        gambarTirai();
      });
    });
    el.querySelector(".ef-simpan").addEventListener("click", simpan);
    window.addEventListener("resize", gambarTirai);
    pasangSeret();
  }

  /* Jawaban dibaca sebagai TEKS dulu, baru diurai.

     Apps Script membalas HALAMAN HTML - bukan JSON - setiap kali kodenya
     melempar galat atau deployment-nya belum diperbarui. Kalau langsung
     dipanggil res.json(), yang muncul ke petugas cuma
     "Unexpected token '<', \"<!DOCTYPE\"... is not valid JSON":
     benar secara teknis, tapi tidak memberi tahu apa pun tentang apa yang
     harus dibetulkan. Di sini halaman itu dikenali dan diterjemahkan. */
  async function jawabJson(res) {
    const teks = await res.text();
    try {
      return JSON.parse(teks);
    } catch (e) {
      if (/^\s*<(!doctype|html)/i.test(teks)) {
        /* Apps Script menaruh pesan galatnya di dalam halaman itu -
           diambil supaya tidak hilang. */
        const inti = teks.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
        const petik = inti.slice(0, 160);
        throw new Error("Server menjawab halaman HTML, bukan data. " +
          "Paling sering karena GAS belum di-deploy ulang sesudah aksi baru " +
          "ditambahkan, atau ada galat di GAS." +
          (petik ? " Kata servernya: " + petik : ""));
      }
      throw new Error("Jawaban server tidak terbaca: " + teks.slice(0, 120));
    }
  }

  /* pesan yang jujur saat GAS-nya belum punya aksinya - sama bentuknya
     dengan pindah & hapus foto */
  function pesanAksi(j, nama) {
    const p = (j && j.message) || "Tidak ada jawaban dari server.";
    return /tidak dikenal/i.test(p)
      ? "Server belum mendukung " + nama + " foto. Deploy ulang GAS GABUNGAN."
      : p;
  }

  async function ambil() {
    const url = alamat();
    if (!url) throw new Error("Alamat server tidak diketahui.");
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "bacaFoto", laporanId: opsi.laporanId, url: opsi.url }) });
    const j = await jawabJson(res);
    if (!j || j.status !== "success" || !j.data || !j.data.fileData) throw new Error(pesanAksi(j, "baca"));
    return j.data;
  }

  async function simpan() {
    if (sibuk || !asli || !potong) return;
    sibuk = true;
    const tombol = el.querySelector(".ef-simpan");
    tombol.disabled = true;
    const semula = tombol.innerHTML;
    tombol.innerHTML = '<span class="material-symbols-outlined">hourglass_top</span>Menyimpan\u2026';
    try {
      const sumber = kanvasPutar();
      const c = document.createElement("canvas");
      c.width = potong.w; c.height = potong.h;
      c.getContext("2d").drawImage(sumber, potong.x, potong.y, potong.w, potong.h,
        0, 0, potong.w, potong.h);
      const data = c.toDataURL("image/jpeg", 0.92).split(",")[1];
      const res = await fetch(alamat(), { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "gantiFoto", laporanId: opsi.laporanId, url: opsi.url,
          fileData: data, fileType: "image/jpeg",
          fileName: (opsi.nama ? String(opsi.nama).replace(/[^\w\s-]/g, "").trim().slice(0, 40) : "foto") +
            " (diedit).jpg" }) });
      const j = await jawabJson(res);
      if (!j || j.status !== "success" || !j.data) throw new Error(pesanAksi(j, "ganti"));
      if (typeof opsi.selesai === "function") opsi.selesai(j.data);
      try { showNotification("Foto diganti dengan hasil edit. Berkas lama dipindah ke Sampah Drive."); } catch (e) {}
      tutup();
    } catch (e) {
      try { customAlert("Foto belum diganti: " + e.message, "error"); }
      catch (x) { alert("Foto belum diganti: " + e.message); }
      tombol.innerHTML = semula;
      tombol.disabled = false;
    }
    sibuk = false;
  }

  async function buka(o) {
    if (!el) bangun();
    opsi = o || {};
    asli = null; rot = 0; nisbah = 4 / 3; potong = null; sibuk = false;
    el.querySelector(".ef-kep b").textContent = opsi.nama ? "Foto " + opsi.nama : "Foto laporan";
    el.querySelectorAll("button[data-nisbah]").forEach(function (x) {
      x.setAttribute("aria-pressed", x.getAttribute("data-nisbah") === "4:3" ? "true" : "false");
    });
    el.querySelector(".ef-simpan").disabled = true;
    el.querySelector(".ef-ket").textContent = "";
    bingkai.hidden = true;
    const muat = el.querySelector(".ef-muat");
    muat.hidden = false;
    muat.textContent = "Mengambil foto dari server\u2026";
    el.classList.add("tampil");
    el.querySelector(".ef-tutup").focus();
    try {
      const d = await ambil();
      await new Promise(function (ok, gagal) {
        const im = new Image();
        im.onload = function () { asli = im; ok(); };
        im.onerror = function () { gagal(new Error("Foto tidak bisa dibaca.")); };
        im.src = "data:" + (d.fileType || "image/jpeg") + ";base64," + d.fileData;
      });
      muat.hidden = true;
      bingkai.hidden = false;
      pasangGambar();
      el.querySelector(".ef-simpan").disabled = false;
    } catch (e) {
      muat.textContent = e.message;
    }
  }

  function tutup() {
    if (!el) return;
    el.classList.remove("tampil");
    asli = null; potong = null; opsi = null;
  }

  return { buka: buka, tutup: tutup,
    keadaan: function () {
      return { terbuka: !!el && el.classList.contains("tampil"), rot: rot,
        nisbah: nisbah, potong: potong ? Object.assign({}, potong) : null,
        ukuran: ukuranPutar() };
    } };
})();
