import { createApi, DEMO } from "./data.js?v=7"; import { renderConti } from "./conti.js?v=9";

// ---------- utils ----------
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const initials = n => (n || "?").trim().split(/\s+/).slice(0, 2).map(w => w[0]).join("").toUpperCase();
const maskPhone = p => { const d = (p || "").replace(/\D/g, ""); return d.length < 6 ? d : d.slice(0, 3) + " •••• " + d.slice(-3); };
const fmtDate = d => d ? new Date(d + "T00:00").toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "short" }) : "";
const fmtTime = t => t ? new Date(t).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }) : "";
const localISO = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const SITE = location.origin + location.pathname;
const ROLE = { owner: "Titolare", pr: "PR", door: "Porta" };
const ls = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
function toast(t) { const el = $("#toast"); el.textContent = t; el.classList.add("show"); clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove("show"), 2600); }
const errMsg = e => (e && (e.message || e.error_description)) || "Qualcosa è andato storto";
function buzz(p) { try { navigator.vibrate && navigator.vibrate(p); } catch {} }

// ---------- state ----------
const S = { api: null, session: null, wss: [], ws: null, events: [], guests: [], tab: "events", eventId: null, filter: "", doorEvent: "", uid: null };
const role = () => S.ws?.role;
const canManage = () => ["owner", "pr"].includes(role());

// ---------- hash routes (#qr=CODE, #join=CODE) ----------
function readHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  return { qr: h.get("qr"), ev: h.get("e"), join: h.get("join") };
}

// ---------- boot ----------
(async function boot() {
  const h = readHash();
  if (h.qr) return renderPass(h.qr.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8), h.ev || "");
  if (h.join) ls.set("pendingJoin", h.join.toUpperCase());

  try { S.api = await createApi(); }
  catch (e) { $("#view").innerHTML = `<div class="empty">Connessione non riuscita.<br>${esc(errMsg(e))}</div>`; return; }
  if (DEMO) $("#demoBar").classList.remove("hidden");
  const sync = $("#sync"); sync.querySelector("span").textContent = DEMO ? "Demo" : "Live"; if (!DEMO) sync.classList.add("on");

  S.session = await S.api.session();
  await route();
  S.api.onAuth(async s => { const was = !!S.session; S.session = s; if (!!s !== was) await route(); });
})();

async function route() {
  if (location.hash) history.replaceState(null, "", SITE);
  if (!S.session) { $("#nav").classList.add("hidden"); return renderLogin(); }
  S.uid = await S.api.uid();
  try { S.wss = await S.api.myWorkspaces(); } catch (e) { S.wss = []; toast(errMsg(e)); }
  const pending = ls.get("pendingJoin");
  if (pending) { ls.set("pendingJoin", ""); return renderOnboard(pending); }
  if (!S.wss.length) return renderOnboard();
  const last = ls.get("ws");
  await openWs(S.wss.find(w => w.id === last) || S.wss[0]);
}

async function openWs(ws) {
  S.ws = ws; ls.set("ws", ws.id);
  $("#wsName").textContent = ws.name.toUpperCase();
  S.tab = canManage() ? "events" : "door"; S.eventId = null;
  $("#nav").classList.remove("hidden");
  $("#nav [data-tab=events]").classList.toggle("hidden", !canManage()); $("#nav [data-tab=conti]").classList.toggle("hidden", role() !== "owner");
  await reload();
  let t; S.api.subscribe(ws.id, () => { clearTimeout(t); t = setTimeout(reload, 250); });
}

async function reload() {
  if (!S.ws) return;
  try {
    const [ev, gs] = await Promise.all([S.api.events(S.ws.id), canManage() ? S.api.guests(S.ws.id) : Promise.resolve([])]);
    S.events = ev || []; S.guests = gs || []; if (role() === "owner") S.api.members(S.ws.id).then(ms => { S.prNames = Object.fromEntries(ms.map(m => [m.user_id, m.display_name || "PR"])); render(); }).catch(() => {});
  } catch (e) { toast(errMsg(e)); }
  render();
}

// ---------- guest pass (link in WhatsApp, no login) ----------
function renderPass(code, evName) {
  const h = new URLSearchParams(location.hash.slice(1));
  const name = h.get("n") || "", plus = parseInt(h.get("p")) || 0, d = h.get("d") || "", t = h.get("t") || "", venue = h.get("v") || "", tb = h.get("tb") || "";
  document.body.classList.add("passmode");
  $("#nav").classList.add("hidden");
  $("#sync").classList.add("hidden");
  const when = [fmtDate(d), t].filter(Boolean).join(" · ");
  $("#view").innerHTML = `
    <div class="pass${tb ? " vip" : ""}">
      <div class="plogo" role="img" aria-label="The Circle"></div>
      <div class="prule">${tb ? "Table pass · VIP" : "La tua prevendita"}</div>
      ${name ? `<div class="pname">${esc(name)}</div>` : ""}
      ${plus ? `<div class="pplus">+ ${plus} ${plus === 1 ? "accompagnatore" : "accompagnatori"}</div>` : ""}
      ${tb ? `<div class="ptav"><small>Tavolo riservato</small><span>${esc(tb)}</span></div>` : ""}
      <div class="pcard"><div class="pinner">
        <div class="pev">${esc(evName || "The Circle × Niteo")}</div>
        ${when || venue ? `<div class="pmeta">${esc(when)}${when && venue ? "<br>" : ""}${esc(venue)}</div>` : `<div style="height:16px"></div>`}
        <div class="pqr" id="qr"></div>
        <div class="pcode">${esc(code)}</div>
        <div class="phint">Mostra questo QR alla porta</div>
      </div></div>
      <div class="pfoot">${tb ? "Tavolo riservato <b>·</b> Ingresso prioritario" : "Exclusive <b>·</b> Student <b>·</b> Events"}</div>
    </div>`;
  try { new QRCode($("#qr"), { text: "CIRCLE:" + code, width: 210, height: 210, colorDark: "#0a0805", colorLight: "#f6ecd6", correctLevel: QRCode.CorrectLevel.M }); } catch {}
}

