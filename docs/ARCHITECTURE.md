# SkinCare AI – Intelligent Skin Health Information Platform
## System Architecture, Database Schema, UI/UX Plan, AI Integration Plan & Roadmap

> **Medical & Regulatory Notice**: SkinCare AI is an **educational and clinical-support platform**, NOT an autonomous diagnostic system. It does not diagnose skin conditions, prescribe medications, or replace a qualified dermatologist.

---

## 1. Complete System Architecture

```
+-----------------------------------------------------------------------------------+
|                        CLIENT LAYER (React + TypeScript + Tailwind)               |
|  - 15 Responsive Pages (Patient, Dermatologist, Admin Portals)                    |
|  - Camera / Mobile Gallery / Drag-and-Drop Upload + Consent Modal                 |
|  - Interactive Image Viewer (Original / Heatmap / Overlay Alpha Slider)           |
|  - Multilingual AI Assistant (English / Urdu / Roman Urdu)                        |
|  - Recharts Clinical-Style Analytics & Skin Journal Side-by-Side Comparison       |
+-----------------------------------------+-----------------------------------------+
                                          | HTTPS / JSON + Multipart Form-Data
                                          | Authorization: Bearer <JWT>
                                          v
+-----------------------------------------------------------------------------------+
|                         API GATEWAY & SECURITY LAYER (FastAPI)                    |
|  - JWT Authentication & bcrypt Password Hashing                                   |
|  - Role-Based Access Control (patient | dermatologist | admin)                    |
|  - Consent Gateways (AI processing consent, Dermatologist image-share consent)    |
|  - Immutable Audit Logger (all auth, image views, deletions, bookings)            |
+-------+-------------------------+-------------------------+-----------------------+
        |                         |                         |
        v                         v                         v
+-------------------+   +--------------------+   +----------------------------------+
| COMPUTER VISION   |   | RAG AI ASSISTANT   |   | CORE DOMAIN SERVICES             |
| & EXPLAINABILITY  |   | (Multilingual)     |   | - User & Profile Management      |
| - Quality Checker |   | - TF-IDF / Vector  |   | - Skin Journal & Image Compare   |
|   (Blur, Lighting,|   |   Retriever over   |   | - Dermatologist Directory        |
|    Resolution,    |   |   Verified Sources |   | - Appointment Booking & Notes    |
|    Framing, Format|   | - Red-Flag Triage  |   | - Medically-Reviewed Library     |
| - CNN / Visual    |   | - EN / UR / Roman  |   | - Admin Model & Content Console  |
|   Pattern Engine  |   |   Urdu Support     |   | - Notifications & Privacy Center |
| - Grad-CAM /      |   +--------------------+   +----------------------------------+
|   Attention Map   |
+---------+---------+
          |
          v
+-----------------------------------------------------------------------------------+
|                     DATA & ENCRYPTED STORAGE LAYER                                |
|  - Relational DB (PostgreSQL in prod / SQLite dev): 13 Normalized Tables          |
|  - Private Encrypted Blob Store (Fernet AES-128-CBC + HMAC-SHA256 at rest)        |
|    * NEVER exposed via public URLs                                                |
|    * Streamed exclusively via RBAC + Consent-verified API routes                  |
+-----------------------------------------------------------------------------------+
```

---

## 2. Database Schema (13 Normalized Tables)

