// Strato dati: Supabase se configurato, altrimenti demo locale.
const CFG = window.CIRCLE_CONFIG || {};
export const DEMO = !(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);

const CH = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const code = n => Array.from({ length: n }, () => CH[Math.floor(Math.random() * CH.length)]).join("");
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

// ---------------- Supabase ----------------
async function supabaseApi() {
  const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm");
  const sb = createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  const ok = ({ data, error }) => { if (error) throw error; return data; };
  let channel = null;

  return {
    demo: false,
    async session() { return (await sb.auth.getSession()).data.session; },
    onAuth(cb) { sb.auth.onAuthStateChange((_e, s) => cb(s)); },
    async sendCode(email) {
      ok(await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } }));
    },
    async verifyCode(email, token) { ok(await sb.auth.verifyOtp({ email, token, type: "email" })); },
    async passwordLogin(email, password) {
      const r = await sb.auth.signInWithPassword({ email, password });
      if (!r.error) return;
      if (!/invalid login/i.test(r.error.message || "")) throw r.error;
      const s = await sb.auth.signUp({ email, password });
      if (s.error) {
        if (/already|registered/i.test(s.error.message || "")) throw new Error("Password sbagliata. Se non te la ricordi tocca \"Password dimenticata\".");
        throw s.error;
      }
      if (!s.data.session) throw new Error("Account creato: conferma dall'email che ti abbiamo mandato, poi entra.");
    },
    async setPassword(password) { ok(await sb.auth.updateUser({ password })); },
    async signOut() { await sb.auth.signOut(); },

    async myWorkspaces() {
      const uid = (await sb.auth.getUser()).data.user?.id;
      const rows = ok(await sb.from("members").select("role, display_name, workspace_id, workspaces(id, name, open)").eq("user_id", uid));
      return rows.map(r => ({ id: r.workspace_id, name: r.workspaces?.name || "", role: r.role, me: r.display_name, open: !!r.workspaces?.open }));
    },
    async openTeams() { return ok(await sb.rpc("open_teams")) || []; },
    async joinOpen(ws, me) { return ok(await sb.rpc("join_open", { ws, my_name: me })); },
    async setOpen(ws, open) { ok(await sb.from("workspaces").update({ open }).eq("id", ws)); },
    async createWorkspace(name, me) { return ok(await sb.rpc("create_workspace", { ws_name: name, my_name: me })); },
    async joinWorkspace(invite, me) { return ok(await sb.rpc("join_workspace", { invite, my_name: me })); },
    async codes(ws) { return (ok(await sb.rpc("get_codes", { ws })) || [])[0] || null; },
    async regenCodes(ws) { ok(await sb.rpc("regen_codes", { ws })); },
    async renameWorkspace(ws, name) { ok(await sb.from("workspaces").update({ name }).eq("id", ws)); },
    async members(ws) {
      return ok(await sb.from("members").select("user_id, role, display_name, joined_at").eq("workspace_id", ws).order("joined_at"));
    },
    async setRole(ws, user_id, role) { ok(await sb.from("members").update({ role }).eq("workspace_id", ws).eq("user_id", user_id)); },
    async removeMember(ws, user_id) { ok(await sb.from("members").delete().eq("workspace_id", ws).eq("user_id", user_id)); },
    async uid() { return (await sb.auth.getUser()).data.user?.id; },

    async events(ws) { return ok(await sb.from("events").select("*").eq("workspace_id", ws).order("date")); },
    async saveEvent(ws, ev) {
      const row = { workspace_id: ws, name: ev.name, venue: ev.venue, date: ev.date || null, time: ev.time || "" };
      if (ev.id) return ok(await sb.from("events").update(row).eq("id", ev.id).select().single());
      return ok(await sb.from("events").insert(row).select().single());
    },
    async deleteEvent(id) { ok(await sb.from("events").delete().eq("id", id)); },

    async guests(ws) { return ok(await sb.from("guests").select("*").eq("workspace_id", ws).order("name")); },
    async addGuest(ws, g) {
      for (let i = 0; i < 4; i++) {
        const res = await sb.from("guests").insert({ workspace_id: ws, event_id: g.event_id, name: g.name, phone: g.phone, plus: g.plus, tavolo: g.tavolo || null, code: code(6) }).select().single();
        if (!res.error) return res.data;
        if (res.error.code !== "23505") throw res.error; // codice già usato: riprova
      }
      throw new Error("Impossibile creare un codice unico, riprova");
    },
    async updateGuest(id, fields) { ok(await sb.from("guests").update(fields).eq("id", id)); },
    async deleteGuest(id) { ok(await sb.from("guests").delete().eq("id", id)); },

    async checkIn(ws, c, ev) { return (ok(await sb.rpc("check_in", { ws, guest_code: c, ev: ev || null })) || [])[0]; },
    async doorStats(ws, ev) { return (ok(await sb.rpc("door_stats", { ws, ev: ev || null })) || [])[0]; }, async seats(ev) { return (ok(await sb.rpc("event_seats", { ev })) || [])[0]; },

    subscribe(ws, onChange) {
      if (channel) sb.removeChannel(channel);
      channel = sb.channel("ws-" + ws)
        .on("postgres_changes", { event: "*", schema: "public", table: "guests", filter: "workspace_id=eq." + ws }, onChange)
        .on("postgres_changes", { event: "*", schema: "public", table: "events", filter: "workspace_id=eq." + ws }, onChange)
        .subscribe();
    }
  };
}

