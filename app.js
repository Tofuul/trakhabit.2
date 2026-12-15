(() => {
  "use strict";

  const KEY = "habitudes-v1";
  const VIEW_KEY = "habitudes-vue";
  const COLORS = ["#a78bfa", "#fbbf24", "#60a5fa", "#4ade80", "#fb7185", "#22d3ee", "#fb923c", "#f472b6"];
  const ICONS = ["🛏️", "📖", "💧", "🏋️", "🧘", "🏃", "🥗", "🍎", "💊", "🎸", "🧹", "✍️", "🚭", "🦷", "🌿", "☀️"];
  const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  const MONTHS_SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  const WEEKDAYS = ["Di", "Lu", "Ma", "Me", "Je", "Ve", "Sa"];
  const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

  const $ = (s) => document.querySelector(s);
  const pad = (n) => String(n).padStart(2, "0");
  const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- Données ---------- */
  function defaults() {
    return {
      habits: [
        { id: "h1", name: "Sleep 8h+", color: COLORS[0], icon: "🛏️" },
        { id: "h2", name: "Lire", color: COLORS[1], icon: "📖" },
        { id: "h3", name: "Boire +2L d’eau", color: COLORS[2], icon: "💧" },
        { id: "h4", name: "Sport", color: COLORS[3], icon: "🏋️" }
      ],
      logs: {} // { idHabitude: { "2026-11-10": 1 } }
    };
  }

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && Array.isArray(s.habits) && s.logs && typeof s.logs === "object") return migrate(s);
    } catch (e) { /* données absentes ou illisibles */ }
    return migrate(defaults());
  }

  // Ajoute thèmes et réglages aux anciennes sauvegardes
  function migrate(s) {
    if (!Array.isArray(s.cats)) {
      s.cats = [
        { id: "c1", name: "Forme", icon: "🚴" },
        { id: "c2", name: "Santé", icon: "❤️" },
        { id: "c3", name: "Nutrition", icon: "🍴" },
        { id: "c4", name: "Mental", icon: "🧠" }
      ];
      const map = { h1: "c2", h2: "c4", h3: "c3", h4: "c1" };
      s.habits.forEach((h) => { if (map[h.id] && !h.cat) h.cat = map[h.id]; });
    }
    s.settings = Object.assign({ days: 5, names: true, filter: null, showFilter: false, theme: "dark", notif: false, remindTime: "20:00", focus: 25, short: 5, long: 15 }, s.settings || {});
    s.todos = Array.isArray(s.todos) ? s.todos : [];
    s.pomo = s.pomo || { date: "", count: 0 };
    s.updatedAt = s.updatedAt || 0;
    return s;
  }

  function save() {
    if (!noStamp) state.updatedAt = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* stockage plein ou bloqué */ }
    scheduleReminders();
    queuePush();
  }

  let state = load();
  let view = "year";
  try { view = localStorage.getItem(VIEW_KEY) || "year"; } catch (e) { /* ignore */ }
  let shown = { y: today().getFullYear(), m: today().getMonth() };
  let page = "home";
  let noStamp = false;

  const isDone = (id, k) => !!(state.logs[id] && state.logs[id][k]);
  const list = () => state.habits.filter((h) => !state.settings.filter || h.cat === state.settings.filter);

  function toggle(id, k) {
    if (k > keyOf(today())) return; // pas de coche dans le futur
    state.logs[id] = state.logs[id] || {};
    if (state.logs[id][k]) delete state.logs[id][k];
    else state.logs[id][k] = 1;
    save();
    render();
  }

  /* ---------- Vue historique (cartes) ---------- */
  function yearGrid(h) {
    const cols = 28, t = today(), tk = keyOf(t);
    const end = addDays(t, 6 - ((t.getDay() + 6) % 7)); // dimanche de la semaine en cours
    const start = addDays(end, -(cols * 7 - 1));
    let cells = "";
    for (let i = 0; i < cols * 7; i++) {
      const d = addDays(start, i), k = keyOf(d);
      const c = ["dot"];
      if (isDone(h.id, k)) c.push("on");
      if (k > tk) c.push("future");
      if (k === tk) c.push("today");
      cells += `<i class="${c.join(" ")}"></i>`;
    }
    return `<div class="grid" style="--cols:${cols}" aria-hidden="true">${cells}</div>`;
  }

  function yearView() {
    if (!list().length) return emptyState();
    const tk = keyOf(today());
    return list().map((h) => {
      const on = isDone(h.id, tk);
      return `<section class="card" style="--c:${h.color}">
        <div class="row">
          <button class="who" data-act="edit" data-id="${h.id}"><span class="tile">${h.icon}</span><span class="name">${esc(h.name)}</span></button>
          <button class="check${on ? " on" : ""}" data-act="today" data-id="${h.id}" aria-pressed="${on}" aria-label="${esc(h.name)} fait aujourd’hui">${CHECK}</button>
        </div>
        ${yearGrid(h)}
      </section>`;
    }).join("");
  }

  /* ---------- Vue 5 derniers jours ---------- */
  function weekView() {
    const hs = list();
    const { days: N, names } = state.settings;
    const t = today(), tk = keyOf(t);
    const days = Array.from({ length: N }, (_, i) => addDays(t, i - N + 1));
    const a = days[0], b = days[N - 1];
    const cw = N <= 5 ? 32 : N === 6 ? 28 : 25;
    const label = N === 1 ? "Aujourd’hui" : `${N} derniers jours`;
    const fmt = (d) => `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
    const range = N === 1 ? fmt(b) : `${fmt(a)} – ${fmt(b)}`;
    const head = days.map((d) => `<span class="dh${keyOf(d) === tk ? " now" : ""}"><small>${WEEKDAYS[d.getDay()]}</small><b>${d.getDate()}</b></span>`).join("");
    const rows = hs.map((h) => {
      const cells = days.map((d) => {
        const k = keyOf(d), on = isDone(h.id, k);
        return `<button class="cell${on ? " on" : ""}" data-act="toggle" data-id="${h.id}" data-day="${k}" aria-pressed="${on}" aria-label="${esc(h.name)}, ${d.getDate()} ${MONTHS[d.getMonth()]}">${on ? CHECK : ""}</button>`;
      }).join("");
      return `<div class="trow" style="--c:${h.color}">
        <button class="who" data-act="edit" data-id="${h.id}" aria-label="${esc(h.name)}"><span class="tile">${h.icon}</span><span class="name">${esc(h.name)}</span></button>
        <div class="cells">${cells}</div>
      </div>`;
    }).join("");
    const n = hs.length;
    return `<div class="sub"><button class="pill" data-act="compact" aria-label="Régler le nombre de jours">${label}</button><span class="range">${range}</span></div>
      ${n ? `<div class="table${names ? "" : " nonames"}" style="--n:${N};--cw:${cw}px"><div class="thead"><span>${n} habitude${n > 1 ? "s" : ""}</span><div class="cells">${head}</div></div>${rows}</div>` : emptyState()}`;
  }

  /* ---------- Vue mois ---------- */
  function monthView() {
    const t = today(), tk = keyOf(t);
    const { y, m } = shown;
    const isNow = y === t.getFullYear() && m === t.getMonth();
    let opts = "";
    for (let i = 0; i < 12; i++) {
      const d = new Date(t.getFullYear(), t.getMonth() - i, 1);
      const v = `${d.getFullYear()}-${d.getMonth()}`;
      opts += `<option value="${v}"${d.getFullYear() === y && d.getMonth() === m ? " selected" : ""}>${MONTHS[d.getMonth()]} ${d.getFullYear()}</option>`;
    }
    const lead = (new Date(y, m, 1).getDay() + 6) % 7;
    const count = new Date(y, m + 1, 0).getDate();
    const cards = list().map((h) => {
      let cells = '<i class="dot blank"></i>'.repeat(lead);
      for (let d = 1; d <= count; d++) {
        const k = `${y}-${pad(m + 1)}-${pad(d)}`;
        const c = ["dot"];
        const on = isDone(h.id, k);
        if (on) c.push("on");
        if (k > tk) c.push("future");
        if (k === tk) c.push("today");
        cells += k > tk
          ? `<i class="${c.join(" ")}"></i>`
          : `<button class="${c.join(" ")}" data-act="toggle" data-id="${h.id}" data-day="${k}" aria-pressed="${on}" aria-label="${esc(h.name)}, ${d} ${MONTHS[m]}"></button>`;
      }
      const on = isDone(h.id, tk);
      const check = isNow ? `<button class="check${on ? " on" : ""}" data-act="today" data-id="${h.id}" aria-pressed="${on}" aria-label="${esc(h.name)} fait aujourd’hui">${CHECK}</button>` : "";
      return `<section class="mcard" style="--c:${h.color}">
        <div class="mhead">${check}<button class="mname" data-act="edit" data-id="${h.id}">${esc(h.name)}</button></div>
        <div class="mgrid">${cells}</div>
      </section>`;
    }).join("");
    return `<div class="sub"><label class="pill">${MONTHS[m]} ${y}${CHEVRON}<select id="month-sel" aria-label="Mois affiché">${opts}</select></label></div>
      ${list().length ? `<div class="months">${cards}</div>` : emptyState()}`;
  }

  function emptyState() {
    return '<p class="empty">Aucune habitude pour l’instant.<br>Touchez + pour en créer une.</p>';
  }

  function render() {
    applyTheme();
    document.body.classList.toggle("stats", page !== "home");
    document.body.dataset.pg = view;
    const habitView = view === "week" ? weekView() : view === "month" ? monthView() : view === "todo" ? todoView() : view === "friends" ? friendsView() : view === "pomo" ? pomoView() : yearView();
    $("#view").innerHTML = page === "stats" ? statsView() : page === "settings" ? settingsView() : (["year", "week", "month"].includes(view) ? chipsBar() : "") + habitView;
    const fb = document.querySelector('[data-act="filter"]'), sb = document.querySelector('[data-act="stats"]');
    fb.classList.toggle("on", !!state.settings.showFilter);
    fb.setAttribute("aria-pressed", !!state.settings.showFilter);
    sb.classList.toggle("on", page === "stats");
    sb.setAttribute("aria-pressed", page === "stats");
    const gb = document.querySelector('[data-act="settings"]');
    gb.classList.toggle("on", page === "settings");
    gb.setAttribute("aria-pressed", page === "settings");
    document.querySelectorAll(".dock button").forEach((b) => {
      const on = b.dataset.view === view;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on);
    });
  }

  /* ---------- Fenêtres (ajout, modification, réglages) ---------- */
  const sheet = $("#sheet");

  function closeSheet() {
    sheet.hidden = true;
    sheet.innerHTML = "";
  }

  function openEditor(id) {
    const h = id ? state.habits.find((x) => x.id === id) : null;
    const draft = h ? { ...h } : { name: "", color: COLORS[state.habits.length % COLORS.length], icon: ICONS[0], cat: state.settings.filter || null };
    sheet.innerHTML = `<div class="backdrop" data-act="close"></div>
      <form class="panel" autocomplete="off">
        <h2>${h ? "Modifier l’habitude" : "Nouvelle habitude"}</h2>
        <input type="text" name="name" maxlength="30" placeholder="Nom de l’habitude" value="${esc(draft.name)}" required>
        <div class="picks">${COLORS.map((c) => `<button type="button" class="sw" style="--c:${c}" data-color="${c}" aria-label="Couleur ${c}"></button>`).join("")}</div>
        <div class="picks">${ICONS.map((i) => `<button type="button" class="ic" data-icon="${i}">${i}</button>`).join("")}</div>
        ${state.cats.length ? `<p class="lbl">Thème</p><div class="picks"><button type="button" class="tag" data-cat="">Aucun</button>${state.cats.map((c) => `<button type="button" class="tag" data-cat="${c.id}">${c.icon} ${esc(c.name)}</button>`).join("")}</div>` : ""}
        <label class="line"><span>🔔 Me rappeler chaque jour</span><input type="checkbox" name="remind" ${draft.remind ? "checked" : ""}></label>
        <p class="hint">L’heure du rappel se règle dans les réglages.</p>
        <div class="actions">
          ${h ? '<button type="button" class="danger" data-del="1">Supprimer</button>' : ""}
          <button type="submit" class="save">Enregistrer</button>
        </div>
      </form>`;
    const form = sheet.querySelector("form");
    const mark = () => {
      form.style.setProperty("--c", draft.color);
      form.querySelectorAll("[data-color]").forEach((b) => b.classList.toggle("sel", b.dataset.color === draft.color));
      form.querySelectorAll("[data-icon]").forEach((b) => b.classList.toggle("sel", b.dataset.icon === draft.icon));
      form.querySelectorAll("[data-cat]").forEach((b) => b.classList.toggle("sel", (b.dataset.cat || null) === (draft.cat || null)));
    };
    form.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.color) draft.color = b.dataset.color;
      if (b.dataset.icon) draft.icon = b.dataset.icon;
      if ("cat" in b.dataset) draft.cat = b.dataset.cat || null;
      if (b.dataset.del) {
        if (confirm(`Supprimer « ${h.name} » et tout son historique ?`)) {
          state.habits = state.habits.filter((x) => x.id !== h.id);
          delete state.logs[h.id];
          save(); closeSheet(); render();
        }
        return;
      }
      mark();
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = form.elements.name.value.trim();
      if (!name) return;
      draft.name = name;
      draft.remind = form.elements.remind.checked;
      if (h) Object.assign(h, draft);
      else state.habits.push({ ...draft, id: "h" + Date.now().toString(36) });
      save(); closeSheet(); render();
    });
    mark();
    sheet.hidden = false;
    if (!h) form.elements.name.focus();
  }

  function exportData() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `habitudes-${keyOf(today())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function importData(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const s = JSON.parse(reader.result);
        if (!s || !Array.isArray(s.habits) || !s.logs || typeof s.logs !== "object") throw new Error("format");
        if (!confirm("Remplacer vos habitudes actuelles par cette sauvegarde ?")) return;
        state = migrate(s);
        save(); closeSheet(); render();
      } catch (err) {
        alert("Ce fichier n’est pas une sauvegarde valide.");
      }
    };
    reader.readAsText(file);
  }

  /* ---------- Filtre par thème ---------- */
  const LIST = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/></svg>';

  function chipsBar() {
    const s = state.settings;
    if (!s.showFilter) return "";
    const f = s.filter;
    return `<div class="chips"><button class="chip all${f ? "" : " sel"}" data-act="cat" data-id="" aria-label="Tous les thèmes">${LIST}</button><span class="sep"></span>${state.cats.map((c) => `<button class="chip${f === c.id ? " sel" : ""}" data-act="cat" data-id="${c.id}"><span>${c.icon}</span>${esc(c.name)}</button>`).join("")}<button class="chip" data-act="themes">✎ Thèmes</button></div>`;
  }

  /* ---------- Gestion des thèmes ---------- */
  const CAT_ICONS = ["🚴", "❤️", "🍴", "🧠", "🧘", "💼", "📚", "🎯", "🌙", "💰", "🏠", "🎨"];

  function openThemes() {
    sheet.innerHTML = `<div class="backdrop" data-act="close"></div>
      <div class="panel">
        <h2>Thèmes</h2>
        ${state.cats.length ? state.cats.map((c) => `<button class="catrow" data-act="catedit" data-id="${c.id}"><span class="tile" style="--c:#8b7cf6">${c.icon}</span><span class="name">${esc(c.name)}</span><span class="edit">Modifier</span></button>`).join("") : '<p class="note">Aucun thème pour l’instant.</p>'}
        <button class="btn" data-act="catnew">+ Nouveau thème</button>
      </div>`;
    sheet.hidden = false;
  }

  function openCatEditor(id) {
    const c = id ? state.cats.find((x) => x.id === id) : null;
    const draft = c ? { ...c } : { name: "", icon: CAT_ICONS[0] };
    sheet.innerHTML = `<div class="backdrop" data-act="close"></div>
      <form class="panel" autocomplete="off">
        <h2>${c ? "Modifier le thème" : "Nouveau thème"}</h2>
        <input type="text" name="name" maxlength="20" placeholder="Nom du thème" value="${esc(draft.name)}" required>
        <div class="picks">${CAT_ICONS.map((i) => `<button type="button" class="ic" data-icon="${i}">${i}</button>`).join("")}</div>
        <div class="actions">
          ${c ? '<button type="button" class="danger" data-del="1">Supprimer</button>' : ""}
          <button type="submit" class="save">Enregistrer</button>
        </div>
      </form>`;
    const form = sheet.querySelector("form");
    const mark = () => form.querySelectorAll("[data-icon]").forEach((b) => b.classList.toggle("sel", b.dataset.icon === draft.icon));
    form.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.icon) draft.icon = b.dataset.icon;
      if (b.dataset.del) {
        if (confirm(`Supprimer le thème « ${c.name} » ? Les habitudes restent, sans thème.`)) {
          state.cats = state.cats.filter((x) => x.id !== c.id);
          state.habits.forEach((h) => { if (h.cat === c.id) h.cat = null; });
          if (state.settings.filter === c.id) state.settings.filter = null;
          save(); render(); openThemes();
        }
        return;
      }
      mark();
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = form.elements.name.value.trim();
      if (!name) return;
      draft.name = name;
      if (c) Object.assign(c, draft);
      else state.cats.push({ ...draft, id: "c" + Date.now().toString(36) });
      save(); render(); openThemes();
    });
    mark();
    sheet.hidden = false;
    if (!c) form.elements.name.focus();
  }

  /* ---------- Réglages de la liste compacte ---------- */
  function openCompact() {
    sheet.innerHTML = `<div class="backdrop" data-act="close"></div>
      <div class="panel">
        <h2>Paramètres de la liste compacte</h2>
        <p class="note">Choisis le nombre de jours à afficher dans la liste compacte.</p>
        <div class="nums">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<button data-n="${n}">${n}</button>`).join("")}</div>
        <p class="note">Choisis si les noms des habitudes sont masqués ou non.</p>
        <div class="seg"><button data-names="0">Masqué</button><button data-names="1">Visible</button></div>
      </div>`;
    const panel = sheet.querySelector(".panel");
    const mark = () => {
      panel.querySelectorAll("[data-n]").forEach((b) => b.classList.toggle("sel", +b.dataset.n === state.settings.days));
      panel.querySelectorAll("[data-names]").forEach((b) => b.classList.toggle("sel", (b.dataset.names === "1") === state.settings.names));
    };
    panel.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.n) state.settings.days = +b.dataset.n;
      if (b.dataset.names) state.settings.names = b.dataset.names === "1";
      save(); render(); mark();
    });
    mark();
    sheet.hidden = false;
  }

  /* ---------- Statistiques ---------- */
  const st = { period: "30", habit: "all" };
  const PERIODS = [["7", "7 jours"], ["30", "30 jours"], ["90", "3 mois"], ["365", "1 an"], ["all", "Tout"]];
  const ACCENT = "#8b7cf6";
  const parseKey = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };

  function areaChart(days, counts, color) {
    const n = days.length;
    let buckets = [];
    if (n <= 31) {
      days.forEach((d, i) => buckets.push({ l: String(d.getDate()), v: counts[i] }));
    } else if (n <= 120) {
      for (let i = 0; i < n; i += 7) {
        buckets.push({ l: `${days[i].getDate()} ${MONTHS_SHORT[days[i].getMonth()]}`, v: counts.slice(i, i + 7).reduce((a, b) => a + b, 0) });
      }
    } else {
      const map = new Map();
      days.forEach((d, i) => {
        const k = d.getFullYear() * 12 + d.getMonth();
        const o = map.get(k) || { l: MONTHS_SHORT[d.getMonth()], v: 0 };
        o.v += counts[i];
        map.set(k, o);
      });
      buckets = [...map.values()];
    }
    const W = 340, H = 170, pl = 8, pr = 8, pt = 14, pb = 26;
    const m = buckets.length;
    const max = Math.max(1, ...buckets.map((b) => b.v));
    const x = (i) => pl + (m === 1 ? (W - pl - pr) / 2 : (i * (W - pl - pr)) / (m - 1));
    const y = (v) => pt + (1 - v / max) * (H - pt - pb);
    const line = "M" + buckets.map((b, i) => `${x(i).toFixed(1)},${y(b.v).toFixed(1)}`).join("L");
    const area = `${line}L${x(m - 1).toFixed(1)},${H - pb}L${x(0).toFixed(1)},${H - pb}Z`;
    const step = Math.max(1, Math.ceil(m / 6));
    const labels = buckets.map((b, i) => (i % step === 0 ? `<text x="${x(i).toFixed(1)}" y="${H - 6}" text-anchor="middle">${b.l}</text>` : "")).join("");
    const id = "g" + Math.random().toString(36).slice(2, 7);
    return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Évolution des réalisations"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".5"/><stop offset="1" stop-color="${color}" stop-opacity=".04"/></linearGradient></defs><line class="axis" x1="${pl}" x2="${W - pr}" y1="${H - pb}" y2="${H - pb}"/><path d="${area}" fill="url(#${id})" stroke="none"/><path d="${line}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>${labels}<text x="${pl}" y="${pt - 3}">max ${max}</text></svg>`;
  }

  function donut(segs, center) {
    const R = 50, C = 2 * Math.PI * R, tot = segs.reduce((a, s) => a + s.v, 0);
    let off = 0;
    const arcs = tot
      ? segs.map((s) => {
          const len = (s.v / tot) * C;
          const el = `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${s.color}" stroke-width="18" stroke-linecap="butt" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 70 70)"/>`;
          off += len;
          return el;
        }).join("")
      : `<circle cx="70" cy="70" r="${R}" fill="none" stroke="#26262b" stroke-width="18"/>`;
    const legend = tot
      ? segs.map((s) => `<li><i style="background:${s.color}"></i><span>${esc(s.name)}</span><b>${s.v} · ${Math.round((s.v / tot) * 100)} %</b></li>`).join("")
      : "<li>Aucune réalisation sur cette période</li>";
    return `<div class="donut"><svg viewBox="0 0 140 140" class="chart" role="img" aria-label="Répartition">${arcs}<text x="70" y="78" text-anchor="middle" class="ctr">${center}</text></svg><ul>${legend}</ul></div>`;
  }

  function weekdayBars(wd, color) {
    const W = 340, H = 150, pt = 18, pb = 22, bw = 30, gap = (W - 7 * bw) / 8;
    const max = Math.max(1, ...wd), top = Math.max(...wd);
    const names = ["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"];
    const bars = wd.map((v, i) => {
      const h = (v / max) * (H - pt - pb), x = gap + i * (bw + gap), y = H - pb - h;
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw}" height="${Math.max(h, 2).toFixed(1)}" rx="8" fill="${color}" opacity="${v === top && v > 0 ? 1 : 0.5}"/><text x="${(x + bw / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle">${names[i]}</text>${v ? `<text class="val" x="${(x + bw / 2).toFixed(1)}" y="${(y - 5).toFixed(1)}" text-anchor="middle">${v}</text>` : ""}`;
    }).join("");
    return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Réalisations par jour de la semaine">${bars}</svg>`;
  }

  function statsView() {
    const title = '<h1 class="stitle">Statistiques</h1>';
    if (!state.habits.length) return title + emptyState();
    const t = today();
    let hs = st.habit === "all" ? state.habits : state.habits.filter((h) => h.id === st.habit);
    if (!hs.length) { st.habit = "all"; hs = state.habits; }
    let n = st.period === "all" ? 0 : +st.period;
    if (!n) {
      let first = null;
      hs.forEach((h) => Object.keys(state.logs[h.id] || {}).forEach((k) => { if (!first || k < first) first = k; }));
      n = first ? Math.max(7, Math.round((t - parseKey(first)) / 864e5) + 1) : 30;
    }
    const days = Array.from({ length: n }, (_, i) => addDays(t, i - n + 1));
    const keys = days.map(keyOf);
    const counts = keys.map((k) => hs.filter((h) => isDone(h.id, k)).length);
    const total = counts.reduce((a, b) => a + b, 0);
    const rate = Math.round((total / (n * hs.length)) * 100);
    const full = (k) => hs.every((h) => isDone(h.id, k));
    let cur = 0, d = t;
    if (!full(keyOf(d))) d = addDays(d, -1);
    while (cur < 3650 && full(keyOf(d))) { cur++; d = addDays(d, -1); }
    let best = 0, run = 0;
    keys.forEach((k) => { run = full(k) ? run + 1 : 0; if (run > best) best = run; });
    const color = hs.length === 1 ? hs[0].color : ACCENT;
    const wd = Array(7).fill(0);
    days.forEach((dt, i) => { wd[(dt.getDay() + 6) % 7] += counts[i]; });

    const pchips = PERIODS.map(([v, l]) => `<button class="chip${st.period === v ? " sel" : ""}" data-act="stp" data-v="${v}">${l}</button>`).join("");
    const hchips = `<button class="chip${st.habit === "all" ? " sel" : ""}" data-act="sth" data-v="all">Toutes</button>` +
      state.habits.map((h) => `<button class="chip${st.habit === h.id ? " sel" : ""}" data-act="sth" data-v="${h.id}"><span>${h.icon}</span>${esc(h.name)}</button>`).join("");
    const kpi = (ic, v, l) => `<div class="kpi"><span class="kic">${ic}</span><b>${v}</b><small>${l}</small></div>`;
    const box = (h, body) => `<section class="box"><h3>${h}</h3>${body}</section>`;
    const unit = n <= 31 ? "jour" : n <= 120 ? "semaine" : "mois";

    let segs, center;
    if (st.habit === "all") {
      segs = state.habits.map((h) => ({ name: h.name, color: h.color, v: keys.filter((k) => isDone(h.id, k)).length })).filter((s) => s.v > 0);
      center = total;
    } else {
      segs = [{ name: "Fait", color: hs[0].color, v: total }, { name: "Manqué", color: "#2a2a30", v: n * hs.length - total }];
      center = rate + " %";
    }
    const rates = st.habit === "all"
      ? box("Taux de réussite par habitude", state.habits.map((h) => {
          const r = Math.round((keys.filter((k) => isDone(h.id, k)).length / n) * 100);
          return `<div class="hrow" style="--c:${h.color}"><span class="hn">${h.icon} ${esc(h.name)}</span><span class="track"><i style="width:${r}%"></i></span><b>${r} %</b></div>`;
        }).join(""))
      : "";

    return `${title}
      <div class="chips small">${pchips}</div>
      <div class="chips small">${hchips}</div>
      <div class="kpis">
        ${kpi("#", total, "Réalisations")}
        ${kpi("%", rate + " %", "Taux de réussite")}
        ${kpi("🔥", cur + " j", "Série actuelle")}
        ${kpi("🏆", best + " j", "Meilleure série")}
      </div>
      ${st.habit === "all" ? '<p class="hint">Une série compte les jours où toutes les habitudes sont cochées.</p>' : ""}
      ${box(`Réalisations / ${unit}`, areaChart(days, counts, color))}
      ${box(st.habit === "all" ? "Répartition par habitude" : "Fait / manqué", donut(segs, center))}
      ${box("Par jour de la semaine", weekdayBars(wd, color))}
      ${rates}`;
  }

  /* ---------- Thème clair / sombre / auto ---------- */
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  function applyTheme() {
    const t = state.settings.theme;
    document.documentElement.dataset.theme = t === "dark" || (t === "auto" && mq.matches) ? "dark" : "light";
  }
  if (mq.addEventListener) mq.addEventListener("change", () => { if (state.settings.theme === "auto") applyTheme(); });

  /* ---------- Notifications et rappels ---------- */
  const MOMENTS = [["matin", "Matin", "08:00"], ["midi", "Midi", "12:00"], ["aprem", "Après-midi", "14:00"], ["soir", "Soir", "19:00"]];
  const BEFORE = [[0, "À l’heure"], [10, "10 min avant"], [30, "30 min avant"], [60, "1 h avant"], [120, "2 h avant"], [1440, "1 jour avant"]];
  let timers = [];

  function notify(title, body) {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    const fallback = () => { try { new Notification(title, { body }); } catch (e) { /* ignore */ } };
    if (navigator.serviceWorker && navigator.serviceWorker.ready) {
      navigator.serviceWorker.ready.then((r) => r.showNotification(title, { body, icon: "icon-192.png" })).catch(fallback);
    } else fallback();
  }

  // Programme les rappels des 24 prochaines heures (actifs tant que l’appli est ouverte ou en mémoire)
  function scheduleReminders() {
    timers.forEach(clearTimeout);
    timers = [];
    if (!state.settings.notif || !("Notification" in window) || Notification.permission !== "granted") return;
    const now = Date.now(), T = today(), tk = keyOf(T);
    const at = (d, hhmm) => { const [h, m] = hhmm.split(":").map(Number); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime(); };
    const add = (ts, title, body) => { const delay = ts - now; if (delay > 0 && delay < 864e5) timers.push(setTimeout(() => notify(title, body), delay)); };
    state.habits.forEach((h) => { if (h.remind && !isDone(h.id, tk)) add(at(T, state.settings.remindTime), `${h.icon} ${h.name}`, "N’oublie pas ton habitude du jour"); });
    state.todos.forEach((t) => {
      if (t.done || !t.notify) return;
      add(at(parseKey(t.date), hhOf(t)) - (t.before || 0) * 60000, `🔔 ${t.text}`, t.before ? `Dans ${BEFORE.find((b) => b[0] === t.before)[1].replace(" avant", "")}` : "C’est le moment");
    });
  }

  async function toggleNotif(box) {
    if (!box.checked) { state.settings.notif = false; save(); return; }
    if (!("Notification" in window)) {
      box.checked = false;
      alert("Les notifications ne sont disponibles que dans l’appli ajoutée à l’écran d’accueil (iOS 16.4 ou plus).");
      return;
    }
    const p = await Notification.requestPermission();
    state.settings.notif = p === "granted";
    box.checked = state.settings.notif;
    save();
    if (p !== "granted") alert("Notifications refusées : autorise-les dans Réglages > Notifications de ton iPhone.");
  }

  /* ---------- Page Réglages ---------- */
  function settingsView() {
    const s = state.settings;
    const th = [["clair", "Clair", "light"], ["sombre", "Sombre", "dark"], ["auto", "Auto", "auto"]];
    return `<h1 class="stitle">Réglages</h1>
      <section class="box"><h3>Apparence</h3><div class="seg3">${th.map(([, l, v]) => `<button class="${s.theme === v ? "sel" : ""}" data-act="theme" data-v="${v}">${l}</button>`).join("")}</div></section>
      <section class="box"><h3>Notifications</h3>
        <label class="line"><span>Activer les notifications</span><input type="checkbox" id="s-notif" ${s.notif ? "checked" : ""}></label>
        <label class="line"><span>Heure du rappel des habitudes</span><input type="time" id="s-remind" value="${s.remindTime}"></label>
        <p class="hint">Les rappels des tâches se règlent dans chaque tâche. Sur iPhone, ils arrivent quand l’appli est ouverte ou encore en mémoire.</p></section>
      <section class="box"><h3>Pomodoro (minutes)</h3>
        <label class="line"><span>Focus</span><input type="number" id="s-focus" min="1" max="180" value="${s.focus}"></label>
        <label class="line"><span>Pause</span><input type="number" id="s-short" min="1" max="180" value="${s.short}"></label>
        <label class="line"><span>Pause longue</span><input type="number" id="s-long" min="1" max="180" value="${s.long}"></label></section>
      <section class="box"><h3>Données</h3>
        <button class="btn" data-act="export">Exporter mes données</button>
        <label class="btn">Importer une sauvegarde<input class="file" type="file" id="imp" accept="application/json,.json"></label></section>
      ${accountBox()}`;
  }

  /* ---------- To-do list ---------- */
  const hhOf = (t) => t.time || (MOMENTS.find((m) => m[0] === t.moment) || [])[2] || "09:00";
  const sortKey = (t) => t.time || (MOMENTS.find((m) => m[0] === t.moment) || [])[2] || "99:99";

  function dayLabel(k) {
    const T = today();
    if (k === keyOf(T)) return "Aujourd’hui";
    if (k === keyOf(addDays(T, 1))) return "Demain";
    const l = parseKey(k).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
    return l.charAt(0).toUpperCase() + l.slice(1);
  }

  function todoView() {
    const T = keyOf(today());
    const todos = state.todos.slice().sort((a, b) => a.date.localeCompare(b.date) || sortKey(a).localeCompare(sortKey(b)));
    const todayAll = todos.filter((t) => t.date === T), left = todayAll.filter((t) => !t.done).length;
    const sub = !todayAll.length ? "Rien de prévu aujourd’hui" : left ? `${left} à faire aujourd’hui` : "Tout est fait pour aujourd’hui";
    let html = `<h1 class="stitle">Tâches</h1><p class="hint big">${sub}</p>`;
    if (!todos.length) return html + '<p class="empty">Touche + pour ajouter ta première tâche.</p>';
    let last = "";
    todos.forEach((t) => {
      if (t.date !== last) { html += `<p class="dayh">${dayLabel(t.date)}</p>`; last = t.date; }
      const mo = MOMENTS.find((m) => m[0] === t.moment);
      const chips = [mo ? mo[1] : "", t.time || "", t.notify ? `🔔 ${(BEFORE.find((b) => b[0] === t.before) || BEFORE[0])[1]}` : ""].filter(Boolean).map((c) => `<span>${c}</span>`).join("");
      html += `<div class="todo${t.done ? " done" : ""}"><button class="tcheck${t.done ? " on" : ""}" data-act="ttoggle" data-id="${t.id}" aria-pressed="${t.done}" aria-label="Fait">${CHECK}</button><button class="tbody" data-act="tedit" data-id="${t.id}"><span class="ttxt">${esc(t.text)}</span>${chips ? `<span class="tags">${chips}</span>` : ""}</button></div>`;
    });
    return html;
  }

  function openTodoEditor(id) {
    const t0 = id ? state.todos.find((x) => x.id === id) : null;
    const d = { text: "", date: keyOf(today()), moment: null, time: "", notify: false, before: 0, ...(t0 || {}) };
    const T = keyOf(today()), TM = keyOf(addDays(today(), 1));
    let when = d.date === T ? "today" : d.date === TM ? "tomorrow" : "other";
    sheet.innerHTML = `<div class="backdrop" data-act="close"></div>
      <form class="panel" autocomplete="off">
        <input type="text" name="text" maxlength="80" placeholder="Que dois-tu faire ?" value="${esc(d.text)}" required>
        <p class="lbl">Quand ?</p>
        <div class="picks">${[["today", "Aujourd’hui"], ["tomorrow", "Demain"], ["other", "Autre jour"]].map(([v, l]) => `<button type="button" class="tag" data-when="${v}">${l}</button>`).join("")}</div>
        <label class="line" id="dl"><span>Date</span><input type="date" name="date" value="${d.date}"></label>
        <p class="lbl">Moment (facultatif)</p>
        <div class="picks">${MOMENTS.map(([v, l]) => `<button type="button" class="tag" data-mo="${v}">${l}</button>`).join("")}</div>
        <label class="line"><span>Heure précise (facultatif)</span><input type="time" name="time" value="${d.time || ""}"></label>
        <label class="line"><span>🔔 Me rappeler</span><input type="checkbox" name="notify" ${d.notify ? "checked" : ""}></label>
        <div class="picks" id="bf">${BEFORE.map(([v, l]) => `<button type="button" class="tag" data-bf="${v}">${l}</button>`).join("")}</div>
        <p class="hint">Sans heure précise, le moment sert de repère (matin 8 h, midi 12 h, après-midi 14 h, soir 19 h).</p>
        <div class="actions">${t0 ? '<button type="button" class="danger" data-del="1">Supprimer</button>' : ""}<button type="submit" class="save">Enregistrer</button></div>
      </form>`;
    const form = sheet.querySelector("form");
    const mark = () => {
      form.querySelectorAll("[data-when]").forEach((b) => b.classList.toggle("sel", b.dataset.when === when));
      form.querySelectorAll("[data-mo]").forEach((b) => b.classList.toggle("sel", b.dataset.mo === d.moment));
      form.querySelectorAll("[data-bf]").forEach((b) => b.classList.toggle("sel", +b.dataset.bf === d.before));
      form.querySelector("#dl").hidden = when !== "other";
      form.querySelector("#bf").hidden = !form.elements.notify.checked;
    };
    form.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.when) when = b.dataset.when;
      if (b.dataset.mo) d.moment = d.moment === b.dataset.mo ? null : b.dataset.mo;
      if (b.dataset.bf) d.before = +b.dataset.bf;
      if (b.dataset.del && confirm("Supprimer cette tâche ?")) {
        state.todos = state.todos.filter((x) => x.id !== t0.id);
        save(); closeSheet(); render();
        return;
      }
      mark();
    });
    form.elements.notify.addEventListener("change", mark);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = form.elements.text.value.trim();
      if (!text) return;
      d.text = text;
      d.date = when === "today" ? T : when === "tomorrow" ? TM : form.elements.date.value || T;
      d.time = form.elements.time.value;
      d.notify = form.elements.notify.checked;
      if (t0) Object.assign(t0, d);
      else state.todos.push({ ...d, id: "t" + Date.now().toString(36), done: false });
      save(); closeSheet(); render();
    });
    mark();
    sheet.hidden = false;
    if (!t0) form.elements.text.focus();
  }

  /* ---------- Pomodoro ---------- */
  const pmin = (m) => state.settings[m] * 60;
  const pomo = { mode: "focus", left: state.settings.focus * 60, running: false, end: 0 };
  const PLABEL = { focus: "Concentration", short: "Pause", long: "Pause longue" };
  const mmss = (s) => `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
  const RING = 2 * Math.PI * 100;

  function pomoCount() {
    return state.pomo.date === keyOf(today()) ? state.pomo.count : 0;
  }

  function pomoView() {
    const cnt = pomoCount(), total = pmin(pomo.mode);
    const off = RING * (1 - pomo.left / total);
    return `<h1 class="stitle">Pomodoro</h1><p class="hint big">Un temps de focus, puis une vraie pause</p>
      <div class="seg3">${[["focus", "Focus"], ["short", "Pause"], ["long", "Pause longue"]].map(([k, l]) => `<button class="${pomo.mode === k ? "sel" : ""}" data-act="pmode" data-v="${k}">${l}</button>`).join("")}</div>
      <div class="ring"><svg viewBox="0 0 220 220" aria-hidden="true"><circle class="rbg" cx="110" cy="110" r="100"/><circle id="pring" class="rfg" cx="110" cy="110" r="100" stroke-dasharray="${RING.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 110 110)"/></svg>
        <div class="rtxt"><b id="ptime">${mmss(pomo.left)}</b><small>${PLABEL[pomo.mode]}</small></div></div>
      <div class="pbtns"><button class="btn" data-act="preset">Réinitialiser</button><button class="btn go" data-act="pgo">${pomo.running ? "Pause" : "Démarrer"}</button></div>
      <div class="pdots">${[0, 1, 2, 3].map((i) => `<i class="${i < cnt % 4 ? "on" : ""}"></i>`).join("")}</div>
      <p class="hint center">${cnt} session${cnt > 1 ? "s" : ""} de focus aujourd’hui</p>`;
  }

  function pomoToggle() {
    if (pomo.running) { pomoTick(); pomo.running = false; }
    else {
      if ("Notification" in window && Notification.permission === "default") Notification.requestPermission();
      pomo.running = true;
      pomo.end = Date.now() + pomo.left * 1000;
    }
    render();
  }

  function pomoTick() {
    if (!pomo.running) return;
    pomo.left = Math.max(0, Math.ceil((pomo.end - Date.now()) / 1000));
    const t = $("#ptime"), r = $("#pring");
    if (t) t.textContent = mmss(pomo.left);
    if (r) r.setAttribute("stroke-dashoffset", (RING * (1 - pomo.left / pmin(pomo.mode))).toFixed(1));
    if (pomo.left === 0) pomoDone();
  }

  function pomoDone() {
    pomo.running = false;
    if (pomo.mode === "focus") {
      state.pomo = { date: keyOf(today()), count: pomoCount() + 1 };
      save();
      notify("Focus terminé 🎉", "Prends une vraie pause.");
      pomo.mode = state.pomo.count % 4 === 0 ? "long" : "short";
    } else {
      notify("Pause terminée", "On repart pour un focus !");
      pomo.mode = "focus";
    }
    pomo.left = pmin(pomo.mode);
    if (navigator.vibrate) navigator.vibrate(200);
    render();
  }
  setInterval(pomoTick, 250);

  /* ---------- Compte Supabase : connexion, synchronisation, amis ---------- */
  // On ne garde que l’adresse du projet (sans /rest/v1/ ni slash final), même si elle a été collée avec
  const sbUrl = (() => { try { return new URL(window.SUPABASE_URL).origin; } catch (e) { return ""; } })();
  const sb = window.supabase && sbUrl && window.SUPABASE_KEY && !/VOTRE/.test(window.SUPABASE_URL)
    ? window.supabase.createClient(sbUrl, window.SUPABASE_KEY.trim()) : null;
  let user = null, me = "", syncMsg = "", pushTimer = null;
  let fr = null, frLoading = false, frQ = "", frRes = [], frMsg = "";
  const hm = () => new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const num = (v) => Number(v) || 0;

  // Vrai tant que rien n’a été modifié sur cet appareil (habitudes par défaut, aucune coche)
  function isFresh() {
    return state.todos.length === 0 && state.habits.length <= 4 &&
      state.habits.every((h) => ["h1", "h2", "h3", "h4"].includes(h.id)) &&
      Object.values(state.logs).every((l) => !Object.keys(l).length);
  }

  // Fusion sans perte : on garde tout ce qui existe d’un côté ou de l’autre
  function mergeData(local, remote) {
    const byId = (a, b) => { const m = new Map(a.map((x) => [x.id, x])); b.forEach((x) => m.set(x.id, { ...(m.get(x.id) || {}), ...x })); return [...m.values()]; };
    const out = { ...remote };
    out.habits = byId(remote.habits || [], local.habits || []);
    out.cats = byId(remote.cats || [], local.cats || []);
    out.todos = byId(remote.todos || [], local.todos || []);
    out.logs = { ...(remote.logs || {}) };
    Object.keys(local.logs || {}).forEach((id) => { out.logs[id] = { ...(out.logs[id] || {}), ...local.logs[id] }; });
    return out;
  }

  function adopt(d) {
    state = migrate({ ...d, settings: state.settings });
    noStamp = true; save(); noStamp = false;
    render();
  }

  function mySummary() {
    const t = today(), keys = Array.from({ length: 30 }, (_, i) => keyOf(addDays(t, i - 29))), hs = state.habits;
    const done = (k) => hs.filter((h) => isDone(h.id, k)).length;
    const full = (k) => hs.length > 0 && done(k) === hs.length;
    const total = keys.reduce((a, k) => a + done(k), 0);
    let streak = 0, d = t;
    if (!full(keyOf(d))) d = addDays(d, -1);
    while (streak < 3650 && full(keyOf(d))) { streak++; d = addDays(d, -1); }
    const wk = keys.slice(-7);
    return {
      total, streak, count: hs.length, today: done(keyOf(t)),
      rate: hs.length ? Math.round((total / (30 * hs.length)) * 100) : 0,
      habits: hs.map((h) => ({ n: h.name, i: h.icon, c: h.color, w: wk.map((k) => (isDone(h.id, k) ? 1 : 0)) }))
    };
  }

  async function push() {
    if (!sb || !user) return;
    const payload = { habits: state.habits, logs: state.logs, cats: state.cats, todos: state.todos, pomo: state.pomo, updatedAt: state.updatedAt };
    const stamp = new Date().toISOString();
    const r = await sb.from("hab_data").upsert({ user_id: user.id, data: payload, updated_at: stamp });
    await sb.from("hab_stats").upsert({ user_id: user.id, data: mySummary(), updated_at: stamp });
    syncMsg = r.error ? "Erreur de synchronisation : " + r.error.message : "Synchronisé à " + hm();
    if (page === "settings") render();
  }

  function queuePush() {
    if (!sb || !user || noStamp) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(push, 1500);
  }

  async function pull(first) {
    if (!sb || !user) return;
    const { data, error } = await sb.from("hab_data").select("data").eq("user_id", user.id).maybeSingle();
    if (error) { syncMsg = "Erreur de synchronisation : " + error.message; return; }
    if (!data) { save(); return; } // premier envoi : les données de cet appareil montent dans ton compte
    const remote = data.data;
    if (first && !isFresh()) {
      if (state.updatedAt !== remote.updatedAt) { adopt(mergeData(state, remote)); save(); }
    } else if (first || num(remote.updatedAt) > state.updatedAt) adopt(remote);
    syncMsg = "Synchronisé à " + hm();
  }

  if (sb) {
    sb.auth.onAuthStateChange((ev, session) => {
      const wasOut = !user;
      user = session ? session.user : null;
      setTimeout(async () => {
        if (user) {
          if (!me) { const p = await sb.from("hab_profiles").select("pseudo").eq("id", user.id).maybeSingle(); me = p.data ? p.data.pseudo : ""; }
          await pull(wasOut && ev === "SIGNED_IN");
        } else { me = ""; fr = null; }
        render();
      }, 0);
    });
  }

  async function authAct(kind) {
    const email = $("#a-email").value.trim(), pw = $("#a-pw").value;
    if (!email || pw.length < 6) return alert("Entre un e-mail et un mot de passe de 6 caractères minimum.");
    if (kind === "login") {
      const { error } = await sb.auth.signInWithPassword({ email, password: pw });
      if (error) alert(error.message === "Invalid login credentials" ? "E-mail ou mot de passe incorrect." : error.message);
      return;
    }
    const pseudo = $("#a-pseudo").value.trim();
    if (!/^[A-Za-z0-9_]{3,20}$/.test(pseudo)) return alert("Pseudo : 3 à 20 caractères (lettres, chiffres ou _).");
    const free = await sb.rpc("hab_pseudo_free", { p: pseudo });
    if (free.error) return alert(free.error.message);
    if (!free.data) return alert("Ce pseudo est déjà pris.");
    const { data, error } = await sb.auth.signUp({ email, password: pw, options: { data: { pseudo } } });
    if (error) alert(error.message);
    else if (!data.session) alert("Compte créé ! Vérifie ta boîte mail pour confirmer, puis connecte-toi.");
  }

  function accountBox() {
    if (!sb) return '<section class="box"><h3>Compte</h3><p class="hint">Supabase n’est pas encore configuré : renseigne l’URL et la clé dans config.js.</p></section>';
    if (!user) {
      return `<section class="box"><h3>Compte</h3>
        <label class="line"><span>E-mail</span><input class="t" type="email" id="a-email" autocomplete="email"></label>
        <label class="line"><span>Mot de passe</span><input class="t" type="password" id="a-pw" autocomplete="current-password"></label>
        <label class="line"><span>Pseudo (inscription)</span><input class="t" type="text" id="a-pseudo" maxlength="20" autocapitalize="off"></label>
        <button class="btn" data-act="login">Se connecter</button>
        <button class="btn" data-act="signup">Créer un compte</button>
        <p class="hint">Les habitudes de cet appareil sont envoyées dans ton compte à la première connexion.</p></section>`;
    }
    return `<section class="box"><h3>Compte</h3>
      <div class="line"><span>Pseudo</span><b>${esc(me || "…")}</b></div>
      <div class="line"><span>E-mail</span><span>${esc(user.email || "")}</span></div>
      <p class="hint">${esc(syncMsg || "Synchronisation automatique active.")}</p>
      <button class="btn" data-act="syncnow">Synchroniser maintenant</button>
      <button class="btn" data-act="logout">Se déconnecter</button></section>`;
  }

  /* ---------- Amis ---------- */
  async function loadFriends() {
    if (!sb || !user || frLoading) return;
    frLoading = true;
    const { data: rows, error } = await sb.from("hab_friends").select("*").or(`user_id.eq.${user.id},friend_id.eq.${user.id}`);
    const out = { friends: [], incoming: [], outgoing: [] };
    if (error) frMsg = error.message;
    else {
      const other = (r) => (r.user_id === user.id ? r.friend_id : r.user_id);
      const ids = [...new Set(rows.map(other))], names = {}, stats = {};
      if (ids.length) {
        const p = await sb.from("hab_profiles").select("id,pseudo").in("id", ids);
        (p.data || []).forEach((x) => { names[x.id] = x.pseudo; });
        const acc = rows.filter((r) => r.status === "accepted").map(other);
        if (acc.length) {
          const st2 = await sb.from("hab_stats").select("user_id,data").in("user_id", acc);
          (st2.data || []).forEach((x) => { stats[x.user_id] = x.data; });
        }
      }
      rows.forEach((r) => {
        const o = other(r), it = { rowId: r.id, id: o, pseudo: names[o] || "?", stats: stats[o] };
        if (r.status === "accepted") out.friends.push(it);
        else if (r.friend_id === user.id) out.incoming.push(it);
        else out.outgoing.push(it);
      });
    }
    fr = out;
    frLoading = false;
    render();
  }

  async function friendAct(act, el) {
    const { id, row } = el.dataset;
    if (act === "fsearch") {
      frQ = $("#f-q").value.trim();
      const q = frQ.replace(/[%_\\]/g, "");
      frRes = [];
      if (q.length < 2) { frMsg = "Tape au moins 2 lettres."; return render(); }
      const res = await sb.from("hab_profiles").select("id,pseudo").ilike("pseudo", q + "%").neq("id", user.id).limit(8);
      frRes = res.data || [];
      frMsg = frRes.length ? "" : "Aucun pseudo trouvé.";
      return render();
    }
    if (act === "fadd") {
      const r = await sb.from("hab_friends").insert({ user_id: user.id, friend_id: id, status: "pending" });
      frMsg = r.error ? "Demande impossible (déjà envoyée ?)." : "Demande envoyée ✓";
      frRes = [];
    }
    if (act === "faccept") await sb.from("hab_friends").update({ status: "accepted" }).eq("id", row);
    if (act === "fdel") {
      if (!confirm("Retirer cet ami ou cette demande ?")) return;
      await sb.from("hab_friends").delete().eq("id", row);
    }
    await loadFriends();
  }

  function friendsView() {
    const title = '<h1 class="stitle">Amis</h1>';
    if (!sb) return title + '<p class="empty">Supabase n’est pas encore configuré (voir config.js).</p>';
    if (!user) return title + '<p class="empty">Connecte-toi dans les réglages pour ajouter des amis.</p><button class="btn" data-act="settings">Ouvrir les réglages</button>';
    if (!fr) { loadFriends(); return title + '<p class="empty">Chargement…</p>'; }
    const known = new Set([...fr.friends, ...fr.incoming, ...fr.outgoing].map((x) => x.id));
    const box = (h, b) => `<section class="box"><h3>${h}</h3>${b}</section>`;
    const row = (name, right) => `<div class="frow"><span>${esc(name)}</span><span>${right}</span></div>`;
    const color = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : "#8b7cf6");
    const card = (x) => {
      const s = x.stats, rm = `<button class="mini" data-act="fdel" data-row="${x.rowId}">Retirer</button>`;
      if (!s) return `<div class="fcard"><div class="fh"><b>${esc(x.pseudo)}</b>${rm}</div><p class="hint">Pas encore de statistiques.</p></div>`;
      const habs = (Array.isArray(s.habits) ? s.habits : []).map((h) => `<div class="fhab" style="--c:${color(h.c)}"><span>${esc(h.i || "")} ${esc(h.n || "")}</span><span class="w">${(Array.isArray(h.w) ? h.w : []).slice(0, 7).map((v) => `<i class="dot${v ? " on" : ""}"></i>`).join("")}</span></div>`).join("");
      return `<div class="fcard"><div class="fh"><b>${esc(x.pseudo)}</b>${rm}</div>
        <div class="fk"><span>🔥 ${num(s.streak)} j</span><span>${num(s.rate)} % sur 30 j</span><span>${num(s.today)}/${num(s.count)} aujourd’hui</span></div>${habs}</div>`;
    };
    const res = frRes.map((p) => row(p.pseudo, known.has(p.id) ? "<small>Déjà ajouté</small>" : `<button class="mini" data-act="fadd" data-id="${p.id}">Ajouter</button>`)).join("");
    return title +
      box("Ajouter un ami", `<div class="srch"><input class="t" id="f-q" placeholder="Pseudo" autocapitalize="off" value="${esc(frQ)}"><button class="btn" data-act="fsearch">Chercher</button></div>${frMsg ? `<p class="hint">${esc(frMsg)}</p>` : ""}${res}`) +
      (fr.incoming.length ? box("Demandes reçues", fr.incoming.map((x) => row(x.pseudo, `<button class="mini" data-act="faccept" data-row="${x.rowId}">Accepter</button> <button class="mini" data-act="fdel" data-row="${x.rowId}">Refuser</button>`)).join("")) : "") +
      (fr.outgoing.length ? box("Demandes envoyées", fr.outgoing.map((x) => row(x.pseudo, `<small>En attente</small> <button class="mini" data-act="fdel" data-row="${x.rowId}">Annuler</button>`)).join("")) : "") +
      box("Mes amis", fr.friends.length ? fr.friends.map(card).join("") : '<p class="hint">Aucun ami pour l’instant. Cherche un pseudo ci-dessus.</p>');
  }

  /* ---------- Événements ---------- */
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (!el) return;
    const { act, id, day } = el.dataset;
    if (act === "today") toggle(id, keyOf(today()));
    else if (act === "toggle") toggle(id, day);
    else if (act === "edit") openEditor(id);
    else if (act === "add") { if (view === "todo" && page === "home") openTodoEditor(); else openEditor(); }
    else if (act === "settings") { page = page === "settings" ? "home" : "settings"; window.scrollTo(0, 0); render(); }
    else if (act === "theme") { state.settings.theme = el.dataset.v; save(); render(); }
    else if (act === "ttoggle") { const t = state.todos.find((x) => x.id === id); if (t) { t.done = !t.done; save(); render(); } }
    else if (act === "tedit") openTodoEditor(id);
    else if (act === "pmode") { pomo.mode = el.dataset.v; pomo.running = false; pomo.left = pmin(pomo.mode); render(); }
    else if (act === "preset") { pomo.running = false; pomo.left = pmin(pomo.mode); render(); }
    else if (act === "pgo") pomoToggle();
    else if (act === "login" || act === "signup") authAct(act);
    else if (act === "logout") sb.auth.signOut();
    else if (act === "syncnow") pull(false).then(push).then(render);
    else if (["fsearch", "fadd", "faccept", "fdel"].includes(act)) friendAct(act, el);
    else if (act === "export") exportData();
    else if (act === "close") closeSheet();
    else if (act === "filter") {
      state.settings.showFilter = !state.settings.showFilter;
      if (!state.settings.showFilter) state.settings.filter = null;
      save(); render();
    }
    else if (act === "stats") { page = page === "stats" ? "home" : "stats"; window.scrollTo(0, 0); render(); }
    else if (act === "cat") { state.settings.filter = id || null; save(); render(); }
    else if (act === "themes") openThemes();
    else if (act === "catedit") openCatEditor(id);
    else if (act === "catnew") openCatEditor();
    else if (act === "compact") openCompact();
    else if (act === "stp") { st.period = el.dataset.v; render(); }
    else if (act === "sth") { st.habit = el.dataset.v; render(); }
    else if (act === "view") {
      view = el.dataset.view;
      page = "home";
      if (view === "friends" && user) loadFriends();
      try { localStorage.setItem(VIEW_KEY, view); } catch (err) { /* ignore */ }
      render();
    }
  });

  document.addEventListener("change", (e) => {
    const id = e.target.id, set = state.settings;
    if (id === "month-sel") {
      const [y, m] = e.target.value.split("-").map(Number);
      shown = { y, m };
      render();
    } else if (id === "s-notif") toggleNotif(e.target);
    else if (id === "s-remind") { set.remindTime = e.target.value || "20:00"; save(); }
    else if (["s-focus", "s-short", "s-long"].includes(id)) {
      const k = id.slice(2);
      set[k] = Math.min(180, Math.max(1, parseInt(e.target.value, 10) || set[k]));
      e.target.value = set[k];
      save();
      if (!pomo.running) pomo.left = pmin(pomo.mode);
    } else if (id === "imp") importData(e);
  });

  // Nouveau jour : on remet l’affichage à jour au retour dans l’app
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") { pomoTick(); scheduleReminders(); if (user) pull(false); if (sheet.hidden) render(); }
  });

  render();
  scheduleReminders();

  /* ---------- Service worker (mode hors ligne) ---------- */
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => { /* HTTPS requis */ });
    });
  }
})();
