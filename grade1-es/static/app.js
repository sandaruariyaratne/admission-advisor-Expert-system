"use strict";
/* =====================================================================
   Grade 1 Advisor — browser UI.
   No reasoning happens here: every step sends all answers to /api/consult and
   CLIPS decides the next question or the results. See DEVELOPMENT.md.
   ===================================================================== */

const S = {
  meta: null,
  schools: [],
  district: "All",
  selected: [],
  answers: {},
  order: [],      // answer keys, oldest first
  history: {},    // key -> { text, label }
  strategy: { questions: "critical-first", ranking: "highest-chance", engine: "depth" },
  last: null,
  todo: {},       // advice text -> ticked
  askFirst: [],
  screen: "home", // home | schools | question | results | explain
  showWhy: true,
};

const MAX_SCHOOLS = 4;

const LABELS = {
  questions: { "critical-first": "Most important first", "simple-first": "Easiest first", "engine-order": "Let the engine decide" },
  questionsHint: { "critical-first": "Eligibility questions before anything else", "simple-first": "Quick questions before ones that need documents", "engine-order": "Use the CLIPS agenda order" },
  ranking: { "highest-chance": "Highest chance", "my-preference": "My preference", "least-competition": "Least competition", "nearest-first": "Nearest first" },
  engine: { depth: "Depth (newest facts first)", breadth: "Breadth (oldest facts first)", simplicity: "Simplicity", complexity: "Complexity", lex: "LEX", mea: "MEA" },
  notSure: {
    assume: "I'll use a typical value and treat the result as less certain.",
    "assume-data": "I'll use the usual figure for this school's area and treat the result as less certain.",
    ignore: "I'll leave this out, so it earns no marks, and treat the result as less certain.",
    "ask-alt": "I'll ask you an easier question instead.",
  },
  way: {
    proximity: "living near the school",
    "past-pupil": "a past pupil's child",
    sibling: "a brother or sister of a current student",
    staff: "a child of education staff",
    officer: "a transferred officer's child",
    abroad: "a child returning from abroad",
  },
  wayShort: { proximity: "Proximity", "past-pupil": "Past pupil", sibling: "Sibling", staff: "Education staff", officer: "Transferred officer", abroad: "Returned from abroad" },
  catDesc: {
    proximity: "You live close to the school. Marks for the electoral register, your residence documents and distance.",
    "past-pupil": "A parent studied at the school. Marks for years studied, A/L, achievements and the past pupils' association.",
    sibling: "A brother or sister is studying at the school now.",
    staff: "A parent is a teacher, principal or education officer in a government school.",
    officer: "A parent is a government officer transferred to this area on duty.",
    abroad: "The family recently came back after living abroad with the child.",
  },
  goal: {
    eligibility: "whether your child can apply",
    screen: "which admission categories apply",
    proximity: "the proximity marks",
    "past-pupil": "the past-pupil marks",
    sibling: "the sibling marks",
    staff: "the education staff marks",
    officer: "the transferred officer marks",
    abroad: "the returned-from-abroad marks",
    "missing-information": "a detail you weren't sure about",
    consistency: "whether your answers fit together",
  },
  fact: {
    "register-years": "Years on the electoral register",
    ownership: "Proof of residence",
    "support-docs": "Other address documents",
    closer: "Schools closer to your home",
    "pp-years": "Years the parent studied there",
    "pp-al": "Parent sat the A/L there",
    "pp-achieve": "Parent's achievements",
    "pp-oba": "Past pupils' association",
    "sib-grade": "Sibling's grade",
    "staff-years": "Years of service",
    "transfer-km": "Distance of the transfer",
    "abroad-years": "Years abroad",
  },
};

const CAT_STYLE = {
  proximity: { cls: "teal", bar: "#0E7C70", icon: "M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6" },
  "past-pupil": { cls: "blue", bar: "#2B63D9", icon: "M2 9l10-5 10 5-10 5-10-5zM6 11v5c3 2 9 2 12 0v-5M22 9v6" },
  sibling: { cls: "marigold", bar: "#9A5B00", icon: "M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M17 11a2.5 2.5 0 100-5M18 14c2 .6 3 2.6 3 6" },
  staff: { cls: "coral", bar: "#B4321F", icon: "M3 5h18v11H3zM8 21l4-5 4 5M7 9h6M7 12h10" },
  officer: { cls: "violet", bar: "#5B3FC4", icon: "M4 8h16v11H4zM9 8V5h6v3M4 13h16" },
  abroad: { cls: "slate", bar: "#13233F", icon: "M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z" },
};
const ART = [
  { roof: "#E0533D", soft: "#FDE9E5" }, { roof: "#2B63D9", soft: "#E6EEFF" }, { roof: "#0E7C70", soft: "#DDF3EF" },
  { roof: "#9A5B00", soft: "#FFF1D6" }, { roof: "#5B3FC4", soft: "#ECE7FF" },
];
const SEG_COLORS = ["#0E7C70", "#2B63D9", "#9A5B00", "#F4A51C", "#5B3FC4", "#E0533D"];

/* ------------------------------------------------------------ helpers */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pct = (x) => `${Math.round((x || 0) * 100)}%`;
const view = () => $("#consult-view");
const schoolById = (id) => S.schools.find((s) => s.id === id);
const schoolIndex = (id) => Math.max(0, S.schools.findIndex((s) => s.id === id));
const ruleId = (r) => String(r || "").split("-")[0];
const whyText = (reason) => {
  const t = String(reason)
    .replace(/^Rule [^\s:]+:\s*/, "")
    .replace(/^Rule \S+ starts with (.*?) and deducts/, "You start with $1 and lose")
    .replace(/^Rule \S+ gives/, "You can earn");
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const ordinal = (n) => ["first", "second", "third", "fourth"][n - 1] || `${n}th`;
const ICON = {
  arrow: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  back: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
  check: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  x: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  info: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/></svg>',
  question: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1-1.5 2M12 16.5v.01"/></svg>',
  warn: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 9v4M12 17v.01M10.3 3.9L2 18a2 2 0 001.7 3h16.6a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"/></svg>',
  home: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l9-7 9 7M5 10v10h14V10"/></svg>',
  bulb: "M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z",
  shield: "M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z",
  doc: "M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h4",
};
const OWL = (cls = "tilt", size = 96) => `<svg width="${size}" height="${Math.round(size * 1.08)}" viewBox="0 0 96 104" role="img" aria-label="Guru the owl, your guide" style="flex:none">
  <g class="${cls}"><path d="M20 30 L14 8 L34 22 Z" fill="#F4A51C"/><path d="M76 30 L82 8 L62 22 Z" fill="#F4A51C"/>
  <ellipse cx="48" cy="58" rx="38" ry="42" fill="#F4A51C"/><ellipse cx="48" cy="70" rx="24" ry="26" fill="#FFF1D6"/>
  <circle cx="34" cy="44" r="15" fill="#FFFFFF"/><circle cx="62" cy="44" r="15" fill="#FFFFFF"/>
  <g class="blink"><circle cx="36" cy="45" r="6.5" fill="#13233F"/><circle cx="60" cy="45" r="6.5" fill="#13233F"/></g>
  <circle cx="38" cy="43" r="2" fill="#FFFFFF"/><circle cx="62" cy="43" r="2" fill="#FFFFFF"/>
  <path d="M43 56 L48 64 L53 56 Z" fill="#E0533D"/>
  <path d="M36 72q4 3 8 0M52 72q4 3 8 0M44 82q4 3 8 0" fill="none" stroke="#E5B65C" stroke-width="2.5" stroke-linecap="round"/>
  <rect x="26" y="28" width="44" height="6" rx="2" fill="#13233F"/><rect x="36" y="18" width="24" height="12" rx="2" fill="#13233F"/></g></svg>`;

function schoolArt(i, h = 124) {
  const a = ART[i % ART.length];
  const door = ART[(i + 2) % ART.length].roof;
  return `<svg viewBox="0 0 300 ${h}" preserveAspectRatio="xMidYMax slice" aria-hidden="true" style="background:${a.soft}">
    <g class="drift"><path d="M28 40h46a12 12 0 000-24 16 16 0 00-30-5 13 13 0 00-16 29z" fill="#FFFFFF" opacity=".9"/></g>
    <circle cx="262" cy="30" r="14" fill="#F4A51C" opacity=".85"/>
    <path d="M0 ${h - 16} Q 80 ${h - 36} 150 ${h - 24} T 300 ${h - 28} V${h} H0z" fill="#BFE3CF"/>
    <g stroke="#13233F" stroke-width="2.5"><rect x="96" y="${h - 62}" width="108" height="50" fill="#FFFFFF"/><rect x="70" y="${h - 46}" width="28" height="34" fill="#FFFFFF"/><rect x="202" y="${h - 46}" width="28" height="34" fill="#FFFFFF"/></g>
    <polygon class="roof" points="88,${h - 60} 150,${h - 98} 212,${h - 60}" fill="${a.roof}" stroke="#13233F" stroke-width="2.5" stroke-linejoin="round"/>
    <rect x="108" y="${h - 50}" width="18" height="14" rx="2" fill="#9CC3FF" stroke="#13233F" stroke-width="2"/><rect x="174" y="${h - 50}" width="18" height="14" rx="2" fill="#9CC3FF" stroke="#13233F" stroke-width="2"/>
    <path d="M140 ${h - 12}v-18a10 10 0 0120 0v18z" fill="${door}" stroke="#13233F" stroke-width="2.5"/>
    <circle cx="150" cy="${h - 76}" r="7" fill="#FFFFFF" stroke="#13233F" stroke-width="2"/>
  </svg>`;
}

function miniSchool(i) {
  const a = ART[i % ART.length];
  return `<svg width="88" height="70" viewBox="0 0 88 70" aria-hidden="true" style="flex:none"><rect width="88" height="70" rx="16" fill="${a.soft}"/><rect x="24" y="30" width="40" height="30" fill="#FFFFFF" stroke="#13233F" stroke-width="2"/><polygon points="18,32 44,12 70,32" fill="${a.roof}" stroke="#13233F" stroke-width="2" stroke-linejoin="round"/><path d="M39 60v-10a5 5 0 0110 0v10z" fill="#0E7C70" stroke="#13233F" stroke-width="2"/><rect y="60" width="88" height="10" fill="#BFE3CF"/></svg>`;
}

function ring(value, { size = 104, r = 40, stroke = 12, color = "#0E7C70", track = "#EEF2F8", label = "", sub = "", font = 26 } = {}) {
  const c = 2 * Math.PI * r;
  const off = c * (1 - Math.max(0, Math.min(1, value || 0)));
  return `<div class="ring-wrap" style="width:${size}px;height:${size}px">
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${track}" stroke-width="${stroke}"/>
      <circle class="ring-arc" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${c.toFixed(1)}" data-off="${off.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
    </svg>
    <span class="ring-label"><b style="font-size:${font}px">${label}</b>${sub ? `<small>${sub}</small>` : ""}</span>
  </div>`;
}

// Animate ring gauges from empty to their value after they are on the page.
function animateRings() {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    $$(".ring-arc[data-off]").forEach((el) => { el.style.strokeDashoffset = el.dataset.off; });
  }));
}

