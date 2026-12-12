"""Run held-out synthetic benchmark evaluations for all VitalSync ML modules and save JSON report."""

import json
import os
from datetime import datetime, timezone

from routers import analyze_text, classify, predict_load, recommend


def main():
    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "note": (
            "Evaluated on held-out synthetic splits (tabular) and curated emergency phrases (text fallback). "
            "Not a clinical validation study."
        ),
        "models": {
            "recommend": recommend.evaluate_model(),
            "classify": classify.evaluate_model(),
            "predict_load": predict_load.evaluate_model(),
            "analyze_text_fallback": analyze_text.evaluate_keyword_fallback(),
        },
    }

    os.makedirs("docs", exist_ok=True)
    out_path = os.path.join("docs", "model_evaluation.json")
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump(report, fh, indent=2)

    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
