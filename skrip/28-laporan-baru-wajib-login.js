
/* Laporan baru hanya bisa dikirim petugas yang login (server menolak kiriman
   tanpa token). Tamu yang menekan tombol Laporan Baru diminta login dulu. */
(function () {
  "use strict";
  const minta = function () {
    Promise.resolve(typeof customConfirm === "function" ? customConfirm("Laporan baru hanya bisa dikirim petugas yang sudah login. Login sekarang?", "Perlu login") : false)
      .then(function (ya) {
        if (!ya) return;
        const m = document.getElementById("auth-modal");
        if (m) { m.classList.remove("hidden"); setTimeout(function () { const p = document.getElementById("login-password"); if (p) p.focus(); }, 120); }
      });
  };
  const masuk = function () { return typeof isLoggedIn !== "undefined" && isLoggedIn === true; };
  const asli = window.toggleFormView;
  if (typeof asli === "function") {
    window.toggleFormView = function () {
      const fv = document.getElementById("form-view");
      if (fv && fv.classList.contains("hidden") && !masuk()) { minta(); return; }
      return asli.apply(this, arguments);
    };
  }
  document.addEventListener("click", function (e) {
    const b = e.target.closest && e.target.closest('#sk-nav [data-ke="lapor"]');
    if (!b || masuk()) return;
    if (window.rkSaku2 && rkSaku2.S && rkSaku2.S.lapor) return;
    e.preventDefault(); e.stopImmediatePropagation();
    minta();
  }, true);
})();