function tone(x) {
  if (x >= 0.6) return { label: "Very likely", color: "#0E7C70", cls: "teal" };
  if (x >= 0.3) return { label: "Possible", color: "#F4A51C", cls: "marigold" };
  return { label: "Unlikely", color: "#E0533D", cls: "coral" };
}

async function api(path, body) {
  const opts = body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  const res = await fetch(path, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `The server returned an error (${res.status}).`), { data });
  return data;
}

/* ------------------------------------------------------------ navigation */
function showTab(tab) {
  $$(".panel").forEach((p) => p.classList.toggle("is-active", p.id === `tab-${tab}`));
  $$(".nav-link").forEach((x) => {
    const on = x.dataset.tab === tab;
    x.classList.toggle("is-active", on);
    if (on) x.setAttribute("aria-current", "page"); else x.removeAttribute("aria-current");
  });
  if (tab !== "consult") $("#stepper-slot").innerHTML = "";
  if (tab === "kb") loadKb();
  window.scrollTo(0, 0);
}

function goSchools() {
  showTab("consult");
  renderSetup();
}

$$(".nav-link").forEach((b) => b.addEventListener("click", () => {
  if (b.dataset.tab === "consult") {
    showTab("consult");
    if (S.screen === "home" || !S.last) renderSetup(); else rerender();
  } else showTab(b.dataset.tab);
}));
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-go]");
  if (!t) return;
  e.preventDefault();
  if (t.dataset.go === "home") { S.screen = "home"; showTab("home"); }
  if (t.dataset.go === "schools") goSchools();
});

function rerender() {
  if (S.screen === "schools") renderSetup();
  else if (S.screen === "explain" && S.last && S.last.status === "result") renderExplain(S.explainId);
  else if (S.last) (S.last.status === "question" ? renderQuestion : renderResults)(S.last);
  else renderSetup();
}

function stepper(current) {
  const names = ["Schools", "Questions", "Results"];
  const parts = names.map((n, i) => {
    const done = i < current;
    const cur = i === current;
    const li = `<li class="${done ? "done" : ""}"${cur ? ' aria-current="step"' : ""}><span class="num">${done ? ICON.check : i + 1}</span>${n}</li>`;
    return i ? `<li aria-hidden="true" class="link ${i <= current ? "done" : ""}"></li>${li}` : li;
  });
  $("#stepper-slot").innerHTML = `<ol class="stepper" aria-label="Progress">${parts.join("")}</ol>`;
}

/* ------------------------------------------------------------ home */
function renderHome() {
  $("#hero-year").textContent = `Admission year ${S.meta.admission_year}`;
  const q = S.meta.quotas || {};
  $("#category-cards").innerHTML = Object.keys(CAT_STYLE).map((cat) => {
    const st = CAT_STYLE[cat];
    const share = q[cat] != null ? Math.round(q[cat] * 100) : null;
    return `<article class="cat-card">
      <div class="head"><span class="icon-box sm ${st.cls}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${st.icon}"/></svg></span><h3 class="h3">${esc(LABELS.wayShort[cat])}</h3></div>
      <p>${esc(LABELS.catDesc[cat])}</p>
      ${share != null ? `<div><div class="meter-head"><span>Share of places</span><span>${share}%</span></div>
        <div class="bar"><div class="bar-fill grow" style="width:${Math.max(share, 3)}%;background:${st.bar}"></div></div></div>` : ""}
    </article>`;
  }).join("");
}

/* ------------------------------------------------------------ step 1: schools */
async function init() {
  S.meta = await api("/api/schools");
  S.schools = S.meta.schools;
  renderHome();
}

function schoolFacts(s) {
  const who = s.gender === "mixed" ? "Mixed" : s.gender === "boys" ? "Boys only" : "Girls only";
  const media = s.media.map((m) => m[0].toUpperCase() + m.slice(1)).join(" & ");
  return { who, media };
}

