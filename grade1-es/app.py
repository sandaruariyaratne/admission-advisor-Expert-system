"""Grade 1 School Admission Advisor - web server (UI client <-> IE + KB on the server)."""
from __future__ import annotations

import csv
import datetime as dt
import io
import os
import shutil
import tempfile

import clips
from flask import Flask, jsonify, request, send_from_directory

import engine

app = Flask(__name__, static_folder="static", static_url_path="/static")
FEEDBACK_CSV = os.path.join(engine.BASE, "data", "feedback.csv")


def error(message, status=400):
    return jsonify({"error": message}), status


@app.get("/")
def index():
    return send_from_directory(app.static_folder, "index.html")


@app.get("/api/schools")
def schools():
    env, _ = engine.build_environment()
    config = engine.facts_of(env, "config")
    year = next(c["value"] for c in config if c["name"] == "admission-year")
    return jsonify({
        "schools": engine.load_schools(),
        "admission_year": year,
        # Share of Grade 1 places per category, read from kb/03_scheme.clp (shown on the home page).
        "quotas": {c["name"][len("quota-"):]: c["value"] for c in config if str(c["name"]).startswith("quota-")},
        "strategies": {
            "questions": list(engine.QUESTION_STRATEGIES),
            "ranking": list(engine.RANKING_STRATEGIES),
            "engine": list(engine.ENGINE_STRATEGIES),
        },
        "categories": engine.CATEGORY_LABELS,
    })


@app.post("/api/consult")
def consult():
    body = request.get_json(silent=True) or {}
    try:
        result = engine.consult(
            selected=list(body.get("selected", []))[:4],
            answers=dict(body.get("answers", {})),
            strategy=dict(body.get("strategy", {})),
            ask_first=list(body.get("ask_first", []))[:10],
        )
    except engine.AnswerError as exc:
        return error(str(exc))
    except clips.CLIPSError as exc:
        return error(f"Inference engine error: {exc}", 500)
    return jsonify(result)


@app.post("/api/feedback")
def feedback():
    body = request.get_json(silent=True) or {}
    helpful = body.get("helpful")
    if helpful not in ("yes", "no"):
        return error("helpful must be yes or no")
    comment = str(body.get("comment", ""))[:500]
    schools_text = ",".join(str(s) for s in body.get("selected", []))[:100]
    new = not os.path.exists(FEEDBACK_CSV)
    with open(FEEDBACK_CSV, "a", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        if new:
            w.writerow(["time", "helpful", "schools", "comment"])
        w.writerow([dt.datetime.now().isoformat(timespec="seconds"), helpful, schools_text, comment])
    return jsonify({"ok": True})


# ------------------------------------------------------------------ knowledge editor

@app.get("/api/kb")
def kb():
    return jsonify(engine.describe_kb())


@app.get("/api/kb/check")
def kb_check():
    return jsonify({"issues": engine.check_kb()})


@app.get("/api/kb/file")
def kb_file():
    name = request.args.get("name", "")
    path = _kb_path(name)
    if not path:
        return error("Unknown knowledge base file", 404)
    with open(path, encoding="utf-8") as fh:
        return jsonify({"name": name, "content": fh.read()})


@app.post("/api/kb/file")
def kb_save():
    body = request.get_json(silent=True) or {}
    name = body.get("name", "")
    content = body.get("content", "")
    path = _kb_path(name)
    if not path:
        return error("Unknown knowledge base file", 404)
    # Validate: the whole knowledge base must still load with the new file.
    with tempfile.TemporaryDirectory() as tmp:
        paths = []
        for p in engine.kb_files():
            target = os.path.join(tmp, os.path.basename(p))
            if os.path.basename(p) == name:
                with open(target, "w", encoding="utf-8") as fh:
                    fh.write(content)
            else:
                shutil.copy(p, target)
            paths.append(target)
        issues = engine.check_kb(kb_paths=paths)
    if any(i["level"] == "error" for i in issues):
        return jsonify({"saved": False, "issues": issues}), 400
    shutil.copy(path, path + ".bak")
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(content)
    return jsonify({"saved": True, "issues": issues})


@app.get("/api/kb/config")
def kb_config():
    """All mark-scheme and heuristic settings, for the mark-scheme form."""
    return jsonify({"entries": engine.config_entries()})


@app.post("/api/kb/config")
def kb_config_save():
    """Change setting values. The whole knowledge base must still load and pass the error checks."""
    values = (request.get_json(silent=True) or {}).get("values", {})
    if not isinstance(values, dict) or not values:
        return error("Send the settings to change as {\"values\": {name: number}}")
    try:
        texts, changed = engine.update_config(values)
    except engine.AnswerError as exc:
        return error(str(exc))
    if not changed:
        return jsonify({"saved": False, "changed": [], "issues": engine.check_kb()})
    with tempfile.TemporaryDirectory() as tmp:
        paths = []
        for p in engine.kb_files():
            target = os.path.join(tmp, os.path.basename(p))
            if p in texts:
                with open(target, "w", encoding="utf-8") as fh:
                    fh.write(texts[p])
            else:
                shutil.copy(p, target)
            paths.append(target)
        issues = engine.check_kb(kb_paths=paths)
    if any(i["level"] == "error" for i in issues):
        return jsonify({"saved": False, "changed": changed, "issues": issues}), 400
    for path, text in texts.items():
        shutil.copy(path, path + ".bak")
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(text)
    return jsonify({"saved": True, "changed": changed, "issues": issues})


@app.get("/api/data/schools")
def schools_csv():
    with open(engine.SCHOOLS_CSV, encoding="utf-8") as fh:
        return jsonify({"content": fh.read()})


@app.post("/api/data/schools")
def schools_csv_save():
    content = (request.get_json(silent=True) or {}).get("content", "")
    with tempfile.NamedTemporaryFile("w", suffix=".csv", delete=False, encoding="utf-8") as fh:
        fh.write(content)
        tmp = fh.name
    try:
        parsed = engine.load_schools(tmp)
        engine.build_environment(schools=parsed)
    except (KeyError, ValueError, clips.CLIPSError) as exc:
        return error(f"The school data is not valid: {exc}")
    finally:
        os.unlink(tmp)
    shutil.copy(engine.SCHOOLS_CSV, engine.SCHOOLS_CSV + ".bak")
    with open(engine.SCHOOLS_CSV, "w", encoding="utf-8") as fh:
        fh.write(content)
    return jsonify({"saved": True, "count": len(parsed)})


@app.get("/api/feedback")
def feedback_list():
    if not os.path.exists(FEEDBACK_CSV):
        return jsonify({"rows": []})
    with open(FEEDBACK_CSV, encoding="utf-8") as fh:
        return jsonify({"rows": list(csv.DictReader(io.StringIO(fh.read())))})


def _kb_path(name):
    for p in engine.kb_files():
        if os.path.basename(p) == name:
            return p
    return None


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5050"))
    app.run(host="127.0.0.1", port=port, debug=False)
