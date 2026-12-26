"use strict";
// La dashboard di Buca!. Legge da iCloud i record Play e Vote con l'account Apple di chi guarda: Apple li dà solo a chi ha il ruolo Author
// (Config/Buca.ckdb). Quello che arriva l'ha scritto il telefono di qualcun altro: qui si usa sempre textContent, mai innerHTML.
const CONTAINER = "iCloud.com.simoneserracassano.minigolf", $ = id => document.getElementById(id);
const store = { get: k => { try { return localStorage.getItem("buca." + k) } catch { return null } }, set: (k, v) => { try { v === null ? localStorage.removeItem("buca." + k) : localStorage.setItem("buca." + k, v) } catch {} } };
const demo = location.hash === "#esempio";
let env = store.get("env") === "production" ? "production" : "development", book = null, holes = [], people = 0, open = null;

function el(tag, props = {}, ...kids) { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) k === "class" ? n.className = v : k === "style" ? Object.assign(n.style, v) : k.includes("-") || k === "role" ? n.setAttribute(k, v) : n[k] = v; n.append(...kids.filter(k => k !== null && k !== undefined)); return n }
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const it = (x, n = 1) => x.toLocaleString("it-IT", { minimumFractionDigits: n, maximumFractionDigits: n });
const signed = x => { const v = Math.round(x * 10) / 10; return v === 0 ? "pari" : (v > 0 ? "+" : "−") + it(Math.abs(v)) };
const percent = x => Math.round(x * 100) + "%";
const count = (n, one, many) => n === 1 ? "1 " + one : n.toLocaleString("it-IT") + " " + many;

// Dai record alle buche