function renderSetup() {
  // Entry animations only when arriving on this screen, not on every tap.
  const fresh = S.screen !== "schools";
  const anim = fresh ? "fade-up" : "";
  const growCls = fresh ? "grow" : "";
  S.screen = "schools";
  stepper(0);
  const districts = ["All", ...new Set(S.schools.map((s) => s.district))];
  const shown = S.schools.filter((s) => S.district === "All" || s.district === S.district);
  const chosen = S.selected.map(schoolById);
  view().innerHTML = `
    <div class="page-head ${anim}">
      <div>
        <p class="eyebrow">Step 1 of 3</p>
        <h1 class="h1">Which schools are you hoping for?</h1>
        <p class="muted">Choose up to ${MAX_SCHOOLS} government schools for Grade 1 in ${esc(S.meta.admission_year)}. Put the one you want most first.</p>
      </div>
    </div>
    <div class="chips" role="group" aria-label="Filter by district">
      ${districts.map((d) => `<button type="button" class="chip" data-d="${esc(d)}" aria-pressed="${d === S.district}">${d === "All" ? "All districts" : esc(d)}</button>`).join("")}
    </div>
    <div class="layout">
      <div class="layout-main">
        <div class="school-grid">
          ${shown.map((s) => {
            const i = S.selected.indexOf(s.id);
            const ratio = s.applicants / s.places;
            const lvl = ratio > 8 ? ["Very high", "#9A2A19", "#E0533D"] : ratio > 4 ? ["High", "#7A4700", "#F4A51C"] : ["Moderate", "#0A5F56", "#0E7C70"];
            const f = schoolFacts(s);
            return `<article class="school-card ${anim} ${i >= 0 ? "is-selected" : ""}">
              <div class="school-banner">${schoolArt(schoolIndex(s.id))}
                <span class="banner-tag">${esc(s.district)}</span>
                ${i >= 0 ? `<span class="check-badge pop" aria-hidden="true">${i + 1}</span>` : ""}
              </div>
              <div class="school-body">
                <h2>${esc(s.name)}</h2>
                <div class="tags"><span>${esc(f.who)}</span><span>${esc(f.media)}</span><span>${s.places} places</span></div>
                <div>
                  <div class="meter-head"><span>Competition</span><span style="color:${lvl[1]}">${lvl[0]} · ${ratio.toFixed(1)} per place</span></div>
                  <div class="bar"><div class="bar-fill ${growCls}" style="width:${Math.min(100, Math.round(ratio / 12 * 100))}%;background:${lvl[2]}"></div></div>
                </div>
                <button type="button" class="btn-add" data-id="${esc(s.id)}" aria-pressed="${i >= 0}">${i >= 0 ? `Added as choice ${i + 1}` : "Add to my list"}</button>
              </div>
            </article>`;
          }).join("")}
        </div>
      </div>
      <aside class="layout-side">
        <section class="dark-card">
          <div class="list-head"><h2 class="h3">Your list</h2><span class="count-badge">${chosen.length}</span></div>
          ${chosen.length ? `<ol class="my-list">${chosen.map((s, i) => `<li class="pop"><span><span class="pos">${i + 1}</span>${esc(s.name)}</span><button type="button" class="icon-btn" data-remove="${esc(s.id)}" aria-label="Remove ${esc(s.name)}">${ICON.x}</button></li>`).join("")}</ol>`
            : `<p class="empty-list">No schools yet. Tap “Add to my list” on a school.</p>`}
          <p class="side-note">The order here is your preference order. You can compare up to ${MAX_SCHOOLS} schools.</p>
          <p class="error" id="setup-err" role="alert"></p>
          <button type="button" class="btn btn-marigold btn-lg" id="start" style="width:100%" ${chosen.length ? "" : "disabled"}>Start the questions ${ICON.arrow}</button>
        </section>
        <section class="card">
          <h2 class="h3">How should I ask questions?</h2>
          <p class="muted small">Problem-solving strategy (conflict resolution)</p>
          <div class="radio-list" role="radiogroup" aria-label="Question order">
            ${S.meta.strategies.questions.map((v) => `<button type="button" class="radio-opt" role="radio" aria-checked="${S.strategy.questions === v}" data-strategy="questions" data-v="${v}"><span class="dotc"></span><span><b>${esc(LABELS.questions[v] || v)}</b><small>${esc(LABELS.questionsHint[v] || "")}</small></span></button>`).join("")}
          </div>
          <h2 class="h3">How should I rank the schools?</h2>
          <p class="muted small">You can change this on the results page too</p>
          <div class="rank-grid" role="radiogroup" aria-label="Ranking">
            ${S.meta.strategies.ranking.map((v) => `<button type="button" class="radio-opt" role="radio" aria-checked="${S.strategy.ranking === v}" data-strategy="ranking" data-v="${v}">${esc(LABELS.ranking[v] || v)}</button>`).join("")}
          </div>
          <details class="advanced" style="margin-top:16px">
            <summary>Advanced: CLIPS agenda strategy</summary>
            <label class="muted small" for="engine-strategy" style="display:block;margin:6px 0">How the shell orders rules of equal priority</label>
            <select id="engine-strategy" class="select">${S.meta.strategies.engine.map((v) => `<option value="${v}" ${S.strategy.engine === v ? "selected" : ""}>${esc(LABELS.engine[v] || v)}</option>`).join("")}</select>
          </details>
        </section>
      </aside>
    </div>
    <p class="muted small" style="margin-top:28px">These are sample schools, and the marks follow the structure of the Grade 1 admission circular with illustrative numbers. Check the official circular before you apply.</p>`;

  $$(".chip").forEach((b) => b.addEventListener("click", () => { S.district = b.dataset.d; keepScroll(renderSetup); }));
  $$(".btn-add").forEach((b) => b.addEventListener("click", () => toggleSchool(b.dataset.id)));
  $$("[data-remove]").forEach((b) => b.addEventListener("click", () => toggleSchool(b.dataset.remove)));
  $$(".radio-opt[data-strategy]").forEach((b) => b.addEventListener("click", () => { S.strategy[b.dataset.strategy] = b.dataset.v; keepScroll(renderSetup); }));
  $("#engine-strategy").addEventListener("change", (e) => { S.strategy.engine = e.target.value; });
  $("#start").addEventListener("click", () => { S.answers = {}; S.order = []; S.history = {}; S.todo = {}; S.askFirst = []; step(); });
}

function keepScroll(fn) {
  const y = window.scrollY;
  fn();
  window.scrollTo(0, y);
}

function toggleSchool(id) {
  const i = S.selected.indexOf(id);
  if (i >= 0) S.selected.splice(i, 1);
  else if (S.selected.length < MAX_SCHOOLS) S.selected.push(id);
  else { $("#setup-err").textContent = `You can compare up to ${MAX_SCHOOLS} schools. Remove one to add another.`; return; }
  keepScroll(renderSetup);
}

/* ------------------------------------------------------------ the consultation loop */
async function step({ onError } = {}) {
  view().classList.add("loading");
  try {
    S.askFirst = (S.askFirst || []).filter((k) => !(k in S.answers));
    const r = await api("/api/consult", { selected: S.selected, answers: S.answers, strategy: S.strategy, ask_first: S.askFirst });
    S.last = r;
    if (r.status === "question") renderQuestion(r); else renderResults(r);
    window.scrollTo(0, 0);
  } catch (e) {
    if (onError) { onError(e); return; }
    const box = document.createElement("div");
    box.className = "alert";
    box.setAttribute("role", "alert");
    box.innerHTML = `${ICON.warn}<div><h2>Something went wrong</h2><p>${esc(e.message)}</p></div>`;
    view().prepend(box);
  } finally {
    view().classList.remove("loading");
  }
}

function answer(value, label) {
  const q = S.last.question;
  const before = { answers: { ...S.answers }, order: [...S.order], history: { ...S.history } };
  S.answers[q.key] = value;
  S.order = S.order.filter((k) => k !== q.key).concat(q.key);
  S.history[q.key] = { text: q.text, label: label ?? value };
  // If the expert system rejects the answer, undo it and ask the same question again.
  step({
    onError: (e) => {
      Object.assign(S, before);
      $$(".tile.is-busy").forEach((t) => t.classList.remove("is-busy"));
      const box = $("#q-err");
      if (box) box.textContent = e.message;
      $("#free-in")?.focus();
    },
  });
}

function forget(key) {
  delete S.answers[key];
  delete S.history[key];
  S.order = S.order.filter((k) => k !== key);
  step();
}

// The parent wants to fix answers that contradict each other: drop them so they are asked again.
function changeAnswers(keys) {
  for (const k of keys) { delete S.answers[k]; delete S.history[k]; }
  S.order = S.order.filter((k) => !keys.includes(k));
  S.askFirst = [...keys];
  step();
}

function previous() {
  const key = S.order[S.order.length - 1];
  if (key) forget(key); else renderSetup();
}

/* ------------------------------------------------------------ step 2: one question */
function answerInput(q) {
  if (q.type === "yesno") {
    return `<div class="tiles two" role="group" aria-label="Answer">
      <button type="button" class="tile word" data-v="yes" data-l="Yes"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><b>Yes</b></button>
      <button type="button" class="tile word" data-v="no" data-l="No"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#E0533D" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg><b>No</b></button>
    </div>`;
  }
  if (q.type === "choice") {
    return `<div class="choice-list" role="group" aria-label="Answer">${q.choices.map((c) => `<button type="button" class="choice" data-v="${esc(c.value)}" data-l="${esc(c.label)}"><span class="dotc" aria-hidden="true"></span>${esc(c.label)}</button>`).join("")}</div>`;
  }
  if (q.type === "number" && q.max - q.min <= 10) {
    const nums = [];
    for (let n = q.min; n <= q.max; n += 1) nums.push(n);
    return `<div class="tiles" role="group" aria-label="Answer">${nums.map((n) => `<button type="button" class="tile" data-v="${n}" data-l="${n}"><b>${n}</b></button>`).join("")}</div>`;
  }
  if (q.type === "date") {
    return `<form class="free-answer" id="free" novalidate><label class="visually-hidden" for="free-in">Date of birth</label><input type="date" id="free-in"><button class="btn btn-dark btn-lg">Continue ${ICON.arrow}</button></form>`;
  }
  return `<form class="free-answer" id="free" novalidate><label class="visually-hidden" for="free-in">Number</label><input type="number" id="free-in" inputmode="numeric" min="${q.min}" max="${q.max}" step="1" style="width:9rem"><span class="range">from ${q.min} to ${q.max}</span><button class="btn btn-dark btn-lg">Continue ${ICON.arrow}</button></form>`;
}

