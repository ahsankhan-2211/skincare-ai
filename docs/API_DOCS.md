# SkinCare AI — REST API Documentation

Base URL: `http://localhost:8000/api/v1`  
Interactive Swagger UI: `http://localhost:8000/docs`

## Authentication & Profile (`/api/v1/auth`)
- `POST /auth/register` — Register `patient` or `dermatologist` account, returns JWT + profile.
- `POST /auth/login` — Authenticate with email/password, returns JWT Bearer token.
- `GET /auth/me` — Fetch authenticated user and profile.
- `PUT /auth/profile` — Update profile, preferred language (`en`/`ur`/`roman_ur`), learning interests.
- `GET /auth/notifications` & `POST /auth/notifications/{id}/read` — Manage in-app notifications.

## Submissions, Quality Gate & Explainable AI (`/api/v1/submissions`)
- `POST /submissions/upload` — Multipart upload (`file`, `body_region`, `user_notes`, `capture_source`, `consent_granted`). Strips EXIF, Fernet-encrypts at rest, assesses quality, and runs educational analysis only if quality is `suitable` or `borderline`.
- `GET /submissions` — List authenticated user's active submissions.
- `GET /submissions/{id}` — Retrieve full quality + AI educational analysis report (owner or consented dermatologist only).
- `GET /submissions/{id}/media/{original|heatmap|overlay}` — Stream decrypted image bytes strictly after RBAC + consent verification.
- `DELETE /submissions/{id}` — Permanently delete encrypted files from storage and mark record deleted.

## Dashboard & Privacy (`/api/v1/dashboard/summary`, `/api/v1/privacy/*`)
- `GET /dashboard/summary` — Real-time SQL aggregations for submissions, quality breakdown, appointments, saved articles.
- `GET /privacy/overview` & `PUT /privacy/settings` — Retention policy, consent records, and personal audit log.

## Skin Health Journal (`/api/v1/journal`)
- `GET /journal`, `POST /journal`, `DELETE /journal/{id}` — Personal records optionally linked to submissions.

## Multilingual RAG Assistant (`/api/v1/assistant`)
- `POST /assistant/chat` — Accepts `{message, language: "auto"|"en"|"ur"|"roman_ur", session_id}`. Returns retrieved verified sources, urgent symptom triage flag, and educational disclaimer.
- `GET /assistant/history`, `DELETE /assistant/history`

## Dermatologists & Appointments (`/api/v1/dermatologists`)
- `GET /dermatologists` — Filter verified dermatologists by `city`, `specialty`, `only_available`.
- `POST /dermatologists/appointments` — Book consultation with optional `shared_submission_id` + `share_image_consent=true`.
- `GET /dermatologists/appointments/me` — Patient or dermatologist appointment list.
- `PUT /dermatologists/appointments/{id}/observations` — Dermatologist-only observation notes.
- `PUT /dermatologists/me/availability` — Dermatologist-only slot management.

## Educational Library (`/api/v1/library`)
- `GET /library/categories`, `GET /library/articles`, `GET /library/recommendations`, `POST /library/articles/{id}/save`

## Admin Console (`/api/v1/admin` — Role: `admin`)
- `GET /admin/analytics`, `GET /admin/users`, `PUT /admin/users/{id}/status`, `GET /admin/dermatologists`, `PUT /admin/dermatologists/{id}/verify`, `GET /admin/articles`, `POST /admin/articles`, `GET /admin/models`, `POST /admin/models`, `GET /admin/audit-logs`