const whole = x => Number.isSafeInteger(x) && Math.abs(x) < 1e6;
function field(r, k) { const f = r && r.fields && r.fields[k]; return f && typeof f === "object" ? f.value : undefined }
function split(key) { const m = /^([a-z]{1,20})\/(\d{1,5})#([a-z0-9]{0,8})$/.exec(key); return m && { world: m[1], index: +m[2], mark: m[3] } }

function gather(plays, votes) {
    const all = new Map(), at = key => { let h = all.get(key); if (!h) { const p = split(key); if (!p) return null; h = { key, ...p, players: 0, firsts: [], quits: 0, finished: 0, tries: 0, done: 0, sum: 0, fun: [0, 0, 0], hard: [0, 0, 0, 0], votes: 0, now: -1 }; all.set(key, h) } return h };
    let players = 0;
    for (const r of plays) {
        let data; try { data = JSON.parse(field(r, "data")) } catch { continue }
        if (!data || typeof data !== "object") continue;
        const build = parseInt(field(r, "build"), 10) || 0, mine = new Map();
        // I telefoni della stessa persona si sommano; il primo tentativo è uno solo.
        for (const phone of Object.values(data)) {
            if (!phone || typeof phone !== "object") continue;
            for (const [key, a] of Object.entries(phone)) {
                if (!split(key) || !Array.isArray(a) || a.length < 5 || !a.every(whole) || a[1] < 1 || a[2] < 0 || a[3] < a[2]) continue;
                const m = mine.get(key) || { first: 0, tries: 0, done: 0, sum: 0, now: false };
                m.first = m.first || a[0]; m.tries += a[1]; m.done += a[2]; m.sum += a[3]; m.now = m.now || a[5] !== 0; mine.set(key, m);
            }
        }
        if (mine.size) players++;
        for (const [key, m] of mine) {
            const h = at(key); if (!h) continue;
            h.players++; h.tries += m.tries; h.done += m.done; h.sum += m.sum;
            if (m.done > 0) h.finished++;
            if (m.first > 0) h.firsts.push(m.first); else if (m.first < 0) h.quits++;
            if (m.now) h.now = Math.max(h.now, build);
        }
    }
    for (const r of votes) {
        const h = at(field(r, "hole") + "#" + (field(r, "mark") || "")); if (!h) continue;
        const fun = field(r, "fun"), hard = field(r, "hard"); h.votes++;
        if (fun in h.fun) h.fun[fun]++; if (hard in h.hard) h.hard[hard]++;
        h.now = Math.max(h.now, parseInt(field(r, "build"), 10) || 0);
    }
    // Di ogni buca vale com'è adesso: la versione vista dalla build più nuova.
    const latest = new Map();
    for (const h of all.values()) { const k = h.world + "/" + h.index; if (!latest.has(k) || latest.get(k).now < h.now) latest.set(k, h) }
    const out = [...all.values()].map(h => finish(h, latest.get(h.world + "/" + h.index) === h));
    return { holes: out, players };
}

function finish(h, current) {
    const w = book.worlds.find(w => w.id === h.world), d = book.daily, spec = w ? w.holes[h.index] : h.world === "daily" && d.holes.length ? d.holes[(((h.index - d.opening) % d.holes.length) + d.holes.length) % d.holes.length] : null;
    h.current = current; h.par = spec ? spec[1] : null;
    h.name = w && spec ? spec[0] || "Buca " + (h.index + 1) : h.world === "daily" ? "Buca del giorno" : h.world + " " + (h.index + 1);
    h.place = w ? w.name + " " + (h.index + 1) : h.world === "daily" ? new Date(Date.UTC(2026, 0, 1 + h.index)).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "";
    h.first = mean(h.firsts); h.over = h.first !== null && h.par !== null ? h.first - h.par : null;
    h.never = h.players ? 1 - h.finished / h.players : null;
    const f = h.fun[0] + h.fun[1] + h.fun[2]; h.liked = f ? (h.fun[1] / 2 + h.fun[2]) / f : null; h.said = f;
    h.tags = [];
    if (h.firsts.length >= 5 && h.over >= 2) h.tags.push("Dura");
    if (h.firsts.length >= 5 && h.over !== null && h.over <= -0.5) h.tags.push("Facile");
    if (h.players >= 5 && h.never >= 0.2) h.tags.push("La mollano");
    if (f >= 5 && h.liked < 0.4) h.tags.push("Piace poco");
    return h;
}

// La pagina

const worldName = id => id === "daily" ? "Del giorno" : (book.worlds.find(w => w.id === id) || { name: id }).name;
function bar(x, most) { const b = el("div", { class: "bar" }); if (x !== null) b.append(el("i", { class: x >= 0 ? "h" : "e", style: { width: Math.min(50, Math.abs(x) / most * 50) + "%" } })); return b }

function draw() {
    const now = holes.filter(h => h.current), played = now.filter(h => h.players > 0), known = played.filter(h => h.over !== null);
    const over = known.flatMap(h => h.firsts.map(n => n - h.par)), rounds = played.reduce((n, h) => n + h.players, 0), lost = played.reduce((n, h) => n + h.players - h.finished, 0), votes = now.reduce((n, h) => n + h.votes, 0), inWorlds = played.filter(h => h.world !== "daily").length, total = book.worlds.reduce((n, w) => n + w.holes.length, 0);
    const tile = (label, value, note) => el("div", { class: "card tile" }, el("span", { class: "soft", textContent: label }), el("b", { class: "num", textContent: value }), el("span", { class: "soft", textContent: note }));
    $("tiles").replaceChildren(tile("Giocatori che contano", people.toLocaleString("it-IT"), "hanno detto sì alla raccolta"), tile("Buche giocate", inWorlds + " su " + total, "nei mondi, da almeno una persona"), tile("Primo tentativo", over.length ? signed(mean(over)) : "–", over.length ? "tiri rispetto al par, su " + count(over.length, "tentativo", "tentativi") : "nessun primo tentativo finito"), tile("Mai finite", rounds ? percent(lost / rounds) : "–", "delle volte che una persona ha iniziato una buca"), tile("Voti", votes.toLocaleString("it-IT"), "su gusto e difficoltà"));

    const ids = [...book.worlds.map(w => w.id), "daily"], sums = ids.map(id => { const o = known.filter(h => h.world === id).flatMap(h => h.firsts.map(n => n - h.par)); return { id, over: mean(o), n: o.length } }), most = Math.max(1, ...sums.map(s => Math.abs(s.over || 0)));
    $("worlds").replaceChildren(...sums.map(s => {
        const b = el("button", { class: "w", "aria-pressed": String($("world").value === s.id) }, el("span", { textContent: worldName(s.id) }), bar(s.over, most), el("span", { class: "num" + (s.over === null ? " soft" : ""), textContent: s.over === null ? "nessun dato" : signed(s.over) }));
        b.dataset.tip = s.over === null ? "" : worldName(s.id) + ": " + signed(s.over) + " rispetto al par, su " + count(s.n, "primo tentativo", "primi tentativi");
        b.onclick = () => { $("world").value = $("world").value === s.id ? "" : s.id; draw() };
        return b;
    }));
    table();
}

// Con tanti giocatori una buca provata da uno solo non dice niente.
let asked = false;
function few() { if (!asked && people >= 20) $("least").value = "3"; asked = true }

const orders = { hard: h => h.over === null ? null : -h.over, easy: h => h.over, left: h => h.never === null ? null : -h.never, unloved: h => h.liked, loved: h => h.liked === null ? null : -h.liked, many: h => -h.players };
function table() {
    const w = $("world").value, least = +$("least").value, by = orders[$("sort").value], votes = $("sort").value.endsWith("loved");
    const list = holes.filter(h => (h.current || $("old").checked) && (!w || h.world === w) && (votes ? h.said : h.players) >= least);
    list.sort((a, b) => { const x = by(a), y = by(b); return x === null ? (y === null ? 0 : 1) : y === null ? -1 : x - y || b.players - a.players || (a.key < b.key ? -1 : 1) });
    const most = Math.max(1, ...list.map(h => Math.abs(h.over || 0))), shown = list.slice(0, 250);
    $("count").textContent = list.length ? count(list.length, "buca", "buche") + (list.length > shown.length ? ", qui le prime " + shown.length : "") + ". Tocca una buca per i dettagli." : "Nessuna buca con questi filtri.";
    $("rows").replaceChildren(...shown.flatMap(h => {
        const name = el("button", { class: "name", "aria-expanded": String(open === h.key) }, h.name, el("small", { textContent: h.place + (h.current ? "" : ", prima della modifica") }));
        const r = (t, soft) => el("td", { class: "r num" + (soft ? " soft" : ""), textContent: t }), cell = el("td", {}, bar(h.over, most)), tags = el("td", {}, ...h.tags.map(t => el("span", { class: "tag", textContent: t })));
        cell.dataset.tip = h.over === null ? "Nessun primo tentativo finito" : signed(h.over) + " rispetto al par, su " + count(h.firsts.length, "primo tentativo", "primi tentativi");
        const row = el("tr", { class: "hole" }, el("td", {}, name), r(h.players, !h.players), r(h.par ?? "–"), r(h.first === null ? "–" : it(h.first), h.first === null), cell, r(h.never === null ? "–" : percent(h.never), !h.never), r(h.liked === null ? "–" : percent(h.liked), h.liked === null), tags);
        row.onclick = () => { open = open === h.key ? null : h.key; table() };
        return open === h.key ? [row, el("tr", { class: "more" }, el("td", { colSpan: 8 }, detail(h)))] : [row];
    }));
}

function detail(h) {
    const top = Math.max(8, (h.par || 0) + 3), bins = Array(top + 1).fill(0); for (const n of h.firsts) bins[Math.min(n, top + 1) - 1]++;
    const high = Math.max(1, h.quits, ...bins), hist = el("div", { class: "hist" }), xs = el("div", { class: "xs" });
    const col = (n, label, tip, cls) => { const c = el("div", { class: cls || "" }, n && n === high ? el("span", { class: "num", textContent: n }) : null, el("i", { style: { height: n / high * 84 + "%" } })); c.dataset.tip = tip + ": " + count(n, "persona", "persone"); hist.append(c); xs.append(el("span", { class: label === String(h.par) ? "par" : "", textContent: label })) };
    bins.forEach((n, i) => col(n, i === top ? top + 1 + "+" : String(i + 1), i === top ? "Più di " + top + " tiri" : i + 1 === 1 ? "1 tiro" : i + 1 + " tiri")); col(h.quits, "lascia", "Lasciata al primo tentativo", "out");
    const rows = (names, a) => { const m = Math.max(1, ...a); return el("div", { class: "rows" }, ...names.map((n, i) => el("div", {}, el("span", { textContent: n }), el("i", { style: { width: a[i] / m * 100 + "%" } }), el("span", { class: "num", textContent: a[i] })))) };
    const facts = [h.done ? "In media " + it(h.sum / h.done) + " tiri contando tutti i giri finiti." : null, h.players ? it(h.tries / h.players) + " tentativi a persona." : null].filter(Boolean).join(" ");
    return el("div", { class: "detail" }, el("div", {}, el("h3", { textContent: "Tiri al primo tentativo" }), hist, xs, el("p", { class: "soft", textContent: (h.par ? "In grassetto il par. " : "") + facts })), el("div", {}, el("h3", { textContent: "Ti è piaciuta?" }), rows(["Sì", "Così così", "No"], [h.fun[2], h.fun[1], h.fun[0]])), el("div", {}, el("h3", { textContent: "Com'era?" }), rows(["Facile", "Giusta", "Difficile", "Impossibile"], h.hard)));
}

const tip = $("tip");
document.addEventListener("pointermove", e => { const t = e.target.closest && e.target.closest("[data-tip]"); if (!t || !t.dataset.tip) { tip.hidden = true; return } tip.textContent = t.dataset.tip; tip.hidden = false; const b = tip.getBoundingClientRect(); tip.style.transform = `translate(${Math.max(8, Math.min(e.clientX + 14, innerWidth - b.width - 8))}px,${Math.max(8, e.clientY - b.height - 12)}px)` });
document.addEventListener("pointerleave", () => tip.hidden = true);

// Apple

function state(word, why = "", again = false) { $("state").hidden = !word; $("word").textContent = word || ""; $("why").textContent = why; $("again").hidden = !again }
function apple() {
    return new Promise((yes, no) => { if (window.CloudKit) { yes(); return } const s = el("script", { src: "https://cdn.apple-cloudkit.com/ck/2/cloudkit.js" }); s.onload = () => yes(); s.onerror = () => no(new Error("La pagina di Apple non si carica.")); document.head.append(s) });
}
async function every(db, type) {
    const out = []; let r = await db.performQuery({ recordType: type }, { resultsLimit: 200 });
    for (;;) { if (r.hasErrors) throw r.errors[0]; out.push(...r.records); if (!r.moreComing || out.length >= 20000) return out; r = await db.performQuery(r) }
}
async function start() {
    const token = store.get("token." + env);
    $("setup").hidden = !!token; $("foot").hidden = !token;
    if (!token) return;
    state("Un attimo...", "Chiedo ad Apple chi sei.");
    try {
        await apple();
        CloudKit.configure({ locale: "it-it", containers: [{ containerIdentifier: CONTAINER, environment: env, apiTokenAuth: { apiToken: token, persist: true, signInButton: { id: "apple-sign-in-button", theme: "black" }, signOutButton: { id: "apple-sign-out-button", theme: "black" } } }] });
        const c = CloudKit.getDefaultContainer(); let me = await c.setUpAuth();
        c.whenUserSignsOut().then(() => location.reload());
        if (!me) { state("Entra con il tuo account Apple", "Quello del telefono con cui provi Buca!, con il ruolo Author."); me = await c.whenUserSignsIn() }
        await load(c.publicCloudDatabase, me.userRecordName);
    } catch (e) { fail(e) }
}
let last = null;
async function load(db, me) {
    last = () => load(db, me).catch(fail); state("Un attimo...", "Leggo i dati da iCloud.");
    const [plays, votes] = await Promise.all([every(db, "Play"), every(db, "Vote")]), all = [...plays, ...votes];
    const g = gather(plays, votes); holes = g.holes; people = g.players;
    const mine = all.length && all.every(r => r.created && r.created.userRecordName === me);
    if (!all.length) state("Ancora nessun dato", "Se qualcuno ha già giocato e detto sì, controlla in CloudKit Console che il tuo utente abbia il ruolo Author.", true);
    else state(mine ? "Per ora ci sono solo i tuoi dati" : "", mine ? "Se hanno giocato anche altri, controlla in CloudKit Console che il tuo utente abbia il ruolo Author." : "", mine);
    $("data").hidden = !all.length; if (all.length) { few(); draw() }
}
function fail(e) {
    const code = e && (e.ckErrorCode || e.serverErrorCode) || "", text = String(e && (e.reason || e.message) || code || e); console.error(e);
    if (/ACCESS_DENIED|NOT_AUTHORIZED|PERMISSION/i.test(code)) state("Questo account non può leggere i dati", "Apple li dà solo a chi ha il ruolo Author. In CloudKit Console apri il tuo utente in Users e spuntalo.", true);
    else if (/AUTHENTICATION_FAILED/i.test(code)) state("Apple non accetta la chiave", "Dev'essere quella di " + (env === "production" ? "Production" : "Development") + ", con " + location.origin + " in Allowed Origins. Se è sbagliata, premi \"Scollega questo browser\" e incollane un'altra.", true);
    else if (/UNKNOWN_ITEM|NOT_FOUND|record type/i.test(code + " " + text)) state("iCloud non conosce ancora questi dati", "Va importato di nuovo lo schema, Config/Buca.ckdb. Apple dice: " + text, true);
    else state("Non ci sono riuscito", "Apple dice: " + text + (code && !text.includes(code) ? " (" + code + ")" : ""), true);
}

// Un esempio, sempre uguale, per vedere la pagina prima di avere dati

function example() {
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, plays = [], votes = [];
    for (let p = 0; p < 64; p++) {
        const far = Math.floor(rnd() * rnd() * 11) + 1, skill = rnd() * 1.6 - 0.4, d = {};
        book.worlds.slice(0, far).forEach((w, wi) => w.holes.forEach(([, par], i) => {
            if (rnd() < 0.12) return;
            const odd = ((wi * 18 + i) * 7919 % 13) / 13, extra = skill + wi * 0.16 + (odd > 0.85 ? 3 : odd < 0.15 ? -1.2 : 0), n = Math.max(1, Math.round(par + extra + (rnd() + rnd() - 1) * 2.4)), quit = rnd() < 0.02 + (odd > 0.85 ? 0.22 : 0), more = quit ? (rnd() < 0.5 ? 1 : 0) : Math.floor(rnd() * 2.2), key = `${w.id}/${i}#aaaaaa`;
            d[key] = quit ? [-n, 1 + more, more, more * (n + 1), n, 1] : [n, 1 + more, 1 + more, n + more * n, n, 1];
            if (rnd() < 0.16) votes.push({ fields: { hole: { value: `${w.id}/${i}` }, mark: { value: "aaaaaa" }, build: { value: "57" }, fun: { value: Math.max(0, Math.min(2, Math.round(1.7 - (odd > 0.85 ? 1.3 : 0) + rnd() - 0.6))) }, hard: { value: Math.max(0, Math.min(3, Math.round(1 + extra * 0.6 + rnd() - 0.5))) } } });
        }));
        for (let k = 0; k < 3; k++) if (rnd() < 0.5) d[`daily/${book.daily.opening + k}#bbbbbb`] = [2 + Math.floor(rnd() * 4), 1, 1, 4, 4, 1];
        plays.push({ fields: { build: { value: "57" }, data: { value: JSON.stringify({ a: d }) } } });
    }
    const g = gather(plays, votes); holes = g.holes; people = g.players; $("demo").hidden = false; $("data").hidden = false; $("env").hidden = true; few(); draw();
}

// Si parte

for (const b of $("env").children) { b.setAttribute("aria-pressed", String(b.dataset.env === env)); b.onclick = () => { if (b.dataset.env !== env) { store.set("env", b.dataset.env); location.reload() } } }
$("where").textContent = env === "production" ? "Production" : "Development"; $("origin").textContent = location.origin;
$("form").onsubmit = e => { e.preventDefault(); const k = $("key").value.trim(); if (/^[0-9a-f]{32,128}$/i.test(k)) { store.set("token." + env, k); $("key").value = ""; start() } else { $("key").setCustomValidity("Non sembra una chiave API: è una fila di lettere e numeri."); $("key").reportValidity() } };
$("key").oninput = () => $("key").setCustomValidity("");
$("show").onclick = () => { location.hash = "esempio"; location.reload() };
$("again").onclick = () => last ? last() : location.reload(); $("reload").onclick = () => last ? last() : location.reload();
$("forget").onclick = () => { store.set("token." + env, null); location.reload() };
for (const id of ["sort", "least", "old"]) $(id).onchange = () => { open = null; table() };
$("world").onchange = () => { open = null; draw() };
(async () => {
    try { book = await (await fetch("buche.json")).json() } catch { state("Manca l'elenco delle buche", "Rifai Web/dati/buche.json con Tools/buche-web.py."); return }
    $("world").append(el("option", { value: "", textContent: "Tutti" }), ...book.worlds.map(w => el("option", { value: w.id, textContent: w.name })), el("option", { value: "daily", textContent: "Del giorno" }));
    demo ? example() : start();
})();
