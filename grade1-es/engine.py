"""Bridge between the web app and the CLIPS expert system shell.

Every consultation step rebuilds a fresh CLIPS environment, loads the knowledge
base (kb/*.clp) and the school data (data/schools.csv, via a parser), asserts
the user's answers and runs the inference engine. The engine either selects the
next question to ask (backward chaining) or produces the final ranked
recommendations (forward chaining). All reasoning happens inside CLIPS; this
module only moves facts in and out.
"""
from __future__ import annotations

import csv
import datetime as dt
import glob
import os
import re

import clips

BASE = os.path.dirname(os.path.abspath(__file__))
KB_DIR = os.path.join(BASE, "kb")
SCHOOLS_CSV = os.path.join(BASE, "data", "schools.csv")

ENGINE_STRATEGIES = {
    "depth": clips.Strategy.DEPTH,
    "breadth": clips.Strategy.BREADTH,
    "simplicity": clips.Strategy.SIMPLICITY,
    "complexity": clips.Strategy.COMPLEXITY,
    "lex": clips.Strategy.LEX,
    "mea": clips.Strategy.MEA,
}
QUESTION_STRATEGIES = ("critical-first", "simple-first", "engine-order")
RANKING_STRATEGIES = ("highest-chance", "my-preference", "least-competition", "nearest-first")
CATEGORY_LABELS = {
    "proximity": "Proximity (residence)",
    "past-pupil": "Past pupil",
    "sibling": "Sibling",
    "staff": "Education staff",
    "officer": "Transferred officer",
    "abroad": "Returned from abroad",
}
SYMBOL_RE = re.compile(r"^[a-z][a-z0-9-]*$")


class TraceRouter(clips.Router):
    """Captures CLIPS 'watch rules' output: the order in which rules fired."""

    def __init__(self):
        super().__init__("trace-capture", 30)
        self.text = []

    def query(self, name):
        return name in ("stdout", "wtrace")

    def write(self, name, message):
        self.text.append(message)


def kb_files():
    return sorted(glob.glob(os.path.join(KB_DIR, "*.clp")))


