
/* =========================================================================
   HAPUS LAPORAN DARI DASBOR
   =========================================================================
   Satu-satunya jalur di aplikasi yang membuang data. Dibuat berlapis, dan
   lapisan yang sesungguhnya ada di SERVER - yang di sini hanya membuat
   akibatnya terlihat sebelum diputuskan:

     · pratinjau dulu, baru tombol hapus ada
     · nama KK diketik ulang; server mencocokkannya dengan isi sel, bukan
       dengan yang dikirim dari sini
     · tombolnya mati sampai namanya cocok

   Sengaja TIDAK lewat antrean luring: kiriman yang gagal lalu dicoba ulang
   sendiri di belakang layar tidak pantas untuk penghapusan.
   ========================================================================= */
(function () {
  "use strict";
  var tirai = null, sasaran = null, ringkas = null, sibuk = false;

  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function angka(n) {
    var x = Number(n);
    return isFinite(x) ? x.toLocaleString("id-ID") : String(n);
  }
  function samaNama(a, b) {
    var n = function (x) { return String(x == null ? "" : x).replace(/\s+/g, " ").trim().toLowerCase(); };
    return n(a) !== "" && n(a) === n(b);
  }

  function rangka() {
    if (tirai) return;
    tirai = document.createElement("div");
    tirai.id = "rkh-tirai";
    tirai.hidden = true;
    tirai.setAttribute("role", "dialog");
    tirai.setAttribute("aria-modal", "true");
    tirai.setAttribute("aria-label", "Hapus laporan");
    document.body.appendChild(tirai);
    tirai.addEventListener("click", function (e) {
      if (e.target === tirai && !sibuk) tutup();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && tirai && !tirai.hidden && !sibuk) tutup();
    });
  }

  function tutup() {
    if (!tirai) return;
    tirai.hidden = true;
    tirai.innerHTML = "";
    sasaran = null; ringkas = null;
  }

  /* Kolom tautan berkas, sama persis dengan KOLOM_TAUTAN_BERKAS_ di GAS. */
  var KOLOM_BERKAS = ["linkDokumentasi", "linkDisposisi", "linkSerahTerima", "linkMonitoring",
                      "linkFotoIdentitas", "linkFotoKegiatan", "linkLaporan",
                      "linkDokSerahTerima", "linkDokMonitoring"];

  function ringkasLokal(it) {
    var ada = function (v) { return !!v && v !== "-" && String(v).trim() !== ""; };
    var berkas = 0;
    KOLOM_BERKAS.forEach(function (k) {
      if (!ada(it[k])) return;
      berkas += String(it[k]).split(",").map(function (x) { return x.trim(); }).filter(Boolean).length;
    });
    var bantuan = [];
    if (it.bantuan && typeof it.bantuan === "object") {
      Object.keys(it.bantuan).forEach(function (k) {
        var n = parseFloat(it.bantuan[k]);
        if (n > 0) bantuan.push({ nama: k, jumlah: n });
      });
    }
    return {
      timestamp: it.timestamp,
      nama: it.nama || "", desa: it.desakelurahan || "",
      kec: it.kec || "", bencana: it.bencana || "",
      berkas: berkas, bantuan: bantuan,
      /* satu laporan = satu catatan pengeluaran (lihat sinkronStokLaporan_) */
      penyaluran: bantuan.length ? 1 : 0,
      folder: ""
    };
  }

  /* Nama laporan dipakai sebagai kata kunci konfirmasi. Kalau laporannya
     tidak punya nama, tidak ada yang bisa diketik - dipakai kata HAPUS. */
  function kunciKonfirmasi(r) {
    var n = String(r && r.nama != null ? r.nama : "").trim();
    return (n && n !== "-") ? n : "HAPUS";
  }

  function gambar() {
    var r = ringkas;
    var kunciKetik = kunciKonfirmasi(r);
    var lokasi = [r.desa, r.kec].filter(function (x) { return x && x !== "-"; }).join(", ");
    var akibat = [];
    if (r.berkas) {
      akibat.push(["folder_open", r.berkas + " berkas" +
        (r.folder ? ' — folder <b>"' + esc(r.folder) + '"</b> dipindah ke Sampah Drive' : " ikut dibuang")]);
    }
    if (r.penyaluran) akibat.push(["local_shipping", r.penyaluran + " catatan penyaluran bantuan dihapus dari riwayat"]);
    if (r.bantuan && r.bantuan.length) akibat.push(["inventory_2", r.bantuan.length + " jenis bantuan dikembalikan ke stok gudang"]);
    if (!akibat.length) akibat.push(["info", "Laporan ini tidak punya berkas maupun catatan bantuan."]);

    var stok = (r.bantuan && r.bantuan.length)
      ? '<span class="rkh-alis">Kembali ke stok</span><div class="rkh-stok">' +
          r.bantuan.map(function (b) {
            return "<div><span>" + esc(b.nama) + "</span><b>+" + angka(b.jumlah) + "</b></div>";
          }).join("") + "</div>"
      : "";

    tirai.innerHTML =
      '<div class="rkh-kotak">' +
        '<div class="rkh-kep"><span class="material-symbols-outlined">delete_forever</span>' +
          "<div><h3>Hapus laporan</h3><s>Tidak bisa dibatalkan dari aplikasi</s></div></div>" +
        '<div class="rkh-sasaran"><b>' + esc(r.nama || "-") + "</b><s>" +
          esc([lokasi, r.bencana].filter(Boolean).join(" · ") || "-") + "</s></div>" +
        '<span class="rkh-alis">Yang ikut terhapus</span>' +
        '<ul class="rkh-daftar">' + akibat.map(function (a) {
          return '<li><span class="material-symbols-outlined">' + a[0] + "</span><span>" + a[1] + "</span></li>";
        }).join("") + "</ul>" +
        stok +
        '<p class="rkh-ingat">Folder bisa dipulihkan dari Sampah Drive selama 30 hari. ' +
          "Stok yang sudah dikembalikan <b>tidak</b> ikut batal kalau foldernya dipulihkan — itu harus dibetulkan manual.</p>" +
        '<label class="rkh-ketik"><span>Ketik <b>' + esc(kunciKetik) + "</b> untuk mengonfirmasi</span>" +
          '<input type="text" id="rkh-isian" autocomplete="off" spellcheck="false" placeholder="Ketik persis seperti di atas"></label>' +
        '<div class="rkh-kaki">' +
          '<button type="button" class="rkh-batal" data-h="batal">Batal</button>' +
          '<button type="button" class="rkh-ya" data-h="ya" disabled>Hapus laporan</button>' +
        "</div>" +
      "</div>";

    var isian = tirai.querySelector("#rkh-isian");
    var ya = tirai.querySelector('[data-h="ya"]');
    isian.addEventListener("input", function () { ya.disabled = !samaNama(isian.value, kunciKetik); });
    isian.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !ya.disabled) { e.preventDefault(); jalankan(); }
    });
    tirai.querySelector('[data-h="batal"]').addEventListener("click", tutup);
    ya.addEventListener("click", jalankan);
    setTimeout(function () { try { isian.focus(); } catch (e) {} }, 60);
  }

  function kirim(muatan) {
    return fetch(DATA_URL, {
      method: "POST",
      redirect: "follow",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(muatan)
    }).then(function (res) { return res.text(); }).then(function (teks) {
      var h;
      try { h = JSON.parse(teks); } catch (e) { throw new Error("Balasan server tidak terbaca."); }
      if (h.status !== "sukses") throw new Error(h.message || "Server menolak permintaan.");
      return h;
    });
  }

  function jalankan() {
    if (sibuk || !ringkas || !sasaran) return;
    var isian = tirai.querySelector("#rkh-isian");
    var ya = tirai.querySelector('[data-h="ya"]');
    var batal = tirai.querySelector('[data-h="batal"]');
    sibuk = true;
    ya.disabled = true; batal.disabled = true; isian.disabled = true;
    ya.textContent = "Menghapus…";

    kirim({
      mode: "hapusLaporan",
      laporanId: sasaran.timestamp,
      nama: ringkas.nama,
      konfirmasi: isian.value,
      operator: (window.rkPengaturan && rkPengaturan.semua && rkPengaturan.semua().operator) || "Admin"
    }).then(function (h) {
      sibuk = false;
      tutup();
      try { closeSidebar(); } catch (e) {}
      var r = h.ringkas || {};
      var ekor = [];
      if (r.berkas) ekor.push(r.berkas + " berkas ke Sampah Drive");
      if (r.penyaluran) ekor.push(r.penyaluran + " catatan penyaluran dihapus");
      if (r.bantuan && r.bantuan.length) ekor.push(r.bantuan.length + " jenis bantuan kembali ke stok");
      showNotification('Laporan "' + (r.nama || "") + '" dihapus.' + (ekor.length ? " " + ekor.join(", ") + "." : ""));
      try { window.__rkTarikPaksa = true; fetchData(); } catch (e) {}
    }).catch(function (e) {
      sibuk = false;
      if (tirai && !tirai.hidden) {
        ya.disabled = false; batal.disabled = false; isian.disabled = false;
        ya.textContent = "Hapus laporan";
      }
      try { customAlert(e.message || "Gagal menghapus laporan.", "error"); } catch (x) {}
    });
  }

  function buka(idx) {
    if (typeof isLoggedIn === "undefined" || !isLoggedIn) return;
    var daftar = [];
    try { if (typeof allData !== "undefined" && Array.isArray(allData)) daftar = allData; } catch (e) {}
    var it = daftar.filter(function (x) { return String(x.idx) === String(idx); })[0];
    if (!it) { try { customAlert("Laporan tidak ditemukan.", "error"); } catch (e) {} return; }
    sasaran = it; sibuk = false;
    /* Dihitung setempat supaya dialognya terbuka seketika - lihat catatan
       tentang antrean satu jalur di atas. Penjaganya tetap di server. */
    ringkas = ringkasLokal(it);
    rangka();
    tirai.hidden = false;
    gambar();
  }

  window.rkHapusLaporan = { buka: buka, tutup: tutup };
})();
