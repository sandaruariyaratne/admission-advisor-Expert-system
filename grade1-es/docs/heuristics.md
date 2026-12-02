# Heuristic knowledge map — Grade 1 Admission Advisor

An expert system "uses heuristics and experience over theories" (lecture, slide 62).
The advisor's knowledge base has three kinds of knowledge:

| Kind | What it is | Where |
|---|---|---|
| Rule-book knowledge | What the admission circular says: categories, age limits, marks for each document, year and closer school. Exact, the same for everyone. | `kb/20_goals_eligibility.clp`, `kb/30_category_marks.clp`, `kb/03_scheme.clp` |
| **Heuristic knowledge** | Rules of thumb from experience: what usually happens at interviews, how cut-offs move, what a safe choice looks like. Not written in the circular. | `kb/35_heuristics.clp`, `kb/40_certainty.clp`, `kb/50_ranking_advice.clp`, `kb/02_questions.clp` |
| Problem-solving (control) heuristics | How the expert proceeds: critical thing first, simple thing first, don't ask what isn't needed. Domain-independent. | `kb/10_control.clp`, salience values |

The rule-book part alone would only be a marks calculator. The heuristics are what turn it
into an expert's judgement, as the example below shows.

## Worked example: why the heuristics matter

A family applies to Lakpura National College (about 11 applicants per place) under the
proximity category with 93 marks. Last year's cut-off was 92.

| | Rule book only | With heuristics |
|---|---|---|
| Cut-off used | 92 | **94** (H1: cut-offs at popular schools rise) |
| Margin | +1, "just above" (CT3) | −1, "borderline" (CT4) |
| Likelihood ratio | ×10 | ×1.5 |
| Chance of admission | about 45% | **about 11%** |
| Advice | — | H5: add a safe school. H6: don't rely on this first choice. |

## 1. Expert heuristics (new module `kb/35_heuristics.clp`)

Status: **candidates**. Written from general knowledge of the admission process; confirm
or adjust each one in the knowledge-acquisition interview, then edit the settings at the top
of the file. The question to ask the expert is in the last column.

| ID | Heuristic (rule of thumb) | When it applies | Effect on reasoning | Setting(s) | Question for the expert |
|---|---|---|---|---|---|
| H1 | Cut-offs at very popular schools usually rise each year, so plan for a higher cut-off than last year's. | School has ≥ 8 applicants per place | Expected cut-off = last year's + 2 | `h1-popular-ratio` 8, `h1-cutoff-rise` 2 | "At popular schools, how much does the cut-off usually change from one year to the next? Up or down?" |
| H2 | Proximity applications on rented or unproven addresses are inspected closely and often rejected. | Proximity category; proof of residence is an informal rental, none, or an unconfirmed deed | Likelihood × 0.7 | `h2-weak-address-factor` 0.7 | "How often are rented addresses rejected after the field inspection, compared with deeds?" |
| H3 | A very short time on the electoral register looks like a move made for admission. | Proximity category; parent **said** ≤ 2 years (not assumed) | Likelihood × 0.6 | `h3-short-register-years` 2, `h3-short-register-factor` 0.6 | "Do boards treat recently registered families differently? From how many years is it considered normal?" |
| H4 | Interview boards favour parents with a long, active connection to the school. | Past-pupil category; parent studied ≥ 10 years, sat the A/L there and is active in the association | Likelihood × 1.3 | `h4-strong-pp-years` 10, `h4-strong-pp-factor` 1.3 | "Among past-pupil applicants with similar marks, who tends to be selected?" |
| H5 | Families who succeed usually also apply to one school where they are clearly above the cut-off. | No school reaches 70% certainty | Advice: add a safe school | `h5-safe-cf` 0.7 | "What do you advise parents whose chances everywhere are uncertain?" |
| H6 | Don't rely on a first choice that is very unlikely when another school is realistic. | First choice < 20% certainty and another school ≥ 50% | Advice: prepare the realistic school's application just as carefully | `h6-unlikely-cf` 0.2, `h6-realistic-cf` 0.5 | "What mistakes do parents make when choosing which schools to apply to?" |

## 2. Heuristics already in the reasoning

