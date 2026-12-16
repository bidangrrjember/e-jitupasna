
(function () {
  "use strict";
  const $ = function (id) { return document.getElementById(id); };
  const KOLOM = {
    kerusakanPondasi: "Kerusakan Pondasi", kerusakanRangkaStruktur: "Kerusakan Rangka Struktur",
    kerusakanRangkaAtap: "Kerusakan Rangka Atap", kerusakanPenutupAtap: "Kerusakan Penutup Atap",
    kerusakanLangit: "Kerusakan Plafon", kerusakanDinding: "Kerusakan Dinding", kerusakanLantai: "Kerusakan Lantai"
  };
  const HARGA = { "Non Permanen": 470000, "Semi Permanen": 950000, "Permanen": 2250000 };
  const persen = function (v) { const m = String(v || "").match(/\((\d+)%\)/); return m ? parseInt(m[1], 10) : 0; };
  const kategori = function (t) { return t <= 0 ? "-" : (t <= 29 ? "Rusak Ringan" : (t <= 70 ? "Rusak Sedang" : "Rusak Berat")); };
  const rupiah = function (n) { return "Rp " + Math.round(n || 0).toLocaleString("id-ID"); };
  const admin = function () { return typeof isLoggedIn !== "undefined" && isLoggedIn === true; };
  const fotoLaporan = function (it) { return (it && Array.isArray(it.photos) ? it.photos : []).filter(function (u) { return u && String(u).trim(); }); };

  let sibuk = false;

  function aturTombol(b, teks, putar) {
    if (!b) return;
    b.disabled = !!putar;
    b.innerHTML = '<span class="material-symbols-outlined' + (putar ? " rka-putar" : "") + '" aria-hidden="true">' + (putar ? "progress_activity" : "auto_awesome") + "</span><span>" + teks + "</span>";
  }

  function pasangKartu(item) {
    const isi = $("sidebar-content");
    if (!isi || !item) return;
    const lama = isi.querySelector(".rka-kartu-laporan");
    if (lama) lama.remove();
    const foto = fotoLaporan(item);
    if (!admin() || item.__samar || !foto.length) return;

    const kartu = document.createElement("section");
    kartu.className = "rka-kartu rka-kartu-laporan";
    kartu.innerHTML =
      '<div class="rka-atas"><div class="rka-ikon"><span class="material-symbols-outlined" aria-hidden="true">photo_camera</span></div>' +
      '<div class="rka-teks"><b>Asisten foto kerusakan</b><s>Nilai ulang dari ' + Math.min(foto.length, 4) + " foto dokumentasi, lalu bandingkan dengan yang tercatat.</s></div></div>" +
      '<button type="button" class="rka-tombol">' + '<span class="material-symbols-outlined" aria-hidden="true">auto_awesome</span><span>Nilai ulang dari foto</span></button>';
    /* Menempel di bawah tile Foto - itu subjeknya. Di layar lebar tile
       Foto ada di kolom kiri, jadi kartunya ikut ke kiri; di mode saku
       yang satu kolom, tetap bersebelahan dengan fotonya. */
    const galeri = isi.querySelector("[data-galeri]");
    if (galeri && galeri.parentNode) {
      galeri.parentNode.insertBefore(kartu, galeri.nextSibling);
      /* ikut nomor urut tile Foto supaya waktu kolomnya dibongkar (layar
         mengecil ke mode saku) kartunya tidak melompat ke paling atas */
      const urut = galeri.getAttribute("data-rkd-urut");
      if (urut !== null) kartu.setAttribute("data-rkd-urut", urut);
    } else {
      const rusak = isi.querySelector(".rkd-rusak");
      if (rusak && rusak.nextSibling) isi.insertBefore(kartu, rusak.nextSibling); else isi.appendChild(kartu);
    }
    kartu.querySelector(".rka-tombol").addEventListener("click", function () { mulai(item, this); });
  }

  async function mulai(item, tombol) {
    if (sibuk) return;
    if (!navigator.onLine) { customAlert("Asisten foto butuh koneksi internet.", "warning", "Sedang offline"); return; }
    if (!window.rkAsistenFoto) return;
    const komponen = window.rkAsistenFoto.bacaKomponen();
    sibuk = true;
    aturTombol(tombol, "Menilai foto…", true);
    try {
      const henti = new AbortController();
      const jam = setTimeout(function () { henti.abort(); }, 150000);
      let jawab;
      try {
        const res = await fetch(DATA_URL, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({ action: "analisisFotoLaporan", laporanId: item.timestamp, bencana: item.bencana || "", komponen: komponen }),
          signal: henti.signal
        });
        jawab = await res.json();
      } finally { clearTimeout(jam); }

      if (!jawab || jawab.status !== "success" || !jawab.data) {
        const pesan = (jawab && jawab.message) || "Tidak ada jawaban dari server.";
        const belumDeploy = /tidak dikenal|unknown/i.test(pesan) && !/AI/.test(pesan);
        throw new Error(belumDeploy ? "Server belum mendukung penilaian ulang dari foto. Deploy ulang GAS GABUNGAN versi terbaru." : pesan);
      }
      tampilkanHasil(item, jawab.data, jawab.tercatat || { rinci: {} }, komponen);
    } catch (e) {
      customAlert(e.name === "AbortError" ? "Penilaian terlalu lama. Coba lagi sebentar." : (e.message || "Penilaian gagal."), "error", "Asisten foto");
    } finally {
      sibuk = false;
      aturTombol(tombol, "Nilai ulang dari foto", false);
    }
  }

  function tampilkanHasil(item, d, tercatat, komponen) {
    const foto = fotoLaporan(item);
    const nomor = (d.fotoDipakai && d.fotoDipakai.length) ? d.fotoDipakai : foto.slice(0, d.jumlahFoto).map(function (_, i) { return i + 1; });
    window.rkAsistenFoto.tampilkan(d, komponen, {
      pratinjau: nomor.map(function (n) { const u = foto[n - 1]; return typeof getDriveImgUrl === "function" ? getDriveImgUrl(u).replace("sz=s1000", "sz=w200") : u; }),
      nomorFoto: nomor,
      sumber: function (k) { return (tercatat.rinci && tercatat.rinci[k]) || ""; },
      konstruksi: tercatat.konstruksi || "",
      terapkan: function (dicentang, tombol) { simpan(item, tercatat, dicentang, tombol); }
    });
  }

  async function simpan(item, tercatat, dicentang, tombol) {
    const rinci = Object.assign({}, tercatat.rinci || {});
    let konstruksi = tercatat.konstruksi || "";
    const bagian = String(tercatat.bagian || "").split(",").map(function (s) { return s.trim(); }).filter(function (s) { return s && s !== "-"; });
    const updates = {};
    dicentang.forEach(function (c) {
      if (c.kunci === "konstruksi") { konstruksi = c.nilai; updates["Jenis Konstruksi"] = c.nilai; return; }
      if (!KOLOM[c.kunci]) return;
      rinci[c.kunci] = c.nilai;
      updates[KOLOM[c.kunci]] = c.nilai;
      if (c.kategori && bagian.indexOf(c.kategori) < 0) bagian.push(c.kategori);
    });
    if (!Object.keys(updates).length) return;
    const bagianBaru = bagian.join(", ");
    if (bagianBaru !== String(tercatat.bagian || "")) updates["Bagian Kerusakan"] = bagianBaru || "-";

    const total = Object.keys(rinci).reduce(function (s, k) { return s + persen(rinci[k]); }, 0);
    const tingkat = kategori(total);
    const nilai = (tercatat.panjang || 0) * (tercatat.lebar || 0) * (total / 100) * (HARGA[konstruksi] || 0);
    updates["Tingkat Kerusakan"] = tingkat;
    // Ukuran / konstruksi tidak tercatat -> nilai lama dibiarkan, jangan ditimpa Rp 0
    const nilaiBisaDihitung = (tercatat.panjang || 0) * (tercatat.lebar || 0) > 0 && HARGA[konstruksi] > 0;
    if (nilaiBisaDihitung) updates["Nilai Kerusakan (Rp)"] = nilai;

    tombol.dataset.sibuk = "1";
    tombol.disabled = true;
    tombol.textContent = "Menyimpan…";
    try {
      const res = await fetch(DATA_URL, {
        method: "POST",
        redirect: "follow",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ mode: "updateMultiple", laporanId: item.timestamp, updates: updates, operator: "Admin BPBD" })
      });
      let hasil = null;
      try { hasil = JSON.parse(await res.text()); } catch (e) {}
      if (!hasil || hasil.status !== "sukses") throw new Error((hasil && hasil.message) || "Server menolak perubahan.");

      const target = (Array.isArray(window.rkDataAsli) && window.rkDataAsli.find(function (d) { return d.timestamp === item.timestamp; })) || item;
      [target, item].forEach(function (t) {
        t.kerusakan = tingkat; if (nilaiBisaDihitung) t.nilaiKerusakan = nilai; t.bagianRusak = updates["Bagian Kerusakan"] ? bagianBaru : t.bagianRusak;
        if (updates["Jenis Konstruksi"]) t.konstruksi = konstruksi;
      });
      if (window.rkAsistenFoto.tutup) window.rkAsistenFoto.tutup();
      showNotification("Penilaian diperbarui: " + tingkat + (nilaiBisaDihitung ? " · " + rupiah(nilai) : " · nilai kerusakan tidak diubah (ukuran/konstruksi belum tercatat)") + " (" + Object.keys(updates).length + " kolom)");
      perbaruiBlokKerusakan(target);
      try { applyFiltersAndProcess(false); } catch (e) {}
    } catch (e) {
      customAlert("Gagal menyimpan: " + e.message, "error", "Asisten foto");
      delete tombol.dataset.sibuk;
      tombol.disabled = false;
      tombol.textContent = "Coba simpan lagi";
    }
  }

  /* Blok "Tingkat kerusakan" diperbarui di tempat. Panel TIDAK digambar ulang:
     kartu ini muncul saat mode Edit, dan menggambar ulang panel akan
     membatalkan isian lain yang sedang disunting. */
  function perbaruiBlokKerusakan(it) {
    const blok = document.querySelector("#sidebar-content .rkd-rusak");
    if (!blok) return;
    const esc = function (t) { return String(t == null ? "" : t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
    const teks = String(it.kerusakan || "").toLowerCase();
    const warna = teks.indexOf("berat") >= 0 ? "var(--rk-r3)" : teks.indexOf("sedang") >= 0 ? "var(--rk-r2)" : teks.indexOf("ringan") >= 0 ? "var(--rk-r1)" : "var(--rk-sekat)";
    const bagian = String(it.bagianRusak || "").split(",").map(function (x) { return x.trim(); }).filter(function (x) { return x && x !== "-"; });
    const rp = function (n) { try { return formatRupiah(n); } catch (e) { return rupiah(n); } };
    blok.innerHTML =
      '<div class="rkd-rusak-tingkat"><s>Tingkat kerusakan</s><b><i style="background:' + warna + '"></i>' + esc(it.kerusakan || "-") + "</b>" +
        '<div class="rkd-rusak-bagian">' + (bagian.length ? bagian.map(function (b) { return "<span>" + esc(b) + "</span>"; }).join("") : "<em>Bagian rusak belum diisi</em>") + "</div></div>" +
      '<div class="rkd-rusak-angka"><div><s>Taksiran kerusakan</s><b>' + rp(it.nilaiKerusakan) + "</b></div>" +
        "<div><s>Taksiran kerugian</s><b>" + rp(it.nilaiKerugian) + "</b></div></div>";
    blok.classList.remove("rka-segar"); void blok.offsetWidth; blok.classList.add("rka-segar");
  }

  function pasang() {
    if (typeof window.openSidebarWithData !== "function" || !window.rkAsistenFoto) return false;
    if (window.openSidebarWithData.__fotoLaporan) return true;
    const lama = window.openSidebarWithData;
    window.openSidebarWithData = function (item) {
      const r = lama.apply(this, arguments);
      try { pasangKartu(item); } catch (e) { console.error("[asisten foto laporan]", e); }
      return r;
    };
    window.openSidebarWithData.__fotoLaporan = true;
    return true;
  }
  if (!pasang()) {
    let sisa = 60;
    const jam = setInterval(function () { if (pasang() || --sisa <= 0) clearInterval(jam); }, 300);
  }
  window.rkAsistenFotoLaporan = { mulai: mulai, tampilkanHasil: tampilkanHasil };
})();