// ---------- login ----------
function renderLogin() {
  $("#wsName").textContent = "GUEST LIST";
  $("#view").innerHTML = `
    <h1>Liste, QR e porta. Dal telefono.</h1>
    <p class="sub">Crei la serata, metti i nomi, mandi il QR su WhatsApp. Alla porta scansionano e vedi chi è entrato.</p>
    <div class="card">
      <form id="f1">
        <div class="field"><label for="email">La tua email</label><input id="email" type="email" autocomplete="email" inputmode="email" required placeholder="nome@esempio.it"></div>
        <div class="field"><label for="pw">Password</label><input id="pw" type="password" autocomplete="current-password" required minlength="6" placeholder="Almeno 6 caratteri"></div>
        <p class="muted" style="margin:0 0 12px">La prima volta scegli tu una password: l'account si crea da solo.</p>
        <button class="btn primary full" id="b1">Entra</button>
        <button type="button" class="btn ghost full" id="forgot" style="margin-top:10px">Password dimenticata</button>
      </form>
      <div id="f2" class="hidden">
        <p class="muted" id="sentTo"></p>
        <button type="button" class="btn ghost full" id="again">Torna indietro</button>
      </div>
      <div class="err" id="err"></div>
    </div>
    <div class="steps">
      <div class="step"><div class="n">1</div><div><b>Crei la serata</b><p>Nome, locale, data. Un minuto.</p></div></div>
      <div class="step"><div class="n">2</div><div><b>Metti i nomi e mandi il QR</b><p>Un tocco e parte su WhatsApp, dal tuo numero.</p></div></div>
      <div class="step"><div class="n">3</div><div><b>La porta scansiona</b><p>Con la fotocamera del telefono. Vedi chi entra in diretta.</p></div></div>
    </div>`;
  $("#f1").onsubmit = async ev => {
    ev.preventDefault(); $("#err").textContent = "";
    const email = $("#email").value.trim(), pw = $("#pw").value;
    if (!email || pw.length < 6) { $("#err").textContent = "Scrivi email e una password di almeno 6 caratteri"; return; }
    $("#b1").disabled = true;
    try { await S.api.passwordLogin(email, pw); } catch (e) { const er = $("#err"); if (er) er.textContent = errMsg(e); }
    const b1 = $("#b1"); if (b1) b1.disabled = false;
  };
  $("#forgot").onclick = async () => {
    $("#err").textContent = "";
    const email = $("#email").value.trim();
    if (!email) { $("#err").textContent = "Scrivi prima la tua email"; return; }
    try {
      await S.api.sendCode(email);
      $("#f1").classList.add("hidden"); $("#f2").classList.remove("hidden");
      $("#sentTo").textContent = `Ti abbiamo mandato un'email a ${email}: aprila da questo telefono e tocca il link. Una volta dentro, scegli una nuova password dalla scheda Team.`;
    } catch (e) { $("#err").textContent = /rate limit/i.test(errMsg(e)) ? "Troppe email in poco tempo: riprova tra un'ora." : errMsg(e); }
  };
  $("#again").onclick = () => { $("#f2").classList.add("hidden"); $("#f1").classList.remove("hidden"); };
}