function renderQuestion(r) {
  S.screen = "question";
  stepper(1);
  const q = r.question;
  const school = q.school !== "global" ? schoolById(q.school) : null;
  const total = Math.max(1, (r.answered || 0) + (r.open_questions || 1));
  const done = Math.min(0.95, (r.answered || 0) / total);
  const answered = S.order.map((k) => ({ key: k, ...S.history[k] }));
  const why = r.why;
  const goalStep = why.for_school && why.goal !== "missing-information" ? `A place at ${why.for_school}` : "Advice for your child";

  view().innerHTML = `
    <div class="layout">
      <div class="layout-main">
        <section class="q-card fade-up">
          <div class="q-top">
            <span>Question ${S.order.length + 1}${r.open_questions > 1 ? ` · about ${r.open_questions - 1} more to go` : ""}</span>
            ${school ? `<span class="school-pill">${ICON.home}${esc(school.name)}</span>` : ""}
          </div>
          <div class="progress" role="progressbar" aria-label="Consultation progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(done * 100)}"><div class="progress-fill" style="width:${Math.round(done * 100)}%"></div></div>
          <h1 class="q-title">${esc(q.text)}</h1>
          ${q.detail ? `<p class="conflict-detail">${esc(q.detail)}</p>` : q.help ? `<p class="q-help">${ICON.info}${esc(q.help)}</p>` : ""}
          ${answerInput(q)}
          <p class="error" id="q-err" role="alert"></p>
          ${q.allow_unknown ? `<button type="button" class="unknown-btn" id="unknown">${ICON.question} I'm not sure</button><p class="unknown-note">${esc(LABELS.notSure[q.unknown_policy] || "")}</p>` : ""}
          <div class="q-actions">
            <button type="button" class="btn btn-light" id="prev">${ICON.back}${S.order.length ? "Go back one question" : "Change the schools"}</button>
            <button type="button" class="btn btn-blue-soft" id="why-toggle" aria-expanded="${S.showWhy}" aria-controls="why-card">${S.showWhy ? "Hide why I'm asking" : "Why do you ask?"}</button>
          </div>
        </section>

        ${S.showWhy ? `<section class="why-card fade-up d1" id="why-card">
          ${OWL()}
          <div>
            <p class="eyebrow on-dark">Why I'm asking</p>
            <p class="lead">${esc(whyText(why.reason))}</p>
            <div class="chain" aria-label="Reasoning chain (backward chaining)">
              <span class="chain-step"><small>Goal</small>${esc(goalStep)}</span>
              ${chainArrow()}
              <span class="chain-step"><small>Needs</small>${esc(LABELS.goal[why.goal] || why.goal)}</span>
              ${chainArrow()}
              <span class="chain-step"><small>Rule</small>${esc(why.rule)}</span>
              ${chainArrow()}
              <span class="chain-step last"><small>Ask</small>This question</span>
            </div>
          </div>
        </section>` : ""}

        ${engineDetails(r.engine)}
      </div>

      <aside class="layout-side">
        <section class="card fade-up d2">
          <h2 class="h3">What I know so far</h2>
          <p class="muted small" style="margin-bottom:14px">${answered.length ? "Tap Change to answer again" : "Your answers will appear here"}</p>
          ${answered.length ? `<ul class="fact-list">${answered.map((a) => {
            const unsure = a.label === "unknown" || a.label === "not sure";
            return `<li class="fact-row"><span><span class="q">${esc(a.text)}</span><span class="a">${esc(unsure ? "Not sure" : a.label)}</span></span>
              <span class="side"><span class="cf-chip ${unsure ? "marigold" : "teal"}">${unsure ? "Estimated" : "Given"}</span><button type="button" class="link-btn" data-change="${esc(a.key)}" aria-label="Change: ${esc(a.text)}">Change</button></span></li>`;
          }).join("")}</ul>` : ""}
        </section>
      </aside>
    </div>`;

  $$(".tile[data-v], .choice[data-v]").forEach((b) => b.addEventListener("click", () => {
    if (b.dataset.v === "change" && q.related.length) { changeAnswers(q.related); return; }
    b.classList.add("is-busy");
    answer(b.dataset.v, b.dataset.l || b.textContent.trim());
  }));
  const form = $("#free");
  if (form) {
    const inp = $("#free-in");
    inp.focus();
    inp.addEventListener("input", () => { $("#q-err").textContent = ""; });
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const v = inp.value.trim();
      const err = (msg) => { $("#q-err").textContent = msg; inp.focus(); };
      if (inp.validity.badInput) {
        return err(q.type === "date" ? "That isn't a complete date. Enter the day, month and year." : `Use digits only, for example 3. Enter a number from ${q.min} to ${q.max}.`);
      }
      if (!v) return err(q.type === "date" ? "Enter the date of birth first." : "Enter a number first.");
      if (q.type === "number") {
        const n = Number(v);
        if (!Number.isFinite(n)) return err(`Use digits only, for example 3. Enter a number from ${q.min} to ${q.max}.`);
        if (!Number.isInteger(n)) return err(`Enter a whole number, not a decimal: use a number from ${q.min} to ${q.max}.`);
        if (n < q.min || n > q.max) return err(`Enter a number from ${q.min} to ${q.max}.`);
      }
      if (q.type === "date" && new Date(v) > new Date()) return err("The date of birth can't be in the future.");
      const label = q.type === "date" ? new Date(v).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : v;
      answer(v, label);
    });
  }
  $("#unknown")?.addEventListener("click", () => answer("unknown", "not sure"));
  $("#prev").addEventListener("click", previous);
  $("#why-toggle").addEventListener("click", () => { S.showWhy = !S.showWhy; renderQuestion(r); });
  $$("[data-change]").forEach((b) => b.addEventListener("click", () => forget(b.dataset.change)));
}

function chainArrow() {
  return '<svg width="34" height="12" viewBox="0 0 34 12" aria-hidden="true"><path class="flow" d="M2 6h26" stroke="#F4A51C" stroke-width="2.5"/><path d="M26 1l6 5-6 5" fill="none" stroke="#F4A51C" stroke-width="2.5"/></svg>';
}

function engineDetails(engine, withSelect = false) {
  if (!engine) return "";
  const cs = engine.conflict_set_at_start;
  return `<details class="engine"><summary>Look inside the inference engine</summary>
    ${withSelect ? `<label class="muted small" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:4px 0 10px">CLIPS agenda strategy
      <select data-strategy="engine" class="select">${S.meta.strategies.engine.map((v) => `<option value="${v}" ${S.strategy.engine === v ? "selected" : ""}>${esc(LABELS.engine[v])}</option>`).join("")}</select></label>` : ""}
    <p class="muted small">${engine.rules_fired} rules fired in this run, using the ${esc(LABELS.engine[engine.strategy.engine])} agenda strategy.</p>
    <p class="muted small" style="margin-top:8px">Conflict set before the run, in the order CLIPS will consider it:</p>
    <pre class="code">${esc(cs.slice(0, 40).join("\n"))}${cs.length > 40 ? `\n…and ${cs.length - 40} more` : ""}</pre>
    <p class="muted small" style="margin-top:8px">Rules in the order they fired:</p>
    <pre class="code">${esc(engine.firing_log.join("\n"))}</pre>
  </details>`;
}

/* ------------------------------------------------------------ step 3: results */
function confetti() {
  const bits = [
    ["62%", "16%", 12, 12, "#F4A51C", "conf"], ["78%", "70%", 10, 16, "#0E7C70", "conf2"], ["92%", "22%", 14, 14, "#E0533D", "conf"],
    ["56%", "78%", 14, 8, "#9CC3FF", "conf2"], ["70%", "46%", 10, 10, "#FFC95C", "conf"], ["88%", "52%", 9, 9, "rgba(255,255,255,.7)", "conf2"],
  ];
  return `<div class="confetti" aria-hidden="true">${bits.map((b) => `<i class="${b[5]}" style="left:${b[0]};top:${b[1]};width:${b[2]}px;height:${b[3]}px;background:${b[4]}"></i>`).join("")}</div>`;
}

function renderResults(r) {
  S.screen = "results";
  stepper(2);
  const critical = r.flags.filter((f) => f.severity === "critical" && !r.not_eligible_at_all);
  const warnings = r.flags.filter((f) => f.severity !== "critical");
  const ranked = r.schools.filter((s) => s.eligible && s.best_category);
  const notPossible = r.schools.filter((s) => !s.eligible);
  const top = ranked.slice().sort((a, b) => b.options[0].chance - a.options[0].chance)[0];
  const assumedCount = r.assumptions.length;
  const good = !r.not_eligible_at_all && top && top.options[0].chance >= 0.3;

  let eyebrow, verdict, sub;
  if (r.not_eligible_at_all) {
    eyebrow = "Not eligible this year";
    verdict = `Your child can't apply for Grade 1 in ${esc(S.meta.admission_year)}.`;
    sub = esc(r.not_eligible_at_all);
  } else if (!top) {
    eyebrow = "No school possible";
    verdict = "None of these schools is possible for your child.";
    sub = "Choose other schools to compare.";
  } else if (top.options[0].chance < 0.3) {
    eyebrow = "Worth adding a safer school";
    verdict = `None of these schools looks likely. The best is ${esc(top.name)}, at about ${pct(top.options[0].chance)}.`;
    sub = `Your chance of getting at least one of them is about ${pct(r.overall_cf)}. Add a less competitive school near your home.`;
  } else {
    eyebrow = "Your result";
    verdict = `Your best chance is ${esc(top.name)}, applying as ${esc(LABELS.way[top.best_category])}.`;
    sub = `Together, your chance of getting at least one of these ${ranked.length} school${ranked.length > 1 ? "s" : ""} is about ${pct(r.overall_cf)} (combined with MYCIN's rule CF = CF₁ + CF₂(1 − CF₁)).`;
  }

  view().innerHTML = `
    <div style="display:flex;flex-direction:column;gap:26px">
      <section class="result-hero fade-up ${good ? "" : "sad"}">
        ${good ? confetti() : ""}
        ${ring(r.not_eligible_at_all ? 0 : r.overall_cf, { size: 200, r: 80, stroke: 18, color: "#F4A51C", track: "#2B3E6B", label: r.not_eligible_at_all ? "–" : pct(r.overall_cf), sub: "AT LEAST ONE", font: 54 })}
        <div>
          <p class="eyebrow on-dark">${esc(eyebrow)}</p>
          <h1 class="verdict">${verdict}</h1>
          <p class="sub">${sub}</p>
          <p class="sub" style="font-size:15px;margin-bottom:0">Based on ${S.order.length} answers.${assumedCount ? ` ${assumedCount} ${assumedCount === 1 ? "detail was" : "details were"} not known, so I estimated ${assumedCount === 1 ? "it" : "them"}.` : " Every detail was known."}</p>
        </div>
      </section>

      ${critical.map((f) => `<div class="alert" role="alert">${ICON.warn}<div><h2>Not possible</h2><p>${esc(f.text)}</p></div></div>`).join("")}
      ${warnings.map((f) => `<div class="alert warn">${ICON.warn}<div><h2>Check this first</h2><p>${esc(f.text)}</p></div></div>`).join("")}

      ${ranked.length || notPossible.length ? `<section>
        <div class="section-title">
          <h2>Your schools, ranked</h2>
          ${ranked.length ? `<div class="segmented" role="group" aria-label="Order the schools by">
            ${S.meta.strategies.ranking.map((v) => `<button type="button" data-rank="${v}" aria-pressed="${S.strategy.ranking === v}">${esc(LABELS.ranking[v])}</button>`).join("")}
          </div>` : ""}
        </div>
        ${ranked.length ? `<p class="order-note">${orderNote()}</p>` : ""}
        <ol class="result-list">${ranked.map((s, i) => resultCard(s, i)).join("")}${notPossible.map(struckCard).join("")}</ol>
      </section>` : ""}

      ${r.advice.length ? `<section>
        <div class="section-title"><h2>Before you apply</h2></div>
        <div class="advice-grid">${r.advice.map((a, i) => {
          const kind = adviceKind(a.rule);
          return `<article class="advice-card">
            <div class="top"><span class="icon-box sm ${kind.cls}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${kind.icon}"/></svg></span><span class="rule-chip">Rule ${esc(a.rule)}</span></div>
            <label><input type="checkbox" data-todo="${i}" ${S.todo[a.text] ? "checked" : ""}><span>${esc(a.text)}</span></label>
          </article>`;
        }).join("")}</div>
      </section>` : ""}

      ${assumedCount ? `<section class="card">
        <h2 class="h3">Details I estimated</h2>
        <p class="muted" style="margin:4px 0 14px">Answer these to make the result more certain.</p>
        <ul class="assumed-list">${r.assumptions.map((a) => `<li><span><b>${esc(LABELS.fact[a.attr] || a.attr)}${a.school ? `, ${esc(a.school)}` : ""}: ${esc(assumedValue(a))}</b><span class="note">${esc(a.note)} Certainty ${Math.round(a.cf * 100)}%.</span></span><button type="button" class="btn btn-dark" data-change="${esc(a.key)}">Answer this</button></li>`).join("")}</ul>
      </section>` : ""}

      ${r.checks && r.checks.length ? `<section class="card">
        <h2 class="h3">Answers I double-checked</h2>
        <ul class="assumed-list" style="margin-top:12px">${r.checks.map((c) => `<li class="${c.confirmed ? "ok" : ""}"><span><b>${esc(c.text)}</b><span class="note">${c.confirmed ? "You confirmed both answers are correct" : "Not confirmed"}. Rule ${esc(c.rule)}.</span></span></li>`).join("")}</ul>
      </section>` : ""}

      <section class="card">
        <h2 class="h3">Did this help you decide?</h2>
        <div class="feedback-row">
          <button type="button" class="btn btn-teal" data-fb="yes">Yes, it helped</button>
          <button type="button" class="btn btn-light" data-fb="no">Not really</button>
          <label class="visually-hidden" for="fb-comment">Optional comment</label>
          <input type="text" id="fb-comment" placeholder="What would make it more useful? (optional)">
        </div>
        <p class="status-line" id="fb-msg" role="status"></p>
      </section>

      <div class="footer-actions">
        <button type="button" class="btn btn-light" id="prev">${ICON.back}Go back one question</button>
        <button type="button" class="btn btn-plain" id="restart">Start again with other schools</button>
      </div>

      ${engineDetails(r.engine, true)}
    </div>`;

  animateRings();
  $$("[data-rank]").forEach((b) => b.addEventListener("click", () => { S.strategy.ranking = b.dataset.rank; step(); }));
  $$("select[data-strategy]").forEach((sel) => sel.addEventListener("change", () => { S.strategy[sel.dataset.strategy] = sel.value; step(); }));
  $$("[data-change]").forEach((b) => b.addEventListener("click", () => forget(b.dataset.change)));
  $$("[data-explain]").forEach((b) => b.addEventListener("click", () => renderExplain(b.dataset.explain)));
  $$("[data-todo]").forEach((c) => c.addEventListener("change", () => { S.todo[r.advice[c.dataset.todo].text] = c.checked; }));
  $("#prev").addEventListener("click", previous);
  $("#restart").addEventListener("click", () => { S.selected = []; S.answers = {}; S.order = []; S.history = {}; S.last = null; renderSetup(); window.scrollTo(0, 0); });
  $$("[data-fb]").forEach((b) => b.addEventListener("click", async () => {
    const msg = $("#fb-msg");
    try {
      await api("/api/feedback", { helpful: b.dataset.fb, comment: $("#fb-comment").value, selected: S.selected });
      msg.className = "status-line ok"; msg.textContent = "Thank you. Your feedback was saved.";
    } catch (e) { msg.className = "status-line bad"; msg.textContent = e.message; }
  }));
}

