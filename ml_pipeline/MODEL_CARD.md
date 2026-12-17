# SkinCare AI — Model Card & Validation Governance

## 1. Intended Use & Scope
- **Supported Task**: Educational visual appearance categorization (redness-dominant, dry/textured, pigmented contrast, uniform tone) to support user skin-health literacy.
- **Explicitly Out of Scope**: Clinical diagnosis, skin cancer detection/exclusion, triage replacement, or treatment/medication prescribing.

## 2. Current Runtime Mode
- **Default Mode**: `skincare-vis-demo-v1.0` (**Demonstration Mode**). Computes deterministic computer-vision descriptors (erythema index, texture gradient, pigment contrast, and saturation OOD bounds) rather than unverified deep-learning claims.
- **PyTorch CNN Hook**: `ml_pipeline/model.py` supports MobileNetV2 and EfficientNet-B0 with Grad-CAM when clinically validated, regulator-approved weights are supplied.

## 3. Dataset Governance & Bias Risks
- Any future training dataset must carry explicit research/commercial licensing (`CC-BY-4.0`, `CC0-1.0`, or IRB approval) and patient-level train/val/test separation (`GroupShuffleSplit`) to avoid patient memorization leakage.
- **Known Biases in Dermatology AI**:
  - Under-representation of darker Fitzpatrick skin phototypes (V–VI) can lower sensitivity and alter redness/erythema calibration.
  - Device color-balance differences (iOS vs Android vs clinical dermoscopes) and ambient lighting strongly shift RGB statistics.
  - Motion blur, flash glare, and cosmetics create false texture/contrast artifacts.

## 4. Uncertainty, Out-of-Distribution & Quality Gating
- **Quality Gate**: Rejects blurry, dark, overexposed, low-resolution, or unsupported formats before AI inference.
- **Uncertainty**: Computes normalized Shannon entropy across pattern scores; flags high-entropy results explicitly.
- **OOD Check**: Flags unusual color/saturation distributions outside normal skin-photography ranges.
