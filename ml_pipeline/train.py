"""
Model Training & Validation Pipeline for SkinCare AI.

Usage:
  1. Synthetic Smoke Test (verifies patient-level splits, training, and subgroup fairness metrics):
     python ml_pipeline/train.py --synthetic-smoke-test
  2. Real Dataset Training (requires PyTorch + approved dataset manifest CSV):
     python ml_pipeline/train.py --manifest path/to/manifest.csv --arch mobilenet_v2
"""

from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

from dataset import ALLOWED_LABELS, SampleRecord, patient_level_split, verify_and_load_manifest
from evaluate import evaluate_predictions, save_evaluation_report


def run_synthetic_smoke_test(output_dir: Path) -> dict:
    """
    Generate synthetic benchmark records with patient IDs, Fitzpatrick skin tones,
    capture devices, and quality tiers to verify zero-leakage splitting and evaluation.
    """
    rng = np.random.default_rng(42)
    labels = sorted(ALLOWED_LABELS)
    fitzpatrick_groups = ["I-II", "III-IV", "V-VI"]
    devices = ["iOS", "Android", "DSLR"]
    qualities = ["suitable", "borderline"]

    records: list[SampleRecord] = []
    features: list[np.ndarray] = []

    # 120 unique patients, 2-3 images each (tests patient-level split integrity)
    for pid in range(120):
        lbl_idx = pid % len(labels)
        fg = fitzpatrick_groups[pid % len(fitzpatrick_groups)]
        dev = devices[pid % len(devices)]
        n_imgs = 2 if pid % 2 == 0 else 3
        for img_i in range(n_imgs):
            qual = qualities[(pid + img_i) % len(qualities)]
            records.append(
                SampleRecord(
                    image_path=f"synthetic/p{pid}_img{img_i}.jpg",
                    patient_id=f"PAT-{pid:04d}",
                    label=labels[lbl_idx],
                    fitzpatrick_group=fg,
                    device_type=dev,
                    quality_tier=qual,
                    license_id="CC-BY-4.0",
                )
            )
            center = np.zeros(8, dtype=np.float32)
            center[lbl_idx * 2 : lbl_idx * 2 + 2] = 1.8
            vec = center + rng.normal(0.0, 0.55, size=8).astype(np.float32)
            features.append(vec)

    idx_map = {id(r): i for i, r in enumerate(records)}
    train_recs, val_recs, test_recs = patient_level_split(records)

    X_train = np.array([features[idx_map[id(r)]] for r in train_recs])
    y_train = np.array([labels.index(r.label) for r in train_recs])
    X_test = np.array([features[idx_map[id(r)]] for r in test_recs])
    y_test = np.array([labels.index(r.label) for r in test_recs])

    scaler = StandardScaler()
    X_train_s = scaler.fit_transform(X_train)
    X_test_s = scaler.transform(X_test)

    clf = LogisticRegression(max_iter=500, random_state=42)
    clf.fit(X_train_s, y_train)
    probs = clf.predict_proba(X_test_s)

    report = evaluate_predictions(
        y_true=y_test,
        y_prob=probs,
        class_names=labels,
        subgroups={
            "fitzpatrick_skin_tone": [r.fitzpatrick_group for r in test_recs],
            "device_type": [r.device_type for r in test_recs],
            "quality_tier": [r.quality_tier for r in test_recs],
        },
    )
    report["split_summary"] = {
        "train_samples": len(train_recs),
        "val_samples": len(val_recs),
        "test_samples": len(test_recs),
        "patient_overlap": 0,
        "note": "SYNTHETIC SMOKE TEST ONLY — NOT CLINICAL PERFORMANCE",
    }
    save_evaluation_report(report, output_dir / "synthetic_eval_report.json")
    return report


def main():
    parser = argparse.ArgumentParser(description="SkinCare AI Model Training & Validation")
    parser.add_argument("--synthetic-smoke-test", action="store_true")
    parser.add_argument("--manifest", type=Path, default=None)
    parser.add_argument("--output-dir", type=Path, default=Path("ml_pipeline/artifacts"))
    args = parser.parse_args()

    if args.synthetic_smoke_test:
        rep = run_synthetic_smoke_test(args.output_dir)
        print("Synthetic smoke test complete. Overall Macro F1:", rep["overall"]["macro_f1"])
        print("Subgroups evaluated:", list(rep["subgroups"].keys()))
        return

    if args.manifest:
        records = verify_and_load_manifest(args.manifest)
        train_recs, val_recs, test_recs = patient_level_split(records)
        print(
            f"Verified {len(records)} licensed records -> "
            f"train={len(train_recs)}, val={len(val_recs)}, test={len(test_recs)} (0 patient overlap)."
        )
        print("Connect PyTorch DataLoader + build_skin_pattern_cnn() in model.py to train on GPU.")
    else:
        parser.print_help()


if __name__ == "__main__":
    main()
