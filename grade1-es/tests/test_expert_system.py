"""Test cases: each checks one expert-system characteristic end to end."""
import math
import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import engine  # noqa: E402

BASE_PROFILE = {
    "child-dob": "2021-06-15", "child-gender": "boy", "medium": "sinhala",
    "pp": "no", "sib": "no", "parent-job": "none", "abroad": "no",
    "register-years": "5", "ownership": "parent-deed", "support-docs": "5", "closer": "0",
}


def run(selected, profile, strategy=None, max_steps=60):
    """Answer every question the engine asks from a profile; return (result, asked keys)."""
    answers, asked = {}, []
    for _ in range(max_steps):
        r = engine.consult(selected, answers, strategy)
        if r["status"] == "result":
            return r, asked
        q = r["question"]
        v = profile.get(q["attr"])
        if isinstance(v, dict):
            v = v.get(q["school"], v.get("*"))
        assert v is not None, f"profile has no answer for {q['key']}"
        answers[q["key"]] = v
        asked.append(q["key"])
    raise AssertionError("consultation did not finish")


def school(result, sid):
    return next(s for s in result["schools"] if s["id"] == sid)


def test_knowledge_base_is_consistent():
    issues = engine.check_kb()
    assert [i for i in issues if i["level"] == "error"] == []


def test_red_flag_age_stops_the_consultation_early():
    r, asked = run(["S05"], {**BASE_PROFILE, "child-dob": "2022-03-01"})
    assert r["not_eligible_at_all"]
    assert all(s["eligible"] is False for s in r["schools"])
    # Critical-first asks the date of birth first; once the age rule fails no other question is needed.
    assert asked == ["child-dob@global"]


def test_age_boundaries():
    year = 2027
    ok_first, ok_last = f"{year-6}-02-01", f"{year-5}-01-31"
    too_old, too_young = f"{year-6}-01-31", f"{year-5}-02-01"
    for dob, eligible in ((ok_first, True), (ok_last, True), (too_old, False), (too_young, False)):
        r, _ = run(["S05"], {**BASE_PROFILE, "child-dob": dob})
        assert (r["not_eligible_at_all"] is None) == eligible, dob


def test_girls_cannot_choose_a_boys_school():
    r, _ = run(["S01", "S05"], {**BASE_PROFILE, "child-gender": "girl"})
    assert school(r, "S01")["eligible"] is False
    assert school(r, "S01")["ineligible_rule"] == "EL2-gender-mismatch"
    assert school(r, "S05")["eligible"] is True


def test_medium_not_offered():
    r, _ = run(["S03", "S04"], {**BASE_PROFILE, "medium": "sinhala"})
    assert school(r, "S03")["ineligible_rule"] == "EL3-medium-not-offered"
    assert school(r, "S04")["eligible"] is True


def test_proximity_marks_full_documents():
    r, _ = run(["S05"], BASE_PROFILE)
    opt = school(r, "S05")["options"][0]
    assert opt["category"] == "proximity"
    assert opt["marks"] == 35 + 10 + 5 + 50
    assert opt["confidence"] == 1.0


def test_incomplete_information_assume_ignore_and_ask_alternative():
    profile = {**BASE_PROFILE, "register-years": "unknown", "ownership": "unknown",
               "owns-house": "yes", "support-docs": "unknown"}
    r, asked = run(["S05"], profile)
    status = {a["attr"]: a for a in r["assumptions"]}
    assert status["register-years"]["status"] == "assumed" and status["register-years"]["value"] == 3
    assert status["support-docs"]["status"] == "ignored"
    assert status["ownership"]["status"] == "inferred"          # from the easier follow-up question
    assert "owns-house@global" in asked                          # ASK an alternative question
    opt = school(r, "S05")["options"][0]
    assert opt["marks"] == 3 * 7 + 5 + 0 + 50
    assert opt["confidence"] == 0.6                              # MYCIN AND = minimum certainty


def test_closer_schools_assumed_from_school_data():
    r, _ = run(["S04"], {**BASE_PROFILE, "closer": "unknown"})
    opt = school(r, "S04")["options"][0]
    assert opt["marks"] == 35 + 10 + 5 + (50 - 5 * 3)            # typical_closer = 3 for S04
    assert opt["confidence"] == 0.5