// ---------- onboarding ----------
async function renderOnboard(prefill = "") {
  $("#nav").classList.add("hidden");
  const hasWs = S.wss.length > 0;
  let open = [];
  try { open = (await S.api.openTeams()).filter(t => !S.wss.some(w => w.id === t.id)); } catch {}
  $("#view").innerHTML = `
    ${hasWs ? `<button class="back" id="back">← Indietro</button>` : ""}
    <h1>${prefill ? "Entra nel team" : "Benvenuto"}</h1>
    <p class="sub">Scrivi il tuo nome ed entra nel team.</p>
    <div class="field"><label for="jn">Il tuo nome</label><input id="jn" autocomplete="name" required placeholder="Marco Rossi"></div>
    ${open.length && !prefill ? `
    <div class="stack">
      ${open.map(t => `<button class="btn primary full" data-open="${esc(t.id)}">Entra in ${esc(t.name)}</button>`).join("")}
    </div>
    <p class="muted" style="margin:18px 0 8px">Hai un codice d'invito (per esempio per la porta)?</p>` : ""}
    <div class="card">
      <h2>Entra con un codice</h2>
      <form id="fj" style="margin-top:12px">
        <div class="field"><label for="jc">Codice d'invito</label><input id="jc" required class="bigcode" style="text-transform:uppercase" maxlength="8" value="${esc(prefill)}" placeholder="K7QX2M9A"></div>
        <button class="btn ${open.length && !prefill ? "ghost" : "primary"} full">Entra con il codice</button>
      </form>
    </div>
    ${prefill ? "" : `
    <div class="card" style="margin-top:12px">
      <h2>Crea un team</h2>
      <p class="muted">Solo per il titolare. Poi inviti PR e porta.</p>
      <form id="fc">
        <div class="field"><label for="cw">Nome del team</label><input id="cw" required placeholder="The Circle"></div>
        <button class="btn ghost full">Crea team</button>
      </form>
    </div>`}
    <div class="err" id="err"></div>
    <button class="btn ghost full" id="out" style="margin-top:8px">Esci</button>`;
  const myName = () => { const n = $("#jn").value.trim(); if (!n) { $("#err").textContent = "Scrivi prima il tuo nome"; $("#jn").focus(); } return n; };
  if (hasWs) $("#back").onclick = () => openWs(S.ws || S.wss[0]);
  $("#out").onclick = () => S.api.signOut();
  document.querySelectorAll("[data-open]").forEach(b => b.onclick = async () => {
    $("#err").textContent = ""; const n = myName(); if (!n) return;
    b.disabled = true;
    try { const id = await S.api.joinOpen(b.dataset.open, n); await afterJoin(id); toast("Sei entrato nel team"); }
    catch (e) { $("#err").textContent = errMsg(e); b.disabled = false; }
  });
  $("#fj").onsubmit = async ev => {
    ev.preventDefault(); $("#err").textContent = ""; const n = myName(); if (!n) return;
    try { const id = await S.api.joinWorkspace($("#jc").value.trim().toUpperCase(), n); await afterJoin(id); }
    catch (e) { $("#err").textContent = errMsg(e); }
  };
  const fc = $("#fc");
  if (fc) fc.onsubmit = async ev => {
    ev.preventDefault(); $("#err").textContent = ""; const n = myName(); if (!n) return;
    try { const id = await S.api.createWorkspace($("#cw").value.trim(), n); await afterJoin(id); toast("Team creato"); }
    catch (e) { $("#err").textContent = errMsg(e); }
  };
}
async function afterJoin(id) {
  S.wss = await S.api.myWorkspaces();
  await openWs(S.wss.find(w => w.id === id) || S.wss[0]);
}

// ---------- render ----------
function render() {
  document.querySelectorAll("#nav button").forEach(b => b.classList.toggle("on", b.dataset.tab === S.tab));
  if (S.tab !== "door") stopCam();
  const v = $("#view");
  if (S.tab === "door") return renderDoor(v);
  if (S.tab === "team") return renderTeam(v); if (S.tab === "conti" && role() === "owner") return renderConti(v, { S, esc, initials, fmtDate, localISO, toast, render, guestsOf });
  if (S.eventId && S.events.find(e => e.id === S.eventId)) return renderEvent(v);
  S.eventId = null; renderEvents(v);
}
document.querySelectorAll("#nav button").forEach(b => b.onclick = () => { S.tab = b.dataset.tab; render(); scrollTo(0, 0); });

const guestsOf = eid => S.guests.filter(g => g.event_id === eid); const payTag = g => role() === "owner" ? `<span class="pay${g.paid ? " on" : ""}" data-pay="${esc(g.id)}" role="switch" aria-checked="${!!g.paid}"><i></i>${g.paid ? "Pagato" : "Da pagare"}</span>` : ""; const prTag = g => role() === "owner" && S.prNames ? `<b style="display:block;color:var(--gold2);font-weight:600;margin-top:2px">Venduta da ${esc(S.prNames[g.added_by] || "?")}${g.price != null ? " · " + esc(+g.price) + "€ a persona" : ""}</b>` : "";

function renderEvents(v) {
  const today = localISO(new Date());
  const up = S.events.filter(e => !e.date || e.date >= today), past = S.events.filter(e => e.date && e.date < today).reverse();
  const card = e => {
    const gs = guestsOf(e.id), inn = gs.filter(g => g.entered).length, pct = gs.length ? Math.round(inn / gs.length * 100) : 0;
    return `<div class="card ev" data-id="${esc(e.id)}" role="button" tabindex="0">
      <div class="date">${esc(fmtDate(e.date))}${e.time ? " · " + esc(e.time) : ""}</div>
      <div class="name">${esc(e.name)}</div>
      <div class="venue">${esc(e.venue)}</div>
      <div class="stat"><b>${inn}/${gs.length}</b><span>entrati</span></div>
      <div class="bar"><i style="width:${pct}%"></i></div>
    </div>`;
  };
  v.innerHTML = `
    <h1>Le serate</h1>
    <p class="sub">${role() === "owner" ? "Vedi le liste di tutti i PR del team." : "Vedi solo i tuoi clienti. Le serate sono del team."}</p>
    <button class="btn primary full" id="newEv">＋ Nuova serata</button>
    <div class="stack" style="margin-top:16px">
      ${up.length ? up.map(card).join("") : `<div class="empty"><div class="ring"></div>Nessuna serata in arrivo.<br>Creane una: ci vuole un minuto.</div>`}
    </div>
    ${past.length ? `<h2 style="margin:26px 0 12px;font-size:16px;color:var(--muted)">Passate</h2><div class="stack">${past.slice(0, 10).map(card).join("")}</div>` : ""}`;
  $("#newEv").onclick = () => openEventSheet();
  v.querySelectorAll(".ev").forEach(el => {
    const go = () => { S.eventId = el.dataset.id; S.filter = ""; S.view = "all"; render(); scrollTo(0, 0); };
    el.onclick = go; el.onkeydown = ev => { if (ev.key === "Enter") go(); };
  });
}

function renderEvent(v) {
  const e = S.events.find(x => x.id === S.eventId);
  const gs = guestsOf(e.id);
  const inn = gs.filter(g => g.entered).length, sent = gs.filter(g => g.sent).length;
  const people = gs.reduce((n, g) => n + 1 + (+g.plus || 0), 0);
  const f = S.filter.toLowerCase(), view = S.view || "all";
  let shown = f ? gs.filter(g => (g.name + " " + g.phone + " " + g.code).toLowerCase().includes(f)) : gs;
  if (view === "todo") shown = shown.filter(g => !g.sent); else if (view === "in") shown = shown.filter(g => g.entered);
  const tavoli = [...new Set(gs.filter(g => g.tavolo).map(g => g.tavolo))].sort((a, b) => a.localeCompare(b));
  const canEdit = role() === "owner" || e.created_by === S.uid;
  v.innerHTML = `
    <button class="back" id="back">← Serate</button>
    <div class="kick">${esc(fmtDate(e.date))}${e.time ? " · " + esc(e.time) : ""}</div>
    <h1>${esc(e.name)}</h1>
    <p class="sub" style="margin-bottom:4px">${esc(e.venue)}</p>
    <div class="kpis">
      <div class="kpi"><b>${gs.length}</b><span>in lista (${people} pers.)</span></div>
      <div class="kpi"><b>${sent}</b><span>QR mandati</span></div>
      <div class="kpi"><b style="color:var(--ok)">${inn}</b><span>entrati</span></div>
    </div>
    <div class="seats" id="seats"></div><div class="row addrow">
      <button class="btn add" id="addG">＋ Persona</button>
      <button class="btn add" id="addT">＋ Tavolo</button>
    </div>
    <input class="input search" id="q" type="search" placeholder="Cerca nome, numero o codice" value="${esc(S.filter)}" aria-label="Cerca">
    <div class="seg" role="tablist">
      <button data-v="all" class="${view === "all" ? "on" : ""}">Tutti</button>
      <button data-v="todo" class="${view === "todo" ? "on" : ""}">Da mandare</button>
      <button data-v="in" class="${view === "in" ? "on" : ""}">Entrati</button>
      <button data-v="tav" class="${view === "tav" ? "on" : ""}">Tavoli${tavoli.length ? " " + tavoli.length : ""}</button>
    </div>
    ${view === "tav" ? tablesHtml(gs, f) : `<div class="guests" id="gl">
      ${shown.length ? shown.map(g => `
        <button class="g" data-id="${esc(g.id)}">
          <div class="av">${esc(initials(g.name))}</div>
          <div class="who"><p>${esc(g.name)}${g.plus ? ` <span class="muted">+${esc(g.plus)}</span>` : ""}</p><p class="ph">${g.tavolo ? `<span class="ttag">Tavolo ${esc(g.tavolo)}</span> ` : ""}${esc(maskPhone(g.phone))} · ${esc(g.code)}${prTag(g)}</p>${payTag(g)}</div>
          ${g.entered ? `<span class="pill in">✓ Entrato</span>` : g.sent ? `<span class="pill sent">Mandato</span>` : `<span class="pill todo">Da mandare</span>`}
        </button>`).join("") : `<div class="empty">${gs.length ? "Nessun risultato." : "Lista vuota. Aggiungi il primo nome."}</div>`}
    </div>`}
    <div class="row" style="margin-top:18px">
      <button class="btn ghost sm" id="copy">Copia lista per il locale</button>
      ${canEdit ? `<button class="btn ghost sm" id="editEv">Modifica serata</button>` : ""}
    </div>`;
  $("#back").onclick = () => { S.eventId = null; render(); };
  $("#addG").onclick = () => openAddGuest(e);
  $("#addT").onclick = () => openAddTable(e);
  v.querySelectorAll("[data-addto]").forEach(b => b.onclick = () => openAddGuest(e, b.dataset.addto));
  v.querySelectorAll(".tcard .thead").forEach(h => h.onclick = () => { const k = h.parentElement.dataset.t; S.open = S.open || {}; S.open[k] = !S.open[k]; render(); });
  const q = $("#q");
  q.oninput = () => { S.filter = q.value; const pos = q.selectionStart; render(); const n = $("#q"); n.focus(); n.setSelectionRange(pos, pos); };
  v.querySelectorAll(".seg button").forEach(b => b.onclick = () => { S.view = b.dataset.v; render(); });
  v.querySelectorAll(".g").forEach(el => el.onclick = () => openGuest(el.dataset.id)); v.querySelectorAll("[data-pay]").forEach(el => el.onclick = async ev => { ev.stopPropagation(); const g = S.guests.find(x => x.id === el.dataset.pay); if (!g) return; const paid = !g.paid; g.paid = paid; render(); try { await S.api.updateGuest(g.id, { paid }); toast(paid ? g.name + ": pagato" : g.name + ": da pagare"); } catch (err) { g.paid = !paid; render(); toast(errMsg(err)); } });
  $("#copy").onclick = async () => { try { await navigator.clipboard.writeText(listText(e, gs)); toast("Lista copiata"); } catch { toast("Copia non riuscita"); } };
  const ee = $("#editEv"); if (ee) ee.onclick = () => openEventSheet(e); S.api.seats(e.id).then(s => { const el = $("#seats"); if (!el || !s || s.cap == null) return; const left = Math.max(0, s.cap - s.used); el.innerHTML = left ? `🎟️ <b>${s.used}/${s.cap}</b> prevendite · ne restano <b>${left}</b>` : `<b>SOLD OUT</b> · ${s.used}/${s.cap} prevendite`; el.classList.toggle("out", !left); }).catch(() => {});
}

function tablesHtml(gs, f) {
  const by = {};
  gs.filter(g => g.tavolo).forEach(g => (by[g.tavolo] = by[g.tavolo] || []).push(g));
  let names = Object.keys(by).sort((a, b) => a.localeCompare(b));
  if (f) names = names.filter(t => (t + " " + by[t].map(g => g.name + " " + g.code).join(" ")).toLowerCase().includes(f));
  if (!names.length) return `<div class="empty">${Object.keys(by).length ? "Nessun risultato." : "Nessun tavolo.<br>Tocca “＋ Tavolo” e scrivi il nome di chi lo prenota."}</div>`;
  S.open = S.open || {};
  return `<div class="tables">${names.map(t => {
    const list = by[t].slice().sort((a, b) => (a.name === t ? -1 : b.name === t ? 1 : a.name.localeCompare(b.name)));
    const ppl = list.reduce((n, g) => n + 1 + (+g.plus || 0), 0), inn = list.filter(g => g.entered).reduce((n, g) => n + 1 + (+g.plus || 0), 0);
    const open = S.open[t] !== false;
    return `<div class="tcard${open ? " open" : ""}" data-t="${esc(t)}">
      <button class="thead">
        <div class="tico">🍾</div>
        <div class="who"><p>Tavolo ${esc(t)}</p><p class="ph">${list.length} ${list.length === 1 ? "nome" : "nomi"} · ${ppl} pers. · ${inn} entrati</p></div>
        <span class="chev">${open ? "▾" : "▸"}</span>
      </button>
      ${open ? `<div class="guests tsub">${list.map(g => `
        <button class="g" data-id="${esc(g.id)}">
          <div class="av">${esc(initials(g.name))}</div>
          <div class="who"><p>${esc(g.name)}${g.plus ? ` <span class="muted">+${esc(g.plus)}</span>` : ""}</p><p class="ph">${g.name === t ? `<span class="ttag">capotavola</span> ` : ""}${esc(maskPhone(g.phone))} · ${esc(g.code)}${prTag(g)}</p>${payTag(g)}</div>
          ${g.entered ? `<span class="pill in">✓ Entrato</span>` : g.sent ? `<span class="pill sent">Mandato</span>` : `<span class="pill todo">Da mandare</span>`}
        </button>`).join("")}
        <button class="btn ghost sm full" data-addto="${esc(t)}">＋ Aggiungi al tavolo</button>
      </div>` : ""}
    </div>`;
  }).join("")}</div>`;
}

function listText(e, gs) {
  const people = gs.reduce((n, g) => n + 1 + (+g.plus || 0), 0);
  return `${e.name} — ${e.venue}\n${fmtDate(e.date)}${e.time ? " · " + e.time : ""}\n${gs.length} nomi, ${people} persone\n\n` +
    gs.filter(g => !g.tavolo).map((g, i) => `${i + 1}. ${g.name}${g.plus ? " +" + g.plus : ""} — ${g.code}${g.entered ? " ✓" : ""}`).join("\n") +
    [...new Set(gs.filter(g => g.tavolo).map(g => g.tavolo))].sort().map(t => `\n\nTAVOLO ${t.toUpperCase()}\n` +
      gs.filter(g => g.tavolo === t).map((g, i) => `${i + 1}. ${g.name}${g.plus ? " +" + g.plus : ""} — ${g.code}${g.entered ? " ✓" : ""}`).join("\n")).join("") +
    "\n\nThe Circle × Niteo";
}

// ---------- sheets ----------
function openSheet(html, bind) { const s = $("#sheet"); s.innerHTML = `<div class="grab"></div>` + html; $("#sheetBg").classList.add("show"); bind && bind(s); }
function closeSheet() { $("#sheetBg").classList.remove("show"); }
$("#sheetBg").addEventListener("click", e => { if (e.target.id === "sheetBg") closeSheet(); });
addEventListener("keydown", e => { if (e.key === "Escape") closeSheet(); });
function twoTap(btn, label, fn) { btn.onclick = () => { if (!btn.dataset.sure) { btn.dataset.sure = 1; btn.textContent = label; return; } fn(); }; }

function openEventSheet(ex) {
  const now = new Date(); const sat = new Date(now); sat.setDate(now.getDate() + ((6 - now.getDay() + 7) % 7));
  openSheet(`
    <h2>${ex ? "Modifica serata" : "Nuova serata"}</h2>
    <form id="fe" style="margin-top:14px">
      <div class="field"><label for="fn">Nome serata</label><input id="fn" required maxlength="80" placeholder="Saturday Circle" value="${esc(ex?.name || "")}"></div>
      <div class="field"><label for="fv">Locale</label><input id="fv" required maxlength="80" placeholder="Niteo Club" value="${esc(ex?.venue || "")}"></div>
      <div class="row">
        <div class="field"><label for="fd">Data</label><input id="fd" type="date" required value="${esc(ex?.date || localISO(sat))}"></div>
        <div class="field"><label for="ft">Ora</label><input id="ft" type="time" value="${esc(ex ? ex.time || "" : "23:30")}"></div>
      </div>
      <button class="btn primary full">${ex ? "Salva" : "Crea serata"}</button>
    </form>
    ${ex ? `<button class="btn danger full" id="rm" style="margin-top:10px">Elimina serata</button>` : ""}
  `, s => {
    s.querySelector("#fn").focus();
    s.querySelector("#fe").onsubmit = async ev => {
      ev.preventDefault();
      try {
        const saved = await S.api.saveEvent(S.ws.id, { id: ex?.id, name: s.querySelector("#fn").value.trim(), venue: s.querySelector("#fv").value.trim(), date: s.querySelector("#fd").value, time: s.querySelector("#ft").value });
        closeSheet(); S.eventId = saved?.id || ex?.id; await reload(); toast(ex ? "Serata aggiornata" : "Serata creata");
      } catch (e) { toast(errMsg(e)); }
    };
    const rm = s.querySelector("#rm");
    if (rm) twoTap(rm, "Tocca di nuovo: elimina serata e lista", async () => {
      try { await S.api.deleteEvent(ex.id); S.eventId = null; closeSheet(); await reload(); toast("Serata eliminata"); } catch (e) { toast(errMsg(e)); }
    });
  });
}

function openAddTable(e) {
  openSheet(`
    <h2>Nuovo tavolo</h2>
    <p class="muted">Il tavolo prende il nome di chi lo prenota. Poi aggiungi le persone che entrano con lui.</p>
    <form id="ft2">
      <div class="field"><label for="tn">Nome e cognome di chi prenota</label><input id="tn" required maxlength="80" placeholder="Marco Rossi" autocomplete="off"></div>
      <div class="field"><label for="tp">Cellulare (WhatsApp)</label><input id="tp" type="tel" inputmode="tel" maxlength="30" placeholder="333 1234567"></div>
      <button class="btn primary full">Crea tavolo</button>
    </form>
  `, s => {
    s.querySelector("#tn").focus();
    s.querySelector("#ft2").onsubmit = async ev => {
      ev.preventDefault();
      const name = s.querySelector("#tn").value.trim(); if (!name) return;
      if (guestsOf(e.id).some(g => g.tavolo && g.tavolo.toLowerCase() === name.toLowerCase())) { toast("Esiste già il tavolo " + name); return; }
      try {
        const g = await S.api.addGuest(S.ws.id, { event_id: e.id, name, phone: s.querySelector("#tp").value.trim(), plus: 0, tavolo: name });
        S.guests.push(g); S.view = "tav"; S.open = S.open || {}; S.open[name] = true; render();
        toast("Tavolo " + name + " creato");
        openAddGuest(e, name);
      } catch (err) { toast(errMsg(err)); }
    };
  });
}

function openAddGuest(e, tavolo) {
  openSheet(`
    <h2>${tavolo ? "Aggiungi al tavolo" : "Aggiungi persona"}</h2>
    <p class="muted">${tavolo ? "🍾 Tavolo " + esc(tavolo) + " · " : ""}${esc(e.name)} · ${esc(e.venue)}</p>
    <form id="fg">
      <div class="field"><label for="gn">Nome e cognome</label><input id="gn" required maxlength="80" placeholder="Giulia Bianchi" autocomplete="off"></div>
      <div class="row">
        <div class="field" style="flex:2 1 160px"><label for="gp">Cellulare (WhatsApp)</label><input id="gp" type="tel" inputmode="tel" maxlength="30" placeholder="333 1234567"></div>
        <div class="field" style="flex:1 1 90px"><label for="gx">Accompagnatori</label><input id="gx" type="number" min="0" max="50" value="0" inputmode="numeric"></div>
      </div>
      <button class="btn primary full" data-send="1">Aggiungi e manda QR</button>
      <button class="btn ghost full" data-send="0" style="margin-top:10px">Aggiungi e continua</button>
    </form>
  `, s => {
    s.querySelector("#gn").focus();
    let send = true;
    s.querySelectorAll("[data-send]").forEach(b => b.onclick = () => { send = b.dataset.send === "1"; });
    s.querySelector("#fg").onsubmit = async ev => {
      ev.preventDefault();
      const name = s.querySelector("#gn").value.trim(); if (!name) return;
      try {
        const g = await S.api.addGuest(S.ws.id, { event_id: e.id, name, phone: s.querySelector("#gp").value.trim(), plus: Math.max(0, parseInt(s.querySelector("#gx").value) || 0), tavolo: tavolo || null });
        S.guests.push(g); render();
        if (send) { openGuest(g.id); return; }
        s.querySelector("#gn").value = ""; s.querySelector("#gp").value = ""; s.querySelector("#gx").value = "0"; s.querySelector("#gn").focus();
        toast(name + " aggiunto");
      } catch (err) { toast(errMsg(err)); }
    };
  });
}

function waNumber(p) {
  let d = (p || "").replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1); else if (d.startsWith("00")) d = d.slice(2); else if (d.length <= 10) d = "39" + d;
  return d;
}
const passUrl = (g, e) => {
  const q = new URLSearchParams({ qr: g.code, e: e?.name || "", n: g.name || "", d: e?.date || "", t: e?.time || "", v: e?.venue || "" });
  if (+g.plus) q.set("p", g.plus);
  if (g.tavolo) q.set("tb", g.tavolo);
  return `${SITE}#${q.toString()}`;
};
function waText(g, e) {
  return `Ciao ${g.name.split(" ")[0]}! Ecco la tua prevendita per ${e.name} @ ${e.venue} — ${fmtDate(e.date)}${e.time ? " ore " + e.time : ""}.${g.tavolo ? "\nTavolo: " + g.tavolo : ""}\n\nApri il link e mostra il QR alla porta:\n${passUrl(g, e)}\n\nCodice: ${g.code}\nThe Circle × Niteo`;
}

