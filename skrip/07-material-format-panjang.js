
/* =========================================================================
   Sumber tunggal daftar material = Master_Barang (menu Logistik).

   Penyimpanannya memakai FORMAT PANJANG: setiap pasangan (laporan x
   material) menjadi satu BARIS di sheet "Bantuan_Laporan", bukan satu
   kolom per material di sheet DATA. Menambah jenis bantuan menambah
   baris, jadi sheet DATA tidak pernah melebar ke samping.

   Dashboard cukup mengirim satu objek utuh:
     { "Semen": 5, "Pipa PVC 3 Inch": 2 }
   ========================================================================= */

// alias ditulis dalam bentuk ternormalisasi (huruf kecil, hanya a-z0-9)
const BANTUAN_LEGACY = [
  { nama: "Semen",        kolom: "Semen",      idForm: "semen",      alias: ["semen"] },
  { nama: "Batu Bata",    kolom: "Batu Bata",  idForm: "batuBata",   alias: ["batubata"] },
  { nama: "Genteng",      kolom: "Genteng",    idForm: "genteng",    alias: ["genteng"] },
  { nama: "Kalsiboard",   kolom: "Kalsiboard", idForm: "kalsiboard", alias: ["kalsiboard"] },
  { nama: "Kayu Balok",   kolom: "Kayu Balok", idForm: "kayuBalok",  alias: ["kayubalok"] },
  { nama: "Kayu Usuk",    kolom: "Kayu Usuk",  idForm: "kayuUsuk",   alias: ["kayuusuk"] },
  { nama: "Kayu Reng",    kolom: "Kayu Reng",  idForm: "kayuReng",   alias: ["kayureng"] },
  { nama: "Besi ø 6 mm",  kolom: "Besi 6mm",   idForm: "besi6mm",    alias: ["besi6mm", "besi6"] },
  { nama: "Besi ø 10 mm", kolom: "Besi 10mm",  idForm: "besi10mm",   alias: ["besi10mm", "besi10"] },
  { nama: "Terpal 3x4m",  kolom: "Terpal 3x4", idForm: "terpal3x4",  alias: ["terpal3x4m", "terpal3x4", "terpal34m", "terpal34"] },
  { nama: "Terpal 5x6m",  kolom: "Terpal 5x6", idForm: "terpal5x6",  alias: ["terpal5x6m", "terpal5x6", "terpal56m", "terpal56"] }
];

function normMaterial(s) {
  return String(s == null ? "" : s).toLowerCase().replace(/ø/g, "").replace(/[^a-z0-9]/g, "");
}

function slugBantuan(s) {
  return String(s == null ? "" : s).replace(/[^A-Za-z0-9]/g, "");
}