def load_schools(path=SCHOOLS_CSV):
    """Parser: converts the CSV data source into school records."""
    schools = []
    with open(path, newline="", encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            schools.append({
                "id": row["id"].strip(),
                "name": row["name"].strip(),
                "district": row["district"].strip(),
                "gender": row["gender"].strip().lower(),
                "media": [m.strip().lower() for m in row["media"].split("|") if m.strip()],
                "places": int(row["places"]),
                "applicants": int(row["applicants"]),
                "typical_closer": int(row["typical_closer"]),
                "cutoffs": {
                    "proximity": int(row["cut_proximity"]),
                    "past-pupil": int(row["cut_past_pupil"]),
                    "sibling": int(row["cut_sibling"]),
                    "staff": int(row["cut_staff"]),
                    "officer": int(row["cut_officer"]),
                    "abroad": int(row["cut_abroad"]),
                },
            })
    return schools


def clips_string(text):
    return '"' + str(text).replace("\\", "\\\\").replace('"', '\\"') + '"'


def school_fact(s):
    c = s["cutoffs"]
    return (
        f'(school (id {s["id"]}) (name {clips_string(s["name"])}) (district {clips_string(s["district"])}) '
        f'(gender {s["gender"]}) (media {" ".join(s["media"])}) (places {s["places"]}) '
        f'(applicants {s["applicants"]}) (typical-closer {s["typical_closer"]}) '
        f'(cut-proximity {c["proximity"]}) (cut-past-pupil {c["past-pupil"]}) (cut-sibling {c["sibling"]}) '
        f'(cut-staff {c["staff"]}) (cut-officer {c["officer"]}) (cut-abroad {c["abroad"]}))'
    )


def build_environment(kb_paths=None, schools=None):
    env = clips.Environment()
    router = TraceRouter()
    env.add_router(router)
    for path in kb_paths or kb_files():
        env.load(path)
    env.reset()
    for s in schools if schools is not None else load_schools():
        env.assert_string(school_fact(s))
    return env, router


def py(value):
    """Convert a CLIPS value to plain Python."""
    if isinstance(value, (tuple, list)):
        return [py(v) for v in value]
    if isinstance(value, (int, float)):
        return value
    return str(value)


def facts_of(env, template):
    out = []
    for f in env.facts():
        if f.template.name == template:
            d = {k: py(v) for k, v in dict(f).items()}
            d["_index"] = f.index
            out.append(d)
    return out


class AnswerError(ValueError):
    pass


def question_bank(env):
    questions = {q["id"]: q for q in facts_of(env, "question")}
    for c in facts_of(env, "choice"):
        questions.get(c["q"], {}).setdefault("choices", []).append({"value": c["value"], "label": c["label"]})
    return questions


def encode_answer(question, raw):
    """Validate a user answer against the question bank and turn it into a CLIPS value."""
    raw = str(raw).strip().lower()
    if raw == "unknown":
        if question["unknown-policy"] == "none":
            raise AnswerError(f'"{question["id"]}" needs an answer')
        return "unknown"
    qtype = question["type"]
    if qtype == "date":
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", raw):
            raise AnswerError("Enter the date as year-month-day, for example 2021-06-15.")
        try:
            day = dt.date.fromisoformat(raw)
        except ValueError as exc:
            raise AnswerError(f"{raw} is not a real date. Check the day and month.") from exc
        if day > dt.date.today():
            raise AnswerError("The date of birth can't be in the future.")
        return str(day.year * 10000 + day.month * 100 + day.day)
    if qtype == "number":
        # Whole numbers only: "3" and "3.0" are fine; letters, "2.5" and "1e1" are not.
        m = re.fullmatch(r"(-?\d+)(?:\.0+)?", raw)
        if not m:
            if re.fullmatch(r"-?\d*\.\d+", raw):
                raise AnswerError(f'Enter a whole number, not a decimal: use a number from {question["min"]} to {question["max"]}.')
            raise AnswerError(f'Enter a number using digits only, from {question["min"]} to {question["max"]}.')
        n = int(m.group(1))
        if not question["min"] <= n <= question["max"]:
            raise AnswerError(f'Enter a number from {question["min"]} to {question["max"]}.')
        return str(n)
    if qtype == "yesno":
        if raw not in ("yes", "no"):
            raise AnswerError("Answer yes or no")
        return raw
    if qtype == "choice":
        allowed = {c["value"] for c in question.get("choices", [])}
        if raw not in allowed:
            raise AnswerError("Pick one of the listed options")
        return raw
    raise AnswerError("Unknown question type")


def consult(selected, answers, strategy=None, kb_paths=None, schools=None, ask_first=None):
    """Run one consultation step.

    selected:  list of school ids in order of preference.
    answers:   dict "attr@school" -> value ("global" for family-wide questions).
    strategy:  {"questions": ..., "ranking": ..., "engine": ...}
    ask_first: answer keys the user is correcting, to be asked again before anything else.
    """
    strategy = strategy or {}
    q_strategy = strategy.get("questions", "critical-first")
    r_strategy = strategy.get("ranking", "highest-chance")
    e_strategy = strategy.get("engine", "depth")
    if q_strategy not in QUESTION_STRATEGIES or r_strategy not in RANKING_STRATEGIES or e_strategy not in ENGINE_STRATEGIES:
        raise AnswerError("Unknown strategy")

    schools = schools if schools is not None else load_schools()
    by_id = {s["id"]: s for s in schools}
    selected = [s for s in selected if s in by_id]
    if not selected:
        raise AnswerError("Choose at least one school")

    env, router = build_environment(kb_paths, schools)
    env.strategy = ENGINE_STRATEGIES[e_strategy]
    questions = question_bank(env)

    env.assert_string(f"(strategy (questions {q_strategy}) (ranking {r_strategy}))")
    for pref, sid in enumerate(selected, start=1):
        env.assert_string(f"(selected (school {sid}) (preference {pref}))")

    for key, raw in answers.items():
        attr, _, school = key.partition("@")
        school = school or "global"
        if attr not in questions or (school != "global" and school not in selected):
            continue
        q = questions[attr]
        if (q["scope"] == "global") != (school == "global"):
            continue
        value = encode_answer(q, raw)
        if attr.startswith("chk-") and value == "change":
            continue   # the user is changing the contradicting answers, so the check stays open
        env.assert_string(f"(answer (attr {attr}) (school {school}) (value {value}))")

    for key in ask_first or []:
        attr, _, school = str(key).partition("@")
        if attr in questions and SYMBOL_RE.fullmatch(attr) and (school == "global" or school in selected):
            env.assert_string(f"(ask-first (attr {attr}) (school {school or 'global'}))")

    conflict_set = [str(a) for a in env.activations()]
    env.eval("(watch rules)")
    fired = env.run()
    firing_log = [line for line in "".join(router.text).splitlines() if line.startswith("FIRE")]

    engine_info = {
        "conflict_set_at_start": conflict_set,
        "rules_fired": fired,
        "firing_log": firing_log,
        "strategy": {"questions": q_strategy, "ranking": r_strategy, "engine": e_strategy},
    }

    pending = facts_of(env, "selected-question")
    if pending:
        sq = pending[0]
        q = questions[sq["attr"]]
        school_name = by_id[sq["for-school"]]["name"] if sq["for-school"] in by_id else None
        text = q["text"].replace("{school}", by_id[sq["school"]]["name"] if sq["school"] in by_id else "the school")
        conflict = next((c for c in facts_of(env, "conflict")
                         if c["check"] == sq["attr"] and c["school"] == sq["school"]), None)
        return {
            "status": "question",
            "question": {
                "key": f'{sq["attr"]}@{sq["school"]}',
                "attr": sq["attr"],
                "school": sq["school"],
                "text": text,
                "help": q["help"],
                "type": q["type"],
                "min": q["min"],
                "max": q["max"],
                "choices": q.get("choices", []),
                "allow_unknown": q["unknown-policy"] != "none",
                "unknown_policy": q["unknown-policy"],
                "detail": conflict["text"] if conflict else "",
                "related": list(conflict["related"]) if conflict else [],
            },
            "why": {
                "rule": sq["rule"],
                "goal": sq["goal"],
                "for_school": school_name,
                "reason": sq["reason"],
            },
            "open_questions": len(facts_of(env, "need")),
            "answered": len(answers),
            "engine": engine_info,
        }

    return {"status": "result", **collect_results(env, selected, by_id), "engine": engine_info}


def collect_results(env, selected, by_id):
    marks = facts_of(env, "marks")
    evidence = {(e["school"], e["category"]): e for e in facts_of(env, "evidence")}
    options = facts_of(env, "option")
    best = {b["school"]: b for b in facts_of(env, "best")}
    rank = {r["school"]: r for r in facts_of(env, "rank-key")}
    data = facts_of(env, "datum")
    cut_adj = facts_of(env, "cutoff-adjust")
    lr_adj = facts_of(env, "lr-adjust")

    ineligible = {}
    global_block = None
    for i in facts_of(env, "ineligible"):
        if i["school"] == "global":
            global_block = i
        else:
            ineligible[i["school"]] = i

    assumptions = [
        {"attr": d["attr"], "key": f'{d["attr"]}@{d["school"]}',
         "school": by_id[d["school"]]["name"] if d["school"] in by_id else None,
         "status": d["status"], "value": d["value"], "cf": d["cf"], "note": d["note"]}
        for d in data if d["status"] != "given"
    ]

    schools_out = []
    for pref, sid in enumerate(selected, start=1):
        s = by_id[sid]
        opts = []
        for o in sorted((o for o in options if o["school"] == sid), key=lambda o: -o["cf"]):
            cat = o["category"]
            ev = evidence.get((sid, cat), {})
            opts.append({
                "category": cat,
                "label": CATEGORY_LABELS.get(cat, cat),
                "marks": o["marks"],
                "cutoff": o["cutoff"],
                "raw_cutoff": o["raw-cutoff"],
                "margin": o["margin"],
                "base_lr": o["base-lr"],
                "adj_factor": round(o["adj-factor"], 3),
                "heuristics": [
                    {"rule": h["rule"], "text": h["text"], "effect": f'cut-off +{h["delta"]}'}
                    for h in cut_adj if h["school"] == sid
                ] + [
                    {"rule": h["rule"], "text": h["text"], "effect": f'likelihood x{h["factor"]}'}
                    for h in lr_adj if h["school"] == sid and h["category"] == cat
                ],
                "cat_places": round(o["cat-places"]),
                "cat_applicants": round(o["cat-applicants"]),
                "prior": round(o["prior"], 4),
                "lr": o["lr"],
                "chance": round(o["chance"], 4),
                "confidence": round(o["confidence"], 3),
                "cf": round(o["cf"], 4),
                "evidence_rule": ev.get("rule"),
                "evidence_text": ev.get("text"),
                "components": [
                    {"rule": m["rule"], "points": m["points"], "max": m["max-points"], "cf": m["cf"], "text": m["text"]}
                    for m in sorted((m for m in marks if m["school"] == sid and m["category"] == cat), key=lambda m: m["_index"])
                ],
            })
        b = best.get(sid)
        schools_out.append({
            "id": sid,
            "name": s["name"],
            "district": s["district"],
            "preference": pref,
            "eligible": sid not in ineligible and global_block is None,
            "ineligible_reason": (ineligible.get(sid) or global_block or {}).get("reason"),
            "ineligible_rule": (ineligible.get(sid) or global_block or {}).get("rule"),
            "best_category": b["category"] if b else None,
            "cf": round(b["cf"], 4) if b else 0,
            "rank_value": rank[sid]["value"] if sid in rank else None,
            "rank_basis": rank[sid]["basis"] if sid in rank else None,
            "options": opts,
        })

    ranked = sorted((s for s in schools_out if s["rank_value"] is not None), key=lambda s: -s["rank_value"])
    unranked = [s for s in schools_out if s["rank_value"] is None]
    for i, s in enumerate(ranked, start=1):
        s["rank"] = i

    overall = facts_of(env, "overall")
    advice = sorted(facts_of(env, "advice"), key=lambda a: (-a["priority"], a["_index"]))
    flags = facts_of(env, "flag")
    confirmed = {(d["attr"], d["school"]) for d in data if d["attr"].startswith("chk-") and d["value"] == "correct"}
    checks = [
        {"rule": c["rule"], "text": c["text"], "confirmed": (c["check"], c["school"]) in confirmed}
        for c in facts_of(env, "conflict")
    ]
    return {
        "schools": ranked + unranked,
        "overall_cf": round(overall[0]["cf"], 4) if overall else 0,
        "advice": [{"rule": a["rule"], "text": a["text"], "priority": a["priority"]} for a in advice],
        "flags": [{"rule": f["rule"], "severity": f["severity"], "text": f["text"]} for f in flags],
        "assumptions": [a for a in assumptions if not a["attr"].startswith("chk-")],
        "checks": checks,
        "not_eligible_at_all": global_block["reason"] if global_block else None,
    }


# ---------------------------------------------------------------- admin helpers

def describe_kb():
    """Rules (with their documentation) and question bank, for the knowledge editor."""
    env, _ = build_environment()
    rules = []
    for r in env.rules():
        text = str(r)
        doc = ""
        m = re.search(r'\(defrule\s+\S+\s+"((?:[^"\\]|\\.)*)"', text)
        if m:
            doc = m.group(1)
        sal = re.search(r"\(salience\s+(-?\d+)\)", text)
        rules.append({"name": r.name, "doc": doc, "salience": int(sal.group(1)) if sal else 0,
                      "module_file": None, "source": text})
    sources = {}
    for path in kb_files():
        with open(path, encoding="utf-8") as fh:
            sources[os.path.basename(path)] = fh.read()
    for r in rules:
        for fname, src in sources.items():
            if re.search(r"\(defrule\s+" + re.escape(r["name"]) + r"\b", src):
                r["module_file"] = fname
                break
    return {"rules": rules, "files": sorted(sources), "questions": list(question_bank(env).values())}


CONFIG_LINE_RE = re.compile(
    r"^(?P<lead>\s*\(config\s+\(name\s+(?P<name>[A-Za-z0-9-]+)\)\s+\(value\s+)(?P<value>[^)\s]+)(?P<tail>\)\).*)$")
NUMBER_RE = re.compile(r"^-?\d+(\.\d+)?$")


def _config_lines(lines):
    """Yield (index, match, section, deffacts) for each numeric (config ...) fact line.

    Only lines inside a deffacts block count: rules also contain (config ...) patterns
    such as (value ?y), and those must never be listed or rewritten.
    """
    section, deffacts = "", ""
    for i, line in enumerate(lines):
        stripped = line.strip()
        m = re.match(r"\(def(\w+)\s*([A-Za-z0-9-]*)", stripped)
        if m:
            deffacts = m.group(2) if m.group(1) == "facts" else ""
            section = ""
            continue
        if stripped.startswith(";;") and not stripped.startswith(";;;"):
            section = stripped.lstrip("; ").strip()
            continue
        m = CONFIG_LINE_RE.match(line)
        if m and deffacts and NUMBER_RE.fullmatch(m.group("value")):
            yield i, m, section, deffacts


def config_entries(kb_paths=None):
    """Every (config ...) setting in the knowledge base, for the mark-scheme form.

    Returns [{name, value, file, section, comment}] in file order. The section is the
    nearest ';;' heading above the setting, or the deffacts name.
    """
    entries = []
    for path in kb_paths or kb_files():
        with open(path, encoding="utf-8") as fh:
            lines = fh.read().split("\n")
        for _, m, section, deffacts in _config_lines(lines):
            entries.append({
                "name": m.group("name"),
                "value": py_number(m.group("value")),
                "file": os.path.basename(path),
                "section": section or deffacts.replace("-", " ").capitalize(),
                "comment": m.group("tail")[2:].strip().lstrip(";").strip(),
            })
    return entries


def py_number(raw):
    if NUMBER_RE.fullmatch(raw):
        return float(raw) if "." in raw else int(raw)
    return raw


def update_config(changes, kb_paths=None):
    """Apply {name: new value} to the (config ...) facts and return {path: new text}.

    Only the value inside each matching line changes, so comments and layout stay.
    Raises AnswerError for an unknown setting or a value that is not a number.
    Files are not written here: the caller validates the result first.
    """
    known = {e["name"]: e for e in config_entries(kb_paths)}
    clean = {}
    for name, value in changes.items():
        if name not in known:
            raise AnswerError(f'Unknown setting "{name}".')
        text = str(value).strip()
        if not NUMBER_RE.fullmatch(text):
            raise AnswerError(f'The value for "{name}" must be a number, for example 7 or 0.5.')
        if text != str(known[name]["value"]) and py_number(text) != known[name]["value"]:
            clean[name] = text
    texts = {}
    for path in kb_paths or kb_files():
        with open(path, encoding="utf-8") as fh:
            lines = fh.read().split("\n")
        changed = False
        for i, m, _, _ in list(_config_lines(lines)):
            if m.group("name") in clean:
                lines[i] = m.group("lead") + clean[m.group("name")] + m.group("tail")
                changed = True
        if changed:
            texts[path] = "\n".join(lines)
    return texts, sorted(clean)


def check_kb(kb_paths=None, schools=None):
    """Consistency and completeness checks on the knowledge base."""
    issues = []
    try:
        env, _ = build_environment(kb_paths, schools)
    except clips.CLIPSError as exc:
        return [{"level": "error", "text": f"The knowledge base does not load: {exc}"}]
    questions = question_bank(env)
    premises = facts_of(env, "premise")
    config = {c["name"]: c["value"] for c in facts_of(env, "config")}
    used = {p["attr"] for p in premises}

    for p in premises:
        if p["attr"] not in questions:
            issues.append({"level": "error", "text": f'Premise of goal "{p["goal"]}" uses "{p["attr"]}", which has no question.'})
    for q in questions.values():
        if q["unknown-policy"] == "ask-alt":
            if q["alt"] not in questions:
                issues.append({"level": "error", "text": f'Question "{q["id"]}" points to a missing follow-up question "{q["alt"]}".'})
            used.add(q["alt"])
        if q["type"] == "choice" and not q.get("choices"):
            issues.append({"level": "error", "text": f'Choice question "{q["id"]}" has no options.'})
        if q["unknown-policy"] == "assume" and q["assume-value"] == "nil":
            issues.append({"level": "error", "text": f'Question "{q["id"]}" assumes a value but none is given.'})
    sources = ""
    for p in kb_paths or kb_files():
        with open(p, encoding="utf-8") as fh:
            sources += fh.read()
    for qid in questions:
        if qid.startswith("chk-") and f"(check {qid})" in sources:
            used.add(qid)          # asked by a consistency rule (CK*) through rule CC1
    for qid in questions:
        if qid not in used:
            issues.append({"level": "warning", "text": f'Question "{qid}" is never asked (no goal needs it).'})
    quotas = sum(v for k, v in config.items() if k.startswith("quota-"))
    if abs(quotas - 1.0) > 0.001:
        issues.append({"level": "warning", "text": f"Category quotas add up to {quotas:.2f}, not 1.00."})
    for q in questions.values():
        if q["id"] in ("ownership",):
            for c in q.get("choices", []):
                if f'own-{c["value"]}' not in config:
                    issues.append({"level": "error", "text": f'No marks configured for residence document "{c["value"]}".'})
        if q["id"] == "pp-achieve":
            for c in q.get("choices", []):
                if f'pp-ach-{c["value"]}' not in config:
                    issues.append({"level": "error", "text": f'No marks configured for achievement "{c["value"]}".'})
    if not issues:
        issues.append({"level": "ok", "text": f"No problems found: {len(list(env.rules()))} rules, {len(questions)} questions, {len(premises)} premises."})
    return issues