function openGuest(gid) {
  const g = S.guests.find(x => x.id === gid); if (!g) return;
  const e = S.events.find(x => x.id === g.event_id) || {};
  const markSent = () => { if (!g.sent) { g.sent = true; S.api.updateGuest(g.id, { sent: true }).catch(() => {}); render(); } };
  openSheet(`
    <h2>${esc(g.name)}</h2>
    <p class="muted">${g.tavolo ? "🍾 Tavolo " + esc(g.tavolo) + " · " : ""}${esc(e.name || "")} · ${esc(maskPhone(g.phone)) || "senza numero"}${prTag(g)}${g.plus ? ` · +${esc(g.plus)}` : ""}</p>
    <div class="qrbox" id="qr"></div>
    <div class="code">${esc(g.code)}</div>
    <p class="muted" style="text-align:center;margin-top:0">${g.entered ? "✓ Entrato alle " + esc(fmtTime(g.entered_at)) : "Non ancora entrato"}</p>
    ${g.phone
      ? `<a class="btn wa full" id="wa" target="_blank" rel="noopener" href="https://wa.me/${esc(waNumber(g.phone))}?text=${esc(encodeURIComponent(waText(g, e)))}">${g.sent ? "Rimanda su WhatsApp" : "Manda su WhatsApp"}</a>`
      : `<p class="muted" style="text-align:center">Nessun numero: copia il messaggio e mandalo tu.</p>`}
    <div class="row" style="margin-top:10px">
      <button class="btn ghost sm" id="copy">Copia messaggio</button>
      <button class="btn ghost sm" id="toggle">${g.entered ? "Segna non entrato" : "Segna entrato"}</button>
      <button class="btn danger sm" id="rm">Rimuovi</button></div>${role() === "owner" ? `<div class="field" style="margin-top:16px"><label for="pp">Prezzo a persona · solo titolari</label><div class="row"><input id="pp" type="number" inputmode="decimal" min="0" step="0.5" placeholder="${g.tavolo ? 35 : 20}€ standard" value="${g.price ?? ""}"><button class="btn primary sm" id="psave">Salva</button></div></div>` : ""}<div>
    </div>
  `, s => {
    const pb = s.querySelector("#psave"); if (pb) pb.onclick = async () => { const raw = s.querySelector("#pp").value.trim().replace(",", "."); const price = raw === "" ? null : +raw; if (price != null && !(price >= 0)) return toast("Prezzo non valido"); try { await S.api.updateGuest(g.id, { price }); g.price = price; toast(price == null ? "Torna al prezzo standard" : "Prezzo salvato: " + price + "€"); closeSheet(); render(); } catch (err) { toast(errMsg(err)); } }; try { new QRCode(s.querySelector("#qr"), { text: "CIRCLE:" + g.code, width: 200, height: 200, colorDark: "#07060b", colorLight: "#ffffff" }); } catch { s.querySelector("#qr").textContent = "QR non disponibile"; }
    const wa = s.querySelector("#wa"); if (wa) wa.onclick = () => { markSent(); setTimeout(closeSheet, 300); };
    s.querySelector("#copy").onclick = async () => {
      try { await navigator.clipboard.writeText(waText(g, e)); markSent(); toast("Messaggio copiato"); } catch { toast("Copia non riuscita"); }
    };
    s.querySelector("#toggle").onclick = async () => {
      const f = g.entered ? { entered: false, entered_at: null } : { entered: true, entered_at: new Date().toISOString() };
      try { await S.api.updateGuest(g.id, f); Object.assign(g, f); closeSheet(); render(); } catch (err) { toast(errMsg(err)); }
    };
    twoTap(s.querySelector("#rm"), "Conferma", async () => {
      try { await S.api.deleteGuest(g.id); S.guests = S.guests.filter(x => x.id !== g.id); closeSheet(); render(); } catch (err) { toast(errMsg(err)); }
    });
  });
}

