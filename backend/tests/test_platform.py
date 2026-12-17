"""Comprehensive end-to-end tests for SkinCare AI (auth, RBAC, CV quality, AI, heatmap, RAG, booking, privacy)."""

from __future__ import annotations

import io
import os
from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    tmp_dir = tmp_path_factory.mktemp("skincare_test")
    db_file = tmp_dir / "test_skincare.db"
    media_dir = tmp_dir / "encrypted_media"

    os.environ["DATABASE_URL"] = f"sqlite:///{db_file.as_posix()}"
    os.environ["PRIVATE_STORAGE_DIR"] = str(media_dir)

    from app.core.config import get_settings
    get_settings.cache_clear()

    from app.db.base import Base, engine
    # Rebind engine isn't needed if imported fresh, but create_all ensures schema exists
    from app.main import app

    with TestClient(app) as tc:
        yield tc, media_dir


def _make_png_bytes(width=420, height=420, mode="skin_textured") -> bytes:
    rng = np.random.default_rng(7)
    if mode == "skin_textured":
        # Warm skin-like tone with clear local texture & central focus so Laplacian blur passes cleanly
        base = np.zeros((height, width, 3), dtype=np.uint8)
        base[:, :, 0] = 205
        base[:, :, 1] = 160
        base[:, :, 2] = 135
        noise = rng.integers(-28, 29, size=(height, width, 3))
        arr = np.clip(base.astype(np.int16) + noise, 0, 255).astype(np.uint8)
        # Central erythematous/textured patch for clear framing & saliency
        arr[120:300, 120:300, 0] = np.clip(arr[120:300, 120:300, 0].astype(np.int16) + 32, 0, 255).astype(np.uint8)
        arr[120:300, 120:300, 1] = np.clip(arr[120:300, 120:300, 1].astype(np.int16) - 25, 0, 255).astype(np.uint8)
    elif mode == "blurry_flat":
        arr = np.full((height, width, 3), 130, dtype=np.uint8)
    elif mode == "too_dark":
        arr = rng.integers(5, 20, size=(height, width, 3), dtype=np.uint8)
    elif mode == "ood_blue":
        arr = np.zeros((height, width, 3), dtype=np.uint8)
        arr[:, :, 2] = 220
        arr[:, :, 1] = 180
        noise = rng.integers(-30, 31, size=(height, width, 3))
        arr = np.clip(arr.astype(np.int16) + noise, 0, 255).astype(np.uint8)
    else:
        arr = np.full((height, width, 3), 180, dtype=np.uint8)

    buf = io.BytesIO()
    Image.fromarray(arr, mode="RGB").save(buf, format="PNG")
    return buf.getvalue()


def _login(tc: TestClient, email: str, password: str) -> str:
    res = tc.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def test_1_authentication_and_registration(client):
    tc, _ = client
    reg = tc.post(
        "/api/v1/auth/register",
        json={
            "email": "newpatient@test.demo",
            "password": "StrongPassword!123",
            "full_name": "Zara Ali",
            "role": "patient",
            "city": "Karachi",
        },
    )
    assert reg.status_code == 201, reg.text
    data = reg.json()
    assert data["user"]["role"] == "patient"
    assert data["access_token"]

    bad_login = tc.post(
        "/api/v1/auth/login",
        json={"email": "newpatient@test.demo", "password": "wrongpassword"},
    )
    assert bad_login.status_code == 401


def test_2_consent_required_and_quality_rejection(client):
    tc, _ = client
    token = _login(tc, "patient@skincareai.demo", "PatientDemo@2026")
    headers = {"Authorization": f"Bearer {token}"}

    # Missing consent must be rejected
    no_consent = tc.post(
        "/api/v1/submissions/upload",
        headers=headers,
        files={"file": ("skin.png", _make_png_bytes(), "image/png")},
        data={"consent_granted": "false", "body_region": "forearm"},
    )
    assert no_consent.status_code == 400

    # Unsupported format (e.g. text bytes) must be rejected cleanly
    bad_fmt = tc.post(
        "/api/v1/submissions/upload",
        headers=headers,
        files={"file": ("note.txt", b"not-an-image", "text/plain")},
        data={"consent_granted": "true", "body_region": "forearm"},
    )
    assert bad_fmt.status_code == 422

    # Low resolution image must be flagged unsuitable and NOT receive forced AI prediction
    low_res = tc.post(
        "/api/v1/submissions/upload",
        headers=headers,
        files={"file": ("small.png", _make_png_bytes(100, 100), "image/png")},
        data={"consent_granted": "true", "body_region": "forearm"},
    )
    assert low_res.status_code == 201
    assert low_res.json()["quality_status"] == "unsuitable"
    assert low_res.json()["analysis"] is None

    # Dark/blurry image must also be flagged unsuitable
    dark = tc.post(
        "/api/v1/submissions/upload",
        headers=headers,
        files={"file": ("dark.png", _make_png_bytes(420, 420, "too_dark"), "image/png")},
        data={"consent_granted": "true", "body_region": "forearm"},
    )
    assert dark.status_code == 201
    assert dark.json()["quality_status"] == "unsuitable"
    assert dark.json()["analysis"] is None