function escBantuan(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// Mencari padanan material lama. Kecocokan HARUS lewat alias/nama persis
// (bukan awalan) supaya item baru seperti "Semen Putih" tidak salah masuk
// ke kolom "Semen".
function legacySlot(namaMaterial) {
  const n = normMaterial(namaMaterial);
  if (!n) return null;
  return BANTUAN_LEGACY.find(x => normMaterial(x.nama) === n || x.alias.indexOf(n) !== -1) || null;
}

// Daftar material untuk panel edit di detail laporan: yang sudah terisi di
// laporan itu DITAMBAH semua item aktif di Inventori, supaya material baru
// tetap bisa ditambahkan ke laporan lama.
/* Kunci pembanding sebuah material. normMaterial() saja tidak cukup:
   "Terpal 5x6m" dan "Terpal 5x6" beda di akhiran meternya, padahal barangnya
   sama. Jembatannya sudah ada di BANTUAN_LEGACY, jadi tabel itu yang dipakai
   - bukan tabel kedua yang harus dirawat sendiri. GAS menjembatani hal yang
   sama lewat KOLOM_BANTUAN_LAMA. */
function kunciMaterial(nama) {
  const slot = legacySlot(nama);
  return slot ? normMaterial(slot.nama) : normMaterial(nama);
}

function gabungMaterial(bantuan) {
  const hasil = [];
  const sudah = {};

  /* Sebelumnya pencocokannya persis huruf demi huruf, sehingga "Terpal 5x6m"
     yang tersimpan di laporan dan "Terpal 5x6" yang terdaftar di Inventori
     muncul sebagai DUA kotak isian untuk barang yang sama - begitu juga
     "Besi ø 6 mm" dengan "Besi 6mm". */
  function tambah(n) {
    const k = String(n == null ? "" : n).trim();
    if (!k) return;
    const kunci = kunciMaterial(k);
    if (!kunci || sudah[kunci]) return;
    sudah[kunci] = 1;
    hasil.push(k);
  }

  // Ejaan yang sudah dipakai laporan didahulukan, supaya angka yang tersimpan
  // tidak berpindah ke ejaan lain hanya karena disimpan ulang.
  if (bantuan && typeof bantuan === "object") Object.keys(bantuan).forEach(tambah);
  try {
    if (typeof STM !== "undefined" && STM.getInventory) {
      STM.getInventory()
        .filter(it => it.Aktif === true || it.Aktif === "TRUE" || it.Aktif === "true")
        .forEach(it => tambah(it.Nama_Barang));
    }
  } catch (e) { console.error("[bantuan] gabungMaterial:", e); }
  return hasil;
}

/* Satuan dan sisa stok sebuah material, dicocokkan longgar seperti di atas.
   Dipakai panel Edit Bantuan supaya petugas tahu satuannya apa dan gudang
   masih punya berapa - tanpa harus pindah ke laman Logistik. */
function infoMaterial(nama) {
  const kunci = kunciMaterial(nama);
  try {
    if (typeof STM !== "undefined" && STM.getInventory) {
      const it = STM.getInventory().find(x => kunciMaterial(x.Nama_Barang) === kunci);
      if (it) return { satuan: it.Satuan || "", stok: Number(it.Stok_Akhir) || 0, ada: true };
    }
  } catch (e) { console.error("[bantuan] infoMaterial:", e); }
  return { satuan: "", stok: 0, ada: false };
}

/* =========================================================================
   PERSONIL
   -------------------------------------------------------------------------
   Nama disimpan sebagai satu teks dipisah koma - tapi gelar juga memakai
   koma ("Anang Dwi Resdianto, S.T., M.M."). Sebelumnya dibedakan dengan
   daftar 23 gelar yang ditulis satu per satu, jadi gelar di luar daftar itu
   memecah satu nama jadi dua.

   Aturannya sekarang satu saja: koma yang diikuti potongan bergaya gelar
   (huruf pendek berakhir titik, lalu koma atau habis) bukan pemisah nama.
   Berlaku untuk gelar apa pun, termasuk yang belum pernah muncul.
   ========================================================================= */
function pisahPersonil(raw) {
  const s = String(raw == null ? "" : raw).trim();
  if (!s || s === "-") return [];

  const potong = [];
  let mulai = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] !== ",") continue;
    const sisa = s.slice(i + 1).replace(/^\s+/, "");
    if (/^(?:[A-Za-z]{1,4}\.){1,5}[A-Za-z]{0,4}\.?(?=\s*(?:,|$))/.test(sisa)) continue;
    potong.push(s.slice(mulai, i).trim());
    mulai = i + 1;
  }
  potong.push(s.slice(mulai).trim());
  return potong.filter(Boolean);
}

/* Daftar nama yang rapi untuk dicetak dan disimpan: "A, S.T., , B,, C" ->
   "A, S.T., B, C". Koma kosong muncul kalau nama diketik lewat "Lainnya"
   dengan koma di ujung ("Parmuji,") lalu digabung lagi dengan ", ". */
function rapikanDaftarNama(raw) {
  const sudah = {};
  return pisahPersonil(raw)
    .map(function (n) { return n.replace(/^[\s,;]+|[\s,;]+$/g, "").replace(/\s+/g, " "); })
    .filter(function (n) {
      const k = n.toLowerCase();
      if (!n || sudah[k]) return false;
      sudah[k] = true;
      return true;
    })
    .join(", ");
}

/* Nama yang pernah dipakai di laporan mana pun, yang tersering di atas.
   Inilah isi dropdownnya - bukan daftar tetap yang harus dirawat terpisah. */
function daftarPersonilDikenal() {
  const hitung = {};
  (typeof allData !== "undefined" ? allData : []).forEach(function (d) {
    pisahPersonil(d.personil).forEach(function (n) { hitung[n] = (hitung[n] || 0) + 1; });
  });
  return Object.keys(hitung).sort(function (a, b) {
    return hitung[b] - hitung[a] || a.localeCompare(b, "id");
  });
}