function adviceKind(rule) {
  const id = ruleId(rule);
  if (/^H\d/.test(id)) return { cls: "violet", icon: ICON.bulb };
  if (/^(RF|EL|CK)/.test(id)) return { cls: "coral", icon: ICON.shield };
  if (/^AD/.test(id)) return { cls: "teal", icon: ICON.doc };
  return { cls: "blue", icon: ICON.bulb };
}

function orderNote() {
  return {
    "highest-chance": "Ordered by certainty: the chance of admission, reduced when some details were estimated.",
    "my-preference": "Ordered the way you listed them. The chances are the same; only the order changes.",
    "least-competition": "Ordered by places per applicant last year. The chances are the same; only the order changes.",
    "nearest-first": "Ordered by how few schools are closer to your home. The chances are the same; only the order changes.",
  }[S.strategy.ranking];
}

function assumedValue(a) {
  if (a.status === "ignored") return "left out";
  if (a.attr === "ownership") return a.value === "owned-unverified" ? "own house, document not confirmed" : "no document";
  return String(a.value);
}

function cutoffText(o) {
  return o.raw_cutoff !== o.cutoff ? `Expected cut-off ${o.cutoff} (last year ${o.raw_cutoff})` : `Last year's cut-off ${o.cutoff}`;
}

function resultCard(s, i) {
  const o = s.options[0];
  const t = tone(o.cf);
  const m = o.margin;
  const school = schoolById(s.id);
  const ratio = school ? (school.applicants / school.places).toFixed(1) : null;
  const marginText = m >= 10 ? `+${m} marks above the cut-off: comfortably above` : m >= 0 ? `+${m} mark${m === 1 ? "" : "s"} above the cut-off: close` : `${m} marks below the cut-off`;
  const sure = o.confidence >= 0.999 ? "Confidence 100%: every detail used was known" : `Chance ${pct(o.chance)} × confidence ${pct(o.confidence)}: some details were estimated`;
  return `<li class="result-card fade-up">
    <div class="rc-name">
      <span class="rank-badge ${i === 0 ? "first" : ""}" aria-label="Rank ${i + 1}">${i + 1}</span>
      ${miniSchool(schoolIndex(s.id))}
      <div style="min-width:0">
        <h3>${esc(s.name)}</h3>
        <div class="rc-meta"><span class="best-pill">Best: ${esc(LABELS.wayShort[o.category] || o.label)}</span>${ratio ? `<span>${ratio} applicants per place</span>` : ""}<span>Your ${ordinal(s.preference)} choice</span></div>
      </div>
    </div>
    <div class="rc-marks">
      <div class="marks-head"><span>Your marks <b>${o.marks}</b></span><span class="muted">${esc(cutoffText(o))}</span></div>
      <div class="marks-bar" role="img" aria-label="${o.marks} marks out of 100 against a cut-off of ${o.cutoff}">
        <div class="marks-fill grow" style="width:${Math.min(100, Math.max(0, o.marks))}%;background:${m >= 0 ? (m >= 10 ? "#0E7C70" : "#F4A51C") : "#E0533D"}"></div>
        <div class="cut-marker" style="left:calc(${Math.min(100, Math.max(0, o.cutoff))}% - 2px)"></div>
      </div>
      <p class="margin-text" style="color:${m >= 10 ? "#0A5F56" : m >= 0 ? "#7A4700" : "#9A2A19"}">${esc(marginText)}</p>
      ${s.options.length > 1 ? `<p class="muted small">Also checked: ${s.options.slice(1).map((x) => `${esc(LABELS.wayShort[x.category] || x.label)} ${x.marks} marks, ${pct(x.cf)}`).join(" · ")}</p>` : ""}
    </div>
    <div class="rc-chance">
      ${ring(o.cf, { color: t.color, label: pct(o.cf) })}
      <div>
        <span class="label-pill ${t.cls}">${t.label}</span>
        <p>${esc(sure)}</p>
        <button type="button" class="link-btn" style="padding-left:0" data-explain="${esc(s.id)}">How this was worked out →</button>
      </div>
    </div>
  </li>`;
}