def test_alternative_solutions_and_better_category_advice():
    profile = {**BASE_PROFILE, "pp": {"S01": "yes", "*": "no"}, "closer": {"S01": "4", "*": "0"},
               "pp-years": "13", "pp-al": "yes", "pp-achieve": "national", "pp-oba": "yes"}
    r, _ = run(["S01", "S05"], profile)
    s1 = school(r, "S01")
    cats = [o["category"] for o in s1["options"]]
    assert set(cats) == {"proximity", "past-pupil"}              # alternatives are kept
    assert s1["best_category"] == "past-pupil"
    assert any(a["rule"] == "AD2-better-than-proximity" for a in r["advice"])


def test_bayes_and_mycin_calculation():
    r, _ = run(["S05"], BASE_PROFILE)
    o = school(r, "S05")["options"][0]
    places, applicants = 140, 520
    prior = (places * 0.50) / (applicants * 0.60)
    assert math.isclose(o["prior"], round(prior, 4), abs_tol=1e-4)
    assert o["marks"] - o["cutoff"] >= 10 and o["lr"] == 40       # strong margin rule
    odds = prior / (1 - prior) * 40
    assert math.isclose(o["chance"], round(odds / (1 + odds), 4), abs_tol=1e-4)
    assert math.isclose(o["cf"], round(o["chance"] * o["confidence"], 4), abs_tol=1e-4)


def test_overall_uses_mycin_parallel_combination():
    r, _ = run(["S04", "S05", "S07"], {**BASE_PROFILE, "closer": "2"})
    cfs = [s["cf"] for s in r["schools"] if s["best_category"]]
    expected = 0.0
    for c in cfs:
        expected = expected + c * (1 - expected)
    assert math.isclose(r["overall_cf"], expected, abs_tol=1e-3)


def test_ranking_strategy_changes_order_not_conclusions():
    sel = ["S01", "S04", "S05"]
    profile = {**BASE_PROFILE, "closer": {"S01": "3", "S04": "2", "S05": "0"}}
    by_chance, _ = run(sel, profile, {"ranking": "highest-chance"})
    by_pref, _ = run(sel, profile, {"ranking": "my-preference"})
    order = lambda r: [s["id"] for s in r["schools"]]
    assert order(by_pref) == sel
    assert order(by_chance) != order(by_pref)
    cf = lambda r: {s["id"]: s["cf"] for s in r["schools"]}
    assert cf(by_chance) == cf(by_pref)


def test_question_strategy_changes_question_order():
    profile = {**BASE_PROFILE, "pp": "yes", "pp-years": "8", "pp-al": "yes", "pp-achieve": "school", "pp-oba": "no"}
    _, critical = run(["S05"], profile, {"questions": "critical-first"})
    _, simple = run(["S05"], profile, {"questions": "simple-first"})
    assert set(critical) == set(simple)
    assert critical != simple
    assert critical[:3] == ["child-dob@global", "child-gender@global", "medium@global"]


def test_engine_agenda_strategy_changes_tie_breaking():
    profile = {**BASE_PROFILE}
    _, depth = run(["S04", "S05"], profile, {"questions": "engine-order", "engine": "depth"})
    _, breadth = run(["S04", "S05"], profile, {"questions": "engine-order", "engine": "breadth"})
    assert set(depth) == set(breadth) and depth != breadth


def test_why_explanation_names_rule_and_goal():
    r = engine.consult(["S05"], {"child-dob@global": "2021-06-15", "child-gender@global": "boy", "medium@global": "sinhala"})
    assert r["status"] == "question"
    assert r["why"]["rule"] and r["why"]["goal"] and r["why"]["reason"].startswith("Rule")


def test_how_explanation_lists_fired_rules():
    r, _ = run(["S05"], BASE_PROFILE)
    comps = school(r, "S05")["options"][0]["components"]
    assert [c["rule"] for c in comps] == ["P1-electoral-register", "P2-residence-document",
                                         "P3-supporting-documents", "P4-distance"] or \
        sorted(c["rule"] for c in comps) == sorted(["P1-electoral-register", "P2-residence-document",
                                                    "P3-supporting-documents", "P4-distance"])


def test_invalid_answers_are_rejected():
    with pytest.raises(engine.AnswerError):
        engine.consult(["S05"], {"child-dob@global": "15/06/2021"})
    with pytest.raises(engine.AnswerError):
        engine.consult(["S05"], {"register-years@global": "9"})
    with pytest.raises(engine.AnswerError):
        engine.consult(["S05"], {"child-gender@global": "unknown"})   # required answer


# ---------------------------------------------------------------- heuristics (kb/35_heuristics.clp)

