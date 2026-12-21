// Conti: li vedono solo i titolari.
const PRICE = { pre: 20, tav: 35 };   // € a persona: prevendita, tavolo
const st = document.createElement("style");
st.textContent = `.crow{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 0;font-size:15px}
.crow b{color:var(--gold2);white-space:nowrap}
.crow.big{border-top:1px solid var(--line);margin-top:4px;padding-top:10px;font-size:18px;font-weight:800}
.crow.big b{font-size:20px}
.cpr summary{display:flex;align-items:center;gap:10px;list-style:none;cursor:pointer}
.cpr summary::-webkit-details-marker{display:none}
.cpr .who{flex:1;min-width:0}.cpr .who p{margin:0}
.camt{color:var(--gold2);font-size:18px}
.clist{margin-top:10px;border-top:1px solid var(--line);padding-top:6px} .pay{display:inline-flex;align-items:center;gap:7px;margin-top:6px;padding:4px 10px 4px 4px;border-radius:99px;border:1px solid var(--line);font-size:12px;font-weight:600;color:var(--muted);cursor:pointer} .pay i{width:26px;height:15px;border-radius:99px;background:#3a3530;position:relative;transition:.2s} .pay i::after{content:"";position:absolute;top:2px;left:2px;width:11px;height:11px;border-radius:50%;background:#bbb;transition:.2s} .pay.on{color:var(--ok);border-color:var(--ok)} .pay.on i{background:var(--ok)} .pay.on i::after{left:13px;background:#fff} .seats{margin:12px 0 4px;padding:10px 14px;border:1px solid var(--line);border-radius:14px;font-size:14px;text-align:center}.seats:empty{display:none}.seats b{color:var(--gold2)}.seats.out{border-color:#c0392b;color:#ff8a7a}.seats.out b{color:#ff8a7a} .csub{display:flex;justify-content:space-between;margin:14px 0 2px;padding-bottom:4px;border-bottom:1px dashed var(--line);font-size:11px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:#ff8a7a}.csub b{color:inherit;letter-spacing:0;font-size:13px}.csub.ok{color:var(--ok)} .pass.vip .pcard{padding:3px;background:linear-gradient(135deg,#fff6dc,#c9a25a 30%,#fff1c9 50%,#a8834a 75%,#fff6dc);box-shadow:0 0 70px rgba(243,227,192,.45)} .pass.vip .pinner{background:radial-gradient(120% 80% at 50% 0%,#241a0b,#070605 65%)} .pass.vip .prule{color:#f3e3c0;font-weight:600} .pass.vip .ptav{margin:14px auto 0;display:inline-flex;flex-direction:column;gap:4px;padding:12px 28px;border-radius:14px;border:1px solid #d8b77a;background:linear-gradient(180deg,rgba(216,183,122,.2),rgba(216,183,122,.04));box-shadow:0 0 24px rgba(216,183,122,.25)} .pass.vip .ptav small{font-size:10px;letter-spacing:.42em;text-transform:uppercase;color:#d8b77a} .pass.vip .ptav span{font-size:28px;font-weight:700;letter-spacing:.05em;background:linear-gradient(180deg,#fff3d1,#c9a25a);-webkit-background-clip:text;background-clip:text;color:transparent} .pass.vip .pfoot{color:#d8b77a}`;
document.head.appendChild(st);

