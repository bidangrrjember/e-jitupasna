
/* ══════════════════════════════════════════════════════════════════════
   NOTIFIKASI SATU TEMPAT
   ══════════════════════════════════════════════════════════════════════
   Dua sumber lama dialihkan ke sini:

     showNotification(pesan)  - 52 tempat pemanggilan, dari "Laporan baru
                                masuk" sampai "Bantuan tersimpan".
     bilah #rk-putus-data     - gangguan menarik data dari Apps Script.

   Penyaringan lama tetap berlaku: pesan yang murni keberhasilan
   dibungkam (cuma dicatat ke konsol), dan pesan bernada peringatan
   ditandai merah. Yang menentukan tetap rkSaringNotif, bukan modul ini.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  const MAKS = 3;              // kartu terlihat sekaligus
  const UMUR = 6500;           // lama kartu biasa bertahan (ms)
  const KEPALA = { baru: "Laporan baru", sukses: "Berhasil", info: "Keterangan", galat: "Peringatan" };
  const IKON = { baru: "campaign", sukses: "check_circle", info: "info", galat: "warning" };

  let wadah = null, jamUsia = 0, nomor = 0;
  const kartu = [];            // { id, el, kunci, lahir, tetap, jam }

  const esc = function (t) {
    return String(t == null ? "" : t).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  };

  function tempat() {
    if (wadah && document.body.contains(wadah)) return wadah;
    wadah = document.getElementById("rk-notif");
    if (wadah) return wadah;
    wadah = document.createElement("div");
    wadah.id = "rk-notif";
    wadah.setAttribute("role", "status");
    wadah.setAttribute("aria-live", "polite");
    /* Ditaruh sebagai saudara pita bawah supaya ikut lapisan yang sama;
       kalau belum ada, menempel ke body dan tetap bekerja. */
    const bawah = document.getElementById("rk-bawah");
    if (bawah && bawah.parentNode) bawah.parentNode.insertBefore(wadah, bawah);
    else document.body.appendChild(wadah);
    return wadah;
  }

  /* Tinggi tumpukan diumumkan lewat sifat CSS; tile daftar kerja yang
     membaca sendiri, jadi tidak ada skrip yang mengatur tata letak. */
  function ukur() {
    const w = tempat();
    const t = w.children.length ? Math.round(w.getBoundingClientRect().height) + 10 : 0;
    document.documentElement.style.setProperty("--rk-notif-tinggi", t + "px");
  }

  function usia(lahir) {
    const detik = Math.round((Date.now() - lahir) / 1000);
    if (detik < 45) return "baru saja";
    const menit = Math.round(detik / 60);
    if (menit < 60) return menit + " mnt";
    return Math.round(menit / 60) + " jam";
  }
  function segarkanUsia() {
    kartu.forEach(function (k) {
      const w = k.el.querySelector(".rkn-wkt");
      if (w) w.textContent = usia(k.lahir);
    });
    const perlu = kartu.some(function (k) { return k.tetap; });
    if (!perlu && jamUsia) { clearInterval(jamUsia); jamUsia = 0; }
  }

  function buang(k, segera) {
    const i = kartu.indexOf(k);
    if (i < 0) return;
    kartu.splice(i, 1);
    if (k.jam) clearTimeout(k.jam);
    const pergi = function () { if (k.el.parentNode) k.el.remove(); ukur(); };
    if (segera) { pergi(); return; }
    k.el.classList.add("rkn-pergi");
    setTimeout(pergi, 240);
    /* Diukur ulang lebih awal supaya tile memanjang bersamaan dengan
       kartunya memudar, bukan menunggu sampai kartunya benar-benar pergi. */
    setTimeout(function () {
      const w = tempat();
      let t = 0;
      Array.prototype.forEach.call(w.children, function (el) {
        if (el === k.el) return;
        t += el.getBoundingClientRect().height + 8;
      });
      document.documentElement.style.setProperty("--rk-notif-tinggi", t ? Math.round(t + 2) + "px" : "0px");
    }, 10);
  }

  function tampil(opsi) {
    opsi = opsi || {};
    /* Pencatat riwayat (pusat notifikasi) dapat giliran lebih dulu: ia
       yang menyimpan kabarnya, sekaligus memutuskan boleh tampil di
       layar atau tidak lewat sakelar di lamannya. */
    try {
      if (typeof window.rkNotifCatat === "function" && window.rkNotifCatat(opsi) === false) return null;
    } catch (e) { console.error("[notif] pencatat:", e); }
    const jenis = KEPALA[opsi.jenis] ? opsi.jenis : "info";
    const w = tempat();

    /* Satu kunci hanya boleh punya satu kartu - gangguan server yang
       berulang memperbarui kartunya, tidak menumpuk. */
    if (opsi.kunci) {
      const lama = kartu.filter(function (k) { return k.kunci === opsi.kunci; });
      lama.forEach(function (k) { buang(k, true); });
    }
    while (kartu.length >= MAKS) buang(kartu[0], true);

    const id = "rkn-" + (++nomor);
    const el = document.createElement("div");
    el.className = "rkn-kartu rkn-" + jenis;
    el.dataset.id = id;
    el.innerHTML =
      '<div class="rkn-kep"><span class="material-symbols-outlined" aria-hidden="true">' +
        esc(opsi.ikon || IKON[jenis]) + "</span>" + esc(opsi.kepala || KEPALA[jenis]) +
        '<span class="rkn-wkt">baru saja</span></div>' +
      '<div class="rkn-isi"><span class="rkn-teks"><b>' + esc(opsi.judul || "") + "</b>" +
        (opsi.sub ? '<s class="' + (opsi.mono ? "mono" : "") + '">' + esc(opsi.sub) + "</s>" : "") +
      "</span></div>";

    const isi = el.querySelector(".rkn-isi");
    if (opsi.aksi && opsi.aksi.teks) {
      const tbl = document.createElement("button");
      tbl.type = "button";
      tbl.className = "rkn-aksi";
      tbl.textContent = opsi.aksi.teks;
      tbl.addEventListener("click", function () {
        try { if (typeof opsi.aksi.fn === "function") opsi.aksi.fn(el); } catch (e) { console.error("[notif] aksi:", e); }
      });
      isi.appendChild(tbl);
    } else {
      const tbl = document.createElement("button");
      tbl.type = "button";
      tbl.className = "rkn-tutup";
      tbl.setAttribute("aria-label", "Tutup notifikasi");
      tbl.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">close</span>';
      tbl.addEventListener("click", function () { buang(rekam); });
      isi.appendChild(tbl);
    }

    w.appendChild(el);
    const rekam = { id: id, el: el, kunci: opsi.kunci || "", lahir: Date.now(), tetap: !!opsi.tetap, jam: 0 };
    kartu.push(rekam);
    if (!rekam.tetap) rekam.jam = setTimeout(function () { buang(rekam); }, opsi.umur || UMUR);
    if (rekam.tetap && !jamUsia) jamUsia = setInterval(segarkanUsia, 30000);
    ukur();
    return id;
  }

  function tutup(id) {
    const k = kartu.find(function (x) { return x.id === id; });
    if (k) buang(k);
  }
  function tutupKunci(kunci) {
    kartu.filter(function (k) { return k.kunci === kunci; }).forEach(function (k) { buang(k); });
  }

  window.rkNotif = { tampil: tampil, tutup: tutup, tutupKunci: tutupKunci,
    jumlah: function () { return kartu.length; } };

  /* ── pesan sehari-hari dialihkan ke sini ──
     Kalimatnya satu baris utuh, jadi dipecah di ": " pertama supaya
     bagian depannya jadi judul - "Laporan baru masuk: Fredy Eka Martha"
     terbaca jauh lebih enak begitu. */
  function pecah(teks) {
    const i = teks.indexOf(": ");
    if (i > 0 && i <= 42 && i < teks.length - 2) {
      return { judul: teks.slice(0, i), sub: teks.slice(i + 2) };
    }
    return { judul: teks, sub: "" };
  }
  function jenisDari(teks) {
    try { if (window.rkSaringNotif && window.rkSaringNotif.peringatan(teks)) return "galat"; } catch (e) {}
    if (/laporan baru/i.test(teks)) return "baru";
    if (/tersimpan|tersalin|berhasil|diperbarui|diekspor|disesuaikan|diarahkan|ditimpa/i.test(teks)) return "sukses";
    return "info";
  }
  function pasangPesan() {
    if (typeof window.showNotification !== "function") return false;
    if (window.showNotification.__rkn) return true;
    const asli = window.showNotification;
    const baru = function (pesan, opsi) {
      const teks = String(pesan == null ? "" : pesan).trim();
      if (!teks) return;
      const tambah = (opsi && typeof opsi === "object") ? opsi : {};
      /* Penyaring lama tetap yang memutuskan: pesan yang murni
         keberhasilan dibungkam, jejaknya cukup di konsol. */
      try {
        if (window.rkSaringNotif && window.rkSaringNotif.berhasil(teks)) {
          console.log("[pesan] berhasil, tidak ditampilkan: " + teks);
          /* Tidak menginterupsi layar, tapi tetap tercatat - laman
             notifikasi justru tempat mencari kabar seperti ini nanti. */
          const q = pecah(teks);
          if (typeof window.rkNotifCatat === "function") {
            window.rkNotifCatat({ jenis: "sukses", judul: q.judul, sub: q.sub, lapor: tambah.lapor });
          }
          return;
        }
      } catch (e) {}
      const p = pecah(teks);
      tampil({ jenis: jenisDari(teks), judul: p.judul, sub: p.sub, lapor: tambah.lapor });
    };
    baru.__rkn = true;
    baru.__asli = asli;
    window.showNotification = baru;
    return true;
  }
  if (!pasangPesan()) window.addEventListener("load", pasangPesan);
})();
