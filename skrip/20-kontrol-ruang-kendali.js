
(function () {
  if (window.__rkxTerpasang) return;
  window.__rkxTerpasang = true;

  const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  const BULAN_P = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const HARI = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
  const SVG = {
    panah: '<svg class="rkx-panah" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/><\/svg>',
    kal: '<svg class="rkx-ikon-kal" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4m8-4v4"/><\/svg>',
    centang: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/><\/svg>',
    cari: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/><\/svg>',
    kiri: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/><\/svg>',
    kanan: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/><\/svg>',
    turun: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/><\/svg>'
  };
  const pad = function (n) { return String(n).padStart(2, "0"); };
  const esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  const rata = function (s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  };
  function tenang() {
    return document.documentElement.classList.contains("rk-tenang") ||
      !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  function kabarkan(el) {
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  /* ═══ sinkron: elemen asli -> tombol ═══════════════════════════════════
     Mengubah .value lewat kode tidak memicu peristiwa apa pun, dan tidak
     terlihat oleh MutationObserver. Jadi setter-nya ditambal: aslinya tetap
     dijalankan, lalu tombolnya dijadwalkan diperbarui - hanya untuk elemen
     yang memang dikelola modul ini. */
  const antre = new Set();
  let terjadwal = false;
  function sinkronNanti(el) {
    antre.add(el);
    if (terjadwal) return;
    terjadwal = true;
    queueMicrotask(function () {
      terjadwal = false;
      const daftar = Array.from(antre);
      antre.clear();
      daftar.forEach(sinkron);
    });
  }
  function tambal(proto, prop) {
    const d = Object.getOwnPropertyDescriptor(proto, prop);
    if (!d || !d.set || !d.get) return;
    Object.defineProperty(proto, prop, {
      configurable: true, enumerable: d.enumerable,
      get: function () { return d.get.call(this); },
      set: function (v) { d.set.call(this, v); if (this.__rkx) sinkronNanti(this); }
    });
  }
  tambal(HTMLSelectElement.prototype, "value");
  tambal(HTMLSelectElement.prototype, "selectedIndex");
  tambal(HTMLInputElement.prototype, "value");
  (function () {
    const d = Object.getOwnPropertyDescriptor(HTMLOptionElement.prototype, "selected");
    if (!d || !d.set) return;
    Object.defineProperty(HTMLOptionElement.prototype, "selected", {
      configurable: true, enumerable: d.enumerable,
      get: function () { return d.get.call(this); },
      set: function (v) { d.set.call(this, v); const s = this.closest && this.closest("select"); if (s && s.__rkx) sinkronNanti(s); }
    });
  })();

  function sinkron(el) {
    const b = el.__rkxTombol;
    if (!b) return;
    if (!el.isConnected) { if (b.isConnected) b.remove(); return; }
    // Elemen asli dipindah kode lain tanpa tombolnya: ikutkan.
    if (el.nextElementSibling !== b) el.insertAdjacentElement("afterend", b);
    b.disabled = !!el.disabled;
    b.classList.toggle("rkx-sembunyi", el.classList.contains("hidden") || el.style.display === "none");

    if (el.__rkx === "pilih") {
      const opt = el.options[el.selectedIndex];
      const teks = opt ? String(opt.label || opt.textContent || "").trim() : "";
      b.querySelector(".rkx-teks").textContent = teks || "Pilih...";
      b.classList.toggle("kosong", !opt || opt.value === "");
      b.title = teks.length > 38 ? teks : "";
    } else {
      const t = bacaTanggal(el);
      const teksEl = b.querySelector(".rkx-teks");
      const jamEl = b.querySelector(".rkx-jam");
      if (t) {
        teksEl.textContent = t.tgl + " " + BULAN[t.bln] + " " + t.thn;
        if (jamEl) jamEl.textContent = el.type === "datetime-local" ? pad(t.jam) + "." + pad(t.mnt) : "";
      } else {
        teksEl.textContent = el.type === "datetime-local" ? "Pilih tanggal & jam" : "Pilih tanggal";
        if (jamEl) jamEl.textContent = "";
      }
      b.classList.toggle("kosong", !t);
    }
    if (pop && pop.el === el && pop.segarkan) pop.segarkan();
  }

  /* ═══ pemasangan ═══════════════════════════════════════════════════════ */
  function salinUkuran(el, b) {
    const cs = getComputedStyle(el);
    const px = function (v) { return /px$/.test(v) && parseFloat(v) > 0; };
    if (px(cs.height) && parseFloat(cs.height) >= 24) b.style.setProperty("--rkx-h", cs.height);
    if (px(cs.borderTopLeftRadius)) b.style.setProperty("--rkx-r", cs.borderTopLeftRadius);
    if (px(cs.fontSize)) b.style.setProperty("--rkx-fs", cs.fontSize);
    if (px(cs.minWidth)) b.style.minWidth = cs.minWidth;
    b.style.flexGrow = cs.flexGrow;
    b.style.flexShrink = cs.flexShrink;
    if (cs.flexBasis && cs.flexBasis !== "auto") b.style.flexBasis = cs.flexBasis;
  }

  function buatTombol(el, jenis) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "rkx-pilih";
    if (el.classList.contains("rkp-pilih")) b.classList.add("rkx-otomatis");
    if (jenis === "pilih") {
      b.innerHTML = '<span class="rkx-teks"></span>' + SVG.panah;
      b.setAttribute("aria-haspopup", "listbox");
    } else {
      b.innerHTML = SVG.kal + '<span class="rkx-teks"></span>' +
        (el.type === "datetime-local" ? '<span class="rkx-jam"></span>' : "") ;
      b.setAttribute("aria-haspopup", "dialog");
    }
    b.setAttribute("aria-expanded", "false");
    const label = el.id ? document.querySelector('label[for="' + (window.CSS && CSS.escape ? CSS.escape(el.id) : el.id) + '"]') : null;
    const nama = el.getAttribute("aria-label") || (label ? label.textContent.trim() : "");
    if (nama) b.setAttribute("aria-label", nama);

    salinUkuran(el, b);
    el.__rkx = jenis;
    el.__rkxTombol = b;
    el.classList.add("rkx-asli");
    el.tabIndex = -1;
    el.setAttribute("aria-hidden", "true");
    el.insertAdjacentElement("afterend", b);

    // Label yang diklik memfokuskan elemen asli - teruskan ke tombolnya.
    el.addEventListener("focus", function () { if (!b.disabled) b.focus(); });

    b.addEventListener("click", function () {
      if (pop && pop.tombol === b) { tutup(true); return; }
      if (jenis === "pilih") bukaPilih(el, b); else bukaKalender(el, b);
    });
    b.addEventListener("keydown", function (e) {
      if (pop && pop.tombol === b) return;
      if (["ArrowDown", "ArrowUp", "Enter", " "].indexOf(e.key) !== -1) {
        e.preventDefault();
        if (jenis === "pilih") bukaPilih(el, b); else bukaKalender(el, b);
      }
    });

    new MutationObserver(function () { sinkronNanti(el); }).observe(el, {
      childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ["disabled", "selected", "label", "class", "style", "value"]
    });
    sinkron(el);
  }

  function perlu(el) {
    if (!el || el.nodeType !== 1 || el.__rkx) return false;
    if (el.closest(".flatpickr-calendar,[data-rkx-asli],.rkx-pop")) return false;
    if (el.tagName === "SELECT") return !el.multiple && !(el.size > 1);
    if (el.tagName === "INPUT") return el.type === "date" || el.type === "datetime-local";
    return false;
  }
  function pasangSemua(akar) {
    if (!akar || akar.nodeType !== 1) return;
    if (perlu(akar)) buatTombol(akar, akar.tagName === "SELECT" ? "pilih" : "tanggal");
    if (!akar.querySelectorAll) return;
    akar.querySelectorAll('select, input[type="date"], input[type="datetime-local"]').forEach(function (el) {
      if (perlu(el)) buatTombol(el, el.tagName === "SELECT" ? "pilih" : "tanggal");
    });
  }

  document.addEventListener("reset", function (e) {
    const f = e.target;
    setTimeout(function () {
      if (f && f.querySelectorAll) f.querySelectorAll("select, input").forEach(function (el) { if (el.__rkx) sinkron(el); });
    }, 0);
  }, true);

  /* ═══ wadah melayang bersama ═══════════════════════════════════════════ */
  let pop = null;

  function buatPop(el, tombol, kelas) {
    tutup(false);
    const box = document.createElement("div");
    box.className = "rkx-pop " + kelas;
    document.body.appendChild(box);
    pop = { el: el, tombol: tombol, box: box, tirai: null };
    tombol.classList.add("buka");
    tombol.setAttribute("aria-expanded", "true");

    document.addEventListener("pointerdown", luar, true);
    document.addEventListener("keydown", tombolEsc, true);
    window.addEventListener("resize", tempatkan);
    document.addEventListener("scroll", saatGulir, true);
    return pop;
  }

  function tutup(kembalikanFokus) {
    if (!pop) return;
    const p = pop;
    pop = null;
    document.removeEventListener("pointerdown", luar, true);
    document.removeEventListener("keydown", tombolEsc, true);
    window.removeEventListener("resize", tempatkan);
    document.removeEventListener("scroll", saatGulir, true);
    p.tombol.classList.remove("buka");
    p.tombol.setAttribute("aria-expanded", "false");
    const buang = function (n) {
      if (!n) return;
      if (tenang()) { n.remove(); return; }
      n.classList.add("keluar");
      setTimeout(function () { n.remove(); }, 170);
    };
    buang(p.box);
    buang(p.tirai);
    if (kembalikanFokus && p.tombol.isConnected) p.tombol.focus({ preventScroll: true });
  }

  function luar(e) {
    if (!pop) return;
    if (pop.box.contains(e.target) || pop.tombol.contains(e.target)) return;
    tutup(false);
  }
  function tombolEsc(e) {
    if (!pop || e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    tutup(true);
  }
  function saatGulir(e) {
    if (!pop) return;
    if (e.target && e.target.nodeType === 1 && pop.box.contains(e.target)) return;
    tempatkan();
  }

  function tempatkan() {
    const p = pop;
    if (!p) return;
    const r = p.tombol.getBoundingClientRect();
    if (!p.tombol.isConnected || (r.width === 0 && r.height === 0)) { tutup(false); return; }
    const sempit = window.innerWidth < 560;
    p.box.classList.toggle("lembar-bawah", sempit);
    if (sempit) {
      if (!p.tirai) {
        p.tirai = document.createElement("div");
        p.tirai.className = "rkx-tirai";
        p.tirai.addEventListener("pointerdown", function () { tutup(false); });
        document.body.insertBefore(p.tirai, p.box);
      }
      p.box.style.minWidth = "";
      return;
    }
    if (p.tirai) { p.tirai.remove(); p.tirai = null; }
    if (r.bottom < 0 || r.top > window.innerHeight) { tutup(false); return; }

    if (p.box.classList.contains("rkx-pop-pilih")) p.box.style.minWidth = Math.max(r.width, 180) + "px";
    p.box.style.setProperty("--rkx-ruang", "9999px");
    const hAlami = p.box.offsetHeight;
    const bawah = window.innerHeight - r.bottom - 12;
    const atas = r.top - 12;
    const keAtas = bawah < Math.min(hAlami, 300) && atas > bawah;
    const ruang = (keAtas ? atas : bawah) - 6;
    const tambahan = p.box.offsetHeight - (p.box.querySelector(".rkx-daftar") ? p.box.querySelector(".rkx-daftar").offsetHeight : p.box.offsetHeight);
    if (p.box.querySelector(".rkx-daftar")) p.box.style.setProperty("--rkx-ruang", Math.max(140, ruang - tambahan) + "px");
    const h = p.box.offsetHeight;
    const w = p.box.offsetWidth;
    const top = keAtas ? Math.max(10, r.top - 6 - h) : Math.min(r.bottom + 6, window.innerHeight - h - 10);
    const left = Math.min(Math.max(10, r.left), window.innerWidth - w - 10);
    p.box.style.top = Math.round(top) + "px";
    p.box.style.left = Math.round(left) + "px";
    p.box.dataset.arah = keAtas ? "atas" : "bawah";
  }

  /* ═══ DROPDOWN ═════════════════════════════════════════════════════════ */
  function bukaPilih(sel, tombol) {
    if (tombol.disabled) return;
    const p = buatPop(sel, tombol, "rkx-pop-pilih");
    const box = p.box;
    box.setAttribute("role", "listbox");
    const banyak = sel.options.length > 8;
    box.innerHTML = (banyak
      ? '<div class="rkx-cari">' + SVG.cari + '<input type="text" autocomplete="off" spellcheck="false" placeholder="Cari…" aria-label="Cari pilihan"></div>'
      : "") + '<div class="rkx-daftar"></div>';
    const daftar = box.querySelector(".rkx-daftar");
    const cari = box.querySelector(".rkx-cari input");
    let aktif = -1;       // indeks option
    let saring = "";

    function gambar() {
      const q = rata(saring.trim());
      let html = "";
      let ada = 0;
      const tulisOpsi = function (o) {
        const i = o.index;
        const teks = String(o.label || o.textContent || "").trim();
        if (q && rata(teks).indexOf(q) === -1) return;
        ada++;
        let isi = esc(teks);
        if (q) {
          const pos = rata(teks).indexOf(q);
          isi = esc(teks.slice(0, pos)) + '<mark class="rkx-cocok">' + esc(teks.slice(pos, pos + q.length)) + "</mark>" + esc(teks.slice(pos + q.length));
        }
        const kelas = ["rkx-opsi"];
        if (i === sel.selectedIndex) kelas.push("dipilih");
        if (o.value === "") kelas.push("kosong");
        if (o.disabled || (o.parentElement && o.parentElement.disabled)) kelas.push("mati");
        if (i === aktif) kelas.push("aktif");
        html += '<div class="' + kelas.join(" ") + '" role="option" data-i="' + i + '" aria-selected="' + (i === sel.selectedIndex) + '">' +
          isi + SVG.centang + "</div>";
      };
      Array.prototype.forEach.call(sel.children, function (n) {
        if (n.tagName === "OPTGROUP") {
          const mulai = html.length;
          html += '<div class="rkx-grup">' + esc(n.label) + "</div>";
          const sebelum = ada;
          Array.prototype.forEach.call(n.children, tulisOpsi);
          if (ada === sebelum) html = html.slice(0, mulai);
        } else if (n.tagName === "OPTION") tulisOpsi(n);
      });
      daftar.innerHTML = html || '<div class="rkx-nihil">Tidak ada yang cocok dengan “' + esc(saring.trim()) + '”</div>';
    }
    function bisaDipilih() {
      return Array.prototype.map.call(daftar.querySelectorAll(".rkx-opsi:not(.mati)"), function (n) { return +n.dataset.i; });
    }
    function setAktif(i, gulir) {
      aktif = i;
      daftar.querySelectorAll(".rkx-opsi.aktif").forEach(function (n) { n.classList.remove("aktif"); });
      const n = daftar.querySelector('.rkx-opsi[data-i="' + i + '"]');
      if (n) { n.classList.add("aktif"); if (gulir) n.scrollIntoView({ block: "nearest" }); }
    }
    function pilih(i) {
      const o = sel.options[i];
      if (!o || o.disabled) return;
      const berubah = sel.selectedIndex !== i;
      sel.selectedIndex = i;
      tutup(true);
      if (berubah) kabarkan(sel);
    }

    daftar.addEventListener("pointermove", function (e) {
      const n = e.target.closest(".rkx-opsi:not(.mati)");
      if (n && +n.dataset.i !== aktif) setAktif(+n.dataset.i, false);
    });
    daftar.addEventListener("click", function (e) {
      const n = e.target.closest(".rkx-opsi:not(.mati)");
      if (n) pilih(+n.dataset.i);
    });

    let ketikan = "", jedaKetik = 0;
    function papanKetik(e) {
      const urut = bisaDipilih();
      const pos = urut.indexOf(aktif);
      if (e.key === "ArrowDown") { e.preventDefault(); setAktif(urut[Math.min(urut.length - 1, pos + 1)] ?? urut[0], true); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setAktif(urut[Math.max(0, pos - 1)] ?? urut[0], true); }
      else if (e.key === "Home" && !cari) { e.preventDefault(); setAktif(urut[0], true); }
      else if (e.key === "End" && !cari) { e.preventDefault(); setAktif(urut[urut.length - 1], true); }
      else if (e.key === "PageDown") { e.preventDefault(); setAktif(urut[Math.min(urut.length - 1, pos + 8)], true); }
      else if (e.key === "PageUp") { e.preventDefault(); setAktif(urut[Math.max(0, pos - 8)], true); }
      else if (e.key === "Enter") { e.preventDefault(); if (aktif >= 0) pilih(aktif); }
      else if (e.key === "Tab") { tutup(false); }
      else if (!cari && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        ketikan += e.key.toLowerCase();
        clearTimeout(jedaKetik);
        jedaKetik = setTimeout(function () { ketikan = ""; }, 700);
        const cocok = urut.find(function (i) { return rata(sel.options[i].textContent).trim().indexOf(ketikan) === 0; });
        if (cocok !== undefined) setAktif(cocok, true);
      }
    }
    box.addEventListener("keydown", papanKetik);

    if (cari) {
      cari.addEventListener("input", function () {
        saring = cari.value;
        gambar();
        const urut = bisaDipilih();
        setAktif(urut.indexOf(sel.selectedIndex) !== -1 ? sel.selectedIndex : (urut[0] ?? -1), true);
      });
    }

    p.segarkan = function () { gambar(); setAktif(aktif, false); };

    aktif = sel.selectedIndex;
    gambar();
    if (!tenang()) { box.classList.add("baru"); setTimeout(function () { box.classList.remove("baru"); }, 420); }
    tempatkan();
    setAktif(aktif, false);
    const dipilih = daftar.querySelector(".rkx-opsi.dipilih");
    if (dipilih) daftar.scrollTop = Math.max(0, dipilih.offsetTop - daftar.clientHeight / 2 + dipilih.offsetHeight / 2);
    if (cari && window.innerWidth >= 560) cari.focus({ preventScroll: true });
    else { box.tabIndex = -1; box.focus({ preventScroll: true }); }
  }

  /* ═══ KALENDER ═════════════════════════════════════════════════════════ */
  function bacaTanggal(inp) {
    const v = String(inp.value || "");
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(v);
    if (!m) return null;
    return { thn: +m[1], bln: +m[2] - 1, tgl: +m[3], jam: m[4] ? +m[4] : 0, mnt: m[5] ? +m[5] : 0 };
  }
  function tulisTanggal(inp, t) {
    const dasar = t.thn + "-" + pad(t.bln + 1) + "-" + pad(t.tgl);
    const nilai = inp.type === "datetime-local" ? dasar + "T" + pad(t.jam) + ":" + pad(t.mnt) : dasar;
    if (inp.value === nilai) return;
    inp.value = nilai;
    kabarkan(inp);
  }

  function bukaKalender(inp, tombol) {
    if (tombol.disabled) return;
    const denganJam = inp.type === "datetime-local";
    const p = buatPop(inp, tombol, "rkx-pop-kal" + (denganJam ? " dengan-jam" : ""));
    const box = p.box;
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", denganJam ? "Pilih tanggal dan jam" : "Pilih tanggal");

    const kini = new Date();
    const awal = bacaTanggal(inp);
    const s = {
      mode: "hari",
      thn: awal ? awal.thn : kini.getFullYear(),
      bln: awal ? awal.bln : kini.getMonth(),
      fokus: awal ? awal.tgl : kini.getDate(),
      jam: awal ? awal.jam : kini.getHours(),
      mnt: awal ? awal.mnt : kini.getMinutes(),
      awalTahun: 0
    };
    const minT = /^\d{4}-\d{2}-\d{2}/.test(inp.min || "") ? inp.min.slice(0, 10) : "";
    const maxT = /^\d{4}-\d{2}-\d{2}/.test(inp.max || "") ? inp.max.slice(0, 10) : "";

    box.innerHTML =
      '<div class="rkx-kal-tubuh">' +
        '<div class="rkx-kal">' +
          '<div class="rkx-kal-kep">' +
            '<button type="button" class="rkx-kal-judul"></button>' +
            '<button type="button" class="rkx-geser" data-geser="-1" aria-label="Sebelumnya">' + SVG.kiri + "</button>" +
            '<button type="button" class="rkx-geser" data-geser="1" aria-label="Berikutnya">' + SVG.kanan + "</button>" +
          "</div>" +
          '<div class="rkx-ringkas"></div>' +
          '<div class="rkx-badan"></div>' +
        "</div>" +
        (denganJam
          ? '<div class="rkx-waktu">' +
              '<div class="rkx-kolom"><span>Jam</span><div class="rkx-gulir" data-bagian="jam"></div></div>' +
              '<div class="rkx-titik-dua">:</div>' +
              '<div class="rkx-kolom"><span>Menit</span><div class="rkx-gulir" data-bagian="mnt"></div></div>' +
            "</div>"
          : "") +
      "</div>" +
      '<div class="rkx-kal-kaki">' +
        '<button type="button" data-aksi="kini">' + (denganJam ? "Sekarang" : "Hari ini") + "</button>" +
        '<button type="button" data-aksi="hapus">Hapus</button>' +
        (denganJam ? '<button type="button" data-aksi="selesai">Selesai</button>' : "") +
      "</div>";

    const judul = box.querySelector(".rkx-kal-judul");
    const badan = box.querySelector(".rkx-badan");
    const ringkas = box.querySelector(".rkx-ringkas");

    function kunci(t, b, d) { return t + "-" + pad(b + 1) + "-" + pad(d); }
    function diLuarBatas(k) { return (minT && k < minT) || (maxT && k > maxT); }

    function gambar(animasi) {
      const nilai = bacaTanggal(inp);
      judul.dataset.mode = s.mode;
      ringkas.textContent = nilai
        ? new Date(nilai.thn, nilai.bln, nilai.tgl).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) +
          (denganJam ? " · " + pad(nilai.jam) + "." + pad(nilai.mnt) : "")
        : "Belum dipilih";

      let html = "";
      if (s.mode === "hari") {
        judul.innerHTML = esc(BULAN[s.bln] + " " + s.thn) + SVG.turun;
        judul.setAttribute("aria-label", "Pilih bulan, sekarang " + BULAN[s.bln] + " " + s.thn);
        html += '<div class="rkx-hari-nama">' + HARI.map(function (h) { return "<span>" + h + "</span>"; }).join("") + "</div>";
        html += '<div class="rkx-grid" role="grid">';
        const pertama = new Date(s.thn, s.bln, 1);
        const geserAwal = (pertama.getDay() + 6) % 7;
        const jumlahHari = new Date(s.thn, s.bln + 1, 0).getDate();
        if (s.fokus > jumlahHari) s.fokus = jumlahHari;
        const kunciKini = kunci(kini.getFullYear(), kini.getMonth(), kini.getDate());
        const kunciPilih = nilai ? kunci(nilai.thn, nilai.bln, nilai.tgl) : "";
        for (let i = 0; i < 42; i++) {
          const d = new Date(s.thn, s.bln, 1 - geserAwal + i);
          const k = kunci(d.getFullYear(), d.getMonth(), d.getDate());
          const luar = d.getMonth() !== s.bln;
          const kls = ["rkx-tgl"];
          if (luar) kls.push("luar");
          if (d.getDay() === 0) kls.push("minggu");
          if (k === kunciKini) kls.push("kini");
          if (k === kunciPilih) kls.push("dipilih");
          const fokus = !luar && d.getDate() === s.fokus;
          html += '<button type="button" class="' + kls.join(" ") + '" data-k="' + k + '" tabindex="' + (fokus ? 0 : -1) + '"' +
            (diLuarBatas(k) ? " disabled" : "") +
            ' aria-label="' + d.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) + '"' +
            (k === kunciPilih ? ' aria-selected="true"' : "") + ">" + d.getDate() + "</button>";
        }
        html += "</div>";
      } else if (s.mode === "bulan") {
        judul.innerHTML = esc(String(s.thn)) + SVG.turun;
        judul.setAttribute("aria-label", "Pilih tahun, sekarang " + s.thn);
        html += '<div class="rkx-grid tiga">';
        for (let b = 0; b < 12; b++) {
          const kls = ["rkx-sel"];
          if (b === kini.getMonth() && s.thn === kini.getFullYear()) kls.push("kini");
          if (nilai && b === nilai.bln && s.thn === nilai.thn) kls.push("dipilih");
          html += '<button type="button" class="' + kls.join(" ") + '" data-bln="' + b + '" tabindex="' + (b === s.bln ? 0 : -1) + '">' + BULAN_P[b] + "</button>";
        }
        html += "</div>";
      } else {
        s.awalTahun = s.awalTahun || (s.thn - (s.thn % 12));
        judul.innerHTML = esc(s.awalTahun + " – " + (s.awalTahun + 11)) + SVG.turun;
        html += '<div class="rkx-grid tiga">';
        for (let t = s.awalTahun; t < s.awalTahun + 12; t++) {
          const kls = ["rkx-sel"];
          if (t === kini.getFullYear()) kls.push("kini");
          if (nilai && t === nilai.thn) kls.push("dipilih");
          html += '<button type="button" class="' + kls.join(" ") + '" data-thn="' + t + '" tabindex="' + (t === s.thn ? 0 : -1) + '">' + t + "</button>";
        }
        html += "</div>";
      }
      badan.innerHTML = html;
      const grid = badan.querySelector(".rkx-grid");
      if (grid && animasi && !tenang()) grid.classList.add(animasi);
    }

    function gambarJam() {
      if (!denganJam) return;
      const nilai = bacaTanggal(inp);
      const jam = nilai ? nilai.jam : s.jam;
      const mnt = nilai ? nilai.mnt : s.mnt;
      box.querySelectorAll(".rkx-gulir").forEach(function (g) {
        const bagian = g.dataset.bagian;
        const n = bagian === "jam" ? 24 : 60;
        const cur = bagian === "jam" ? jam : mnt;
        if (!g.childElementCount) {
          let h = "";
          for (let i = 0; i < n; i++) h += '<button type="button" class="rkx-jam-pilih" data-v="' + i + '" aria-label="' + (bagian === "jam" ? "Jam " : "Menit ") + i + '">' + pad(i) + "</button>";
          g.innerHTML = h;
        }
        g.querySelectorAll(".dipilih").forEach(function (x) { x.classList.remove("dipilih"); });
        const pilih = g.querySelector('[data-v="' + cur + '"]');
        if (pilih) pilih.classList.add("dipilih");
      });
    }
    function gulirJam(halus) {
      box.querySelectorAll(".rkx-gulir").forEach(function (g) {
        const x = g.querySelector(".dipilih");
        if (!x) return;
        const tujuan = x.offsetTop - g.clientHeight / 2 + x.offsetHeight / 2;
        g.scrollTo({ top: tujuan, behavior: halus && !tenang() ? "smooth" : "auto" });
      });
    }

    function nilaiSekarangAtauBaru() {
      const n = bacaTanggal(inp);
      return n || { thn: s.thn, bln: s.bln, tgl: s.fokus, jam: s.jam, mnt: s.mnt };
    }

    function geser(arah) {
      if (s.mode === "hari") {
        const d = new Date(s.thn, s.bln + arah, 1);
        s.thn = d.getFullYear(); s.bln = d.getMonth();
      } else if (s.mode === "bulan") s.thn += arah;
      else s.awalTahun += arah * 12;
      gambar(arah < 0 ? "geser-kiri" : "geser-kanan");
    }

    function fokuskanGrid() {
      const f = badan.querySelector('.rkx-grid [tabindex="0"]');
      if (f) f.focus({ preventScroll: true });
    }

    box.addEventListener("click", function (e) {
      const t = e.target.closest("button");
      if (!t || t.disabled) return;
      if (t.classList.contains("rkx-geser")) { geser(+t.dataset.geser); return; }
      if (t === judul) {
        s.mode = s.mode === "hari" ? "bulan" : (s.mode === "bulan" ? "tahun" : "hari");
        if (s.mode === "tahun") s.awalTahun = s.thn - (s.thn % 12);
        gambar("berganti");
        return;
      }
      if (t.dataset.bln !== undefined) { s.bln = +t.dataset.bln; s.mode = "hari"; gambar("berganti"); fokuskanGrid(); return; }
      if (t.dataset.thn !== undefined) { s.thn = +t.dataset.thn; s.mode = "bulan"; gambar("berganti"); return; }
      if (t.dataset.k) {
        const m = t.dataset.k.split("-");
        const lama = nilaiSekarangAtauBaru();
        const baru = { thn: +m[0], bln: +m[1] - 1, tgl: +m[2], jam: lama.jam, mnt: lama.mnt };
        s.thn = baru.thn; s.bln = baru.bln; s.fokus = baru.tgl;
        tulisTanggal(inp, baru);
        if (!denganJam) { tutup(true); return; }
        gambar(t.classList.contains("luar") ? "berganti" : "");
        gambarJam();
        return;
      }
      if (t.classList.contains("rkx-jam-pilih")) {
        const bagian = t.parentElement.dataset.bagian;
        const n = nilaiSekarangAtauBaru();
        n[bagian] = +t.dataset.v;
        s[bagian] = n[bagian];
        tulisTanggal(inp, n);
        gambar("");
        gambarJam();
        gulirJam(true);
        return;
      }
      const aksi = t.dataset.aksi;
      if (aksi === "kini") {
        const d = new Date();
        s.thn = d.getFullYear(); s.bln = d.getMonth(); s.fokus = d.getDate(); s.mode = "hari";
        tulisTanggal(inp, { thn: s.thn, bln: s.bln, tgl: s.fokus, jam: d.getHours(), mnt: d.getMinutes() });
        if (!denganJam) { tutup(true); return; }
        gambar("berganti"); gambarJam(); gulirJam(true);
      } else if (aksi === "hapus") {
        if (inp.value !== "") { inp.value = ""; kabarkan(inp); }
        tutup(true);
      } else if (aksi === "selesai") {
        tutup(true);
      }
    });

    box.addEventListener("keydown", function (e) {
      const t = e.target;
      if (!t.classList || !t.classList.contains("rkx-tgl")) {
        if (e.key === "Tab") return;
        return;
      }
      const langkah = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
      let d = null;
      const m = t.dataset.k.split("-");
      const kiniD = new Date(+m[0], +m[1] - 1, +m[2]);
      if (langkah) d = new Date(kiniD.getFullYear(), kiniD.getMonth(), kiniD.getDate() + langkah);
      else if (e.key === "PageUp") d = new Date(kiniD.getFullYear(), kiniD.getMonth() - 1, kiniD.getDate());
      else if (e.key === "PageDown") d = new Date(kiniD.getFullYear(), kiniD.getMonth() + 1, kiniD.getDate());
      else if (e.key === "Home") d = new Date(kiniD.getFullYear(), kiniD.getMonth(), kiniD.getDate() - ((kiniD.getDay() + 6) % 7));
      else if (e.key === "End") d = new Date(kiniD.getFullYear(), kiniD.getMonth(), kiniD.getDate() + (6 - (kiniD.getDay() + 6) % 7));
      if (!d) return;
      e.preventDefault();
      const pindahBulan = d.getMonth() !== s.bln || d.getFullYear() !== s.thn;
      const arah = d < kiniD ? "geser-kiri" : "geser-kanan";
      s.thn = d.getFullYear(); s.bln = d.getMonth(); s.fokus = d.getDate();
      gambar(pindahBulan ? arah : "");
      fokuskanGrid();
    });

    p.segarkan = function () { gambar(""); gambarJam(); };

    gambar("");
    gambarJam();
    tempatkan();
    gulirJam(false);
    fokuskanGrid();
  }

  /* ═══ penjaga: pasang yang baru muncul, lepas yang hilang ═══════════════ */
  const baru = new Set();
  let jadwalBaru = false;
  new MutationObserver(function (catatan) {
    for (const c of catatan) {
      for (const n of c.addedNodes) if (n.nodeType === 1 && !n.classList.contains("rkx-pilih") && !n.classList.contains("rkx-pop")) baru.add(n);
      for (const n of c.removedNodes) {
        if (n.nodeType !== 1) continue;
        if (n.__rkxTombol) sinkronNanti(n);
        if (pop && !pop.tombol.isConnected) tutup(false);
      }
    }
    if (!baru.size || jadwalBaru) return;
    jadwalBaru = true;
    queueMicrotask(function () {
      jadwalBaru = false;
      const daftar = Array.from(baru);
      baru.clear();
      daftar.forEach(function (n) { if (n.isConnected) pasangSemua(n); });
    });
  }).observe(document.documentElement, { childList: true, subtree: true });

  function mulai() { pasangSemua(document.body); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mulai);
  else mulai();

  window.rkKontrol = { pasang: pasangSemua, sinkron: sinkron, tutup: tutup };
})();