| # | Table | Primary Key | Key Foreign Keys & Purpose |
|---|-------|-------------|----------------------------|
| 1 | `users` | `id` (UUID/String) | Email (unique indexed), `password_hash` (bcrypt), `role` (`patient`/`dermatologist`/`admin`), `is_active`, `preferred_language`, timestamps |
| 2 | `user_profiles` | `id` | `user_id` -> `users.id` (1:1). Full name, phone, DOB/age band, city, skin type, learning interests (JSON), emergency contact, data retention days |
| 3 | `dermatologists` | `id` | `user_id` -> `users.id` (1:1). License number, qualifications, specialties (JSON), clinic name, city, address, bio, consultation fee, availability slots (JSON), `is_verified` |
| 4 | `skin_image_submissions` | `id` | `user_id` -> `users.id`. Encrypted storage path, original filename, body region, user notes, quality status (`suitable`/`borderline`/`unsuitable`), `is_deleted`, timestamps |
| 5 | `image_metadata` | `id` | `submission_id` -> `skin_image_submissions.id` (1:1). Width, height, format, file size bytes, blur score, brightness score, contrast score, framing score, quality issues (JSON), SHA-256 checksum |
| 6 | `ai_models` | `id` | `version` (unique), architecture (`MobileNetV2` / `EfficientNet-B0` / `Visual-Pattern-Demo`), task scope, mode (`demonstration` / `validated`), validation metrics (JSON), `is_active`, limitations text |
| 7 | `ai_analysis_results` | `id` | `submission_id` -> `skin_image_submissions.id`, `model_id` -> `ai_models.id`. Pattern label, confidence/similarity scores (JSON), uncertainty score, `is_uncertain`, `is_ood`, `is_demo_mode`, heatmap & overlay encrypted paths, educational explanation, limitations, disclaimer |
| 8 | `educational_articles` | `id` | `author_id` -> `users.id`, `reviewed_by_id` -> `users.id`. Slug (unique), title, category, summary, body markdown, FAQs (JSON), video URL, review status (`draft`/`reviewed`/`published`), `reviewed_at` |
| 9 | `user_journal_entries` | `id` | `user_id` -> `users.id`, `submission_id` -> `skin_image_submissions.id` (nullable). Title, body area, user observations, mood/comfort tag, entry date, timestamps |
| 10 | `appointments` | `id` | `patient_id` -> `users.id`, `dermatologist_id` -> `dermatologists.id`, `shared_submission_id` -> `skin_image_submissions.id` (nullable). Slot datetime, status (`pending`/`confirmed`/`completed`/`cancelled`), reason, `share_image_consent`, dermatologist observations (non-prescriptive clinical notes) |
| 11 | `notifications` | `id` | `user_id` -> `users.id`. Type, title, message, `is_read`, link target, created_at |
| 12 | `user_consent_records` | `id` | `user_id` -> `users.id`, `submission_id` (nullable), `appointment_id` (nullable). Consent type (`ai_processing`/`dermatologist_share`/`data_retention`), `granted` (bool), consent text version, IP/user-agent, timestamps |
| 13 | `audit_logs` | `id` | `actor_user_id` -> `users.id` (nullable). Action, resource type, resource id, details (JSON), IP address, timestamp |

Additional supporting tables for real DB-backed features:
- `saved_articles` (`user_id`, `article_id`, `created_at`) — real user bookmarks shown on Dashboard & Library.
- `chat_messages` (`id`, `user_id`, `session_id`, `role`, `language`, `content`, `sources_json`, `urgent_flag`, `created_at`) — real persisted assistant history.

---

## 3. Project Folder Structure

```
skincare-ai/
├── backend/
│   ├── app/
│   │   ├── main.py                 # FastAPI app, CORS, SPA serving, startup seed
│   │   ├── core/
│   │   │   ├── config.py           # Environment config & secrets validation
│   │   │   ├── security.py         # bcrypt hashing, JWT tokens, Fernet file encryption
│   │   │   └── deps.py             # Auth & RBAC dependency guards
│   │   ├── db/
│   │   │   ├── base.py             # SQLAlchemy DeclarativeBase & Engine (Postgres/SQLite)
│   │   │   ├── models.py           # All 13+ normalized ORM models
│   │   │   └── seed.py             # Medically-reviewed articles, demo derm profiles, AI model registry
│   │   ├── ml/
│   │   │   ├── quality_checker.py  # Blur, lighting, resolution, framing, format CV checks
│   │   │   ├── analyzer.py         # Educational CV pattern analyzer + optional PyTorch CNN loader
│   │   │   └── explainability.py   # Grad-CAM / Spatial Attention Heatmap & Overlay generator
│   │   ├── assistant/
│   │   │   └── rag_engine.py       # TF-IDF Vector RAG, Red-Flag detector, EN/UR/Roman Urdu
│   │   ├── data/
│   │   │   └── knowledge_base.json # Verified dermatology educational corpus (EN/UR/Roman Urdu)
│   │   ├── schemas/                # Pydantic v2 request/response schemas
│   │   └── api/v1/                 # Modular REST routers (auth, dashboard, submissions, journal,
│   │                               # assistant, dermatologists, appointments, library, admin, privacy)
│   ├── tests/                      # Comprehensive pytest suite (auth, RBAC, CV quality, AI, RAG, privacy)
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── package.json
│   ├── tsconfig.json
│   ├── tailwind.config.js
│   ├── vite.config.ts
│   └── src/
│       ├── api/client.ts           # Typed API client with JWT & blob image fetching
│       ├── context/AuthContext.tsx
│       ├── components/             # Reusable UI cards, ProtectedImage, HeatMapViewer, Disclaimers
│       └── pages/                  # All 15 required pages + Dermatologist portal
├── ml_pipeline/
│   ├── dataset.py                  # License verification, preprocessing, patient-level splits
│   ├── model.py                    # EfficientNet-B0 / MobileNetV2 + Grad-CAM hooks
│   ├── train.py                    # Training loop with patient-level separation
│   ├── evaluate.py                 # Confusion matrix, Precision/Recall/F1, AUROC, skin-tone fairness
│   └── MODEL_CARD.md               # Dataset bias, uncertainty, limitations, regulatory posture
├── docs/
│   ├── ARCHITECTURE.md
│   ├── API_DOCS.md
│   └── DATABASE_SETUP.md
└── docker-compose.yml              # PostgreSQL + FastAPI + Frontend deployment stack
```

