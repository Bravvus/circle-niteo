// Posizione del locale e tasti per le mappe nella prevendita
(function () {
  var NOME = "Perunque";
  var INDIRIZZO = "Via Roma 49/51, Pavona";
  var LAT = 41.7228731, LNG = 12.6171598;
  var APPLE = "https://maps.apple.com/?daddr=" + LAT + "," + LNG + "&q=" + encodeURIComponent(NOME);
  var GOOGLE = "https://www.google.com/maps/dir/?api=1&destination=" + LAT + "," + LNG +
    "&destination_place_id=ChIJEazwegCPJRMRnxMKtF7Zpu8";

  var css = document.createElement("style");
  css.textContent =
    ".pass .ploc{margin:22px auto 0;max-width:340px;text-align:center}" +
    ".pass .ploc .paddr{color:#d8cdb8;font-size:14px;letter-spacing:.03em;line-height:1.5}" +
    ".pass .ploc .paddr b{display:block;color:var(--gold,#d8b77a);font-weight:500;letter-spacing:.25em;text-transform:uppercase;font-size:12px;margin-bottom:2px}" +
    ".pass .ploc .pbtns{display:flex;gap:10px;margin-top:14px}" +
    ".pass .ploc a{flex:1;display:flex;align-items:center;justify-content:center;gap:6px;padding:13px 8px;border-radius:14px;text-decoration:none;font-weight:600;font-size:14.5px}" +
    ".pass .ploc a.apple{background:var(--grad,linear-gradient(135deg,#f3e3c0,#d8b77a,#a8834a));color:#120d05}" +
    ".pass .ploc a.google{border:1px solid var(--gold3,#a8834a);color:var(--gold2,#f3e3c0)}";
  document.head.appendChild(css);

  function aggiungi() {
    var pass = document.querySelector(".pass");
    if (!pass || pass.querySelector(".ploc")) return;
    var box = document.createElement("div");
    box.className = "ploc";
    box.innerHTML =
      '<div class="paddr"><b>📍 ' + NOME + "</b>" + INDIRIZZO + "</div>" +
      '<div class="pbtns">' +
      '<a class="apple" href="' + APPLE + '" target="_blank" rel="noopener">Vai con Mappe</a>' +
      '<a class="google" href="' + GOOGLE + '" target="_blank" rel="noopener">Vai con Maps</a>' +
      "</div>";
    var foot = pass.querySelector(".pfoot");
    pass.insertBefore(box, foot || null);
  }

  function avvia() {
    var view = document.getElementById("view");
    if (!view) return;
    aggiungi();
    new MutationObserver(aggiungi).observe(view, { childList: true, subtree: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", avvia);
  else avvia();
})();
