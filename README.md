# Grade 1 School Admission Advisor — an expert system

**CM3610 Expert Systems** · Sandaru Dasun Ariyarathna · 235507G

A rule-based expert system (CLIPS shell, Python + Flask web interface) that advises
Sri Lankan parents on Grade 1 government school admission: which schools are
realistic, under which admission category, the estimated marks and chance of
admission (Bayes + MYCIN), with WHY and HOW explanations. Rules only — no machine
learning and no language model.

| Folder / file | What it is |
|---|---|
| [`grade1-es/`](grade1-es/) | The expert system: knowledge base (`kb/`), CLIPS bridge, Flask app, web UI, tests. Start with its [README](grade1-es/README.md). |
| [`grade1-es/DEVELOPMENT.md`](grade1-es/DEVELOPMENT.md) | Handoff notes: architecture, API, design tokens, task list |
| [`video/`](video/) | Slides for the demonstration video (HTML sources + 1920×1080 PNGs) and `export-slides.sh` |
| [`video-script.md`](video-script.md) | Script for the 4-minute demonstration video |

## Run it

```bash
cd grade1-es
python3 -m venv .venv
.venv/bin/pip install clipspy flask pytest
.venv/bin/python app.py          # http://127.0.0.1:5050
.venv/bin/python -m pytest -q    # 57 tests
```

The mark scheme and schools are illustrative samples based on the structure of the
Ministry of Education Grade 1 admission circular.
