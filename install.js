// Guida "Aggiungi alla Home" per iPhone e Android.
(function () {
  var ua = navigator.userAgent || "";
  var standalone = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  var ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var android = /Android/i.test(ua);
  var deferred = null;

  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferred = e; });

  if (standalone || (!ios && !android)) return;
  if (/[#&]qr=/.test(location.hash)) return; // pagina della prevendita: è per gli ospiti

  function hidden() { try { return Date.now() < +(localStorage.getItem("instHide") || 0); } catch (e) { return false; } }
  function hideFor(days) { try { localStorage.setItem("instHide", String(Date.now() + days * 864e5)); } catch (e) {} }

  var appName = "";
  if (/Instagram/i.test(ua)) appName = "Instagram";
  else if (/FBAN|FBAV|FB_IAB/i.test(ua)) appName = "Facebook";
  else if (/WhatsApp/i.test(ua)) appName = "WhatsApp";
  else if (/Telegram/i.test(ua)) appName = "Telegram";
  else if (/TikTok|musical_ly/i.test(ua)) appName = "TikTok";
  else if (/Snapchat/i.test(ua)) appName = "Snapchat";
  else if (/GSA\//i.test(ua)) appName = "l'app Google";
  var link = location.origin + location.pathname;
  var SHARE = '<span class="ico">⬆︎</span>';

  function steps() {
    if (appName) {
      return '<p class="muted">Sei dentro ' + appName + ': da qui il telefono non lascia aggiungere l\'app alla Home. Aprila nel browser:</p><ol class="isteps">' +
        (ios
          ? '<li><span>Tocca <b>⋯</b> (in alto o in basso) e scegli <b>Apri in Safari</b>. Se non c\'è, copia il link qui sotto e incollalo in <b>Safari</b>.</span></li>'
          : '<li><span>Tocca <b>⋮</b> in alto a destra e scegli <b>Apri in Chrome</b> (o "Apri nel browser"). Se non c\'è, copia il link qui sotto e incollalo in <b>Chrome</b>.</span></li>') +
        '<li><span>Nel browser tocca di nuovo <b>Metti l\'app sulla Home</b> e segui i passi.</span></li></ol>' +
        '<button class="btn ghost full" id="instCopy">Copia il link dell\'app</button>';
    }
    if (ios) {
      return '<ol class="isteps">' +
        '<li><span>Se in basso a destra vedi l\'icona di <b>Safari</b> (la bussola), toccala prima: l\'app si apre in Safari.</span></li>' +
        '<li><span>Tocca il tasto <b>Condividi</b> ' + SHARE + '. Se non lo vedi, tocca prima <b>⋯</b> in basso.</span></li>' +
        '<li><span>Scorri e tocca <b>Aggiungi alla schermata Home</b>.</span></li>' +
        '<li><span>Tocca <b>Aggiungi</b>. Da ora apri l\'app dall\'icona The Circle.</span></li></ol>' +
        '<p class="muted">Usi Chrome sull\'iPhone? Tocca ' + SHARE + ' in alto a destra, poi <b>Aggiungi alla schermata Home</b>.</p>';
    }
    return (deferred ? '<button class="btn primary full" id="instNow">Installa adesso</button><p class="muted" style="margin-top:12px">Se non funziona:</p>' : '') +
      '<ol class="isteps">' +
      '<li><span>Apri questa pagina in <b>Chrome</b>.</span></li>' +
      '<li><span>Tocca <b>⋮</b> in alto a destra.</span></li>' +
      '<li><span>Tocca <b>Aggiungi a schermata Home</b> (o <b>Installa app</b>), poi <b>Aggiungi</b>.</span></li></ol>' +
      '<p class="muted">Con Samsung Internet: tocca <b>≡</b> in basso, poi <b>Aggiungi pagina a</b> → <b>Schermata Home</b>.</p>';
  }

  function openGuide() {
    var bg = document.createElement("div");
    bg.className = "sheet-bg show";
    bg.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-label="Metti l\'app sulla Home"><div class="grab"></div>' +
      '<h2>Metti l\'app sulla Home</h2>' + steps() +
      '<button class="btn ghost full" id="instClose" style="margin-top:10px">Chiudi</button></div>';
    document.body.appendChild(bg);
    function close() { bg.remove(); }
    bg.addEventListener("click", function (e) { if (e.target === bg) close(); });
    bg.querySelector("#instClose").onclick = close;
    var c = bg.querySelector("#instCopy");
    if (c) c.onclick = function () {
      (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(
        function () { c.textContent = "Link copiato ✓"; },
        function () { c.textContent = link; });
    };
    var n = bg.querySelector("#instNow");
    if (n) n.onclick = function () {
      deferred.prompt();
      deferred.userChoice.then(function () { deferred = null; close(); var b = document.getElementById("instBar"); if (b) b.remove(); });
    };
  }

  function addBar() {
    if (hidden() || document.getElementById("instBar") || document.body.classList.contains("passmode")) return;
    var header = document.querySelector(".app header");
    if (!header) return;
    var bar = document.createElement("div");
    bar.className = "inst";
    bar.id = "instBar";
    bar.innerHTML = '<p>📲 Metti l\'app sulla Home del telefono</p><button class="btn primary sm" id="instHow">Come si fa</button><button class="x" id="instX" aria-label="Chiudi">×</button>';
    header.insertAdjacentElement("afterend", bar);
    bar.querySelector("#instHow").onclick = openGuide;
    bar.querySelector("#instX").onclick = function () { hideFor(3); bar.remove(); };
  }

  window.circleInstallGuide = openGuide;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addBar); else addBar();
})();
