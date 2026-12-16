
/* ===========================================================================
   MODE EDIT SEMUA
   ---------------------------------------------------------------------------
   Sebelumnya tiap kolom punya tombol pensilnya sendiri, dan tiap kali menyimpan
   berarti satu perjalanan ke Apps Script. Membetulkan sepuluh kolom berarti
   sepuluh perjalanan - di jaringan lapangan itu menyiksa.

   Tombol ini membuka semua kotak isian sekaligus, lalu mengirim seluruh
   perubahan kolom dalam SATU permintaan (mode 'updateMultiple').

   Dua hal yang sengaja dijaga:

   1. HANYA YANG BERUBAH YANG DIKIRIM. Saat mode dibuka, nilai awal tiap isian
      dicatat; saat disimpan, yang isinya masih sama dilewati. Ini bukan sekadar
      hemat - dropdown Desa/Kelurahan dan Jenis Bencana hanya berisi pilihan
      yang sah hari ini, jadi laporan lama yang nilainya di luar daftar akan
      tampil sebagai pilihan pertama. Mengirim semua kolom secara membabi buta
      akan menimpa nilai aslinya dengan nilai yang tidak pernah diketik siapa pun.

   2. BANTUAN PUNYA JALUR SENDIRI, dan hanya dilewati bila memang diubah.
      Menyimpan bantuan menggerakkan stok, jadi tidak boleh terkirim hanya
      karena tombol "Simpan" ditekan.
   =========================================================================== */
