"""
Evaluation & Subgroup Fairness Reporting for SkinCare AI Models.

Computes Confusion Matrix, Precision, Recall, F1, Macro AUROC, and subgroup performance
across Fitzpatrick skin-tone groups, image quality tiers, and capture devices.
"""

from __future__ import annotations

import json
from collections import defaultdict
from pathlib import Path

import numpy as np
from sklearn.metrics import (
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)


def evaluate_predictions(
    y_true: np.ndarray,
    y_prob: np.ndarray,
    class_names: list[str],
    subgroups: dict[str, list[str]] | None = None,
) -> dict:
    """Compute comprehensive clinical-ML evaluation metrics and subgroup fairness breakdown."""
    y_pred = np.argmax(y_prob, axis=1)

    cm = confusion_matrix(y_true, y_pred, labels=list(range(len(class_names))))
    precision = float(precision_score(y_true, y_pred, average="macro", zero_division=0))
    recall = float(recall_score(y_true, y_pred, average="macro", zero_division=0))
    f1 = float(f1_score(y_true, y_pred, average="macro", zero_division=0))

    try:
        auroc = float(roc_auc_score(y_true, y_prob, multi_class="ovr", average="macro"))
    except ValueError:
        auroc = 0.0

    report = {
        "overall": {
            "macro_precision": round(precision, 4),
            "macro_recall": round(recall, 4),
            "macro_f1": round(f1, 4),
            "macro_auroc": round(auroc, 4),
            "confusion_matrix": cm.tolist(),
            "class_names": class_names,
            "per_class": classification_report(
                y_true, y_pred, target_names=class_names, output_dict=True, zero_division=0
            ),
        },
        "subgroups": {},
    }

    if subgroups:
        for group_axis, group_values in subgroups.items():
            buckets = defaultdict(list)
            for idx, val in enumerate(group_values):
                buckets[val].append(idx)
            axis_metrics = {}
            for bucket_name, indices in buckets.items():
                if len(indices) < 2:
                    continue
                yt = y_true[indices]
                yp = y_pred[indices]
                axis_metrics[bucket_name] = {
                    "n_samples": len(indices),
                    "macro_f1": round(float(f1_score(yt, yp, average="macro", zero_division=0)), 4),
                    "macro_recall": round(float(recall_score(yt, yp, average="macro", zero_division=0)), 4),
                }
            report["subgroups"][group_axis] = axis_metrics

    return report


def save_evaluation_report(report: dict, output_path: Path) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
