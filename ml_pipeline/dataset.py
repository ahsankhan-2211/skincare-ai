"""
Dataset Loading, License Verification, Label Validation, and Patient-Level Splitting.

Prevents data leakage by splitting strictly at patient_id level (GroupShuffleSplit).
"""

from __future__ import annotations

import csv
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from sklearn.model_selection import GroupShuffleSplit


APPROVED_RESEARCH_LICENSES = {"CC-BY-4.0", "CC-BY-NC-4.0", "CC0-1.0", "RESEARCH-IRB"}
ALLOWED_LABELS = {
    "erythematous_pattern",
    "dry_textured_pattern",
    "pigmented_contrast_pattern",
    "uniform_tone_pattern",
}


@dataclass
class SampleRecord:
    image_path: str
    patient_id: str
    label: str
    fitzpatrick_group: str
    device_type: str
    quality_tier: str
    license_id: str


def verify_and_load_manifest(manifest_csv: Path) -> list[SampleRecord]:
    """Load dataset manifest CSV and verify license & label integrity."""
    records: list[SampleRecord] = []
    with manifest_csv.open("r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            lic = row["license_id"].strip()
            lbl = row["label"].strip()
            if lic not in APPROVED_RESEARCH_LICENSES:
                raise ValueError(f"Unapproved dataset license '{lic}' for {row['image_path']}")
            if lbl not in ALLOWED_LABELS:
                raise ValueError(f"Invalid label '{lbl}' for {row['image_path']}")
            records.append(
                SampleRecord(
                    image_path=row["image_path"],
                    patient_id=row["patient_id"],
                    label=lbl,
                    fitzpatrick_group=row.get("fitzpatrick_group", "unknown"),
                    device_type=row.get("device_type", "smartphone"),
                    quality_tier=row.get("quality_tier", "suitable"),
                    license_id=lic,
                )
            )
    return records


def patient_level_split(
    records: list[SampleRecord],
    test_size: float = 0.2,
    val_size: float = 0.15,
    random_state: int = 42,
) -> tuple[list[SampleRecord], list[SampleRecord], list[SampleRecord]]:
    """
    Split dataset into train / validation / test sets ensuring ZERO patient overlap across splits.
    """
    idx = np.arange(len(records))
    groups = np.array([r.patient_id for r in records])

    gss_test = GroupShuffleSplit(n_splits=1, test_size=test_size, random_state=random_state)
    train_val_idx, test_idx = next(gss_test.split(idx, groups=groups))

    rel_val = val_size / (1.0 - test_size)
    gss_val = GroupShuffleSplit(n_splits=1, test_size=rel_val, random_state=random_state)
    tv_groups = groups[train_val_idx]
    tr_rel_idx, val_rel_idx = next(gss_val.split(train_val_idx, groups=tv_groups))

    train_idx = train_val_idx[tr_rel_idx]
    val_idx = train_val_idx[val_rel_idx]

    train_recs = [records[i] for i in train_idx]
    val_recs = [records[i] for i in val_idx]
    test_recs = [records[i] for i in test_idx]

    # Assert strict patient disjointness
    tr_p = {r.patient_id for r in train_recs}
    va_p = {r.patient_id for r in val_recs}
    te_p = {r.patient_id for r in test_recs}
    assert tr_p.isdisjoint(va_p) and tr_p.isdisjoint(te_p) and va_p.isdisjoint(te_p)

    return train_recs, val_recs, test_recs