def test_3_suitable_upload_ai_analysis_and_heatmap(client):
    tc, media_dir = client
    token = _login(tc, "patient@skincareai.demo", "PatientDemo@2026")
    headers = {"Authorization": f"Bearer {token}"}

    res = tc.post(
        "/api/v1/submissions/upload",
        headers=headers,
        files={"file": ("clear_skin.png", _make_png_bytes(420, 420, "skin_textured"), "image/png")},
        data={"consent_granted": "true", "body_region": "forearm", "user_notes": "Dry redness check"},
    )
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["quality_status"] in {"suitable", "borderline"}
    assert body["analysis"] is not None
    assert body["analysis"]["is_demo_mode"] is True
    assert "cannot confirm or exclude" in body["analysis"]["disclaimer"].lower()
    assert body["analysis"]["has_heatmap"] is True

    sub_id = body["id"]

    # Encrypted media streaming works for owner
    for kind in ("original", "heatmap", "overlay"):
        m = tc.get(f"/api/v1/submissions/{sub_id}/media/{kind}", headers=headers)
        assert m.status_code == 200
        assert len(m.content) > 100

    # Verify files on disk are Fernet-encrypted (NOT raw PNG magic bytes)
    enc_files = list(Path(media_dir).rglob("*.enc"))
    assert len(enc_files) >= 3
    for f in enc_files:
        assert not f.read_bytes().startswith(b"\x89PNG")


def test_4_ood_and_uncertainty_handling(client):
    tc, _ = client
    token = _login(tc, "patient@skincareai.demo", "PatientDemo@2026")
    headers = {"Authorization": f"Bearer {token}"}

    ood = tc.post(
        "/api/v1/submissions/upload",
        headers=headers,
        files={"file": ("blue_obj.png", _make_png_bytes(420, 420, "ood_blue"), "image/png")},
        data={"consent_granted": "true", "body_region": "unspecified"},
    )
    assert ood.status_code == 201
    analysis = ood.json()["analysis"]
    assert analysis is not None
    assert analysis["is_out_of_distribution"] is True
    assert analysis["is_uncertain"] is True
    assert analysis["confidence_score"] is None


def test_5_multilingual_rag_chatbot_and_guardrails(client):
    tc, _ = client
    token = _login(tc, "patient@skincareai.demo", "PatientDemo@2026")
    headers = {"Authorization": f"Bearer {token}"}

    en = tc.post(
        "/api/v1/assistant/chat",
        headers=headers,
        json={"message": "What does SPF mean?", "language": "en"},
    )
    assert en.status_code == 200
    assert "sun protection factor" in en.json()["answer"].lower()
    assert len(en.json()["sources"]) >= 1

    ur = tc.post(
        "/api/v1/assistant/chat",
        headers=headers,
        json={"message": "خشک جلد کیا ہے؟", "language": "ur"},
    )
    assert ur.status_code == 200
    assert ur.json()["language"] == "ur"

    roman = tc.post(
        "/api/v1/assistant/chat",
        headers=headers,
        json={"message": "Khushk jild ke liye kya karein?", "language": "roman_ur"},
    )
    assert roman.status_code == 200
    assert roman.json()["language"] == "roman_ur"

    urgent = tc.post(
        "/api/v1/assistant/chat",
        headers=headers,
        json={"message": "I have bleeding and fever with spreading rash", "language": "en"},
    )
    assert urgent.status_code == 200
    assert urgent.json()["urgent_flag"] is True


