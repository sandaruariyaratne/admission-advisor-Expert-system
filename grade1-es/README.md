# Grade 1 School Admission Advisor — a rule-based expert system (CLIPS)

Parents answer questions; the expert system tells them which government schools
are realistic for Grade 1, under which admission category to apply, the
estimated marks and chance of admission, and **why**.

* **Shell:** CLIPS 6.4 (via `clipspy`). The CLIPS inference engine does all reasoning.
* **Knowledge base:** `kb/*.clp` (rules + facts) and `data/schools.csv` (school data, converted to facts by a parser).
* **User interface:** web page served by Flask. The UI is the client; the engine and knowledge base run on the server.
* **Rules only:** no machine learning and no LLM.

> The mark scheme follows the structure of the Ministry of Education Grade 1
> admission circular, but the numbers and the schools are **illustrative
> samples**. Update `kb/03_scheme.clp` and `data/schools.csv` from the official
> circular of the admission year.

## Run it

```bash
cd grade1-es
python3 -m venv .venv
.venv/bin/pip install clipspy flask pytest
.venv/bin/python app.py          # open http://127.0.0.1:5050
.venv/bin/python -m pytest -q    # 57 test cases
```

## Project structure

```
grade1-es/
  kb/
    01_templates.clp          fact templates + helper functions
    02_questions.clp          question bank + what to do on "I don't know"
    03_scheme.clp             mark scheme, quotas, Bayes likelihood ratios (editable)
    04_premises.clp           goal premises (knowledge for backward chaining)
    10_control.clp            domain-independent problem-solving rules
    20_goals_eligibility.clp  goals, eligibility, red flags
    25_consistency.clp        consistency checks: answers that contradict each other (CK1–CK4)
    30_category_marks.clp     marks rules for the 6 admission categories
    35_heuristics.clp         expert rules of thumb (H1–H6)
    40_certainty.clp          Bayes + MYCIN certainty
    50_ranking_advice.clp     ranking strategies + advice (forward chaining)
  data/schools.csv            dynamic knowledge (sample schools)
  engine.py                   bridge between the web app and CLIPS
  app.py                      Flask server (consultation + knowledge editor API)
  static/                     web interface (index.html, style.css, app.js)
  tests/                      test cases for each ES feature
  docs/heuristics.md          heuristic knowledge map + expert interview questions
  docs/design/                UI design mock-ups the interface follows
  legacy_ui/                  the previous, plainer interface (kept for reference)
  DEVELOPMENT.md              handoff notes for continuing development
```

## How each expert-system feature is implemented

| Feature (lecture) | Where |
|---|---|
| UI / inference engine / knowledge base separated | `static/` · CLIPS · `kb/` + `data/` |
| Domain vs problem-solving knowledge | `10_control.clp` never mentions schools; domain rules are in `20`–`50` |
| Rule-based knowledge (production system) | 83 CLIPS rules, MYCIN-style "conditions → conclusion with certainty" |
| Backward chaining (goal-driven questions) | Goals + premises → `BC1`, `BC2` create the questions that are needed |
| Forward chaining | Marks, certainty and advice rules fire from facts (`P*`, `CT*`, `AD*`) |
| System asks the questions | One question at a time, only those needed (e.g. past-pupil details only if a parent studied there) |
| Conflict set & conflict resolution | Questions: `QS1` critical-first, `QS2` simple-first, `QS3` CLIPS agenda; ranking: `RK1`–`RK4`; CLIPS strategy (depth, breadth, …); salience bands (red flags first) |
| Incomplete information | "I don't know" → **assume** (`MI2`, `MI3`), **ignore** (`MI4`) or **ask** an easier question (`MI5`) |
| Alternative solutions | Every applicable category for every school is evaluated and ranked (`CT7`) |
| Uncertainty | Bayes' theorem (prior = category places ÷ applicants, likelihood ratio from the margin over last year's cut-off) + MYCIN (AND = minimum, CF = chance × confidence, parallel combination for "at least one school") |
| Explanations | **WHY**: rule + goal + reason for each question. **HOW**: rules that fired, marks, Bayes and MYCIN calculation |
| Heuristics and experience over theory | Expert rules of thumb `H1`–`H6` change the expected cut-off, the likelihood of admission and the advice (see `docs/heuristics.md`) |
| Checking answers for consistency | Domain rules `CK1`–`CK4` spot answers that contradict each other (e.g. 13 years at a school but no A/L there); control rule `CC1` asks the parent to confirm before anything else (`QS0`). If the parent chooses to change them, those questions are asked again straight away (`QS0b`). Confirmed answers can change the reasoning (`CK2b`) and add advice. Only answers the parent gave are checked, never assumed ones. |
| Input validation | Letters, decimals, out-of-range numbers, impossible and future dates are rejected with a clear message, in the browser and again on the server, and the parent stays on the same question |
| Recommendations, not exact answers | Advice rules `AD1`–`AD11` |
| Red flags | Age, boys'/girls' schools, medium, no proof of residence (`EL1`–`EL3`, `RF1`) |
| Static vs dynamic knowledge | Scheme rules vs `schools.csv` (places, applicants, cut-offs) |
| Knowledge maintenance | Knowledge base tab: mark-scheme form for all 64 settings (only the values in the rule files change), rule-file editor, school data, automatic re-validation, consistency check |
| Feedback | "Was this helpful?" stored in `data/feedback.csv` |

## Demo script (about 5 minutes)

1. **Choose schools:** Lakpura National College, Seethawaka Central College, Thilakaratne Primary School.
2. **Date of birth:** point to the **Why I'm asking** note in the red margin (rule `EL1-age` and its goal). Enter 2021-06-15.
3. Boy, Sinhala. Past pupil of **Lakpura → Yes**; others No. No siblings, no special job, not abroad.
4. Closer schools: Lakpura 2, Seethawaka 0, Thilakaratne **I'm not sure** (assumed from the school data).
5. Electoral register years: **I'm not sure** (assumed 3).
6. Residence document: **I'm not sure**. The system asks an easier question ("Does the house belong to you?") → Yes.
7. Past-pupil details: 13 years, A/L Yes, National, association Yes. Supporting documents: 3.
8. **Results:** Lakpura ranks first under **past pupil** (alternative: proximity, much lower). Open **How this was worked out** to show the rules, the Bayes calculation and MYCIN.
9. Click **Order by** → *My preference* / *Least competition*: same facts, different order (conflict resolution).
10. Show **Details I estimated** (tap **Answer this**), the **Before you apply** checklist, and **Look inside the inference engine** (conflict set + rules fired).
11. **Red flag:** new consultation with a girl choosing a boys' school, or a date of birth in 2022.
12. **Knowledge base tab:** run the check, open a rule, change a setting (e.g. `p-closer-deduction`) and rerun.