function nilaiPersonil(idx) {
  const el = document.getElementById("input-personil-" + idx);
  return el ? pisahPersonil(el.value) : [];
}

/* Penggambarnya dipisah jadi fungsi murni yang mengembalikan HTML, supaya
   markup awal bisa ikut tercetak saat panel dibuat - innerHTML tidak
   menjalankan skrip, jadi tidak ada yang bisa mengisinya setelah itu. */
function htmlChipPersonil(idx, list) {
  if (!list.length) {
    return '<span class="rkd-kosong kecil">Belum ada personil dipilih.</span>';
  }
  return list.map(function (n, i) {
    return '<span class="rkd-cip-orang">' + escBantuan(n) +
             '<button type="button" onclick="hapusPersonil(\'' + idx + '\', ' + i + ')" ' +
               'title="Hapus ' + escBantuan(n) + '">&times;</button>' +
           '</span>';
  }).join("");
}

function htmlDaftarPersonil(idx, dipilih, ketik) {
  const q = String(ketik || "").trim().toLowerCase();
  const sudah = dipilih.map(function (n) { return n.toLowerCase(); });

  const tersedia = daftarPersonilDikenal().filter(function (n) {
    return sudah.indexOf(n.toLowerCase()) === -1 && (!q || n.toLowerCase().indexOf(q) !== -1);
  });

  let html = tersedia.slice(0, 60).map(function (n) {
    return '<button type="button" data-nama="' + escBantuan(n) + '" ' +
             'onclick="tambahPersonil(\'' + idx + '\', this.dataset.nama)" class="rkd-pilih">' +
             escBantuan(n) + '</button>';
  }).join("");

  // Nama baru baru ditawarkan setelah diketik, dan hanya bila belum ada
  // yang persis sama - supaya tidak memancing ejaan kembar.
  const ketikBersih = String(ketik || "").trim();
  const adaPersis = q && (sudah.indexOf(q) !== -1 ||
    tersedia.some(function (n) { return n.toLowerCase() === q; }));
  if (ketikBersih && !adaPersis) {
    html = '<button type="button" data-nama="' + escBantuan(ketikBersih) + '" ' +
             'onclick="tambahPersonil(\'' + idx + '\', this.dataset.nama)" class="rkd-pilih baru">' +
             '+ Tambah &ldquo;' + escBantuan(ketikBersih) + '&rdquo;</button>' + html;
  }

  return html || '<div class="rkd-kosong kecil tengah">Semua nama sudah dipilih.</div>';
}

function gambarChipPersonil(idx) {
  const wrap = document.getElementById("chip-personil-" + idx);
  if (wrap) wrap.innerHTML = htmlChipPersonil(idx, nilaiPersonil(idx));
}

function saringPersonil(idx) {
  const cari = document.getElementById("cari-personil-" + idx);
  const daftar = document.getElementById("daftar-personil-" + idx);
  if (daftar) daftar.innerHTML = htmlDaftarPersonil(idx, nilaiPersonil(idx), cari ? cari.value : "");
}

window.tambahPersonil = function (idx, nama) {
  nama = String(nama == null ? "" : nama).replace(/^[\s,;]+|[\s,;]+$/g, "");
  if (!nama) return;
  const hidden = document.getElementById("input-personil-" + idx);
  if (!hidden) return;
  const list = pisahPersonil(hidden.value);
  if (list.some(function (n) { return n.toLowerCase() === nama.toLowerCase(); })) return;
  list.push(nama);
  hidden.value = rapikanDaftarNama(list.join(", "));
  gambarChipPersonil(idx);
  const cari = document.getElementById("cari-personil-" + idx);
  if (cari) { cari.value = ""; cari.focus(); }
  saringPersonil(idx);
};

window.hapusPersonil = function (idx, pos) {
  const hidden = document.getElementById("input-personil-" + idx);
  if (!hidden) return;
  const list = pisahPersonil(hidden.value);
  list.splice(pos, 1);
  hidden.value = rapikanDaftarNama(list.join(", "));
  gambarChipPersonil(idx);
  saringPersonil(idx);
};

