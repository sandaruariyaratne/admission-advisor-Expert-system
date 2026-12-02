# Development handoff — Grade 1 Admission Advisor

Read this before you change anything. It is written so that any developer or AI
coding tool can continue the work without the original chat.

## 1. What the project is

A **rule-based expert system** (CLIPS 6.4 via `clipspy`) for a university Expert
Systems assignment. Sri Lankan parents answer questions; the system ranks Grade 1
schools, picks the best admission category for each, estimates marks and the
chance of admission (Bayes + MYCIN), and explains WHY it asks and HOW it decided.

Hard rules for this project:

* **Rules only.** No LLM, no machine learning, anywhere — not even for text input.
* Knowledge stays in `kb/*.clp` and `data/schools.csv`, separate from the engine
  (`engine.py`) and the UI (`static/`).
* `kb/10_control.clp` is domain-independent problem-solving knowledge. Never put
  school-specific logic there.
* The mark scheme and the schools are illustrative samples (fictional schools).

## 2. Current state (update this section when you stop)

| Part | State |
|---|---|
| Knowledge base `kb/` (11 files, 83 rules) | Done, tested |
| `engine.py` (CLIPS bridge) | Done, tested |
| `app.py` (Flask JSON API) | Done, tested |
| `tests/test_expert_system.py` | 57 tests, all passing |
| **UI redesign in `static/`** | **Done and tested in the browser (2 Dec 2026). Optional extras in section 6.** |
| Old UI (working, plain "notebook" look) | Saved in `legacy_ui/` for reference. To go back: copy its 3 files into `static/` |
| `app.py` change for the new UI | `GET /api/schools` now also returns `quotas` (share of places per category, from `kb/03_scheme.clp`) for the home page |

Note: a server that was started before this change must be restarted to send
`quotas` (without it the home page simply hides the share-of-places bars).

## 3. Run it

```bash
cd grade1-es
python3 -m venv .venv                       # already exists
.venv/bin/pip install clipspy flask pytest  # already installed
.venv/bin/python app.py                     # http://127.0.0.1:5050
.venv/bin/python -m pytest -q               # must stay 57 passed
```

## 4. Architecture

```
browser (static/index.html + app.js + style.css)   <- the UI, no reasoning here
   │  fetch JSON
Flask app.py  ──>  engine.py  ──>  CLIPS environment
                                   loads kb/*.clp + facts parsed from data/schools.csv
```

The UI is **stateless on the server**: every step the browser sends ALL answers so
far, the server builds a fresh CLIPS environment, runs it, and returns either the
next question or the results.

### API contract (do not change shapes without updating the UI and tests)

`GET /api/schools` →
`{schools:[{id,name,district,gender:"boys|girls|mixed",media:["sinhala","tamil"],places,applicants,typical_closer,cut_*...}], admission_year, strategies:{questions:[...],ranking:[...],engine:[...]}, categories:{proximity:"...",...}}`

`POST /api/consult` body
`{selected:["S01",...] (max 4, preference order), answers:{"attr@school": value}, strategy:{questions,ranking,engine}, ask_first:[keys]}`

* Answer keys: `"child-dob@global"`, `"pp@S01"`. Values are strings: `"yes"/"no"`,
  a choice value, a number as text, a date `YYYY-MM-DD`, or `"unknown"` ("I don't know").
* Strategies: questions `critical-first|simple-first|engine-order`; ranking
  `highest-chance|my-preference|least-competition|nearest-first`; engine
  `depth|breadth|simplicity|complexity|lex|mea`.

Response when a question is needed:
```
{status:"question",
 question:{key, attr, school, text, help, type:"date|yesno|choice|number", min, max,
           choices:[{value,label}], allow_unknown, unknown_policy, detail, related:[keys]},
 why:{rule, goal, for_school, reason},
 open_questions, answered, engine:{conflict_set_at_start:[...], rules_fired, firing_log:[...], strategy}}
```
* Consistency questions (`attr` starts with `chk-`) have choices `correct` / `change`.
  If the user picks `change`, the UI must delete the answers listed in
  `question.related` and send them back in `ask_first` (see `changeAnswers()`).
* A 400 response `{error}` means the answer was rejected: undo it, show the
  message, ask the same question again (see `answer()` in `app.js`).

Response with results:
```
{status:"result",
 schools:[{id,name,district,preference,eligible,ineligible_reason,ineligible_rule,
           best_category,cf,rank,rank_value,rank_basis,
           options:[{category,label,marks,cutoff,raw_cutoff,margin,base_lr,adj_factor,lr,
                     heuristics:[{rule,text,effect}],cat_places,cat_applicants,prior,
                     chance,confidence,cf,evidence_rule,evidence_text,
                     components:[{rule,points,max,cf,text}]}]}],   // already ranked by the engine
 overall_cf, advice:[{rule,text,priority}], flags:[{rule,severity,text}],
 assumptions:[{attr,key,school,status,value,cf,note}], checks:[{rule,text,confirmed}],
 not_eligible_at_all, engine:{...}}
```

Mark-scheme form: `GET /api/kb/config` → `{entries:[{name,value,file,section,comment}]}` (every
numeric `(config ...)` fact inside a `deffacts`, from `03_scheme.clp` and `35_heuristics.clp`);
`POST /api/kb/config` `{values:{name:"number"}}` → rewrites only those values in place
(`engine.update_config`), re-checks the whole knowledge base in a temp copy, keeps a `.bak`,
returns `{saved, changed, issues}`; 400 `{error}` for an unknown name or a non-number.
`(config ...)` patterns inside rules (e.g. `(value ?y)` in EL1) are never touched.

