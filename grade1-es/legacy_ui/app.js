"use strict";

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
};

const LABELS = {
  questions: { "critical-first": "Most important question first", "simple-first": "Easiest question first", "engine-order": "CLIPS agenda order" },
  ranking: { "highest-chance": "Most certain", "my-preference": "My preference", "least-competition": "Least competition", "nearest-first": "Nearest" },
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

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pct = (x) => `${Math.round((x || 0) * 100)}%`;
const view = () => $("#consult-view");
const schoolById = (id) => S.schools.find((s) => s.id === id);
const whyText = (reason) => {
  const t = String(reason)
    .replace(/^Rule [^\s:]+:\s*/, "")
    .replace(/^Rule \S+ starts with (.*?) and deducts/, "You start with $1 and lose")
    .replace(/^Rule \S+ gives/, "You can earn");
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const ordinal = (n) => ["first", "second", "third", "fourth"][n - 1] || `${n}th`;

async function api(path, body) {
  const opts = body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  const res = await fetch(path, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `The server returned an error (${res.status}).`), { data });
  return data;
}

/* ------------------------------------------------------------ navigation */
$$(".nav-link").forEach((b) =>
  b.addEventListener("click", () => {
    $$(".nav-link").forEach((x) => { x.classList.toggle("is-active", x === b); x.toggleAttribute("aria-current", x === b); });
    $$(".panel").forEach((p) => p.classList.toggle("is-active", p.id === `tab-${b.dataset.tab}`));
    if (b.dataset.tab === "kb") loadKb();
    window.scrollTo(0, 0);
  })
);

function stepsList(current) {
  const names = ["Choose schools", "Answer a few questions", "See where to apply"];
  return `<ol class="steps-list">${names.map((n, i) => `<li${i === current ? ' aria-current="step"' : ""}>${n}</li>`).join("")}</ol>`;
}

/* ------------------------------------------------------------ step 1 */
async function init() {
  S.meta = await api("/api/schools");
  S.schools = S.meta.schools;
  renderSetup();
}

function schoolFacts(s) {
  const who = s.gender === "mixed" ? "Boys and girls" : s.gender === "boys" ? "Boys only" : "Girls only";
  const media = s.media.map((m) => m[0].toUpperCase() + m.slice(1)).join(" and ");
  return `${s.district}, ${who.toLowerCase()}, ${media} medium`;
}

function renderSetup() {
  const districts = ["All", ...new Set(S.schools.map((s) => s.district))];
  const shown = S.schools.filter((s) => S.district === "All" || s.district === S.district);
  const chosen = S.selected.map(schoolById);
  view().innerHTML = `
    <article class="sheet">
      <div class="sheet-margin">
        ${stepsList(0)}
        <p class="margin-note">You can compare up to four schools. Put the one you want most first.</p>
      </div>
      <div class="sheet-body">
        <h1 class="page-title">Which schools are you hoping for?</h1>
        <p class="lede">Choose the government schools you are thinking of for Grade 1 in ${esc(S.meta.admission_year)}. I'll then ask only what I need to know about your family.</p>
        <div class="districts" role="group" aria-label="Filter by district">
          ${districts.map((d) => `<button class="district ${d === S.district ? "is-active" : ""}" data-d="${esc(d)}" aria-pressed="${d === S.district}">${d === "All" ? "All districts" : esc(d)}</button>`).join("")}
        </div>
        <ul class="register">
          ${shown.map((s) => {
            const i = S.selected.indexOf(s.id);
            const ratio = Math.max(1, Math.round(s.applicants / s.places));
            return `<li><button class="school-row" data-id="${esc(s.id)}" aria-pressed="${i >= 0}">
              <span class="slot" aria-hidden="true">${i >= 0 ? i + 1 : ""}</span>
              <span><span class="school-name">${esc(s.name)}</span><span class="school-facts">${esc(schoolFacts(s))}</span></span>
              <span class="competition"><strong>1 place</strong> for every ${ratio} applicants</span>
            </button></li>`;
          }).join("")}
        </ul>
        <p class="error" id="setup-err" role="alert"></p>

        <div class="tray">
          <p>${chosen.length ? chosen.map((s, i) => `${i + 1}. ${esc(s.name)}`).join("&ensp;") : "No schools chosen yet."}</p>
          <button class="btn" id="start" ${chosen.length ? "" : "disabled"}>Start the questions</button>
        </div>

        <details class="settings">
          <summary>Reasoning settings, for demonstrations</summary>
          <div class="settings-grid">
            ${strategySelect("questions", "Which question comes next", "Conflict resolution among the questions the engine still needs.")}
            ${strategySelect("ranking", "How schools are ordered", "Conflict resolution among the alternative answers.")}
            ${strategySelect("engine", "CLIPS agenda strategy", "How the shell orders rules of equal priority.")}
          </div>
        </details>
        <p class="footnote">These are sample schools, and the marks follow the structure of the Grade 1 admission circular with illustrative numbers. Check the official circular before you apply.</p>
      </div>
    </article>`;

  $$(".district").forEach((b) => b.addEventListener("click", () => { S.district = b.dataset.d; renderSetup(); }));
  $$(".school-row").forEach((b) => b.addEventListener("click", () => toggleSchool(b.dataset.id)));
  $$("select[data-strategy]").forEach((sel) => sel.addEventListener("change", () => { S.strategy[sel.dataset.strategy] = sel.value; }));
  $("#start").addEventListener("click", () => { S.answers = {}; S.order = []; S.history = {}; S.todo = {}; step(); });
}

function strategySelect(kind, title, hint) {
  return `<label>${esc(title)}
    <select data-strategy="${kind}">${S.meta.strategies[kind].map((v) => `<option value="${v}" ${S.strategy[kind] === v ? "selected" : ""}>${esc(LABELS[kind][v] || v)}</option>`).join("")}</select>
    <span class="hint">${esc(hint)}</span></label>`;
}

function toggleSchool(id) {
  const i = S.selected.indexOf(id);
  if (i >= 0) S.selected.splice(i, 1);
  else if (S.selected.length < 4) S.selected.push(id);
  else { $("#setup-err").textContent = "You can compare up to four schools. Remove one to add another."; return; }
  const y = window.scrollY;
  renderSetup();
  window.scrollTo(0, y);
}

/* ------------------------------------------------------------ the consultation loop */
async function step({ onError } = {}) {
  try {
    S.askFirst = (S.askFirst || []).filter((k) => !(k in S.answers));
    const r = await api("/api/consult", { selected: S.selected, answers: S.answers, strategy: S.strategy, ask_first: S.askFirst });
    S.last = r;
    if (r.status === "question") renderQuestion(r); else renderResults(r);
    window.scrollTo(0, 0);
  } catch (e) {
    if (onError) { onError(e); return; }
    const box = document.createElement("div");
    box.className = "red-pen";
    box.setAttribute("role", "alert");
    box.innerHTML = `<h2>Something went wrong</h2><p>${esc(e.message)}</p>`;
    view().prepend(box);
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

function renderQuestion(r) {
  const q = r.question;
  const school = q.school !== "global" ? schoolById(q.school) : null;
  let input;
  if (q.type === "yesno") {
    input = `<div class="answers two"><button class="answer" data-v="yes">Yes</button><button class="answer" data-v="no">No</button></div>`;
  } else if (q.type === "choice") {
    input = `<div class="answers">${q.choices.map((c) => `<button class="answer" data-v="${esc(c.value)}" data-l="${esc(c.label)}">${esc(c.label)}</button>`).join("")}</div>`;
  } else if (q.type === "date") {
    input = `<form class="free-answer" id="free" novalidate><label class="visually-hidden" for="free-in">Date of birth</label><input type="date" id="free-in"><button class="btn">Continue</button></form>`;
  } else {
    input = `<form class="free-answer" id="free" novalidate><label class="visually-hidden" for="free-in">Number</label><input type="number" id="free-in" inputmode="numeric" min="${q.min}" max="${q.max}" step="1" style="width:7rem"><span class="hint">from ${q.min} to ${q.max}</span><button class="btn">Continue</button></form>`;
  }
  const answered = S.order.map((k) => ({ key: k, ...S.history[k] }));

  view().innerHTML = `
    <article class="sheet q">
      <div class="sheet-margin">
        ${stepsList(1)}
        <p class="q-number">Question ${S.order.length + 1}</p>
        <div class="why-note">
          <h2>Why I'm asking</h2>
          <p>${esc(whyText(r.why.reason))}</p>
          <span class="rule-ref">Rule ${esc(r.why.rule)}, used to work out ${esc(LABELS.goal[r.why.goal] || r.why.goal)}${r.why.for_school && r.why.goal !== "missing-information" ? ` for ${esc(r.why.for_school)}` : ""}.</span>
        </div>
      </div>
      <div class="sheet-body">
        ${school ? `<p class="about-school">About ${esc(school.name)}</p>` : ""}
        <h1 class="question">${esc(q.text)}</h1>
        ${q.detail ? `<p class="conflict-detail">${esc(q.detail)}</p>` : q.help ? `<p class="question-help">${esc(q.help)}</p>` : ""}
        ${input}
        <p class="error" id="q-err" role="alert"></p>
        ${q.allow_unknown ? `<div class="not-sure"><button class="btn secondary" id="unknown">I'm not sure</button><span class="hint">${esc(LABELS.notSure[q.unknown_policy] || "")}</span></div>` : ""}
        <div class="q-nav"><button class="btn plain" id="prev">${S.order.length ? "Go back one question" : "Change the schools"}</button></div>

        ${answered.length ? `<section class="answered" aria-label="Your answers so far">
          <h2>Your answers so far</h2>
          <ol>${answered.map((a) => `<li><span class="q">${esc(a.text)}</span><span class="a">${esc(a.label === "unknown" ? "not sure" : a.label)}</span><button class="btn plain" data-change="${esc(a.key)}">Change</button></li>`).join("")}</ol>
        </section>` : ""}
        ${engineDetails(r.engine)}
      </div>
    </article>`;

  $$(".answer").forEach((b) => b.addEventListener("click", () => {
    if (b.dataset.v === "change" && q.related.length) changeAnswers(q.related);
    else answer(b.dataset.v, b.dataset.l || b.textContent);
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
  $$("[data-change]").forEach((b) => b.addEventListener("click", () => forget(b.dataset.change)));
}

function engineDetails(engine) {
  if (!engine) return "";
  const cs = engine.conflict_set_at_start;
  return `<details class="engine"><summary>Look inside the inference engine</summary>
    <p class="hint" style="margin-top:.5rem">${engine.rules_fired} rules fired in this run, using the ${esc(LABELS.engine[engine.strategy.engine])} agenda strategy.</p>
    <p class="hint" style="margin-top:.5rem">Conflict set before the run, in the order CLIPS will consider it:</p>
    <pre class="code">${esc(cs.slice(0, 40).join("\n"))}${cs.length > 40 ? `\n…and ${cs.length - 40} more` : ""}</pre>
    <p class="hint" style="margin-top:.5rem">Rules in the order they fired:</p>
    <pre class="code">${esc(engine.firing_log.join("\n"))}</pre>
  </details>`;
}

/* ------------------------------------------------------------ step 3 */
const RING = "M70 8 C40 2 8 14 9 36 C10 58 44 68 74 64 C102 60 116 46 112 28 C109 14 92 6 56 9";

function circled(chance, delay) {
  const tone = chance >= 0.6 ? "good" : chance >= 0.3 ? "fair" : "poor";
  return `<div class="circled ${tone}" style="--delay:${delay}s" role="img" aria-label="${pct(chance)} chance of admission">
    <svg viewBox="0 0 120 72" aria-hidden="true"><path d="${RING}" pathLength="1"/></svg>
    <span class="pct" aria-hidden="true">${pct(chance)}</span><span class="cap" aria-hidden="true">chance</span>
  </div>`;
}

function renderResults(r) {
  const critical = r.flags.filter((f) => f.severity === "critical" && !r.not_eligible_at_all);
  const warnings = r.flags.filter((f) => f.severity !== "critical");
  const ranked = r.schools.filter((s) => s.eligible && s.best_category);
  const notPossible = r.schools.filter((s) => !s.eligible);
  const top = ranked.slice().sort((a, b) => b.options[0].chance - a.options[0].chance)[0];
  const assumedCount = r.assumptions.length;

  let verdict, sub;
  if (r.not_eligible_at_all) {
    verdict = `Your child can't apply for Grade 1 in ${esc(S.meta.admission_year)}.`;
    sub = esc(r.not_eligible_at_all);
  } else if (!top) {
    verdict = "None of these schools is possible for your child.";
    sub = "Choose other schools to compare.";
  } else if (top.options[0].chance < 0.3) {
    verdict = `None of these schools looks likely. The best is ${esc(top.name)}, at about ${pct(top.options[0].chance)}.`;
    sub = `Your chance of getting at least one of them is about ${pct(r.overall_cf)}. Add a less competitive school near your home.`;
  } else {
    verdict = `Your best chance is ${esc(top.name)}, applying as ${esc(LABELS.way[top.best_category])}.`;
    sub = `Together, your chance of getting at least one of these ${ranked.length} school${ranked.length > 1 ? "s" : ""} is about ${pct(r.overall_cf)}.`;
  }

  view().innerHTML = `
    <article class="sheet">
      <div class="sheet-margin">
        ${stepsList(2)}
        <p class="margin-note" style="margin-top:1rem">Based on ${S.order.length} answers.${assumedCount ? ` ${assumedCount} ${assumedCount === 1 ? "detail was" : "details were"} not known, so I estimated ${assumedCount === 1 ? "it" : "them"}. They are highlighted below.` : " Every detail was known."}</p>
      </div>
      <div class="sheet-body">
        ${critical.map((f) => `<div class="red-pen" role="alert"><h2>Not possible</h2><p>${esc(f.text)}</p></div>`).join("")}
        ${warnings.map((f) => `<div class="red-pen"><h2>Check this first</h2><p>${esc(f.text)}</p></div>`).join("")}
        <h1 class="verdict">${verdict}</h1>
        <p class="verdict-sub">${sub}</p>

        ${ranked.length ? `
        <div class="order-by" role="group" aria-label="Order the schools by">
          <span>Order by</span>
          ${S.meta.strategies.ranking.map((v) => `<button data-rank="${v}" aria-pressed="${S.strategy.ranking === v}">${esc(LABELS.ranking[v])}</button>`).join("")}
        </div>
        <p class="order-note">${orderNote()}</p>
        <ol class="marksheet">${ranked.map((s, i) => markRow(s, i)).join("")}${notPossible.map(struckRow).join("")}</ol>` : notPossible.length ? `<ol class="marksheet">${notPossible.map(struckRow).join("")}</ol>` : ""}

        ${r.advice.length ? `<section class="result-section">
          <h2>Before you apply</h2>
          <ul class="todo">${r.advice.map((a, i) => `<li><label><input type="checkbox" data-todo="${i}" ${S.todo[a.text] ? "checked" : ""}><span>${esc(a.text)}<span class="for-school">Rule ${esc(a.rule)}</span></span></label></li>`).join("")}</ul>
        </section>` : ""}

        ${assumedCount ? `<section class="result-section">
          <h2>Details I estimated</h2>
          <p class="hint" style="margin-bottom:.5rem">Answer these to make the result more certain.</p>
          <ul class="assumed">${r.assumptions.map((a) => `<li><span>${esc(LABELS.fact[a.attr] || a.attr)}${a.school ? `, ${esc(a.school)}` : ""}: <mark>${esc(assumedValue(a))}</mark><span class="note">${esc(a.note)} Certainty ${Math.round(a.cf * 100)}%.</span></span><button class="btn secondary" data-change="${esc(a.key)}">Answer this</button></li>`).join("")}</ul>
        </section>` : ""}

        ${r.checks && r.checks.length ? `<section class="result-section">
          <h2>Answers I double-checked</h2>
          <ul class="assumed">${r.checks.map((c) => `<li><span>${esc(c.text)}<span class="note">${c.confirmed ? "You confirmed both answers are correct" : "Not confirmed"}. Rule ${esc(c.rule)}.</span></span></li>`).join("")}</ul>
        </section>` : ""}

        <section class="result-section">
          <h2>Did this help you decide?</h2>
          <div class="feedback" style="margin-top:.6rem">
            <button class="btn secondary" data-fb="yes">Yes, it helped</button>
            <button class="btn secondary" data-fb="no">Not really</button>
            <input type="text" id="fb-comment" placeholder="What would make it more useful? (optional)" aria-label="Optional comment">
          </div>
          <p class="status-line" id="fb-msg" role="status"></p>
        </section>

        <div class="restart">
          <button class="btn secondary" id="prev">Go back one question</button>
          <button class="btn plain" id="restart">Start again with other schools</button>
        </div>

        <details class="engine"><summary>Look inside the inference engine</summary>
          <label class="hint" style="display:flex;gap:.5rem;align-items:center;margin-top:.6rem">CLIPS agenda strategy
            <select data-strategy="engine">${S.meta.strategies.engine.map((v) => `<option value="${v}" ${S.strategy.engine === v ? "selected" : ""}>${esc(LABELS.engine[v])}</option>`).join("")}</select>
          </label>
          ${engineDetails(r.engine).replace(/^<details class="engine"><summary>[^<]*<\/summary>/, "").replace(/<\/details>$/, "")}
        </details>
      </div>
    </article>`;

  $$("[data-rank]").forEach((b) => b.addEventListener("click", () => { S.strategy.ranking = b.dataset.rank; step(); }));
  $$("select[data-strategy]").forEach((sel) => sel.addEventListener("change", () => { S.strategy[sel.dataset.strategy] = sel.value; step(); }));
  $$("[data-change]").forEach((b) => b.addEventListener("click", () => forget(b.dataset.change)));
  $$("[data-todo]").forEach((c) => c.addEventListener("change", () => { S.todo[r.advice[c.dataset.todo].text] = c.checked; }));
  $("#prev").addEventListener("click", previous);
  $("#restart").addEventListener("click", () => { S.selected = []; S.answers = {}; S.order = []; S.history = {}; renderSetup(); window.scrollTo(0, 0); });
  $$("[data-fb]").forEach((b) => b.addEventListener("click", async () => {
    const msg = $("#fb-msg");
    try {
      await api("/api/feedback", { helpful: b.dataset.fb, comment: $("#fb-comment").value, selected: S.selected });
      msg.className = "status-line ok"; msg.textContent = "Thank you. Your feedback was saved.";
    } catch (e) { msg.className = "status-line bad"; msg.textContent = e.message; }
  }));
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

function markRow(s, i) {
  const o = s.options[0];
  const others = s.options.slice(1);
  const sure = o.confidence >= 0.999 ? "Every detail used here was known." : `Some details were estimated, so treat this as a rough guide (confidence ${pct(o.confidence)}).`;
  return `<li class="mark-row">
    <span class="rank" aria-label="Rank ${i + 1}">${i + 1}</span>
    <div>
      <div class="mark-school">${esc(s.name)}</div>
      <div class="mark-way">Best way in: <b>${esc(LABELS.wayShort[o.category])}</b>, as ${esc(LABELS.way[o.category])}</div>
      <div class="mark-detail">${o.marks} marks out of 100. ${cutoffText(o)} Your ${ordinal(s.preference)} choice. ${sure}</div>
    </div>
    ${circled(o.chance, 0.15 + i * 0.2)}
    <details class="workings"><summary>How this was worked out</summary>
      <div class="workings-body">${workings(s, o)}
        ${others.length ? `<h3>Other ways in</h3><ul class="other-ways">${others.map((x) => `<li>${esc(LABELS.wayShort[x.category])}: ${x.marks} marks against a cut-off of ${x.cutoff}, about ${pct(x.chance)} chance.
          <details><summary>Show the marks</summary>${workings(s, x)}</details></li>`).join("")}</ul>` : ""}
      </div>
    </details>
  </li>`;
}

function cutoffText(o) {
  return o.raw_cutoff !== o.cutoff
    ? `Last year's cut-off was ${o.raw_cutoff}; I expect about ${o.cutoff} this year.`
    : `Last year's cut-off was ${o.cutoff}.`;
}

function times(x) {
  return x >= 1 ? `${+x.toFixed(2)} times more` : `${+(1 / x).toFixed(1)} times less`;
}

function workings(s, o) {
  const above = o.margin >= 0;
  const heur = o.heuristics || [];
  return `<h3>Marks as ${esc(LABELS.way[o.category])}</h3>
    <table><thead><tr><th scope="col">Reason</th><th scope="col" class="num">Marks</th></tr></thead><tbody>
      ${o.components.map((c) => `<tr><td>${esc(c.text)}<span class="rule-line">Rule ${esc(c.rule)}${c.cf < 1 ? `, estimated (certainty ${Math.round(c.cf * 100)}%)` : ""}</span></td><td class="num">${c.points} of ${c.max}</td></tr>`).join("")}
      <tr class="total"><td>Total</td><td class="num">${o.marks} of 100</td></tr>
    </tbody></table>
    ${heur.length ? `<h3>Rules of thumb used</h3>
    <ul class="thumbs">${heur.map((h) => `<li>${esc(h.text)} <span class="rule-ref">Rule ${esc(h.rule)}, ${esc(h.effect)}</span></li>`).join("")}</ul>` : ""}
    <h3>Chance of admission</h3>
    <div class="sum">
      <p>Last year about ${o.cat_applicants.toLocaleString()} families applied for ${o.cat_places} places in this category, so a typical applicant had a ${pct(o.prior)} chance.</p>
      <p>Your marks are ${Math.abs(o.margin)} ${above ? "above" : "below"} the ${o.raw_cutoff !== o.cutoff ? "expected" : "last"} cut-off of ${o.cutoff} (rule ${esc(o.evidence_rule)}). By Bayes' theorem this makes admission ${times(o.base_lr)} likely than for a typical applicant${o.adj_factor !== 1 ? `, and the rules of thumb above change that by ×${o.adj_factor}` : ""}. That gives about ${pct(o.chance)}.</p>
      <p>The least certain detail used has certainty ${pct(o.confidence)} (MYCIN), so the overall certainty is ${pct(o.chance)} × ${pct(o.confidence)} = ${o.cf.toFixed(2)}.</p>
    </div>`;
}

function struckRow(s) {
  return `<li class="mark-row struck">
    <span class="rank" aria-hidden="true">–</span>
    <div><div class="mark-school">${esc(s.name)}</div><div class="reason">${esc(s.ineligible_reason)}</div><div class="rule-ref">Rule ${esc(s.ineligible_rule)}</div></div>
  </li>`;
}

/* ------------------------------------------------------------ knowledge base */
let KB = null;
async function loadKb() {
  KB = await api("/api/kb");
  $("#rule-count").textContent = `${KB.rules.length} rules`;
  $("#kb-file").innerHTML = KB.files.map((f) => `<option>${esc(f)}</option>`).join("");
  await loadKbFile();
  renderRules();
  runCheck();
  $("#csv-editor").value = (await api("/api/data/schools")).content;
  const fb = await api("/api/feedback");
  $("#feedback-list").innerHTML = fb.rows.length
    ? `<table class="rule-table"><thead><tr><th>When</th><th>Helped?</th><th>Schools</th><th>Comment</th></tr></thead><tbody>${fb.rows.slice(-20).reverse().map((r) => `<tr><td>${esc(r.time.replace("T", " "))}</td><td>${esc(r.helpful)}</td><td>${esc(r.schools)}</td><td>${esc(r.comment)}</td></tr>`).join("")}</tbody></table>`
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
  $("#rule-rows").innerHTML = rows.map((r) => `<tr data-name="${esc(r.name)}" tabindex="0"><td class="name">${esc(r.name)}</td><td>${esc(r.doc)}</td><td class="rule-ref">${esc(r.module_file)}</td><td>${r.salience}</td></tr>`).join("")
    || `<tr><td colspan="4" class="hint">No rule matches "${esc(term)}".</td></tr>`;
  $$("#rule-rows tr[data-name]").forEach((tr) => {
    const show = () => { const pre = $("#rule-source"); pre.hidden = false; pre.textContent = KB.rules.find((x) => x.name === tr.dataset.name).source; };
    tr.addEventListener("click", show);
    tr.addEventListener("keydown", (e) => { if (e.key === "Enter") show(); });
  });
}

async function runCheck() {
  const { issues } = await api("/api/kb/check");
  $("#kb-issues").innerHTML = issues.map((i) => `<li class="${esc(i.level)}">${esc(i.text)}</li>`).join("");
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

init().catch((e) => { view().innerHTML = `<div class="red-pen" role="alert"><h2>The advisor couldn't start</h2><p>${esc(e.message)} Check that the server is running, then reload the page.</p></div>`; });