def test_6_journal_appointments_consent_rbac_and_deletion(client):
    tc, _ = client
    patient_tok = _login(tc, "patient@skincareai.demo", "PatientDemo@2026")
    derm_tok = _login(tc, "dr.ayesha@skincareai.demo", "DermDemo@2026")
    admin_tok = _login(tc, "admin@skincareai.demo", "AdminDemo@2026")

    p_hdr = {"Authorization": f"Bearer {patient_tok}"}
    d_hdr = {"Authorization": f"Bearer {derm_tok}"}
    a_hdr = {"Authorization": f"Bearer {admin_tok}"}

    # List submissions
    subs = tc.get("/api/v1/submissions", headers=p_hdr).json()
    sub_id = subs[0]["id"]

    # Other patient cannot view this submission
    other_tok = _login(tc, "newpatient@test.demo", "StrongPassword!123")
    assert (
        tc.get(f"/api/v1/submissions/{sub_id}", headers={"Authorization": f"Bearer {other_tok}"}).status_code
        == 404
    )

    # Dermatologist WITHOUT consent cannot view patient's image
    assert tc.get(f"/api/v1/submissions/{sub_id}/media/original", headers=d_hdr).status_code == 403

    # Patient creates journal entry
    j = tc.post(
        "/api/v1/journal",
        headers=p_hdr,
        json={
            "title": "Week 1 check",
            "body_area": "forearm",
            "notes": "Mild dryness in morning",
            "submission_id": sub_id,
        },
    )
    assert j.status_code == 201

    # Patient books appointment WITH explicit image sharing consent
    derms = tc.get("/api/v1/dermatologists").json()
    ayesha = next(d for d in derms if "Ayesha" in d["full_name"])
    appt = tc.post(
        "/api/v1/dermatologists/appointments",
        headers=p_hdr,
        json={
            "dermatologist_id": ayesha["id"],
            "slot_datetime": ayesha["availability_slots"][0]["slot"],
            "consultation_mode": "video",
            "reason": "Evaluate dry patch",
            "shared_submission_id": sub_id,
            "share_image_consent": True,
        },
    )
    assert appt.status_code == 201, appt.text
    appt_id = appt.json()["id"]

    # Now consented dermatologist CAN view the shared image and add observations
    assert tc.get(f"/api/v1/submissions/{sub_id}/media/original", headers=d_hdr).status_code == 200
    obs = tc.put(
        f"/api/v1/dermatologists/appointments/{appt_id}/observations",
        headers=d_hdr,
        json={"observations": "Recommend gentle fragrance-free emollient and in-person follow-up if needed.", "status": "completed"},
    )
    assert obs.status_code == 200

    # RBAC: Patient cannot access /admin/analytics; Admin CAN
    assert tc.get("/api/v1/admin/analytics", headers=p_hdr).status_code == 403
    admin_stats = tc.get("/api/v1/admin/analytics", headers=a_hdr)
    assert admin_stats.status_code == 200
    assert admin_stats.json()["totals"]["active_submissions"] >= 1

    # User-controlled image deletion removes encrypted file & blocks subsequent fetch
    del_res = tc.delete(f"/api/v1/submissions/{sub_id}", headers=p_hdr)
    assert del_res.status_code == 200
    assert tc.get(f"/api/v1/submissions/{sub_id}/media/original", headers=p_hdr).status_code == 403


def test_7_library_dashboard_and_privacy(client):
    tc, _ = client
    p_tok = _login(tc, "patient@skincareai.demo", "PatientDemo@2026")
    p_hdr = {"Authorization": f"Bearer {p_tok}"}

    cats = tc.get("/api/v1/library/categories").json()
    assert len(cats) == 9

    articles = tc.get("/api/v1/library/articles", headers=p_hdr).json()
    assert len(articles) >= 9
    first_id = articles[0]["id"]

    # Bookmark & verify real SQL dashboard metrics reflect it
    save_res = tc.post(f"/api/v1/library/articles/{first_id}/save", headers=p_hdr)
    assert save_res.status_code == 200
    assert save_res.json()["saved"] is True

    dash = tc.get("/api/v1/dashboard/summary", headers=p_hdr).json()
    assert dash["metrics"]["saved_articles"] >= 1

    # Privacy settings update + audit trail
    priv = tc.put(
        "/api/v1/privacy/settings",
        headers=p_hdr,
        json={"data_retention_days": 90, "allow_research_opt_in": False},
    )
    assert priv.status_code == 200
    overview = tc.get("/api/v1/privacy/overview", headers=p_hdr).json()
    assert overview["data_retention_days"] == 90
    assert len(overview["consents"]) >= 1
    assert len(overview["audit_logs"]) >= 1

