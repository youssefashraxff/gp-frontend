#!/usr/bin/env python3
"""Turn a gp-backend benchmark run folder into one small JSON file the run dashboard replays.

Usage (from gp-frontend):
    python3 scripts/export_run.py ~/Code/gp-backend/runs/benchmark/<run folder> [--log run.log]

Reads <run>/raw/gap_input.json and <run>/raw/research_result.json, plus the progress events:
<run>/events.jsonl when the run saved them (real times), else the run.log lines (order only,
times spread evenly and marked as estimated). Writes public/runs/<run folder>.json and adds
it to public/runs/index.json.

Only what the dashboard shows is kept: competitors keep name, kind, rating, reviews, address
and link (the raw file is ~1 MB, the export ~10x smaller).
"""

import argparse
import json
import re
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "public" / "runs"
LOG_LINE = re.compile(r"^\[\s*(\d+)%\]\s+(\w+):\s+(started|done)")
WAITING = re.compile(r"^WAITING FOR ANSWERS:\s+(\d+)")


def val(x):
    """A sourced value {value, source, ...} → its value; anything else as is."""
    return x.get("value") if isinstance(x, dict) and "value" in x else x


def num(x):
    """A sourced number, or None: "Rating not available…" placeholders are not numbers."""
    v = val(x)
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) else None


def source_of(evidence):
    src = (evidence or {}).get("source") or {}
    ref = src.get("ref") or ""
    return {
        "type": (evidence or {}).get("fact_type"),
        "title": src.get("title") or ref,
        "url": ref if ref.startswith("http") else None,
    }


def facts(block):
    return [
        {
            "label": f["label"],
            "value": f["value"] if isinstance(f["value"], (str, int, float)) else None,
            "source": source_of(f.get("evidence")),
        }
        for f in (block or {}).get("facts", [])
    ]


def competitor(c):
    rating = c.get("rating") or {}
    return {
        "name": c["name"],
        "kind": c.get("kind"),
        "rating": num(rating),
        "reviews": num(c.get("review_count")),
        "address": (c.get("location") or {}).get("address"),
        "lat": (c.get("location") or {}).get("lat"),
        "lng": (c.get("location") or {}).get("lng"),
        "url": rating.get("source") if str(rating.get("source", "")).startswith("http") else None,
    }


def statements(group):
    return [
        {"text": s["text"], "kind": s.get("kind"), "confidence": s.get("confidence")}
        for s in group.get("statements", [])
    ]


def segments(seg):
    a = seg.get("audience") or {}
    groups = []
    for key, title in (
        ("age_groups", "Age"),
        ("household_types", "Households"),
        ("lifestyle_and_spending", "Lifestyle and spending"),
    ):
        for g in a.get(key) or []:
            groups.append({"topic": title, "label": g.get("label"), "statements": statements(g)})
    for key, title in (("gender", "Gender"), ("housing_fit", "Housing fit")):
        g = a.get(key) or {}
        if g.get("statements"):
            label = g.get("lean") or g.get("agreement")
            groups.append({"topic": title, "label": label, "statements": statements(g)})
    lean = seg.get("class_lean") or {}
    return {
        "summary": a.get("summary"),
        "groups": groups,
        "income_class": {
            "class_id": lean.get("class_id"),
            "confidence": lean.get("confidence"),
            "units_used": lean.get("units_used"),
            "assumptions": lean.get("assumptions") or [],
        },
    }


def events_from_jsonl(path):
    events = [json.loads(line) for line in path.read_text().splitlines() if line.strip()]
    return events, False


def events_from_log(log, questions, minutes):
    """run.log has no times: keep the order, spread the lines evenly over the run's length."""
    lines = [l.strip() for l in log.read_text().splitlines() if l.strip()]
    steps = []
    asked = 0
    for line in lines:
        m = LOG_LINE.match(line)
        if m:
            steps.append(
                {
                    "type": "progress",
                    "phase_step_agent": m.group(2),
                    "phase_step": m.group(3),
                    "phase_percent": int(m.group(1)),
                }
            )
            continue
        w = WAITING.match(line)
        if w:
            batch = questions[asked : asked + int(w.group(1))]
            asked += len(batch)
            # Full texts live in "questions"; events only point at them.
            steps += [
                {"type": "question", "escalation_id": q["escalation_id"], "agent": q["agent"]}
                for q in batch
            ]
            steps += [{"type": "answer", "escalation_id": q["escalation_id"]} for q in batch]
    steps.append({"type": "run_done", "phase_percent": 100})
    total = minutes * 60
    for i, e in enumerate(steps):
        e["elapsed_s"] = round(total * i / max(len(steps) - 1, 1), 1)
    return steps, True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("run", type=Path)
    ap.add_argument("--log", type=Path, help="run.log, if the run has no events.jsonl")
    args = ap.parse_args()

    gap = json.loads((args.run / "raw" / "gap_input.json").read_text())
    res = json.loads((args.run / "raw" / "research_result.json").read_text())
    run = gap["run"]
    questions = [
        {
            "escalation_id": f"q{i + 1}",
            "agent": q["agent"],
            "question": q["question"],
            "answer": q.get("answer"),
        }
        for i, q in enumerate(run.get("expert_questions", []))
    ]

    jsonl = args.run / "events.jsonl"
    if jsonl.exists():
        events, estimated = events_from_jsonl(jsonl)
        # Real runs carry the question and answer texts in the events, keyed by escalation id.
        answers = {e["escalation_id"]: e.get("answer") for e in events if e["type"] == "answer"}
        questions = [
            {
                "escalation_id": e["escalation_id"],
                "agent": e["agent"],
                "question": e["question"],
                "answer": answers.get(e["escalation_id"]),
            }
            for e in events
            if e["type"] == "question"
        ]
        for e in events:  # texts live in "questions"; keep the events small
            for k in ("question", "why", "choices", "answer", "t"):
                e.pop(k, None)
    else:
        log = args.log or args.run.parent / "run.log"
        events, estimated = events_from_log(log, questions, run["minutes"])

    extra = gap.get("market_extra") or {}
    out = {
        "id": args.run.name,
        "started": run["started"],
        "minutes": run["minutes"],
        "timings_estimated": estimated,
        "input": gap["inputs"],
        "questions": questions,
        "events": events,
        "results": {
            "site_analysis": {
                "summary": res["site_analysis"]["summary"],
                "facts": facts(res["site_analysis"]),
            },
            "market_research": {
                "summary": res["market"]["summary"],
                "facts": facts(res["market"]),
                "research_gaps": extra.get("research_gaps", []),
                "market_gaps": extra.get("market_gaps", []),
            },
            "competitors": [
                {
                    "business_type": b["business_type"],
                    "competitors": [competitor(c) for c in b["competitors"]],
                }
                for b in res["competitors"]["by_business_type"]
            ],
            "segments": segments(res["segments"]),
            "gap_analysis": {"summary": res["gaps"]["summary"], "facts": facts(res["gaps"])},
            "supervisor": res["supervisor_review"],
        },
    }

    OUT.mkdir(parents=True, exist_ok=True)
    target = OUT / f"{args.run.name}.json"
    target.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))

    index_path = OUT / "index.json"
    index = json.loads(index_path.read_text()) if index_path.exists() else []
    index = [r for r in index if r["id"] != args.run.name]
    index.insert(
        0, {"id": args.run.name, "site": gap["inputs"]["site"]["name"], "started": run["started"]}
    )
    index_path.write_text(json.dumps(index, ensure_ascii=False, indent=1))
    print(f"wrote {target} ({target.stat().st_size // 1024} KB), {len(events)} events")


if __name__ == "__main__":
    main()