function struckCard(s) {
  return `<li class="result-card struck">
    <div class="rc-name">
      <span class="rank-badge" aria-hidden="true">–</span>
      ${miniSchool(schoolIndex(s.id))}
      <div><h3>${esc(s.name)}</h3><p class="reason">${esc(s.ineligible_reason)}</p><span class="rule-chip">Rule ${esc(s.ineligible_rule)}</span></div>
    </div>
  </li>`;
}

/* ------------------------------------------------------------ HOW explanation */
function times(x) {
  return x >= 1 ? `${+x.toFixed(2)} times more` : `${+(1 / x).toFixed(1)} times less`;
}

function ruleTone(id) {
  if (/^(CT|OV)/.test(id)) return "blue";
  if (/^H\d/.test(id)) return "violet";
  if (/^(RK|AD)/.test(id)) return "marigold";
  if (/^(MI|BC|QS|CC)/.test(id)) return "slate";
  return "teal";
}

function renderExplain(id, catIndex = 0) {
  const r = S.last;
  const s = r && r.schools.find((x) => x.id === id);
  if (!s || !s.options.length) { renderResults(r); return; }
  S.screen = "explain";
  S.explainId = id;
  const o = s.options[Math.min(catIndex, s.options.length - 1)];
  const best = s.options[0];
  const odds = o.prior / (1 - o.prior);
  const postOdds = odds * o.lr;
  const allCats = Object.keys(CAT_STYLE);
  const used = new Set(s.options.map((x) => x.category));
  const fired = [...new Set((r.engine.firing_log || []).map((l) => (l.match(/FIRE\s+\d+\s+([^:\s]+)/) || [])[1]).filter(Boolean))];
  const h = S.history;
  const elig = [
    ["child-dob@global", "Age"], ["child-gender@global", "Child"], ["medium@global", "Medium"],
  ].filter(([k]) => h[k]).map(([k, n]) => `<li>${ICON.check}<span><b>${n}:</b> ${esc(h[k].label)}</span></li>`).join("");

  view().innerHTML = `
    <div class="explain-head fade-up">
      ${OWL("bob", 110)}
      <div>
        <p class="eyebrow">How this was worked out</p>
        <h1 class="h1">${esc(s.name)} — ${pct(o.cf)}</h1>
        <p class="muted" style="font-size:18px;margin-top:8px">Seven steps, each from a rule in the knowledge base. Nothing here is guessed by AI.</p>
      </div>
      <button type="button" class="btn btn-light" id="back-results">${ICON.back}Back to results</button>
    </div>
    ${s.options.length > 1 ? `<div class="chips" role="group" aria-label="Category to explain">${s.options.map((x, i) => `<button type="button" class="chip" data-cat="${i}" aria-pressed="${x === o}">${esc(LABELS.wayShort[x.category] || x.label)}${i === 0 ? " (best)" : ""}</button>`).join("")}</div>` : ""}

    <div class="layout">
      <ol class="timeline layout-main" style="gap:0">
        <li class="fade-up"><span class="t-num">1</span><div class="t-card">
          <div class="t-head"><h2>Eligibility check</h2><span class="rule-chip">EL1 · EL2 · EL3</span></div>
          <ul class="check-list">${elig || `<li>${ICON.check}<span>Your child can apply to this school.</span></li>`}</ul>
        </div></li>

        <li class="fade-up d1"><span class="t-num">2</span><div class="t-card">
          <div class="t-head"><h2>Which categories apply?</h2><span class="rule-chip">G1 – G5</span></div>
          <div class="row" style="gap:8px">${allCats.map((c) => used.has(c) ? `<span class="yes-chip">✓ ${esc(LABELS.wayShort[c])}</span>` : `<span class="no-chip">✕ ${esc(LABELS.wayShort[c])}</span>`).join("")}</div>
        </div></li>

        <li class="fade-up d2"><span class="t-num">3</span><div class="t-card">
          <div class="t-head"><h2>${esc(LABELS.wayShort[o.category] || o.label)} marks: ${o.marks} of 100</h2><span class="rule-chip">${o.components.map((c) => esc(ruleId(c.rule))).join(" · ")}</span></div>
          <div class="stack-bar" role="img" aria-label="Marks: ${o.components.map((c) => `${c.points} for ${c.text}`).join(", ")}">${o.components.map((c, i) => `<div style="width:${Math.max(0, c.points)}%;background:${SEG_COLORS[i % SEG_COLORS.length]};animation-delay:${0.4 + i * 0.25}s"></div>`).join("")}</div>
          <div class="legend">${o.components.map((c, i) => `<div><i style="background:${SEG_COLORS[i % SEG_COLORS.length]}"></i><span><b>${esc(ruleId(c.rule))} · ${c.points} of ${c.max}</b><br>${esc(c.text)}${c.cf < 1 ? `<br><span class="est">Estimated, certainty ${pct(c.cf)}</span>` : ""}</span></div>`).join("")}</div>
        </div></li>

        <li class="fade-up d3"><span class="t-num">4</span><div class="t-card">
          <div class="t-head"><h2>Compare with the cut-off</h2><span class="rule-chip">${esc(ruleId(o.evidence_rule))}</span></div>
          <p>${o.marks} marks against ${o.raw_cutoff !== o.cutoff ? `an expected cut-off of <b>${o.cutoff}</b> (last year ${o.raw_cutoff})` : `last year's cut-off of <b>${o.cutoff}</b>`} → <b>${o.margin >= 0 ? "+" : ""}${o.margin} marks</b>. By Bayes' theorem this makes admission ${times(o.base_lr)} likely than for a typical applicant (likelihood ratio ${o.base_lr}).</p>
          ${o.heuristics.length ? `<p class="muted small" style="margin-top:10px">Rules of thumb used:</p><ul class="check-list">${o.heuristics.map((x) => `<li><span class="rule-chip">${esc(ruleId(x.rule))}</span><span>${esc(x.text)} <b>(${esc(x.effect)})</b></span></li>`).join("")}</ul>` : ""}
        </div></li>

        <li class="fade-up d4"><span class="t-num blue">5</span><div class="t-card">
          <div class="t-head"><h2>Bayes' theorem → chance ${pct(o.chance)}</h2><span class="rule-chip">CT6</span></div>
          <div class="bayes">
            <span class="bayes-box"><small>PRIOR</small>${o.cat_places.toLocaleString()} ÷ ${o.cat_applicants.toLocaleString()} = ${pct(o.prior)}</span><span aria-hidden="true">→</span>
            <span class="bayes-box"><small>PRIOR ODDS</small>${odds.toFixed(3)}</span><span aria-hidden="true">× ${+o.lr.toFixed(3)} →</span>
            <span class="bayes-box"><small>POSTERIOR ODDS</small>${postOdds.toFixed(2)}</span><span aria-hidden="true">→</span>
            <span class="bayes-box final"><small>CHANCE</small>${pct(o.chance)}</span>
          </div>
          <p class="muted small" style="margin-top:12px">Prior: last year about ${o.cat_applicants.toLocaleString()} families applied for ${o.cat_places} places in this category.${o.adj_factor !== 1 ? ` The likelihood ratio includes the rules of thumb (×${o.adj_factor}).` : ""}</p>
        </div></li>

        <li class="fade-up d4"><span class="t-num blue">6</span><div class="t-card">
          <div class="t-head"><h2>Certainty (MYCIN)</h2><span class="rule-chip">CT6</span></div>
          <p>The least certain fact used has certainty <b>${o.confidence}</b> (AND rule = minimum).<br>CF = chance × confidence = ${o.chance.toFixed(2)} × ${o.confidence} = <b>${o.cf.toFixed(2)}</b></p>
        </div></li>

        <li class="fade-up d4"><span class="t-num gold">7</span><div class="t-card dark">
          <div class="t-head"><h2>Best category: ${esc(LABELS.wayShort[best.category] || best.label)}</h2><span class="rule-chip">CT7</span></div>
          <div class="cat-bars">${s.options.map((x) => `<div class="r"><span>${esc(LABELS.wayShort[x.category] || x.label)}</span><div class="bar"><div class="bar-fill grow" style="width:${Math.round(x.cf * 100)}%;background:${x === best ? "#F4A51C" : "#9CC3FF"}"></div></div><b>${pct(x.cf)}</b></div>`).join("")}</div>
        </div></li>
      </ol>

      <aside class="layout-side">
        <section class="card fade-up d2">
          <h2 class="h3" style="margin-bottom:10px">Facts used</h2>
          <table class="mini-table"><tbody>${o.components.map((c) => `<tr><td>${esc(c.text)}<span class="rule-line">Rule ${esc(c.rule)}</span></td><td class="num" style="color:${c.cf < 1 ? "#7A4700" : "#0A5F56"}">${c.cf}</td></tr>`).join("")}</tbody></table>
        </section>
        <section class="card fade-up d3">
          <h2 class="h3">Rules that fired</h2>
          <p class="muted small" style="margin-bottom:12px">In the order the engine used them</p>
          <div class="rule-chips">${fired.map((f) => `<span class="${ruleTone(ruleId(f))}" title="${esc(f)}">${esc(ruleId(f))}</span>`).join("")}</div>
        </section>
      </aside>
    </div>`;

  $("#back-results").addEventListener("click", () => { renderResults(S.last); window.scrollTo(0, 0); });
  $$("[data-cat]").forEach((b) => b.addEventListener("click", () => keepScroll(() => renderExplain(id, Number(b.dataset.cat)))));
  window.scrollTo(0, 0);
}

/* ------------------------------------------------------------ mark-scheme form */
// Plain-language names for the (config ...) settings. Unknown names fall back to the file comment.
const CONFIG_LABELS = {
  "admission-year": "Admission year",
  "quota-proximity": "Proximity", "quota-past-pupil": "Past pupil", "quota-sibling": "Sibling",
  "quota-staff": "Education staff", "quota-officer": "Transferred officer", "quota-abroad": "Returned from abroad",
  "appshare-proximity": "Proximity", "appshare-past-pupil": "Past pupil", "appshare-sibling": "Sibling",
  "appshare-staff": "Education staff", "appshare-officer": "Transferred officer", "appshare-abroad": "Returned from abroad",
  "p-register-per-year": "Marks per year on the electoral register",
  "own-parent-deed": "Deed in a parent's name", "own-registered-lease": "Registered lease",
  "own-informal-rent": "Informal rental", "own-owned-unverified": "Own house, document not confirmed", "own-none": "No document",
  "p-support-per-doc": "Marks per supporting document", "p-distance-base": "Distance marks to start with", "p-closer-deduction": "Marks lost per closer school",
  "pp-per-year": "Marks per year studied", "pp-al-points": "Sat the A/L at the school",
  "pp-ach-none": "Achievement: none", "pp-ach-school": "Achievement: school level", "pp-ach-zonal": "Achievement: zonal / district",
  "pp-ach-provincial": "Achievement: provincial", "pp-ach-national": "Achievement: national / international",
  "pp-oba-points": "Past pupils' association member", "pp-distance-base": "Distance marks to start with", "pp-closer-deduction": "Marks lost per closer school",
  "sib-per-grade": "Marks per grade of the sibling", "sib-register-per-year": "Marks per year on the electoral register",
  "sib-distance-base": "Distance marks to start with", "sib-closer-deduction": "Marks lost per closer school",
  "st-per-year": "Marks per year of service", "st-max-service": "Most marks for service", "st-here-points": "Works at this school",
  "st-register-per-year": "Marks per year on the electoral register", "st-distance-base": "Distance marks to start with", "st-closer-deduction": "Marks lost per closer school",
  "of-distance-base": "Distance marks to start with", "of-closer-deduction": "Marks lost per closer school",
  "ab-distance-base": "Distance marks to start with", "ab-closer-deduction": "Marks lost per closer school",
  "margin-strong": "“Strong” margin from (marks above cut-off)", "margin-borderline": "“Borderline” margin from (marks)",
  "lr-strong": "Likelihood ratio when strong", "lr-above": "Likelihood ratio when above",
  "lr-borderline": "Likelihood ratio when borderline", "lr-below": "Likelihood ratio when below",
  "prior-cap": "Highest prior chance allowed", "show-option-min-cf": "Hide options below this certainty",
  "h1-popular-ratio": "H1: applicants per place for a “very popular” school", "h1-cutoff-rise": "H1: expected rise of the cut-off (marks)",
  "h2-weak-address-factor": "H2: likelihood × for a weak address document",
  "h3-short-register-years": "H3: “short” time on the register (years)", "h3-short-register-factor": "H3: likelihood × for a short register",
  "h4-strong-pp-years": "H4: years for a strong past-pupil record", "h4-strong-pp-factor": "H4: likelihood × for a strong record",
  "h5-safe-cf": "H5: certainty that counts as a “safe” school", "h6-unlikely-cf": "H6: certainty that counts as unlikely",
  "h6-realistic-cf": "H6: certainty that counts as realistic",
};
const NUM_RE = /^-?\d+(\.\d+)?$/;
let CFG = null;

function groupStyle(section) {
  const s = section.toLowerCase();
  if (s.includes("share of grade 1")) return { title: "Share of places per category", cls: "teal", icon: "M12 3v9l7 4M12 21a9 9 0 110-18 9 9 0 010 18z", total: "places" };
  if (s.includes("share of applicants")) return { title: "Share of applicants per category (Bayes prior)", cls: "blue", icon: "M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M17 11a2.5 2.5 0 100-5M18 14c2 .6 3 2.6 3 6", total: "applicants" };
  if (s.includes("uncertainty")) return { title: "Uncertainty: Bayes likelihood ratios", cls: "violet", icon: "M4 20V10M10 20V4M16 20v-7M22 20H2" };
  if (s.includes("heuristic")) return { title: "Rules of thumb (heuristics H1–H6)", cls: "coral", icon: ICON.bulb };
  if (s.includes("admission scheme")) return { title: "General", cls: "slate", icon: "M4 5h16v15H4zM4 9h16M9 3v4M15 3v4" };
  const n = s.replace(/-/g, " ");
  const cat = Object.keys(LABELS.wayShort).find((c) => n.startsWith(LABELS.wayShort[c].toLowerCase()));
  const st = cat ? CAT_STYLE[cat] : CAT_STYLE.proximity;
  return { title: section.replace(/\s*\(max 100\)/, " marks"), cls: st.cls, icon: st.icon };
}

async function loadConfig() {
  CFG = (await api("/api/kb/config")).entries;
  $("#config-count").textContent = `${CFG.length}`;
  renderConfig();
}

function renderConfig() {
  const groups = [];
  for (const e of CFG) {
    const key = `${e.file}|${e.section}`;
    let g = groups.find((x) => x.key === key);
    if (!g) groups.push(g = { key, file: e.file, section: e.section, items: [] });
    g.items.push(e);
  }
  $("#config-groups").innerHTML = groups.map((g, gi) => {
    const st = groupStyle(g.section);
    return `<fieldset class="config-group" data-total="${st.total || ""}">
      <legend><span class="g-head"><span class="icon-box sm ${st.cls}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${st.icon}"/></svg></span>
        <span><h3>${esc(st.title)}</h3><span class="g-file">${esc(g.file)}</span></span></span></legend>
      ${g.items.map((e) => {
        const id = `cfg-${e.name}`;
        const label = CONFIG_LABELS[e.name] || e.comment || e.name.replace(/-/g, " ");
        const hint = e.comment && CONFIG_LABELS[e.name] ? ` · ${e.comment}` : "";
        return `<div class="config-row"><label for="${id}">${esc(label)}<small>${esc(e.name)}${esc(hint)}</small></label>
          <input id="${id}" type="text" inputmode="decimal" autocomplete="off" data-name="${esc(e.name)}" data-orig="${esc(e.value)}" value="${esc(e.value)}"></div>`;
      }).join("")}
      ${st.total ? `<div class="config-total" data-group="${gi}"><span>Total (should be 1.00)</span><span class="sum"></span></div>` : ""}
    </fieldset>`;
  }).join("");
  $$("#config-groups input").forEach((inp) => inp.addEventListener("input", configDirty));
  configDirty();
}

function configDirty() {
  let changed = 0;
  $$("#config-groups input").forEach((inp) => {
    const v = inp.value.trim();
    const bad = !NUM_RE.test(v);
    const isChanged = !bad && Number(v) !== Number(inp.dataset.orig);
    inp.classList.toggle("is-bad", bad);
    inp.classList.toggle("is-changed", isChanged);
    inp.setAttribute("aria-invalid", bad);
    if (isChanged || bad) changed += 1;
  });
  $$(".config-group[data-total]").forEach((fs) => {
    if (!fs.dataset.total) return;
    const sum = $$("input", fs).reduce((t, i) => t + (Number(i.value) || 0), 0);
    const row = $(".config-total", fs);
    const ok = Math.abs(sum - 1) < 0.001;
    row.className = `config-total ${ok ? "ok" : "bad"}`;
    $(".sum", row).textContent = `${sum.toFixed(2)}${ok ? " ✓" : ""}`;
  });
  $("#config-dirty").textContent = changed ? `${changed} unsaved change${changed === 1 ? "" : "s"}` : "";
  $("#config-save").disabled = !changed;
  $("#config-reset").disabled = !changed;
}

$("#config-reset").addEventListener("click", () => { renderConfig(); $("#config-msg").textContent = ""; });
$("#config-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const msg = $("#config-msg");
  const bad = $$("#config-groups input.is-bad");
  if (bad.length) {
    msg.className = "status-line bad";
    msg.textContent = `Use numbers only, for example 7 or 0.5. Check: ${bad.map((i) => CONFIG_LABELS[i.dataset.name] || i.dataset.name).join(", ")}.`;
    bad[0].focus();
    return;
  }
  const values = {};
  $$("#config-groups input.is-changed").forEach((i) => { values[i.dataset.name] = i.value.trim(); });
  if (!Object.keys(values).length) return;
  $("#config-save").disabled = true;
  try {
    const r = await api("/api/kb/config", { values });
    msg.className = "status-line ok";
    msg.textContent = `Saved ${r.changed.length} setting${r.changed.length === 1 ? "" : "s"}. The knowledge base was checked and the next consultation will use the new values.`;
    $("#kb-issues").innerHTML = r.issues.map((i) => `<li class="${esc(i.level)}">${esc(i.text)}</li>`).join("");
    await loadConfig();
    S.meta = await api("/api/schools"); S.schools = S.meta.schools; renderHome();
    if ($("#kb-file").value) await loadKbFile();
  } catch (e) {
    msg.className = "status-line bad";
    msg.textContent = "Not saved. " + (e.data && e.data.issues ? e.data.issues.filter((i) => i.level === "error").map((i) => i.text).join(" ") : e.message);
    configDirty();
  }
});

/* ------------------------------------------------------------ knowledge base */
let KB = null;
async function loadKb() {
  KB = await api("/api/kb");
  loadConfig();
  $("#rule-count").textContent = `${KB.rules.length}`;
  $("#kb-file").innerHTML = KB.files.map((f) => `<option>${esc(f)}</option>`).join("");
  await loadKbFile();
  renderRules();
  runCheck();
  $("#csv-editor").value = (await api("/api/data/schools")).content;
  const fb = await api("/api/feedback");
  $("#feedback-list").innerHTML = fb.rows.length
    ? `<div class="table-wrap"><table class="table"><thead><tr><th>When</th><th>Helped?</th><th>Schools</th><th>Comment</th></tr></thead><tbody>${fb.rows.slice(-20).reverse().map((r) => `<tr><td>${esc(r.time.replace("T", " "))}</td><td>${esc(r.helpful)}</td><td>${esc(r.schools)}</td><td>${esc(r.comment)}</td></tr>`).join("")}</tbody></table></div>`
    : "No feedback yet.";
}

async function loadKbFile() {
  const f = await api(`/api/kb/file?name=${encodeURIComponent($("#kb-file").value)}`);
  $("#kb-editor").value = f.content;
  $("#kb-save-msg").textContent = "";
}

function renderRules() {
  const term = $("#rule-filter").value.toLowerCase();
  const rows = KB.rules.filter((r) => !term || `${r.name} ${r.doc} ${r.module_file}`.toLowerCase().includes(term));
  $("#rule-rows").innerHTML = rows.map((r) => `<tr data-name="${esc(r.name)}" tabindex="0"><td class="name">${esc(r.name)}</td><td>${esc(r.doc)}</td><td class="muted">${esc(r.module_file)}</td><td>${r.salience}</td></tr>`).join("")
    || `<tr><td colspan="4" class="muted">No rule matches "${esc(term)}".</td></tr>`;
  $$("#rule-rows tr[data-name]").forEach((tr) => {
    const show = () => { const pre = $("#rule-source"); pre.hidden = false; pre.textContent = KB.rules.find((x) => x.name === tr.dataset.name).source; };
    tr.addEventListener("click", show);
    tr.addEventListener("keydown", (e) => { if (e.key === "Enter") show(); });
  });
}

async function runCheck() {
  const { issues } = await api("/api/kb/check");
  $("#kb-issues").innerHTML = issues.length
    ? issues.map((i) => `<li class="${esc(i.level)}">${esc(i.text)}</li>`).join("")
    : `<li>No problems found.</li>`;
}

$("#kb-file").addEventListener("change", loadKbFile);
$("#rule-filter").addEventListener("input", renderRules);
$("#kb-check-btn").addEventListener("click", runCheck);
$("#kb-save").addEventListener("click", async () => {
  const msg = $("#kb-save-msg");
  try {
    const r = await api("/api/kb/file", { name: $("#kb-file").value, content: $("#kb-editor").value });
    msg.className = "status-line ok"; msg.textContent = "Saved. The knowledge base was checked and the next consultation will use it.";
    $("#kb-issues").innerHTML = r.issues.map((i) => `<li class="${esc(i.level)}">${esc(i.text)}</li>`).join("");
    KB = await api("/api/kb"); renderRules();
  } catch (e) {
    msg.className = "status-line bad";
    msg.textContent = "Not saved. " + (e.data && e.data.issues ? e.data.issues.filter((i) => i.level === "error").map((i) => i.text).join(" ") : e.message);
  }
});
$("#csv-save").addEventListener("click", async () => {
  const msg = $("#csv-msg");
  try {
    const r = await api("/api/data/schools", { content: $("#csv-editor").value });
    msg.className = "status-line ok"; msg.textContent = `Saved ${r.count} schools.`;
    S.meta = await api("/api/schools"); S.schools = S.meta.schools;
  } catch (e) { msg.className = "status-line bad"; msg.textContent = `Not saved. ${e.message}`; }
});

init().catch((e) => {
  showTab("consult");
  view().innerHTML = `<div class="alert" role="alert">${ICON.warn}<div><h2>The advisor couldn't start</h2><p>${esc(e.message)} Check that the server is running, then reload the page.</p></div></div>`;
});
