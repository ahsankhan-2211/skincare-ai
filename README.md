# SkinCare AI – Intelligent Skin Health Information Platform

> **Disclaimer**: SkinCare AI is an **educational and clinical-support platform**, NOT an autonomous diagnostic tool. It never claims to diagnose skin diseases, prescribe medications, or replace a qualified dermatologist.

## Key Capabilities
- **Three Role Portals (RBAC)**: Patient/User, Dermatologist, and Administrator secured with JWT & bcrypt.
- **Image Quality Gate**: Real computer-vision assessment of format (JPG/JPEG/PNG), resolution, Laplacian blur variance, lighting/brightness, contrast, and center framing. Unsuitable photos are rejected from AI inference.
- **Explainable Educational AI (Demonstration Mode)**: Deterministic visual-pattern descriptor engine + Spatial Attention / Grad-CAM heatmap and overlay visualizations with uncertainty and out-of-distribution checks.
- **Privacy & Encryption at Rest**: EXIF metadata stripped on upload; images and heatmaps Fernet-encrypted on private disk and streamed exclusively via authenticated RBAC + consent-verified endpoints.
- **Multilingual RAG Assistant**: TF-IDF cosine-similarity Retrieval-Augmented Generation over medically reviewed dermatology sources in **English**, **Urdu**, and **Roman Urdu**, with urgent red-flag escalation.
- **Skin Health Journal & Side-by-Side Comparison**: Private timeline notes and dual-image visual comparison.
- **Dermatologist Directory & Consented Booking**: Filter verified dermatologists, book slots, attach encrypted images only with explicit consent, and allow dermatologists to record observations.
- **Medically-Reviewed Library**: 9 skin-health categories with FAQs, video links, bookmarking, and interest-based recommendations.

## Running Locally

### 1. Backend (FastAPI)
```bash
cd skincare-ai/backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
- API Docs: `http://localhost:8000/docs`
- Health check: `http://localhost:8000/api/health`

### 2. Frontend (React + TypeScript + Tailwind)
Requires Node.js 18+:
```bash
cd skincare-ai/frontend
npm install
npm run dev
```
- Open `http://localhost:5173`

### 3. ML Training & Evaluation Smoke Test
```bash
cd skincare-ai
python ml_pipeline/train.py --synthetic-smoke-test
```

### 4. Automated Test Suite
```bash
cd skincare-ai/backend
pytest -v
```

### Demo Accounts (Seeded Automatically)
- **Patient**: `patient@skincareai.demo` / `PatientDemo@2026`
- **Dermatologist**: `dr.ayesha@skincareai.demo` / `DermDemo@2026`
- **Admin**: `admin@skincareai.demo` / `AdminDemo@2026`
