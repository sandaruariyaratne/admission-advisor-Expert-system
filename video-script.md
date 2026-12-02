# Video script — Grade 1 School Admission Advisor (about 4 minutes)

**Spoken words:** about 540 (3 min 50 s at a calm 140 words a minute). Dropping the optional Part 3e saves about 10 seconds.
**Format:** screen recording of the app with your voice. Your face in a corner is optional.
The title slide shows the module (CM3610 Expert Systems), your name (Y S D Ariyarathna) and index number (235507G).

---

## Before you record (5 minutes of setup)

1. Restart the app so it has the latest changes, then open it:
   `cd grade1-es` → `.venv/bin/python app.py` → open http://127.0.0.1:5050
2. Browser at full screen, zoom 110–125% so the text is readable in the video. Close other tabs.
3. Do one practice run of the demo below, then reload the page so you start clean.
4. Have the answers in this script on paper next to you (the **Demo answers** box).
5. Record in parts (one per section below). It is easier to redo one part than the whole video.
6. In editing, **speed up** the stretch of routine questions in Part 3 (marked ⏩), so the demo fits.

---

## Part 1 — Introduction · 0:00–0:35

**Screen:** home page, top. Let the animation play (sun, clouds, the waving child).

> Hello, I'm **Y S D Ariyarathna**, index number **235507G**, and this is my expert
> system for **CM3610 Expert Systems**.
>
> In Sri Lanka, getting a child into a good government school for Grade 1 is one of
> the most stressful decisions a family makes. Parents must understand a long
> Ministry circular: six admission categories, marks for the electoral register,
> documents and distance. Expert advice is scarce, so I captured it in an expert
> system: the **Grade 1 Admission Advisor**.

---

## Part 2 — Why an expert system, and the shell · 0:35–1:10

**Screen:** scroll slowly through the home page: "Four friendly steps", then the six admission categories.

> It suits an expert system: the knowledge is in rules, parents often have
> **incomplete information**, there are **alternative solutions**, the answer is
> **uncertain**, and parents need an **explanation**.
>
> I compared several shells: Crystal, Leonardo, Flex, Jess and **CLIPS**. I chose
> CLIPS: it is free, has a strong inference engine with agenda strategies, and
> connects to a web page through Python.

**Screen:** click **How it works**. Point to "Three parts, kept apart".

> The three parts are kept separate: the web page is the user interface, CLIPS is
> the **inference engine**, and the **knowledge base** is 84 rules plus the school
> data. The problem-solving rules never mention schools, so they are reusable. It
> is rules only: no machine learning, no language model.

---

## Part 3 — Demo · 1:10–3:25

### 3a. Choose schools · 1:10–1:25

**Screen:** click **Advisor**. Add **Lakpura National College**, **Seethawaka Central College** and **Thilakaratne Primary School**. Point to "How should I ask questions?" and "How should I rank the schools?". Click **Start the questions**.

> I'm a parent in Colombo choosing three schools. Here I can choose the
> problem-solving strategy: ask the most important questions first, or the easiest
> first. That is **conflict resolution** when several questions are possible.

### 3b. The system asks the questions · 1:25–2:05

**Screen:** first question (date of birth). Point to the dark **Why I'm asking** card with the owl and the chain: Goal → Needs → Rule → Ask.

> The system asks the questions, one at a time, and only the ones it needs. This is
> **backward chaining**: the goal "can this child apply?" needs the date of birth,
> so it asks for it. Every question says **why** it is asked: here, rule EL1 on age.

**Screen:** enter the date, then Boy, Sinhala. When asked if a parent studied at Lakpura, click **Yes**.
⏩ Speed up the next few questions in editing.

> Because the father studied at Lakpura, it will later ask past-pupil questions,
> but only for that school.

**Screen:** at "In how many of the last 5 years was a parent registered…", click **I'm not sure**. Point to the note under the button.

> Parents often don't know everything. When I say "I'm not sure", the system
> **handles missing information**: here it assumes a typical value, 3 years, and
> lowers its certainty.

**Screen:** at "What document proves your residence…", click **I'm not sure**. The next question is the easier "Does the house belong to you or your spouse?" Point to it.

