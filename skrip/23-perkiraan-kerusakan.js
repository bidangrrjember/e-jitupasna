
(function () {
  "use strict";
  const $ = function (id) { return document.getElementById(id); };
  const esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };

  /* ── harus sama dengan kalkulasi di pengiriman laporan ── */
  const KOMPONEN = ["kerusakanPondasi", "kerusakanRangkaStruktur", "kerusakanRangkaAtap", "kerusakanPenutupAtap", "kerusakanLangit", "kerusakanDinding", "kerusakanLantai"];
  const HARGA = { "Non Permanen": 470000, "Semi Permanen": 950000, "Permanen": 2250000 };
  const RINGAN = 29, SEDANG = 70;
  const NAMA_PENDEK = { kerusakanPondasi: "Pondasi", kerusakanRangkaStruktur: "Rangka struktur", kerusakanRangkaAtap: "Rangka atap",
    kerusakanPenutupAtap: "Penutup atap", kerusakanLangit: "Plafon", kerusakanDinding: "Dinding", kerusakanLantai: "Lantai" };

  const persen = function (v) { const m = String(v || "").match(/\((\d+)%\)/); return m ? parseInt(m[1], 10) : 0; };
  const rupiah = function (n) { return "Rp " + Math.round(n).toLocaleString("id-ID"); };
  const angka = function (n) { return (Math.round(n * 100) / 100).toLocaleString("id-ID", { maximumFractionDigits: 2 }); };

  function hitung() {
    const rinci = KOMPONEN.map(function (id) { const el = $(id); return { id: id, nilai: persen(el && el.value) }; }).filter(function (r) { return r.nilai > 0; });
    const total = rinci.reduce(function (s, r) { return s + r.nilai; }, 0);
    const kategori = total <= 0 ? null : (total <= RINGAN ? "Rusak Ringan" : (total <= SEDANG ? "Rusak Sedang" : "Rusak Berat"));
    const p = parseFloat(($("ukuranPanjang") || {}).value) || 0;
    const l = parseFloat(($("ukuranLebar") || {}).value) || 0;
    const kons = ($("jenisKonstruksi") || {}).value || "";
    const harga = HARGA[kons] || 0;
    return { rinci: rinci, total: total, kategori: kategori, p: p, l: l, luas: p * l, kons: kons, harga: harga, nilai: p * l * (total / 100) * harga };
  }

  function gambar() {
    const kartu = $("rkp2"); if (!kartu) return;
    const h = hitung();
    const kelas = h.kategori ? h.kategori.split(" ")[1].toLowerCase() : "";
    const warna = { ringan: "var(--c-ringan)", sedang: "var(--c-sedang)", berat: "var(--c-berat)" }[kelas];
    const kurang = [];
    if (!h.rinci.length) kurang.push(["bagianKerusakanSelect", "add_circle", "Pilih bagian & rincian kerusakan"]);
    if (!h.p || !h.l) kurang.push([!h.p ? "ukuranPanjang" : "ukuranLebar", "straighten", "Isi panjang & lebar"]);
    if (!h.kons) kurang.push(["jenisKonstruksi", "home_work", "Pilih jenis konstruksi"]);
    const nilaiSiap = h.total > 0 && h.luas > 0 && h.harga > 0;

    kartu.innerHTML =
      '<div class="rkp2-kep"><span class="rkp2-mata">Perkiraan hasil penilaian</span>' +
        '<span class="rkp2-cip ' + kelas + '">' + esc(h.kategori || "Belum ada kerusakan dipilih") + "</span></div>" +
      '<div class="rkp2-utama">' +
        '<div class="rkp2-persen">' + h.total + "<small>%</small></div>" +
        '<div class="rkp2-nilai"><s>Taksiran nilai kerusakan</s><b class="' + (nilaiSiap ? "" : "kosong") + '">' +
          (nilaiSiap ? rupiah(h.nilai) : "Lengkapi ukuran & konstruksi") + "</b></div>" +
      "</div>" +
      '<div class="rkp2-bilah" role="img" aria-label="Total kerusakan ' + h.total + ' persen"><i style="width:' + Math.min(100, h.total) + "%;" + (warna ? "--c:" + warna : "") + '"></i></div>' +
      '<div class="rkp2-skala"><span style="left:0">0</span><span style="left:' + RINGAN + '%">' + RINGAN + '</span><span style="left:' + SEDANG + '%">' + SEDANG + '</span><span style="left:100%">100</span></div>' +
      (h.rinci.length ? '<div class="rkp2-rinci">' + h.rinci.map(function (r) { return "<span>" + esc(NAMA_PENDEK[r.id]) + " <b>" + r.nilai + "%</b></span>"; }).join("") + "</div>" : "") +
      (nilaiSiap ? '<p class="rkp2-hitung">' + angka(h.p) + " × " + angka(h.l) + " m = " + angka(h.luas) + " m² × " + h.total + "% × " + rupiah(h.harga) + "/m² (" + esc(h.kons) + ")</p>" : "") +
      (kurang.length ? '<div class="rkp2-kurang">' + kurang.map(function (k) {
        return '<button type="button" data-ke="' + k[0] + '"><span class="material-symbols-outlined" aria-hidden="true">' + k[1] + "</span>" + esc(k[2]) + "</button>";
      }).join("") + "</div>" : "");
  }

  let jadwal = 0;
  function nanti() { cancelAnimationFrame(jadwal); jadwal = requestAnimationFrame(gambar); }

  /* rincian dari bagian yang sudah dihapus dikosongkan, supaya tidak ikut terjumlah */
  function bersihkanTersembunyi() {
    document.querySelectorAll("#rkf-kerusakan .kerusakan-fisik-group").forEach(function (g) {
      if (g.style.display === "block") return;
      const sel = g.querySelector("select");
      if (sel && sel.value) {
        sel.value = "";
        sel.dispatchEvent(new Event("change", { bubbles: true }));
      }
      g.classList.remove("rka-diusulkan");
    });
  }

  function pasang() {
    const bagian = $("rkf-kerusakan");
    const rinci = bagian && bagian.querySelector(".rkf-rinci");
    const form = $("assessmentForm");
    if (!rinci || !form || typeof window.updateHiddenInputs !== "function") return false;
    if ($("rkp2")) return true;

    const kartu = document.createElement("div");
    kartu.id = "rkp2";
    kartu.className = "rkp2 rkf-medan s6";
    kartu.setAttribute("aria-live", "polite");
    rinci.parentNode.insertBefore(kartu, rinci.nextSibling);

    kartu.addEventListener("click", function (e) {
      const b = e.target.closest("[data-ke]"); if (!b) return;
      const el = $(b.dataset.ke); if (!el) return;
      const tampil = el.closest(".rkf-medan") || el;
      tampil.scrollIntoView({ block: "center", behavior: "smooth" });
      const pilih = tampil.querySelector(".rkx-pilih");
      setTimeout(function () { (pilih || el).focus({ preventScroll: true }); }, 350);
    });

    const lama = window.updateHiddenInputs;
    window.updateHiddenInputs = function (prefix) {
      const r = lama.apply(this, arguments);
      if (prefix === "bagianKerusakan") { bersihkanTersembunyi(); nanti(); }
      return r;
    };

    form.addEventListener("input", nanti);
    form.addEventListener("change", nanti);
    form.addEventListener("reset", function () { setTimeout(gambar, 0); });
    const daftar = $("bagianKerusakanListContainer");
    if (daftar) new MutationObserver(nanti).observe(daftar, { childList: true });
    gambar();
    window.rkPerkiraan = { hitung: hitung, gambar: gambar };
    return true;
  }
  if (!pasang()) {
    let sisa = 60;
    const jam = setInterval(function () { if (pasang() || --sisa <= 0) clearInterval(jam); }, 300);
  }
})();