def rules_of_thumb(option):
    return {h["rule"] for h in option["heuristics"]}


def test_h1_popular_school_cutoff_rises_worked_example():
    # 93 proximity marks at Lakpura: just above last year's 92, but below the expected 94.
    profile = {**BASE_PROFILE, "support-docs": "3", "closer": "1"}
    r, _ = run(["S01", "S05"], profile)
    o = school(r, "S01")["options"][0]
    assert o["marks"] == 93 and o["raw_cutoff"] == 92 and o["cutoff"] == 94
    assert "H1-popular-school-cutoff-rises" in rules_of_thumb(o)
    assert o["evidence_rule"] == "CT4-margin-borderline"
    assert math.isclose(o["chance"], 0.1111, abs_tol=1e-3)
    # Seethawaka is not "very popular", so its cut-off is unchanged.
    assert school(r, "S05")["options"][0]["raw_cutoff"] == school(r, "S05")["options"][0]["cutoff"]


def test_h2_weak_address_lowers_proximity_chance():
    deed, _ = run(["S05"], BASE_PROFILE)
    rent, _ = run(["S05"], {**BASE_PROFILE, "ownership": "informal-rent"})
    o = school(rent, "S05")["options"][0]
    assert "H2-weak-address-proof" in rules_of_thumb(o) and o["adj_factor"] == 0.7
    assert o["chance"] < school(deed, "S05")["options"][0]["chance"]


def test_h3_short_register_only_when_the_parent_said_so():
    short, _ = run(["S05"], {**BASE_PROFILE, "register-years": "1"})
    assert "H3-short-time-on-register" in rules_of_thumb(school(short, "S05")["options"][0])
    unsure, _ = run(["S05"], {**BASE_PROFILE, "register-years": "unknown"})
    assert "H3-short-time-on-register" not in rules_of_thumb(school(unsure, "S05")["options"][0])


def test_h4_strong_past_pupil_record_raises_chance():
    strong = {**BASE_PROFILE, "pp": {"S01": "yes", "*": "no"}, "pp-years": "12", "pp-al": "yes",
              "pp-achieve": "school", "pp-oba": "yes"}
    weak = {**strong, "pp-oba": "no"}
    rs, _ = run(["S01"], strong)
    rw, _ = run(["S01"], weak)
    ps = next(o for o in school(rs, "S01")["options"] if o["category"] == "past-pupil")
    pw = next(o for o in school(rw, "S01")["options"] if o["category"] == "past-pupil")
    assert "H4-strong-past-pupil-record" in rules_of_thumb(ps) and ps["adj_factor"] == 1.3
    assert "H4-strong-past-pupil-record" not in rules_of_thumb(pw)


def test_h5_advises_a_safe_school_only_when_none_is_safe():
    risky, _ = run(["S01"], {**BASE_PROFILE, "support-docs": "3", "closer": "1"})
    assert any(a["rule"] == "H5-include-a-safe-school" for a in risky["advice"])
    safe, _ = run(["S05"], BASE_PROFILE)
    assert not any(a["rule"] == "H5-include-a-safe-school" for a in safe["advice"])


def test_h6_warns_about_an_unlikely_first_choice():
    r, _ = run(["S01", "S05"], {**BASE_PROFILE, "support-docs": "3", "closer": "1"})
    assert any(a["rule"] == "H6-unlikely-first-choice" for a in r["advice"])
    r2, _ = run(["S05", "S01"], {**BASE_PROFILE, "support-docs": "3", "closer": "1"})
    assert not any(a["rule"] == "H6-unlikely-first-choice" for a in r2["advice"])


# ---------------------------------------------------------------- input validation

@pytest.mark.parametrize("value, message", [
    ("abc", "digits only"),
    ("three", "digits only"),
    ("2.5", "not a decimal"),
    (".5", "not a decimal"),
    ("1e1", "digits only"),
    ("9", "from 0 to 5"),
    ("-1", "from 0 to 5"),
])
def test_bad_numbers_are_rejected_with_a_clear_message(value, message):
    with pytest.raises(engine.AnswerError, match=message):
        engine.consult(["S05"], {"register-years@global": value})


@pytest.mark.parametrize("value, expected", [("3", 3), ("3.0", 3), (" 4 ", 4)])
def test_whole_numbers_are_accepted(value, expected):
    env, _ = engine.build_environment()
    q = engine.question_bank(env)["register-years"]
    assert engine.encode_answer(q, value) == str(expected)


