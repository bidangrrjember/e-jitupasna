
// ============================================================
// CUSTOM POPUP SYSTEM
// ============================================================
window._popupCancelable = false;

function showCustomPopup({ title, message, type = 'info', confirmText = 'OK', cancelText = null, cancelable = false }) {
  return new Promise(resolve => {
    const overlay  = document.getElementById('custom-popup-overlay');
    const box      = document.getElementById('custom-popup-box');
    const iconEl   = document.getElementById('custom-popup-icon');
    const titleEl  = document.getElementById('custom-popup-title');
    const msgEl    = document.getElementById('custom-popup-message');
    const btnsEl   = document.getElementById('custom-popup-buttons');

    window._popupCancelable = cancelable;

    // Icon & warna berdasarkan type
    const config = {
      info:    { icon: 'info',          bg: 'bg-blue-100 dark:bg-blue-900/40',   text: 'text-blue-600 dark:text-blue-400',   btn: 'bg-blue-500 hover:bg-blue-600' },
      success: { icon: 'check_circle',  bg: 'bg-green-100 dark:bg-green-900/40', text: 'text-green-600 dark:text-green-400', btn: 'bg-green-500 hover:bg-green-600' },
      warning: { icon: 'warning',       bg: 'bg-yellow-100 dark:bg-yellow-900/40', text: 'text-yellow-600 dark:text-yellow-400', btn: 'bg-yellow-500 hover:bg-yellow-600' },
      error:   { icon: 'error',         bg: 'bg-red-100 dark:bg-red-900/40',     text: 'text-red-600 dark:text-red-400',     btn: 'bg-red-500 hover:bg-red-600' },
      confirm: { icon: 'help',          bg: 'bg-purple-100 dark:bg-purple-900/40', text: 'text-purple-600 dark:text-purple-400', btn: 'bg-purple-500 hover:bg-purple-600' },
    };
    const c = config[type] || config.info;

    iconEl.className = `w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${c.bg} ${c.text}`;
    iconEl.innerHTML = `<span class="material-symbols-outlined text-xl">${c.icon}</span>`;
    titleEl.textContent  = title;
    msgEl.textContent    = message;

    // Tombol
    btnsEl.innerHTML = '';
    if (cancelText) {
      const btnCancel = document.createElement('button');
      btnCancel.textContent = cancelText;
      btnCancel.className = 'px-4 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-all';
      btnCancel.onclick = () => closeCustomPopup(false, resolve);
      btnsEl.appendChild(btnCancel);
    }
    const btnOk = document.createElement('button');
    btnOk.textContent = confirmText;
    btnOk.className = `px-4 py-2 text-sm rounded-lg text-white font-semibold transition-all ${c.btn}`;
    btnOk.onclick = () => closeCustomPopup(true, resolve);
    btnsEl.appendChild(btnOk);

    // Tampilkan
    overlay.classList.remove('hidden');
    requestAnimationFrame(() => {
      box.classList.remove('scale-95', 'opacity-0');
      box.classList.add('scale-100', 'opacity-100');
    });

    window._popupResolve = resolve;
    setTimeout(() => btnOk.focus(), 100);
  });
}

function closeCustomPopup(result, resolve) {
  const overlay = document.getElementById('custom-popup-overlay');
  const box     = document.getElementById('custom-popup-box');
  box.classList.add('scale-95', 'opacity-0');
  box.classList.remove('scale-100', 'opacity-100');
  setTimeout(() => overlay.classList.add('hidden'), 200);
  const fn = resolve || window._popupResolve;
  if (fn) fn(result);
}

// Shorthand functions (pengganti alert & confirm)
function customAlert(message, type = 'info', title = null) {
  const titles = { info: 'Informasi', success: 'Berhasil', warning: 'Perhatian', error: 'Terjadi Kesalahan' };
  return showCustomPopup({ title: title || titles[type] || 'Informasi', message, type, confirmText: 'OK' });
}
function customConfirm(message, title = 'Konfirmasi') {
  return showCustomPopup({ title, message, type: 'confirm', confirmText: 'Ya', cancelText: 'Batal', cancelable: true });
}