// ---------- door ----------
let stream = null, raf = null, lastCode = "", lastAt = 0, statsTimer = null;
const cvs = document.createElement("canvas"), ctx = cvs.getContext("2d", { willReadFrequently: true });

function renderDoor(v) {
  const today = localISO(new Date());
  const evs = S.events.filter(e => !e.date || e.date >= localISO(new Date(Date.now() - 86400000)));
  if (S.doorEvent && !S.events.find(e => e.id === S.doorEvent)) S.doorEvent = "";
  if (!S.doorEvent) { const t = evs.find(e => e.date === today) || evs.find(e => e.date === localISO(new Date(Date.now() - 86400000))); if (t) S.doorEvent = t.id; }
  v.innerHTML = `
    <h1>Porta</h1>
    <p class="sub">Inquadra il QR dell'ospite o scrivi il codice.</p>
    <div class="field"><label for="dev">Serata</label><select id="dev">
      <option value="">Tutte le serate</option>
      ${evs.map(e => `<option value="${esc(e.id)}" ${e.id === S.doorEvent ? "selected" : ""}>${esc(e.name)} — ${esc(fmtDate(e.date))}</option>`).join("")}
    </select></div>
    <div class="scanner"><video id="vid" playsinline muted></video><div class="frame"></div>
      <div class="hint" id="hint"><div>
        <button class="btn primary" id="cam">Apri fotocamera</button>
        <p class="muted">oppure</p>
        <label class="btn ghost sm" for="shot">Scatta una foto del QR</label>
        <input id="shot" type="file" accept="image/*" capture="environment" class="hidden">
      </div></div></div>
    <form class="row" id="fm" style="margin-top:12px">
      <input class="input bigcode" id="manual" placeholder="CODICE" style="text-transform:uppercase;flex:2 1 160px" maxlength="12" autocomplete="off" aria-label="Codice ospite">
      <button class="btn ghost" style="flex:1 1 100px">Verifica</button>
    </form>
    <div class="result" id="res" aria-live="assertive"></div>
    <div class="kpis" id="dstats"></div>
    <button class="btn ghost full hidden" id="stop">Chiudi fotocamera</button>`;
  $("#dev").onchange = ev => { S.doorEvent = ev.target.value; doorStats(); };
  $("#cam").onclick = startCam;
  $("#stop").onclick = () => { stopCam(); render(); };
  $("#shot").onchange = ev => { const f = ev.target.files[0]; ev.target.value = ""; if (f) decodeFile(f); };
  $("#fm").onsubmit = ev => { ev.preventDefault(); const m = $("#manual"); checkIn(m.value.trim().toUpperCase()); m.value = ""; };
  doorStats();
  clearInterval(statsTimer); statsTimer = setInterval(() => { if (S.tab === "door") doorStats(); }, 8000);
}