@pytest.mark.parametrize("value, message", [
    ("15/06/2021", "year-month-day"),
    ("abc", "year-month-day"),
    ("2021-02-30", "not a real date"),
    ("2021-13-01", "not a real date"),
    ("2099-01-01", "future"),
])
def test_bad_dates_are_rejected_with_a_clear_message(value, message):
    with pytest.raises(engine.AnswerError, match=message):
        engine.consult(["S05"], {"child-dob@global": value})


# ---------------------------------------------------------------- consistency checks (kb/25_consistency.clp)

PP_CONFLICT = {"child-dob@global": "2021-06-15", "child-gender@global": "boy", "medium@global": "sinhala",
               "pp@S05": "yes", "sib@S05": "no", "abroad@global": "no", "parent-job@global": "none",
               "pp-years@S05": "13", "pp-al@S05": "no"}


@pytest.mark.parametrize("strategy", [
    {"questions": "critical-first"}, {"questions": "simple-first"},
    {"questions": "engine-order", "engine": "depth"}, {"questions": "engine-order", "engine": "breadth"},
])
def test_contradiction_is_asked_immediately_whatever_the_strategy(strategy):
    r = engine.consult(["S05"], PP_CONFLICT, strategy)
    assert r["status"] == "question"
    assert r["question"]["key"] == "chk-pp-al@S05"
    assert r["why"]["rule"] == "CK1-long-study-without-al"
    assert "13 years" in r["question"]["detail"]
    assert set(r["question"]["related"]) == {"pp-years@S05", "pp-al@S05"}


def test_confirmed_contradiction_is_reported_with_advice():
    profile = {**BASE_PROFILE, "pp": "yes", "pp-years": "13", "pp-al": "no", "pp-achieve": "none",
               "pp-oba": "no", "chk-pp-al": "correct"}
    r, asked = run(["S05"], profile)
    assert "chk-pp-al@S05" in asked
    assert r["checks"] == [{"rule": "CK1-long-study-without-al", "text": r["checks"][0]["text"], "confirmed": True}]
    assert any(a["rule"] == "CK1b-advice-al-records" for a in r["advice"])


def test_changing_the_answers_asks_them_again():
    still_open = engine.consult(["S05"], {**PP_CONFLICT, "chk-pp-al@S05": "change"})
    assert still_open["question"]["key"] == "chk-pp-al@S05"
    answers = {k: v for k, v in PP_CONFLICT.items() if k not in ("pp-years@S05", "pp-al@S05")}
    r = engine.consult(["S05"], answers)
    assert not r["question"]["key"].startswith("chk-")


def test_abroad_but_registered_confirmed_makes_proximity_riskier():
    profile = {**BASE_PROFILE, "abroad": "yes", "abroad-years": "3", "chk-abroad-register": "correct"}
    r, asked = run(["S05"], profile)
    assert "chk-abroad-register@global" in asked
    prox = next(o for o in school(r, "S05")["options"] if o["category"] == "proximity")
    assert "CK2b-confirmed-abroad-and-registered" in rules_of_thumb(prox)
    assert prox["adj_factor"] == 0.8
    assert any(a["rule"] == "CK2c-advice-abroad-and-registered" for a in r["advice"])


def test_transfer_from_nearby_is_checked():
    profile = {**BASE_PROFILE, "parent-job": "transferred-officer", "transfer-km": "5",
               "chk-short-transfer": "correct"}
    r, asked = run(["S05"], profile)
    assert "chk-short-transfer@global" in asked
    assert any(a["rule"] == "CK3b-advice-transfer-letter" for a in r["advice"])


def test_register_without_any_address_proof_is_checked():
    profile = {**BASE_PROFILE, "ownership": "none", "support-docs": "0", "chk-register-no-proof": "correct"}
    r, asked = run(["S05"], profile)
    assert "chk-register-no-proof@global" in asked
    assert any(a["rule"] == "CK4b-advice-find-address-proof" for a in r["advice"])


def test_assumed_values_are_never_questioned():
    profile = {**BASE_PROFILE, "register-years": "unknown", "ownership": "none", "support-docs": "0",
               "abroad": "yes", "abroad-years": "unknown"}
    r, asked = run(["S05"], profile)
    assert not any(k.startswith("chk-") for k in asked)
    assert r["checks"] == []