> For other questions it does something different: it asks an **easier question**
> instead. And on the right, "What I know so far" shows every fact, so I can
> change an answer at any time.

⏩ Answer the rest quickly (see the **Demo answers** box).

### 3c. Results: alternatives and uncertainty · 2:05–2:45

**Screen:** results page. Let the big ring fill. Point to the ranked cards, the marks bar with the cut-off line, and the "Also checked:" line under Lakpura.

> My best chance is Lakpura, as a past pupil's child. The system tried **every
> category for every school**: these are **alternative solutions**.
>
> Each result has a **certainty**. Bayes' theorem combines the competition with my
> margin over last year's cut-off. MYCIN certainty factors lower it when an answer
> was assumed, and combine the schools into one overall chance.

**Screen:** click **My preference**, then **Least competition** in the ranking switch.

> If I change the ranking strategy, the order changes but the conclusions stay the
> same. That is conflict resolution between solutions.

**Screen:** scroll to **Before you apply** and **Details I estimated**.

> It also gives recommendations, and lists what it estimated so I can answer it.

### 3d. Explanation: HOW · 2:45–3:10

**Screen:** scroll up, click **How this was worked out →** on Lakpura. Scroll down the 7 steps slowly.

> And it explains **how** it decided, step by step: eligibility, categories, the
> marks from each rule, the cut-off, Bayes and MYCIN, and the rules that fired.

### 3e. Red flags · 3:10–3:25 (optional: cut if you are over time)

**Screen:** start again, choose only Lakpura (a boys' school), answer a girl's details.

> The highest-priority rules are red flags. A girl can't apply to a boys' school, so
> the system stops early instead of asking twenty questions.

---

## Part 4 — Knowledge maintenance · 3:25–3:45

**Screen:** click **Knowledge base**. Click **Run the check**, then open **Mark scheme** and point to the setting cards.

> When next year's circular comes out, the administrator updates the marks here,
> without touching the inference engine. Everything is checked before it is saved.

---

## Part 5 — Closing · 3:45–4:00

**Screen:** back to the home page.

> So the advisor asks the questions, resolves conflicts, handles incomplete
> information, gives alternatives, measures uncertainty and explains itself, for a
> real local problem. The marks and schools are illustrative samples. Thank you.

---

## Demo answers (keep next to you while recording)

| Question | Answer |
|---|---|
| Schools | Lakpura National College, Seethawaka Central College, Thilakaratne Primary School (in this order) |
| Date of birth | 15 June 2021 |
| Boy or girl | Boy |
| Medium | Sinhala |
| Parent studied at Thilakaratne / Seethawaka | No / No |
| Parent studied at **Lakpura** | **Yes** |
| Brother or sister at each school | No |
| Lived abroad | No |
| Parent's job | None of these |
| Schools closer than Thilakaratne | **I'm not sure** |
| Schools closer than Seethawaka | 0 |
| Years on the electoral register | **I'm not sure** (shows "assume") |
| Schools closer than Lakpura | 2 |
| Parent sat A/L at Lakpura | Yes |
| Document proving residence | **I'm not sure** (shows "ask an easier question") |
| Does the house belong to you | Yes |
| Years the parent studied at Lakpura | 13 |
| Past pupils' association | Yes |
| Highest achievement | National / international |
| Other address documents | 3 |

The questions may come in a slightly different order. Answer by what is asked.
Expected result: **Lakpura first, as a past pupil**, with an overall chance of about 95%.

## Characteristics checklist (each one is shown on screen)

| Characteristic (lecture) | Where in the video |
|---|---|
| UI, inference engine, knowledge base kept separate | Part 2, How it works |
| Domain vs problem-solving knowledge | Part 2 |
| System asks the questions (backward chaining) | 3b |
| Conflict set and conflict resolution | 3a (question strategy), 3c (ranking switch) |
| Missing / incomplete information | 3b, "I'm not sure" twice |
| Alternative solutions | 3c, "Also checked" |
| Uncertainty (Bayes + MYCIN) | 3c |
| Explanations: WHY and HOW | 3b (why card), 3d (how page) |
| Recommendations, not only answers | 3c, Before you apply |
| Red flags / stopping early | 3e |
| Knowledge maintenance | Part 4 |
| Local context | Part 1 |