async function doorStats() {
  const el = $("#dstats"); if (!el) return;
  try {
    const s = await S.api.doorStats(S.ws.id, S.doorEvent);
    el.innerHTML = `<div class="kpi"><b style="color:var(--ok)">${+s.people_in || 0}</b><span>persone dentro</span></div>
      <div class="kpi"><b>${+s.entered || 0}/${+s.total || 0}</b><span>nomi entrati</span></div>
      <div class="kpi"><b>${Math.max(0, (+s.people || 0) - (+s.people_in || 0))}</b><span>ancora attesi</span></div>`;
  } catch {}
}

async function startCam() {
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
    const vid = $("#vid"); vid.srcObject = stream; await vid.play();
    $("#hint").classList.add("hidden"); $("#stop").classList.remove("hidden");
    scanLoop();
  } catch {
    toast("Fotocamera non disponibile: usa la foto o il codice");
  }
}
function stopCam() { if (raf) cancelAnimationFrame(raf); raf = null; if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } }
addEventListener("visibilitychange", () => { if (document.hidden) stopCam(); });

function scanLoop() {
  const vid = $("#vid"); if (!vid || !stream) return;
  if (vid.readyState >= 2 && window.jsQR && vid.videoWidth) {
    const w = 480, h = Math.round(vid.videoHeight / vid.videoWidth * w);
    cvs.width = w; cvs.height = h; ctx.drawImage(vid, 0, 0, w, h);
    const r = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" });
    if (r && r.data) {
      const c = parseCode(r.data);
      if (c && (c !== lastCode || Date.now() - lastAt > 4000)) { lastCode = c; lastAt = Date.now(); checkIn(c); }
    }
  }
  raf = requestAnimationFrame(scanLoop);
}
function parseCode(data) {
  const m = String(data).match(/(?:CIRCLE:|VARCO1:|#qr=)([A-Z0-9]{4,12})/i);
  return (m ? m[1] : String(data)).trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
}
function decodeFile(f) {
  const url = URL.createObjectURL(f), im = new Image();
  im.onload = () => {
    let found = null;
    for (const w of [900, 600, 1400]) {
      const sc = Math.min(1, w / Math.max(im.width, im.height));
      cvs.width = Math.round(im.width * sc); cvs.height = Math.round(im.height * sc);
      ctx.drawImage(im, 0, 0, cvs.width, cvs.height);
      const r = window.jsQR && jsQR(ctx.getImageData(0, 0, cvs.width, cvs.height).data, cvs.width, cvs.height);
      if (r && r.data) { found = r.data; break; }
    }
    URL.revokeObjectURL(url);
    if (found) checkIn(parseCode(found));
    else showRes("no", `<div class="big">QR non letto</div><p class="muted">Riprova più vicino o scrivi il codice.</p>`);
  };
  im.src = url;
}
function showRes(kind, html) { const r = $("#res"); if (!r) return; r.className = "result show " + kind; r.innerHTML = html; }

async function checkIn(c) {
  if (!c) return;
  try {
    const r = await S.api.checkIn(S.ws.id, c, S.doorEvent);
    if (!r || r.status === "none") { showRes("no", `<div class="big">✕ Non in lista</div><p class="muted">Codice ${esc(c)} non trovato${S.doorEvent ? " per questa serata" : ""}.</p>`); buzz([80, 60, 80]); }
    else if (r.status === "dup") { showRes("dup", `<div class="big">⚠ Già entrato</div><p style="font-size:18px;margin:6px 0"><b>${esc(r.guest_name)}</b>${r.plus ? " +" + esc(r.plus) : ""}</p>${r.tavolo ? `<p class="dtav">🍾 Tavolo ${esc(r.tavolo)}</p>` : ""}<p class="muted">Alle ${esc(fmtTime(r.entered_at))} · ${esc(r.event_name || "")}</p>`); buzz([200]); }
    else { showRes("ok", `<div class="big">✓ Benvenuto</div><p style="font-size:20px;margin:6px 0"><b>${esc(r.guest_name)}</b>${r.plus ? ` <span class="muted">+${esc(r.plus)}</span>` : ""}</p>${r.tavolo ? `<p class="dtav">🍾 Tavolo ${esc(r.tavolo)}</p>` : ""}<p class="muted">${esc(r.event_name || "")}</p>`); buzz([40]); }
    doorStats();
    if (canManage()) { const g = S.guests.find(x => x.code === c); if (g && r?.status === "ok") { g.entered = true; g.entered_at = r.entered_at; } }
  } catch (e) { showRes("no", `<div class="big">Errore</div><p class="muted">${esc(errMsg(e))}</p>`); }
}

// ---------- team ----------
async function renderTeam(v) {
  const isOwner = role() === "owner";
  v.innerHTML = `
    <h1>${esc(S.ws.name)}</h1>
    <p class="sub">Sei <b>${esc(ROLE[role()] || role())}</b>${S.ws.me ? " come " + esc(S.ws.me) : ""}.</p>
    ${isOwner ? `
    <div class="card" style="margin-bottom:12px">
      <h2>Ingresso libero</h2>
      <p class="muted">${S.ws.open ? "Attivo: chiunque si registra nell'app può entrare nel team come PR, senza codice." : "Spento: per entrare serve il codice d'invito."}</p>
      <button class="btn ${S.ws.open ? "ghost" : "primary"} full" id="openTgl">${S.ws.open ? "Spegni ingresso libero" : "Attiva ingresso libero"}</button>
    </div>
    <div class="card">
      <h2>Invita lo staff</h2>
      <p class="muted">Manda il link: chi lo apre entra nel team con il ruolo giusto. Il codice della porta serve sempre per chi controlla gli ingressi.</p>
      <div id="codes" class="stack" style="margin-top:8px"><div class="muted">Caricamento…</div></div>
      <button class="btn ghost sm full" id="regen" style="margin-top:12px">Cambia i codici (quelli vecchi smettono di funzionare)</button>
    </div>` : ""}
    <div class="card" style="margin-top:12px">
      <h2>Membri</h2>
      <div id="mems" style="margin-top:8px"><div class="muted">Caricamento…</div></div>
    </div>
    <div class="stack" style="margin-top:12px">
      ${S.wss.length > 1 ? `<div class="field"><label for="sw">Cambia team</label><select id="sw">${S.wss.map(w => `<option value="${esc(w.id)}" ${w.id === S.ws.id ? "selected" : ""}>${esc(w.name)} — ${esc(ROLE[w.role])}</option>`).join("")}</select></div>` : ""}
      <button class="btn ghost full" id="other">Entra in un altro team o creane uno</button>
      ${isOwner ? `<button class="btn ghost full" id="ren">Rinomina team</button>` : ""}
      <button class="btn ghost full" id="pwd">Cambia password</button>
      <button class="btn ghost full" id="out">Esci dall'account</button>
    </div>`;
  $("#other").onclick = () => renderOnboard();
  const ot = $("#openTgl"); if (ot) ot.onclick = async () => {
    try { await S.api.setOpen(S.ws.id, !S.ws.open); S.ws.open = !S.ws.open; toast(S.ws.open ? "Ingresso libero attivo" : "Ingresso libero spento"); render(); } catch (e) { toast(errMsg(e)); }
  };
  $("#pwd").onclick = () => openSheet(`
      <h2>Cambia password</h2>
      <form id="fp" style="margin-top:14px"><div class="field"><label for="np">Nuova password</label><input id="np" type="password" autocomplete="new-password" required minlength="6" placeholder="Almeno 6 caratteri"></div><button class="btn primary full">Salva</button></form>`, s => {
      s.querySelector("#fp").onsubmit = async ev => {
        ev.preventDefault(); const p = s.querySelector("#np").value;
        if (p.length < 6) return toast("Almeno 6 caratteri");
        try { await S.api.setPassword(p); closeSheet(); toast("Password aggiornata"); } catch (e) { toast(errMsg(e)); }
      };
    });
  $("#out").onclick = async () => { stopCam(); S.ws = null; await S.api.signOut(); };
  const sw = $("#sw"); if (sw) sw.onchange = () => openWs(S.wss.find(w => w.id === sw.value));
  const ren = $("#ren"); if (ren) ren.onclick = () => openSheet(`
      <h2>Rinomina team</h2>
      <form id="fr" style="margin-top:14px"><div class="field"><label for="rn">Nome</label><input id="rn" required maxlength="80" value="${esc(S.ws.name)}"></div><button class="btn primary full">Salva</button></form>`, s => {
      s.querySelector("#fr").onsubmit = async ev => {
        ev.preventDefault(); const n = s.querySelector("#rn").value.trim();
        try { await S.api.renameWorkspace(S.ws.id, n); S.ws.name = n; $("#wsName").textContent = n.toUpperCase(); closeSheet(); render(); } catch (e) { toast(errMsg(e)); }
      };
    });

  if (isOwner) {
    const box = $("#codes");
    const draw = async () => {
      try {
        const c = await S.api.codes(S.ws.id); if (!c) { box.innerHTML = ""; return; }
        const item = (label, code, who) => {
          const link = `${SITE}#join=${code}`;
          const msg = `Entra nel team ${S.ws.name} su The Circle × Niteo come ${who}:\n${link}\n\nCodice: ${code}`;
          return `<div><div class="muted">${label}</div>
            <div class="bigcode" style="margin:2px 0 8px">${esc(code)}</div>
            <div class="row">
              <a class="btn wa sm" target="_blank" rel="noopener" href="https://wa.me/?text=${esc(encodeURIComponent(msg))}">Invia su WhatsApp</a>
              <button class="btn ghost sm" data-copy="${esc(msg)}">Copia invito</button>
            </div></div>`;
        };
        box.innerHTML = item("Codice per i PR", c.pr_code, "PR") + `<div style="height:8px"></div>` + item("Codice per la porta", c.door_code, "staff della porta");
        box.querySelectorAll("[data-copy]").forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copy); toast("Invito copiato"); } catch { toast("Copia non riuscita"); } });
      } catch (e) { box.textContent = errMsg(e); }
    };
    draw();
    twoTap($("#regen"), "Tocca di nuovo per cambiarli", async () => { try { await S.api.regenCodes(S.ws.id); toast("Codici cambiati"); render(); } catch (e) { toast(errMsg(e)); } });
  }

  try {
    const ms = await S.api.members(S.ws.id);
    const box = $("#mems"); if (!box) return;
    box.innerHTML = ms.map(m => `
      <div class="mem" data-u="${esc(m.user_id)}">
        <div class="av">${esc(initials(m.display_name))}</div>
        <div class="who"><p>${esc(m.display_name || "Senza nome")}${m.user_id === S.uid ? ' <span class="muted">(tu)</span>' : ""}</p></div>
        ${isOwner && m.role !== "owner"
          ? `<select aria-label="Ruolo"><option value="pr" ${m.role === "pr" ? "selected" : ""}>PR</option><option value="door" ${m.role === "door" ? "selected" : ""}>Porta</option><option value="owner">Titolare</option></select>
             <button class="btn danger sm" data-rm>Togli</button>`
          : `<span class="pill sent">${esc(ROLE[m.role])}</span>`}
      </div>`).join("");
    box.querySelectorAll(".mem").forEach(el => {
      const u = el.dataset.u, sel = el.querySelector("select"), rm = el.querySelector("[data-rm]");
      if (sel) sel.onchange = async () => { if (sel.value === "owner" && !confirm("Renderlo titolare? Vedrà tutte le liste, i conti e i codici, e potrà gestire il team.")) { sel.value = sel.querySelector("[selected]")?.value || "pr"; return; } try { await S.api.setRole(S.ws.id, u, sel.value); toast("Ruolo aggiornato"); } catch (e) { toast(errMsg(e)); } };
      if (rm) twoTap(rm, "Sicuro?", async () => { try { await S.api.removeMember(S.ws.id, u); el.remove(); toast("Rimosso dal team"); } catch (e) { toast(errMsg(e)); } });
    });
  } catch (e) { const b = $("#mems"); if (b) b.textContent = errMsg(e); }
}