Knowledge editor: `GET /api/kb` (rules + files), `GET /api/kb/check`,
`GET|POST /api/kb/file?name=`, `GET|POST /api/data/schools`, `GET|POST /api/feedback`.

## 5. Design to implement

Approved mock-ups (HTML, open in a browser or read the markup):
`docs/design/` — also on the design canvas the student made with Claude.

| File | Screen |
|---|---|
| `Main.dc.html` | Welcome / landing page with animated school illustration |
| `Schools.dc.html` | Choose schools (cards, district filter, "Your list", strategies) |
| `Consult.dc.html` | One question at a time, big answer tiles, "I don't know", WHY panel with owl "Guru", facts-so-far panel |
| `Results.dc.html` | Overall chance ring, ranked school cards with chance rings + marks-vs-cut-off bar, rank switch, advice cards |
| `Explain.dc.html` | HOW: 7-step timeline (eligibility → categories → marks → cut-off → Bayes → MYCIN → best category) |
| `Admin.dc.html` | Knowledge editor look (sidebar tabs, cards, tables) |

The `.dc.html` files use a small template syntax (`{{hole}}`, `<sc-for>`, `<sc-if>`)
— treat them as visual reference; the real UI is plain HTML/CSS/JS.

Design tokens:

| Token | Value |
|---|---|
| Ink (text) | `#13233F` · muted `#4A5873` |
| Background | `#F5F8FD` · cards `#FFFFFF` · lines `#E2E8F3` |
| Marigold (accent) | `#F4A51C` (text on it: ink) · soft `#FFF1D6` · dark text `#7A4700` |
| Teal (success) | `#0E7C70` · soft `#DDF3EF` · dark text `#0A5F56` |
| Blue (info) | `#2B63D9` · soft `#E6EEFF` · dark text `#1D4AAE` |
| Coral (warning/roof) | `#E0533D` · soft `#FDE3DE` · dark text `#9A2A19` |
| Fonts | Headings **Baloo 2** 700–800, body **Nunito** 400–800 (Google Fonts) |
| Radius | cards 24–30px, buttons pill (999px), tiles 22px |
| Motion | fade-up on entry, drifting clouds, bobbing child, rotating sun, ring gauges that fill, bars that grow; all disabled under `prefers-reduced-motion` |

Rules for the UI: real `<button>`/`<a>`/`<input>` + `<label>`; touch targets ≥ 44px;
text contrast ≥ 4.5:1; no emoji icons (inline SVG); works at phone width.

## 6. UI redesign — task list

Approach: keep the logic of the old `app.js` (state `S`, `api()`, `step()`,
`answer()`, `forget()`, `changeAnswers()`, `previous()`, KB editor functions) and
replace the markup it renders plus `style.css` and `index.html`.

- [x] `static/index.html` — new shell: header (logo, stepper, nav: Advisor / How it works / Knowledge base), 4 panels
- [x] `static/style.css` — design tokens, components, animations, phone layout, reduced-motion
- [x] Home view (from `Main.dc.html`): animated school illustration, 4 steps, 6 category cards with real quotas, WHY/HOW band
- [x] Schools view: illustrated cards, district chips, max 4 schools, "Your list", question strategy, ranking strategy, CLIPS agenda in "Advanced"
- [x] Question view: progress bar, Yes/No tiles, choice list, number tiles (ranges ≤ 10) or input, date input, "I'm not sure" + policy note, WHY card with owl and backward-chaining chain, "What I know so far" with Change, consistency questions (`change` → `changeAnswers`), client + server validation, back button, engine details
- [x] Results view: overall ring (`overall_cf`) + confetti, red flags, ranked cards (ring = `options[0].cf`, marks bar with cut-off marker, best category, other categories), not-eligible cards, rank switch, advice cards with checkboxes, estimated details with "Answer this", double-checked answers, feedback, engine details with agenda selector
- [x] Explain view (HOW) per school and per category: 7-step timeline (eligibility, categories, stacked marks bar, cut-off + heuristics, Bayes prior → odds → chance, MYCIN, best category), facts used, rules fired (from the firing log)
- [x] Knowledge base view restyled (admin layout): check, rules table + source, file editor, CSV editor, feedback
- [x] How it works view restyled
- [x] Tested in the browser: full demo consultation (22 questions incl. "I'm not sure" and the MI5 easier follow-up) → results → HOW → knowledge base → how it works; no console errors; `pytest` 50 passed

Optional extras (not done):

- [ ] Language switch (Sinhala / Tamil / English) shown in the mock-up — needs translated question text in `kb/02_questions.clp` or a UI string table
- [x] Mark-scheme form (Knowledge base tab, "Mark scheme"): 64 settings in 11 groups with plain-language labels (`CONFIG_LABELS` in `app.js`), changed values highlighted, letters rejected, live 1.00 totals for the two share groups, Undo, Save. Tested in the browser: a save changed exactly one line of `03_scheme.clp`; saving the old value back restored the file byte for byte. A new setting added to a `deffacts` shows up automatically (label falls back to its `;` comment)
- [ ] Print / "Download report" button on the results page (e.g. `window.print()` + a print stylesheet)
- [x] Checked in the new UI: not-eligible run (girl choosing a boys' school → red flag + struck card), consistency check CK1 confirmed ("correct" → shown under "Answers I double-checked") and changed ("change" → the related questions are asked again at once)

## 7. Prompt to give the next tool

> Continue the Grade 1 Admission Advisor in `grade1-es/`. Read
> `DEVELOPMENT.md` first, then section 6's unchecked tasks (optional extras). Don't change `kb/`,
> `engine.py` or `app.py` unless a task needs it. Keep every feature of
> `legacy_ui/app.js`. Match the designs in `docs/design/`. Run the app and the
> tests when done, and update sections 2 and 6 of `DEVELOPMENT.md`.