def test_consistent_answers_trigger_no_checks():
    r, asked = run(["S05"], BASE_PROFILE)
    assert not any(k.startswith("chk-") for k in asked) and r["checks"] == []


def test_answers_being_corrected_are_asked_first():
    answers = {k: v for k, v in PP_CONFLICT.items() if k not in ("pp-years@S05", "pp-al@S05")}
    r = engine.consult(["S05"], answers, ask_first=["pp-years@S05", "pp-al@S05"])
    assert r["question"]["key"] in ("pp-years@S05", "pp-al@S05")


# ---------------------------------------------------------------- mark-scheme form (knowledge maintenance)

def copy_kb(tmp_path, texts=None):
    """Copy the knowledge base into tmp_path, replacing any files given in texts."""
    paths = []
    for p in engine.kb_files():
        target = tmp_path / os.path.basename(p)
        with open(p, encoding="utf-8") as fh:
            target.write_text((texts or {}).get(p, fh.read()), encoding="utf-8")
        paths.append(str(target))
    return paths


def proximity_marks(kb_paths, closer):
    answers = {}
    profile = dict(BASE_PROFILE, closer=closer)
    for _ in range(60):
        r = engine.consult(["S04"], answers, kb_paths=kb_paths)
        if r["status"] == "result":
            return next(o for o in school(r, "S04")["options"] if o["category"] == "proximity")["marks"]
        q = r["question"]
        answers[q["key"]] = profile[q["attr"]]
    raise AssertionError("consultation did not finish")


def test_config_entries_list_every_setting_with_its_section():
    entries = {e["name"]: e for e in engine.config_entries()}
    assert entries["quota-proximity"]["file"] == "03_scheme.clp"
    assert entries["quota-proximity"]["section"].startswith("Share of Grade 1 places")
    assert entries["p-register-per-year"]["value"] == 7
    assert entries["p-register-per-year"]["comment"] == "5 years x 7 = 35"
    assert entries["h1-cutoff-rise"]["file"] == "35_heuristics.clp"
    assert all(isinstance(e["value"], (int, float)) for e in entries.values())


def test_changing_a_setting_keeps_the_file_and_changes_the_reasoning(tmp_path):
    texts, changed = engine.update_config({"p-closer-deduction": "10", "p-register-per-year": "7"})
    assert changed == ["p-closer-deduction"]          # unchanged values are not rewritten
    (path, text), = texts.items()
    assert path.endswith("03_scheme.clp")
    with open(path, encoding="utf-8") as fh:
        before = fh.read().split("\n")
    after = text.split("\n")
    diff = [(a, b) for a, b in zip(before, after) if a != b]
    assert len(before) == len(after) and len(diff) == 1
    assert "(config (name p-closer-deduction)" in diff[0][1] and "(value 10)" in diff[0][1]

    (tmp_path / "old").mkdir()
    (tmp_path / "new").mkdir()
    old = proximity_marks(copy_kb(tmp_path / "old"), "2")
    new = proximity_marks(copy_kb(tmp_path / "new", texts), "2")
    assert old - new == 2 * (10 - 5)                    # two closer schools, 5 more marks lost for each


def test_settings_inside_rules_are_never_rewritten():
    entries = [e for e in engine.config_entries() if e["name"] == "admission-year"]
    assert [e["file"] for e in entries] == ["03_scheme.clp"]    # not the (value ?y) pattern in rule EL1
    texts, _ = engine.update_config({"admission-year": "2030"})
    assert [os.path.basename(p) for p in texts] == ["03_scheme.clp"]


@pytest.mark.parametrize("values, message", [
    ({"p-closer-deduction": "ten"}, "must be a number"),
    ({"p-closer-deduction": "1e3"}, "must be a number"),
    ({"no-such-setting": "1"}, "Unknown setting"),
])
def test_bad_settings_are_rejected(values, message):
    with pytest.raises(engine.AnswerError, match=message):
        engine.update_config(values)


def test_config_api_rejects_bad_values_without_writing():
    import app as web
    path = os.path.join(engine.KB_DIR, "03_scheme.clp")
    with open(path, encoding="utf-8") as fh:
        before = fh.read()
    client = web.app.test_client()
    assert len(client.get("/api/kb/config").get_json()["entries"]) > 50
    res = client.post("/api/kb/config", json={"values": {"p-closer-deduction": "abc"}})
    assert res.status_code == 400 and "must be a number" in res.get_json()["error"]
    with open(path, encoding="utf-8") as fh:
        assert fh.read() == before