window.ketikPersonil = function (idx, ev) {
  // Enter memilih tawaran teratas - lebih cepat daripada meraih kursor.
  if (ev && ev.key === "Enter") {
    ev.preventDefault();
    const pertama = document.querySelector("#daftar-personil-" + idx + " button[data-nama]");
    if (pertama) tambahPersonil(idx, pertama.dataset.nama);
    return;
  }
  saringPersonil(idx);
};

// { "Semen": "Zak", ... } - dikirim ke GAS supaya sheet anak enak dibaca
function satuanBantuan() {
  const peta = {};
  try {
    if (typeof STM !== "undefined" && STM.getInventory) {
      STM.getInventory().forEach(it => {
        const n = String(it.Nama_Barang == null ? "" : it.Nama_Barang).trim();
        if (n) peta[n] = it.Satuan || "";
      });
    }
  } catch (e) { console.error("[bantuan] satuanBantuan:", e); }
  return peta;
}

/* -------------------------------------------------------------------------
   RENDER FIELD BANTUAN DI E-FORM DARI MASTER_BARANG
   ------------------------------------------------------------------------- */
let bantuanFieldsReady = false;

async function renderBantuanFields(paksa) {
  const wrap = document.getElementById("bantuan-fields");
  if (!wrap) return;
  if (bantuanFieldsReady && !paksa) return;

  let items = [];
  try {
    items = (typeof STM !== "undefined" && STM.ensureInventory) ? await STM.ensureInventory() : [];
  } catch (e) {
    console.error("[bantuan] gagal memuat Master_Barang:", e);
  }

  items = (items || []).filter(it => it.Aktif === true || it.Aktif === "TRUE" || it.Aktif === "true");

  // Kalau daftar item gagal dimuat, biarkan 11 field bawaan sebagai cadangan
  if (!items.length) return;

  wrap.innerHTML = items.map(it => {
    const slot = legacySlot(it.Nama_Barang);
    const id = slot ? slot.idForm : ("bantuan-extra-" + slugBantuan(it.Nama_Barang));
    const satuan = it.Satuan ? " <span>" + escBantuan(it.Satuan) + "</span>" : "";
    return '<div class="rkf-petak">' +
      '<label for="' + id + '" title="' + escBantuan(it.Nama_Barang) + '">' +
      escBantuan(it.Nama_Barang) + satuan + "</label>" +
      '<input type="number" min="0" inputmode="decimal" id="' + id + '" name="' + id + '" data-material="' + escBantuan(it.Nama_Barang) + '"' +
      ' placeholder="0">' +
      "</div>";
  }).join("");

  bantuanFieldsReady = true;
}

// Kumpulkan SELURUH material dari e-form -> { "Semen": 5, ... }
// Hanya yang jumlahnya > 0 yang ikut terkirim.
function kumpulkanSemuaBantuan() {
  const hasil = {};
  const inputs = document.querySelectorAll("#bantuan-fields input[data-material]");

  if (inputs.length) {
    inputs.forEach(el => {
      const v = parseFloat(el.value);
      if (!isNaN(v) && v > 0) hasil[el.dataset.material] = v;
    });
    return hasil;
  }

  // Cadangan: field statis 11 material, dipakai kalau Master_Barang gagal dimuat
  BANTUAN_LEGACY.forEach(function (m) {
    const el = document.getElementById(m.idForm);
    if (!el) return;
    const v = parseFloat(el.value);
    if (!isNaN(v) && v > 0) hasil[m.nama] = v;
  });
  return hasil;
}

// Muat daftar material di latar belakang supaya e-form siap saat dibuka
document.addEventListener("DOMContentLoaded", function () {
  setTimeout(function () { renderBantuanFields().catch(e => console.error(e)); }, 1200);
});

// Perbarui field e-form setiap kali form dibuka
(function () {
  const _origToggleFormView = window.toggleFormView;
  if (typeof _origToggleFormView === "function") {
    window.toggleFormView = function () {
      const r = _origToggleFormView.apply(this, arguments);
      const fv = document.getElementById("form-view");
      if (fv && !fv.classList.contains("hidden")) {
        renderBantuanFields(true).catch(e => console.error(e));
      }
      return r;
    };
  }
})();