| ID | Heuristic | Effect | Where |
|---|---|---|---|
| CT2–CT5 | How far your marks are from the cut-off tells you how likely admission is: 10+ above is strong; 0–10 above is moderate; up to 5 below is borderline (cut-offs move); further below is unlikely. | Likelihood ratios 40, 10, 1.5, 0.2 | `kb/40_certainty.clp`, `kb/03_scheme.clp` |
| MI2 | A parent who isn't sure has typically been registered about 3 years. | Assumed value 3, certainty 0.6 | `kb/02_questions.clp` |
| MI3 | If you don't know how many schools are closer, use the usual number for the school's area. | Assumed from `typical_closer`, certainty 0.5 | `kb/02_questions.clp`, `data/schools.csv` |
| MI4 | Unknown extras (achievements, association, extra documents) earn nothing, but make the estimate less certain. | No marks, certainty 0.8 | `kb/02_questions.clp` |
| P2b | If you don't know your proof of residence but own the house, count it as an unconfirmed ownership document. | 5 of 10 marks, certainty 0.7 | `kb/30_category_marks.clp` |
| AD1 | A school at 60%+ certainty is a strong option. | Advice | `kb/50_ranking_advice.clp` |
| AD2 | If another category beats proximity, apply under that one. | Advice | `kb/50_ranking_advice.clp` |
| AD3 | If your chance of getting any chosen school is under 50%, add a less competitive backup. | Advice | `kb/50_ranking_advice.clp` |
| AD10 | With 3+ schools closer to home, a nearer school is a safer proximity choice. | Advice | `kb/50_ranking_advice.clp` |

## 3. Problem-solving heuristics (control knowledge)

These match the strategies listed in the lecture (slides 60 and 85).

| ID | Heuristic | Where |
|---|---|---|
| Salience 60 (EL1–EL3, RF1) | Critical thing first: check eligibility and red flags before anything else, so an ineligible child isn't asked 20 questions. | `kb/20_goals_eligibility.clp` |
| QS1 | Most critical question first. | `kb/10_control.clp` |
| QS2 | Simplest question first. | `kb/10_control.clp` |
| BC1, BC2, G2–G5 | Don't ask what isn't needed: category questions only appear when the category applies. | `kb/10_control.clp`, `kb/20_goals_eligibility.clp` |
| RK1–RK4 | Order the alternatives by certainty, the parent's preference, least competition or nearest school. | `kb/50_ranking_advice.clp` |

## 4. Consistency (plausibility) knowledge

An expert notices answers that don't fit together and checks them before relying on them.
These rules (`kb/25_consistency.clp`) only look at answers the parent **gave**; values the
system assumed are never questioned. When one fires, the domain-independent control rule
`CC1` asks the parent to confirm, and `QS0` makes sure that question comes before anything
new, whatever the question strategy. The parent can confirm both answers or change them
(the related questions are then asked again).

| ID | Contradiction spotted | If the parent confirms | Question for the expert |
|---|---|---|---|
| CK1 | Parent studied 12+ years at the school but did not sit the A/L there | Advice: bring the school leaving certificate (CK1b) | "Do boards question past pupils who left before the A/L? How many years do they expect?" |
| CK2 | Child lived abroad 2+ years, yet a parent was on the register here all 5 years | Proximity likelihood × 0.8 (CK2b); advice to bring proof the address was kept (CK2c) | "How do boards treat families who stayed registered while abroad?" |
| CK3 | Parent "transferred to this area" but the previous workplace was under 10 km away | Advice: bring the transfer letter; may not qualify (CK3b) | "What transfer distance do boards accept for the transferred-officer category?" |
| CK4 | 3+ years on the register but no deed, lease or other address document | Advice: collect address documents (CK4b) | "Is registration on its own ever accepted as proof of residence?" |

## Knowledge acquisition plan

1. Interview one experienced person for about 15 minutes: a principal, an admission
   interview-board member, or a teacher who advises parents each year.
2. Ask the questions in the last column of section 1, and ask whether the CT2–CT5 margin
   bands match their experience.
3. Record each answer (who, when, what they said). Update the settings in
   `kb/35_heuristics.clp` and `kb/03_scheme.clp` to match.
4. Run the knowledge base check (Knowledge base tab) and the tests
   (`.venv/bin/python -m pytest -q`) after each change.