// ---------- conti (solo titolari) ----------
export function renderConti(v, { S, esc, initials, fmtDate, localISO, toast, render, guestsOf }) {
  const $ = s => document.querySelector(s);
  const evs = [...S.events].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  if (!evs.length) { v.innerHTML = `<h1>Conti</h1><div class="empty">Nessuna serata ancora.</div>`; return; }
  if (!S.contiEv || !evs.find(e => e.id === S.contiEv)) {
    const today = localISO(new Date());
    S.contiEv = ([...evs].reverse().find(e => e.date && e.date >= today) || evs[0]).id;
  }
  const e = evs.find(x => x.id === S.contiEv), gs = guestsOf(e.id);
  const ppl = g => 1 + (+g.plus || 0), price = g => ppl(g) * (g.price != null ? +g.price : (g.tavolo ? PRICE.tav : PRICE.pre));
  const eur = n => n.toLocaleString("it-IT") + "€";
  const names = S.contiNames || {};
  const by = {};
  gs.forEach(g => (by[g.added_by] = by[g.added_by] || []).push(g));
  const sum = (list, f) => list.reduce((n, g) => n + f(g), 0);
  const pre = gs.filter(g => !g.tavolo), tav = gs.filter(g => g.tavolo);
  const prs = Object.keys(by).map(u => ({ u, name: names[u] || "PR", list: by[u], tot: sum(by[u], price) })).sort((a, b) => b.tot - a.tot);
  const split = list => { const srt = l => l.slice().sort((a, b) => (a.tavolo || "").localeCompare(b.tavolo || "") || a.name.localeCompare(b.name)); const d = srt(list.filter(g => !g.paid)), k = srt(list.filter(g => g.paid)); return (d.length ? `<div class="csub"><span>Da pagare · ${sum(d, ppl)}</span><b>${eur(sum(d, price))}</b></div>${d.map(line).join("")}` : "") + (k.length ? `<div class="csub ok"><span>Pagato · ${sum(k, ppl)}</span><b>${eur(sum(k, price))}</b></div>${k.map(line).join("")}` : ""); }; const line = g => `<div class="crow"><span>${esc(g.name)}${g.plus ? ` <span class="muted">+${esc(g.plus)}</span>` : ""}${g.tavolo ? ` <span class="ttag">Tavolo ${esc(g.tavolo)}</span>` : ""}${g.entered ? ' <span class="muted">✓</span>' : ""}${g.paid ? ' <span style="color:var(--ok);font-size:12px">pagato</span>' : ' <span class="muted" style="font-size:12px">da pagare</span>'}</span><b>${eur(price(g))}</b></div>`;
  v.innerHTML = `
    <h1>Conti</h1>
    <p class="sub">Li vedete solo voi titolari. Prevendita ${PRICE.pre}€ a persona, tavolo ${PRICE.tav}€ a persona, se non avete messo un prezzo diverso.</p>
    <div class="field"><label for="cev">Serata</label><select id="cev">${evs.map(x => `<option value="${esc(x.id)}" ${x.id === e.id ? "selected" : ""}>${esc(x.name)}${x.date ? " · " + esc(fmtDate(x.date)) : ""}</option>`).join("")}</select></div>
    <div class="card ctot">
      <div class="crow"><span>Prevendite · ${sum(pre, ppl)} persone</span><b>${eur(sum(pre, price))}</b></div>
      <div class="crow"><span>Tavoli · ${sum(tav, ppl)} persone</span><b>${eur(sum(tav, price))}</b></div>
      <div class="crow big"><span>TOTALE</span><b>${eur(sum(gs, price))}</b></div><div class="crow"><span style="color:var(--ok)">Già pagato</span><b style="color:var(--ok)">${eur(sum(gs.filter(g => g.paid), price))}</b></div><div class="crow"><span>Da incassare</span><b>${eur(sum(gs.filter(g => !g.paid), price))}</b></div>
      <div class="crow"><span class="muted">Di cui già entrati · ${sum(gs.filter(g => g.entered), ppl)} persone</span><span class="muted">${eur(sum(gs.filter(g => g.entered), price))}</span></div>
    </div>
    <h2 style="margin:22px 0 10px">Per ogni PR</h2>
    <div class="stack">${prs.length ? prs.map(p => `
      <details class="card cpr">
        <summary><div class="av">${esc(initials(p.name))}</div><div class="who"><p>${esc(p.name)}</p><p class="ph">${sum(p.list.filter(g => !g.tavolo), ppl)} prevendite · ${sum(p.list.filter(g => g.tavolo), ppl)} al tavolo</p></div><b class="camt">${eur(p.tot)}</b></summary>
        <div class="clist">${split(p.list)}
          <div class="crow big"><span>Totale ${esc(p.name)}</span><b>${eur(p.tot)}</b></div></div>
      </details>`).join("") : `<div class="empty">Nessuna persona in lista per questa serata.</div>`}</div>
    <button class="btn ghost full" id="cshare" style="margin-top:16px">Copia il conto</button>`;
  $("#cev").onchange = ev => { S.contiEv = ev.target.value; render(); };
  $("#cshare").onclick = async () => {
    const txt = `CONTO ${e.name.toUpperCase()}${e.date ? " · " + fmtDate(e.date) : ""}\n\n` +
      prs.map(p => `${p.name}: ${sum(p.list.filter(g => !g.tavolo), ppl)} prev. + ${sum(p.list.filter(g => g.tavolo), ppl)} tav. = ${eur(p.tot)}`).join("\n") +
      `\n\nPrevendite: ${sum(pre, ppl)} × ${PRICE.pre}€ = ${eur(sum(pre, price))}\nTavoli: ${sum(tav, ppl)} × ${PRICE.tav}€ = ${eur(sum(tav, price))}\nTOTALE: ${eur(sum(gs, price))}`;
    try { await navigator.clipboard.writeText(txt); toast("Conto copiato"); } catch { toast("Copia non riuscita"); }
  };
  if (!S.contiNames) S.api.members(S.ws.id).then(ms => { S.contiNames = Object.fromEntries(ms.map(m => [m.user_id, m.display_name || "Senza nome"])); if (S.tab === "conti") render(); }).catch(() => {});
}
