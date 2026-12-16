
/* Tombol status di pita atas bisa difokus & ditekan dengan keyboard. */
(function () {
  ["terkaji", "bantuan", "tuntas"].forEach(function (t) {
    const el = document.getElementById("tile-" + t);
    if (!el) return;
    el.setAttribute("role", "button");
    el.setAttribute("tabindex", "0");
    el.setAttribute("aria-pressed", "false");
    el.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); el.click(); }
    });
  });
})();