---

## 4. UI/UX Design Plan

- **Visual System**: Clean clinical white (`#FFFFFF` / `#F8FAFC`), soft medical teal (`#0D9488` / `#14B8A6`), deep medical blue (`#0369A1` / `#0284C7`), slate typography (`Inter` / `Plus Jakarta Sans`), `rounded-2xl` cards with subtle hairline borders (`border-slate-200/80`).
- **Safety & Transparency First**:
  - Prominent non-diagnostic banner on AI results and assistant pages.
  - Clear **"Demonstration Mode — Educational Visual-Pattern Assessment"** badge whenever running without clinically validated weights.
  - Explicit consent checkboxes before processing images or sharing with a dermatologist.
- **15 Required Pages**:
  1. Landing Page (`/`)
  2. Registration / Login (`/auth`)
  3. User Dashboard (`/dashboard`) — real DB metrics & Recharts trend chart
  4. Skin Image Upload (`/upload`) — camera capture, mobile gallery, drag-and-drop, consent gate
  5. Image Quality Assessment (`/quality/:id`) — numeric CV metrics & retake guidance
  6. AI Educational Analysis (`/analysis/:id`) — Grad-CAM / attention overlay viewer + limitations + next steps
  7. Image Comparison (`/compare`) — side-by-side encrypted photograph comparison
  8. Skin Health Journal (`/journal`) — private timeline, notes, delete controls
  9. AI Skin Assistant (`/assistant`) — EN / Urdu / Roman Urdu RAG chat with source citations
  10. Dermatologist Directory (`/dermatologists`) — filter by city, specialty, availability
  11. Appointment Booking (`/appointments`) — slot booking, optional consented image attach, derm review portal
  12. Educational Library (`/library`) — 9 categories, medically reviewed articles, FAQs, videos, bookmarking
  13. User Profile (`/profile`) — personal profile & learning interests
  14. Admin Dashboard (`/admin`) — real system analytics, user/derm/content/model version management
  15. Settings & Privacy (`/privacy`) — consent log, retention policy, data export/deletion, audit log

---

## 5. AI Model Integration Plan

1. **Gate 1 — Deterministic Image Quality Check**: Format, dimensions (`>=224px`), Laplacian blur variance, exposure/brightness, contrast, and center-region framing. Unsuitable images are rejected from AI inference with actionable guidance.
2. **Gate 2 — Supported Image Analysis & Uncertainty Handling**:
   - **Validated PyTorch Mode** (when `MODEL_WEIGHTS_PATH` points to an approved checkpoint): Runs MobileNetV2/EfficientNet-B0 with softmax temperature scaling, Shannon entropy uncertainty check, and OOD check.
   - **Built-in Demonstration Mode** (default when no clinical checkpoint is configured): Uses deterministic computer-vision features (erythema index, texture roughness, pigment contrast, edge irregularity, skin-tone/OOD bounds) to classify into *non-diagnostic visual appearance descriptors* with calibrated similarity scores and uncertainty flagging—never random scores, never disease diagnoses.
3. **Gate 3 — Explainable AI**: Produces Original, Attention Heatmap, and Alpha-Blended Overlay images encrypted at rest, with explicit explanation that heatmaps indicate mathematical model attention, not confirmed pathology.
4. **RAG Assistant**: Curated, medically reviewed knowledge base indexed with TF-IDF + cosine similarity (`scikit-learn`), supporting English, Urdu, and Roman Urdu, with urgent-symptom escalation and zero prescribing/diagnosing behavior.

---

## 6. Development Roadmap (10 Phases)

- **Phase 1**: Project architecture, folder structure, environment config, docs.
- **Phase 2**: PostgreSQL/SQLite 13-table schema, Fernet storage encryption, JWT + bcrypt auth, RBAC.
- **Phase 3**: User dashboard & encrypted skin image upload (camera, gallery, drag-drop, consent).
- **Phase 4**: Real CV image quality assessment (blur, lighting, resolution, framing, format).
- **Phase 5**: AI image-analysis engine (documented demo mode + PyTorch CNN hook, uncertainty & OOD).
- **Phase 6**: Explainable AI visualization (Grad-CAM / spatial attention heatmap & overlay).
- **Phase 7**: Multilingual RAG AI Skin Health Assistant (EN, Urdu, Roman Urdu) + urgent triage.
- **Phase 8**: Skin Health Journal & side-by-side Image Comparison tool.
- **Phase 9**: Dermatologist Directory, consented appointment booking, dermatologist review console, Educational Library & Admin Console.
- **Phase 10**: Separate PyTorch ML training/validation pipeline, comprehensive pytest suite, API/DB docs, and full end-to-end verification.