// ---------------- Demo (solo su questo dispositivo) ----------------
function demoApi() {
  const KEY = "circle-niteo-demo-v1";
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };
  let db = load() || { user: null, workspaces: [], events: [], guests: [] };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {} };
  let authCb = () => {};
  const sess = () => (db.user ? { user: db.user } : null);
  return {
    demo: true,
    async session() { return sess(); },
    onAuth(cb) { authCb = cb; },
    async sendCode() {},
    async verifyCode(email) { db.user = { id: "demo-user", email }; save(); authCb(sess()); },
    async passwordLogin(email) { db.user = { id: "demo-user", email }; save(); authCb(sess()); },
    async setPassword() {},
    async signOut() { db.user = null; save(); authCb(null); },
    async myWorkspaces() { return db.user ? db.workspaces.map(w => ({ id: w.id, name: w.name, role: "owner", me: w.me })) : []; },
    async createWorkspace(name, me) { const w = { id: uuid(), name, me, pr_code: code(8), door_code: code(8) }; db.workspaces.push(w); save(); return w.id; },
    async joinWorkspace() { throw new Error("In modalità demo non puoi entrare in un team: collega Supabase."); },
    async openTeams() { return []; },
    async joinOpen() { throw new Error("Non disponibile in demo"); },
    async setOpen(ws, open) { const w = db.workspaces.find(x => x.id === ws); if (w) { w.open = open; save(); } },
    async codes(ws) { const w = db.workspaces.find(x => x.id === ws); return w && { pr_code: w.pr_code, door_code: w.door_code }; },
    async regenCodes(ws) { const w = db.workspaces.find(x => x.id === ws); w.pr_code = code(8); w.door_code = code(8); save(); },
    async renameWorkspace(ws, name) { db.workspaces.find(x => x.id === ws).name = name; save(); },
    async members(ws) { const w = db.workspaces.find(x => x.id === ws); return [{ user_id: "demo-user", role: "owner", display_name: w?.me || "Tu" }]; },
    async setRole() {}, async removeMember() {},
    async uid() { return "demo-user"; },
    async events(ws) { return db.events.filter(e => e.workspace_id === ws).sort((a, b) => (a.date || "").localeCompare(b.date || "")); },
    async saveEvent(ws, ev) {
      if (ev.id) { Object.assign(db.events.find(e => e.id === ev.id), ev); save(); return ev; }
      const e = { ...ev, id: uuid(), workspace_id: ws, created_by: "demo-user" }; db.events.push(e); save(); return e;
    },
    async deleteEvent(id) { db.events = db.events.filter(e => e.id !== id); db.guests = db.guests.filter(g => g.event_id !== id); save(); },
    async guests(ws) { return db.guests.filter(g => g.workspace_id === ws).sort((a, b) => a.name.localeCompare(b.name)); },
    async addGuest(ws, g) {
      const used = new Set(db.guests.map(x => x.code)); let c; do { c = code(6); } while (used.has(c));
      const row = { ...g, id: uuid(), workspace_id: ws, code: c, sent: false, entered: false, entered_at: null, added_by: "demo-user" };
      db.guests.push(row); save(); return row;
    },
    async updateGuest(id, f) { Object.assign(db.guests.find(g => g.id === id), f); save(); },
    async deleteGuest(id) { db.guests = db.guests.filter(g => g.id !== id); save(); },
    async checkIn(ws, c, ev) {
      const g = db.guests.find(x => x.workspace_id === ws && x.code === c && (!ev || x.event_id === ev));
      if (!g) return { status: "none" };
      const en = db.events.find(e => e.id === g.event_id)?.name;
      if (g.entered) return { status: "dup", guest_name: g.name, plus: g.plus, event_name: en, entered_at: g.entered_at, tavolo: g.tavolo };
      g.entered = true; g.entered_at = new Date().toISOString(); save();
      return { status: "ok", guest_name: g.name, plus: g.plus, event_name: en, entered_at: g.entered_at, tavolo: g.tavolo };
    },
    async doorStats(ws, ev) {
      const gs = db.guests.filter(g => g.workspace_id === ws && (!ev || g.event_id === ev));
      const ins = gs.filter(g => g.entered);
      return { total: gs.length, entered: ins.length, people: gs.reduce((n, g) => n + 1 + (+g.plus || 0), 0), people_in: ins.reduce((n, g) => n + 1 + (+g.plus || 0), 0) };
    },
    async seats(ev) { const e = db.events.find(x => x.id === ev); return { used: db.guests.filter(g => g.event_id === ev).reduce((n, g) => n + 1 + (+g.plus || 0), 0), cap: e?.capacity ?? null }; }, subscribe() {}
  };
}

export async function createApi() { return DEMO ? demoApi() : supabaseApi(); }