(function () {

  function panel() { return document.getElementById('sidebar-content'); }

  /* Semua isian yang dikelola mode ini, beserta pasangan tampil/editnya. */
  function blokEdit(idx) {
    const p = panel();
    if (!p) return [];
    const hasil = [];

    // Kolom biasa: dikenali dari penanda data-kolom
    p.querySelectorAll('[data-kolom]').forEach(function (edit) {
      const view = document.getElementById(edit.id.replace(/^edit-/, 'view-'));
      if (view) hasil.push({ edit: edit, view: view });
    });

    // Tiga blok yang punya markup khusus
    [['rekomendasi-edit-container', 'rekomendasi-view-container'],
     ['edit-personil-' + idx, 'view-personil-' + idx],
     ['edit-bantuan-' + idx, 'view-bantuan-' + idx]].forEach(function (pas) {
      const e = document.getElementById(pas[0]);
      const v = document.getElementById(pas[1]);
      if (e && v) hasil.push({ edit: e, view: v });
    });

    return hasil;
  }

  /* Nilai apa adanya dari sebuah blok, dipakai untuk membandingkan sebelum
     dan sesudah. Bentuknya string supaya gampang dibandingkan. */
  function bacaBlok(edit, idx) {
    if (edit.id === 'rekomendasi-edit-container') {
      return Array.prototype.map.call(
        edit.querySelectorAll('#rek-input-wrapper input'),
        function (i) { return i.value.trim(); }
      ).filter(function (v) { return v !== ''; }).join('; ');
    }
    if (edit.id === 'edit-personil-' + idx) {
      // Blok ini berisi dua kotak isian: penyimpan nilai dan kotak pencarian.
      // Yang dibandingkan harus penyimpan nilainya.
      const el = document.getElementById('input-personil-' + idx);
      return el ? el.value : '';
    }
    if (edit.id === 'edit-bantuan-' + idx) {
      const isi = [];
      edit.querySelectorAll('input[type="number"]').forEach(function (i) {
        isi.push(i.id + '=' + (i.value || ''));
      });
      return isi.join('|');
    }
    const isian = edit.querySelector('input, select, textarea');
    return isian ? isian.value : '';
  }

  function gambarBilah(idx, sedangEdit) {
    const bilah = document.getElementById('bilah-edit-semua');
    if (!bilah) return;
    bilah.innerHTML = sedangEdit
      ? '<div class="rkd-tombol-baris rapat">' +
          '<button onclick="batalEditSemua(\'' + idx + '\')" class="rkd-tombol-hantu kecil">Batal</button>' +
          '<button id="btn-simpan-semua" onclick="simpanEditSemua(\'' + idx + '\')" class="rkd-tombol-utama kecil">' +
            '<span class="material-symbols-outlined">save</span> Simpan</button>' +
        '</div>'
      : '<button onclick="bukaEditSemua(\'' + idx + '\')" class="rkd-tombol-garis kecil">' +
          '<span class="material-symbols-outlined">edit_note</span> Edit</button>';
    /* Penanda di wadah panel: selama mode sunting, kaki panel meminta
       perhatian ke tombol Simpan, dan seluruh isian terbaca sebagai formulir. */
    const wadah = document.getElementById('sidebar');
    if (wadah) wadah.classList.toggle('rkd-menyunting', !!sedangEdit);
  }

  /* Nama penerima yang dibetulkan ikut menular ke catatan Logistik. Kalau
     memang ada yang tersentuh, sebutkan berapa - mengubah catatan di modul
     lain bukan hal yang pantas terjadi diam-diam. */
  function ringkasSelarasNama(hasil) {
    const n = hasil && hasil.nama;
    if (!n) return '';
    if (n.status === 'gagal') {
      return '⚠️ Nama di Logistik belum ikut diperbarui: ' + (n.message || 'sebab tidak diketahui');
    }
    const bagian = [];
    if (n.catatan) bagian.push(n.catatan + ' catatan penyaluran');
    if (n.log) bagian.push(n.log + ' baris log');
    return bagian.length ? 'Nama di Logistik ikut dibetulkan (' + bagian.join(', ') + ')' : '';
  }

  /* =========================================================================
     SUSUN NARASI AI DI PANEL LAPORAN
     -------------------------------------------------------------------------
     Sama seperti tombol di e-form, tapi konteksnya diambil dari laporan yang
     sedang dibuka. Kolom yang sedang diedit dibaca dari kotak isiannya, bukan
     dari salinan di memori - kalau kecamatan baru saja dibetulkan, narasinya
     harus memakai yang baru.

     Satu perbedaan yang disengaja dari e-form: narasi lama TIDAK dihapus
     selagi menunggu, dan dikembalikan utuh bila gagal. Di e-form kolomnya
     masih kosong, jadi menimpanya tidak merugikan; di sini isinya laporan
     yang sudah tersimpan - satu gangguan jaringan tidak boleh melenyapkannya.

     Hasilnya hanya mengisi kotak isian. Tidak ada yang tersimpan sampai
     tombol "Simpan" ditekan.
     ========================================================================= */
  function nilaiKolomLaporan(idx, objKey, cadangan) {
    const el = document.getElementById('input-field-' + objKey + '-' + idx);
    const v = el ? String(el.value || '').trim() : '';
    return v || String(cadangan == null ? '' : cadangan).trim();
  }

  window.susunNarasiLaporan = async function (idx) {
    const item = (typeof allData !== 'undefined' ? allData : []).find(function (d) { return d.idx == idx; });
    if (!item) return;

    const kotak = document.getElementById('input-field-pengkajian-' + idx);
    const tombol = document.getElementById('btnAI-field-pengkajian-' + idx);
    if (!kotak) return;

    const bencana = nilaiKolomLaporan(idx, 'bencana', item.bencana);
    const kecamatan = nilaiKolomLaporan(idx, 'kec', item.kec);
    if (!bencana || !kecamatan) {
      showNotification('Jenis Bencana dan Kecamatan harus terisi dulu agar AI bisa menyusun narasi.');
      return;
    }

    const sebelum = kotak.value;                  // jaring pengaman
    const rupaTombol = tombol ? tombol.innerHTML : '';
    if (tombol) {
      tombol.disabled = true;
      tombol.innerHTML = '<span class="material-symbols-outlined text-[12px] animate-spin">progress_activity</span> Memproses...';
    }
    kotak.disabled = true;

    try {
      const params = new URLSearchParams({
        mode: 'generateAI',
        bencana: bencana,
        desa: nilaiKolomLaporan(idx, 'desakelurahan', item.desakelurahan) || 'desa tersebut',
        kecamatan: kecamatan,
        kerugian: item.nilaiKerugian || '0',
        panjang: item.panjang || '0',
        lebar: item.lebar || '0',
        konstruksi: item.konstruksi || 'tidak diketahui',
        anggotaKeluarga: item.jumlahKeluarga || '0',
        // Narasi yang ada sekarang dipakai sebagai bahan, bukan dibuang.
        catatanTambahan: sebelum.trim()
      }).toString();

      const res = await fetch(DATA_URL + '?' + params, { method: 'GET' });
      const hasil = await res.json();

      if (hasil && hasil.status === 'sukses' && hasil.text) {
        kotak.value = hasil.text;
        showNotification('Narasi tersusun. Periksa dulu, lalu tekan Simpan.');
      } else {
        throw new Error((hasil && hasil.message) || 'Gagal menyusun narasi.');
      }

    } catch (e) {
      console.error('[narasi AI]', e);
      kotak.value = sebelum;                      // kembalikan apa adanya
      showNotification('Gagal menyusun narasi: ' + e.message + ' — teks lama tidak diubah.');

    } finally {
      kotak.disabled = false;
      if (tombol) { tombol.disabled = false; tombol.innerHTML = rupaTombol; }
    }
  };

  window.bukaEditSemua = function (idx) {
    blokEdit(idx).forEach(function (b) {
      b.edit.classList.remove('hidden');
      b.view.classList.add('hidden');
      // Catat rupa awalnya, supaya nanti tahu mana yang benar-benar disentuh.
      b.edit.dataset.awal = bacaBlok(b.edit, idx);
    });
    gambarBilah(idx, true);
  };

  window.batalEditSemua = function (idx) {
    // Menggambar ulang panel mengembalikan semua isian ke nilai tersimpan.
    const item = (typeof allData !== 'undefined' ? allData : []).find(function (d) { return d.idx == idx; });
    if (item) openSidebarWithData(item);
  };

  window.simpanEditSemua = async function (idx) {
    const item = (typeof allData !== 'undefined' ? allData : []).find(function (d) { return d.idx == idx; });
    if (!item) return;

    const tombol = document.getElementById('btn-simpan-semua');
    const rupaTombol = tombol ? tombol.innerHTML : '';
    if (tombol) {
      tombol.disabled = true;
      tombol.innerHTML = '<span class="material-symbols-outlined text-[14px] animate-spin">progress_activity</span> Menyimpan';
    }

    const updates = {};          // untuk dikirim ke server
    const lokal = {};            // untuk memperbarui salinan di memori
    let bantuanBaru = null;      // null = bantuan tidak disentuh

    const salahIsian = [];
    blokEdit(idx).forEach(function (b) {
      const sekarang = bacaBlok(b.edit, idx);
      if (sekarang === b.edit.dataset.awal) return;   // tidak disentuh, lewati
      const tipeAngka = ['rupiah', 'angka', 'koordinat'].indexOf(b.edit.dataset.tipe) !== -1;
      if (tipeAngka) {
        const kol = b.edit.dataset.kolom, n = parseFloat(String(sekarang).replace(',', '.'));
        if (String(sekarang).trim() !== '' && !isFinite(n)) { salahIsian.push(kol + ' harus berupa angka'); return; }
        if (kol === 'Latitude' && isFinite(n) && (n < -11 || n > -5)) { salahIsian.push('Latitude di luar Jawa Timur (contoh -8.1723)'); return; }
        if (kol === 'Longitude' && isFinite(n) && (n < 110 || n > 116)) { salahIsian.push('Longitude di luar Jawa Timur (contoh 113.7031)'); return; }
        if (kol !== 'Latitude' && kol !== 'Longitude' && isFinite(n) && n < 0) { salahIsian.push(kol + ' tidak boleh negatif'); return; }
        const bersih = isFinite(n) ? n : '';
        updates[kol] = bersih;
        lokal[b.edit.dataset.objkey] = bersih;
        return;
      }

      if (b.edit.id === 'rekomendasi-edit-container') {
        updates['Rekomendasi'] = sekarang;
        lokal.rekomendasi = sekarang;

      } else if (b.edit.id === 'edit-personil-' + idx) {
        updates['Personil Terlibat'] = sekarang;
        lokal.personil = sekarang;

      } else if (b.edit.id === 'edit-bantuan-' + idx) {
        bantuanBaru = {};
        (typeof gabungMaterial === 'function' ? gabungMaterial(item.bantuan) : []).forEach(function (nama) {
          const el = document.getElementById('edit-bantuan-' + idx + '-' + slugBantuan(nama));
          if (!el) return;
          const angka = parseFloat(el.value);
          if (!isNaN(angka) && angka > 0) bantuanBaru[nama] = angka;
        });

      } else {
        let nilai = sekarang;
        // Samakan dengan cara simpan per kolom: "T" diganti spasi.
        if (b.edit.dataset.tipe === 'datetime') nilai = nilai.replace('T', ' ');
        updates[b.edit.dataset.kolom] = nilai;
        lokal[b.edit.dataset.objkey] = nilai;
      }
    });

    // Kalkulator kerusakan: tingkat & nilai kerusakan dihitung ulang dari komponennya
    const kalk = document.querySelector('#sidebar .rkd-kalk');
    if (kalk && typeof window.rkBacaKalkulator === 'function') {
      const hk = window.rkBacaKalkulator(kalk);
      if (hk.berubah) {
        if (hk.galat) salahIsian.push(hk.galat);
        else { Object.assign(updates, hk.updates); Object.assign(lokal, hk.lokal); }
      }
    }
    if (salahIsian.length) {
      showNotification('Belum disimpan: ' + salahIsian.join('; ') + '.');
      if (tombol) { tombol.disabled = false; tombol.innerHTML = rupaTombol; }
      return;
    }
    if (!Object.keys(updates).length && !bantuanBaru) {
      showNotification('Tidak ada yang diubah.');
      if (tombol) { tombol.disabled = false; tombol.innerHTML = rupaTombol; }
      return;
    }

    const pesan = [];
    try {
      /* Bantuan didahulukan. Kalau kolom Timestamp ikut diubah, kuncinya
         berpindah - jadi bantuan harus selesai selagi kunci lamanya masih
         berlaku di sheet. */
      if (bantuanBaru) {
        const res = await fetch(DATA_URL, {
          method: 'POST',
          redirect: 'follow',
          body: JSON.stringify({
            mode: 'updateBantuan',
            laporanId: item.timestamp,
            bantuan: bantuanBaru,
            satuanBantuan: (typeof satuanBantuan === 'function' ? satuanBantuan() : {})
          }),
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        });
        let hasil = null;
        try { hasil = JSON.parse(await res.text()); } catch (e) {}
        pesan.push(typeof ringkasPerubahanStok === 'function'
          ? ringkasPerubahanStok(hasil) : 'Bantuan tersimpan.');
        item.bantuan = bantuanBaru;
      }

      if (Object.keys(updates).length) {
        // Satu permintaan untuk semua kolom, dan balasannya dibaca - sama
        // seperti jalur bantuan. Membetulkan nama penerima ikut menyentuh
        // catatan di Logistik, dan jumlahnya perlu sampai ke pengguna.
        const res = await fetch(DATA_URL, {
          method: 'POST',
          redirect: 'follow',
          body: JSON.stringify({
            mode: 'updateMultiple',
            laporanId: item.timestamp,
            updates: updates,
            operator: (typeof isLoggedIn !== 'undefined' && isLoggedIn) ? 'Admin BPBD' : 'Tamu'
          }),
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        });

        let hasil = null;
        try { hasil = JSON.parse(await res.text()); } catch (e) {}
        if (hasil && hasil.status && hasil.status !== 'sukses') {
          throw new Error(hasil.message || 'Server menolak perubahan.');
        }

        const n = Object.keys(updates).length;
        pesan.unshift(n + ' kolom diperbarui');
        const selaras = ringkasSelarasNama(hasil);
        if (selaras) pesan.push(selaras);
        // folder Drive ikut dipindah/diganti nama bila tanggal atau identitas berubah
        if (hasil && hasil.folder) {
          if (hasil.folder.status === 'dipindah') pesan.push('Folder Drive dipindah ke ' + hasil.folder.ke);
          else if (hasil.folder.status === 'diganti-nama') pesan.push('Nama folder Drive ikut dibetulkan');
          if (hasil.folder.berkas) pesan.push(hasil.folder.berkas + ' nama berkas di Drive ikut dibetulkan');
          else if (hasil.folder.status === 'gagal') pesan.push('⚠️ Folder Drive belum ikut dipindah: ' + (hasil.folder.message || ''));
        }

        Object.keys(lokal).forEach(function (k) { item[k] = lokal[k]; });
        if (updates['Timestamp']) {
          item.timestamp = updates['Timestamp'];
          item.tanggalWaktu = updates['Timestamp'];
          item.dateObj = parseIndonesianDate(updates['Timestamp']) || new Date(updates['Timestamp']);
        }
      }

      showNotification(pesan.join(' · '));
      // titik di peta ikut pindah bila koordinat dibetulkan
      if ('Latitude' in updates || 'Longitude' in updates) { try { applyFiltersAndProcess(false); } catch (e) {} }
      openSidebarWithData(item);

    } catch (e) {
      console.error('[edit semua]', e);
      showNotification('Gagal menyimpan: ' + e.message);
      if (tombol) { tombol.disabled = false; tombol.innerHTML = rupaTombol; }
    }
  };

  /* Kalau pengguna menekan pensil satu kolom di tengah mode ini, semua kotak
     lain ikut ditutup - jadi bilahnya harus kembali ke rupa semula supaya
     tidak menawarkan "Simpan" atas kotak yang sudah tidak terbuka. */
  const tutupAsli = window.closeAllInlineEdits;
  if (typeof tutupAsli === 'function') {
    window.closeAllInlineEdits = function () {
      const hasil = tutupAsli.apply(this, arguments);
      const bilah = document.getElementById('bilah-edit-semua');
      if (bilah && document.getElementById('btn-simpan-semua')) {
        const cocok = /bukaEditSemua\('([^']*)'\)|simpanEditSemua\('([^']*)'\)/.exec(bilah.innerHTML);
        if (cocok) gambarBilah(cocok[1] || cocok[2], false);
      }
      return hasil;
    };
  }
})();
