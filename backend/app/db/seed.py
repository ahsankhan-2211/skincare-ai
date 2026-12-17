"""Database seed data: medically-reviewed education library, dermatologist directory, AI model registry, and demo accounts."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.db.models import (
    AIModel,
    Dermatologist,
    EducationalArticle,
    Notification,
    User,
    UserProfile,
)


EDUCATIONAL_ARTICLES_SEED = [
    {
        "slug": "understanding-acne-basics",
        "title": "Understanding Acne: Causes, Triggers, and Gentle Daily Care",
        "category": "Acne education",
        "summary": "Learn how clogged pores, excess sebum, and inflammation lead to acne, and evidence-based habits that support clearer skin.",
        "reading_minutes": 5,
        "reviewer_name": "Dr. Ayesha Siddiqui, FCPS (Dermatology)",
        "video_url": "https://www.youtube.com/embed/dQw4w9WgXcQ",
        "video_title": "Dermatologist Overview: Non-Irritating Acne Cleansing Routine",
        "content_markdown": """### What Causes Acne?
Acne commonly develops when hair follicles become blocked by a mix of **sebum (natural skin oil)** and dead skin cells. Cutibacterium acnes bacteria and localized inflammation can produce whiteheads, blackheads, papules, or deeper nodules.

### Gentle Evidence-Based Skin Habits
- **Cleanse mildly twice daily**: Use a non-comedogenic, fragrance-free cleanser instead of harsh scrubs.
- **Avoid picking or squeezing**: Physical manipulation increases post-inflammatory hyperpigmentation and scarring risk.
- **Choose non-comedogenic moisturizers**: Even oily or acne-prone skin needs barrier hydration.
- **Sun protection**: Broad-spectrum SPF 30+ helps protect healing spots from darkening.

### When to Consult a Dermatologist
Seek professional medical evaluation if acne is painful, cystic, leaving scars, not improving with gentle over-the-counter care, or affecting your well-being.""",
        "faqs": [
            {"q": "Does washing my face more often cure acne?", "a": "No. Over-washing strips the skin barrier and can worsen irritation and oil rebound. Twice daily is usually sufficient."},
            {"q": "Can moisturizers cause breakouts?", "a": "Look for 'non-comedogenic' and 'oil-free' labels formulated not to clog pores."},
        ],
    },
    {
        "slug": "managing-dry-skin-barrier",
        "title": "Dry Skin (Xerosis): Restoring Hydration and Barrier Function",
        "category": "Dry skin",
        "summary": "Explore why skin loses moisture in dry climates or winter and how ceramides, humectants, and lukewarm showers protect the barrier.",
        "reading_minutes": 4,
        "reviewer_name": "Dr. Hamza Qureshi, MD (Dermatology)",
        "video_title": "How to Lock In Moisture After Bathing",
        "video_url": "",
        "content_markdown": """### Why Skin Becomes Dry
Healthy skin relies on a lipid-rich outer layer (stratum corneum) to retain water. Hot showers, low humidity, harsh soaps, and aging reduce these protective lipids.

### Practical Hydration Steps
1. **Shorten lukewarm showers** (5–10 minutes) instead of hot water.
2. **Apply moisturizer on damp skin** within 3 minutes of patting dry.
3. **Look for barrier ingredients**: Ceramides, glycerin, hyaluronic acid, and petrolatum.
4. **Use fragrance-free syndet cleansers** rather than alkaline bar soaps.

### When to Seek Care
Consult a clinician if dryness is accompanied by deep cracking, bleeding, oozing, severe itching disrupting sleep, or signs of infection.""",
        "faqs": [
            {"q": "Is ointment better than lotion for very dry skin?", "a": "Creams and ointments seal moisture more effectively than thin water-based lotions."},
        ],
    },
    {
        "slug": "eczema-atopic-dermatitis-guide",
        "title": "Eczema Information: Triggers, Flare Patterns, and Supportive Care",
        "category": "Eczema information",
        "summary": "An accessible educational guide to atopic dermatitis, common environmental triggers, and when a dermatologist should evaluate persistent rashes.",
        "reading_minutes": 6,
        "reviewer_name": "Dr. Ayesha Siddiqui, FCPS (Dermatology)",
        "video_title": "Understanding the Skin Barrier in Eczema",
        "video_url": "",
        "content_markdown": """### What Is Eczema?
Eczema (most commonly **atopic dermatitis**) refers to a group of conditions that cause dry, itchy, inflamed, and sensitive patches of skin. It is not contagious.

### Common Triggers
- Fragrance, harsh detergents, and wool fabrics
- Sudden temperature or humidity shifts
- Sweat, stress, and dry indoor heating

### Supportive Daily Habits
- Moisturize generously multiple times a day with bland, fragrance-free emollients.
- Wear breathable cotton clothing and use mild, dye-free laundry detergent.
- Discuss targeted treatment plans directly with a qualified dermatologist; avoid unprescribed steroid creams without medical guidance.""",
        "faqs": [
            {"q": "Is eczema contagious?", "a": "No, eczema cannot spread from person to person through touch."},
            {"q": "Can AI confirm if my rash is eczema?", "a": "No. Only a qualified clinician can diagnose eczema after examining your skin and medical history."},
        ],
    },
    {
        "slug": "sun-protection-spf-essentials",
        "title": "Sun Protection & What SPF Means: UV Defense for All Skin Tones",
        "category": "Sun protection",
        "summary": "Understand UVA vs UVB rays, SPF numbers, proper sunscreen application amounts, and why sun protection matters across every skin tone.",
        "reading_minutes": 5,
        "reviewer_name": "Dr. Sana Tariq, MBBS, DDerm",
        "video_title": "Two-Finger Sunscreen Rule Explained",
        "video_url": "",
        "content_markdown": """### What Does SPF Mean?
**SPF (Sun Protection Factor)** measures protection against **UVB** rays, the primary cause of sunburn. **Broad-spectrum** sunscreens also protect against **UVA** rays, which penetrate deeper and contribute to premature skin aging and pigment changes.

### Daily Sun Safety Checklist
- Choose **Broad-Spectrum SPF 30 or higher**.
- Apply generously (~two finger-lengths for face and neck) 15 minutes before outdoor exposure.
- Reapply every 2 hours outdoors, or immediately after swimming or heavy sweating.
- Pair sunscreen with wide-brimmed hats, UV-blocking sunglasses, and shade during peak midday sun (10 AM – 4 PM).""",
        "faqs": [
            {"q": "Do darker skin tones still need sunscreen?", "a": "Yes. While melanin offers some natural UV filtering, UV radiation still causes hyperpigmentation, photoaging, and skin cancer risk across all skin tones."},
        ],
    },
    {
        "slug": "daily-skin-hygiene-basics",
        "title": "Maintaining General Skin Hygiene Without Over-Stripping",
        "category": "Skin hygiene",
        "summary": "Balanced daily hygiene routines that keep skin clean, comfortable, and microbiome-friendly without harsh scrubbing.",
        "reading_minutes": 4,
        "reviewer_name": "Dr. Hamza Qureshi, MD (Dermatology)",
        "video_title": "",
        "video_url": "",
        "content_markdown": """### Balanced Hygiene Principles
Good skin hygiene removes sweat, environmental pollutants, and excess oil while respecting the skin's natural acidic mantle (pH ~4.7–5.5).

### Core Habits
- **Wash hands regularly** with gentle soap and apply hand cream afterward.
- **Cleanse after heavy sweating** to prevent clogged pores and fungal irritation in skin folds.
- **Use clean towels and pillowcases** changed regularly.
- **Skip abrasive physical scrubs** or alcohol-heavy toners that damage barrier integrity.""",
        "faqs": [
            {"q": "Are antibacterial soaps needed for daily showering?", "a": "For routine everyday bathing, mild plain soap or syndet cleansers are generally recommended over harsh antibacterial soaps."},
        ],
    },
    {
        "slug": "common-causes-skin-irritation",
        "title": "Common Causes of Skin Irritation & Contact Sensitivity",
        "category": "General skin irritation",
        "summary": "Recognize irritant vs allergic contact triggers from cosmetics, metals, plants, and fragrances—and when to seek medical help.",
        "reading_minutes": 5,
        "reviewer_name": "Dr. Sana Tariq, MBBS, DDerm",
        "video_title": "",
        "video_url": "",
        "content_markdown": """### Why Skin Gets Irritated
Everyday redness, stinging, or itching often stems from **contact dermatitis**—either direct irritation (acids, retinoids, strong soaps) or delayed sensitivity (fragrance mixes, nickel jewelry, hair dyes).

### Practical Steps
- Pause new or fragranced active products one at a time and return to a simple cleanser + moisturizer routine.
- Patch-test new skincare on the inner forearm for 48 hours before full-face use.
- **Urgent Warning Signs**: Seek immediate emergency medical care if irritation occurs with facial/lip swelling, difficulty breathing, widespread blistering, or fever.""",
        "faqs": [
            {"q": "How long does mild irritant redness take to calm down?", "a": "Once the trigger is removed and gentle barrier care starts, mild irritation often settles over several days, though persistent rashes warrant medical review."},
        ],
    },
    {
        "slug": "hair-and-scalp-health",
        "title": "Hair and Scalp Health: Dandruff, Dryness, and Gentle Care",
        "category": "Hair and scalp health",
        "summary": "Understand scalp barrier balance, common causes of flaking, and healthy washing habits.",
        "reading_minutes": 4,
        "reviewer_name": "Dr. Ayesha Siddiqui, FCPS (Dermatology)",
        "video_title": "",
        "video_url": "",
        "content_markdown": """### Caring for the Scalp Skin
The scalp is skin with dense hair follicles and oil glands. Both excessive oiliness (often linked with seborrheic flaking) and dryness can cause discomfort.

### Educational Guidance
- Massage shampoo gently into the **scalp**, not aggressively into hair ends.
- Avoid tight hairstyles that pull continuously on follicles (traction stress).
- Limit very high heat styling directly near the scalp.
- Consult a dermatologist for sudden patchy hair loss, painful scalp bumps, or persistent thick scaling.""",
        "faqs": [
            {"q": "Does oiling the scalp cure dandruff?", "a": "Heavy oils can sometimes feed Malassezia yeast associated with seborrheic dandruff; a dermatologist can advise on appropriate scalp care."},
        ],
    },
    {
        "slug": "understanding-skin-aging",
        "title": "Healthy Skin Aging: Intrinsic Changes and Photoaging Protection",
        "category": "Skin aging",
        "summary": "Explore how collagen changes over time, the role of UV protection, and realistic skincare expectations.",
        "reading_minutes": 4,
        "reviewer_name": "Dr. Hamza Qureshi, MD (Dermatology)",
        "video_title": "",
        "video_url": "",
        "content_markdown": """### Intrinsic vs Extrinsic Aging
Natural chronological aging gradually slows cell turnover and collagen synthesis. **Photoaging**—caused by cumulative UV exposure and pollution—accounts for a major share of uneven pigmentation and fine lines.

### Evidence-Backed Support
- Daily broad-spectrum sunscreen remains the single most impactful preventive step.
- Adequate sleep, hydration, avoiding smoking, and gentle moisturization support skin resilience.
- Discuss prescription options like topical retinoids with a qualified dermatologist rather than self-medicating.""",
        "faqs": [
            {"q": "When should sun protection habits start?", "a": "Starting consistent sun protection early—and maintaining it at any age—helps protect skin health long-term."},
        ],
    },
    {
        "slug": "when-to-consult-a-dermatologist",
        "title": "When Should You Consult a Dermatologist? Red Flags & Preparation",
        "category": "Dermatologist consultation guidance",
        "summary": "Learn the warning signs that call for prompt medical assessment and how to prepare photos and notes for your appointment.",
        "reading_minutes": 5,
        "reviewer_name": "Dr. Sana Tariq, MBBS, DDerm",
        "video_title": "",
        "video_url": "",
        "content_markdown": """### Why Professional Assessment Matters
Photographs and educational AI tools cannot replace an in-person dermatological examination, dermoscopy, or biopsy when indicated.

### Signs Warranting Prompt Medical Evaluation
- A spot or mole that is **changing in size, shape, or color**, asymmetrical, bleeding, or non-healing.
- Rapidly spreading rash, severe pain, pus/oozing, warmth, or accompanying **fever**.
- Persistent itching or inflammation lasting more than 2 weeks.
- Sudden swelling of the face, lips, or eyelids (seek urgent care immediately).

### Preparing for Your Visit
Bring a list of current skincare products, medications, how long the concern has been present, and well-lit photos documenting changes over time.""",
        "faqs": [
            {"q": "Should I share my SkinCare AI journal photos with my doctor?", "a": "Yes—you can explicitly consent during appointment booking to share selected images with your chosen dermatologist."},
        ],
    },
]


DERMATOLOGISTS_SEED = [
    {
        "email": "dr.ayesha@skincareai.demo",
        "full_name": "Dr. Ayesha Siddiqui",
        "license_number": "PMC-DERM-44102",
        "qualifications": "MBBS, FCPS (Dermatology), Clinical Educator",
        "specialties": ["General Dermatology", "Eczema & Sensitive Skin", "Acne Care"],
        "clinic_name": "Clifton Skin & Barrier Clinic",
        "city": "Karachi",
        "clinic_address": "Suite 304, Marine Medical Plaza, Clifton Block 4, Karachi",
        "bio": "Board-certified dermatologist with 11 years of experience in inflammatory skin conditions, acne education, and barrier-first skincare across diverse skin tones.",
        "years_experience": 11,
        "consultation_fee_pkr": 3500,
        "languages_spoken": ["English", "Urdu"],
        "availability_slots": [
            {"slot": "2026-12-20 10:00", "mode": "in_person", "available": True},
            {"slot": "2026-12-20 11:30", "mode": "video", "available": True},
            {"slot": "2026-12-21 15:00", "mode": "in_person", "available": True},
            {"slot": "2026-12-22 17:00", "mode": "video", "available": True},
        ],
    },
    {
        "email": "dr.hamza@skincareai.demo",
        "full_name": "Dr. Hamza Qureshi",
        "license_number": "PMC-DERM-51890",
        "qualifications": "MBBS, MD (Dermatology), Dermoscopy Fellow",
        "specialties": ["Pigmented Spot Evaluation", "Sun Protection", "Hair & Scalp"],
        "clinic_name": "Gulberg Dermatology Center",
        "city": "Lahore",
        "clinic_address": "42-B Main Boulevard, Gulberg III, Lahore",
        "bio": "Focuses on dermoscopic assessment of pigmented spots, scalp disorders, and evidence-based photoprotection guidance.",
        "years_experience": 9,
        "consultation_fee_pkr": 3000,
        "languages_spoken": ["English", "Urdu", "Punjabi"],
        "availability_slots": [
            {"slot": "2026-12-20 14:00", "mode": "video", "available": True},
            {"slot": "2026-12-21 11:00", "mode": "in_person", "available": True},
            {"slot": "2026-12-22 16:30", "mode": "in_person", "available": True},
        ],
    },
    {
        "email": "dr.sana@skincareai.demo",
        "full_name": "Dr. Sana Tariq",
        "license_number": "PMC-DERM-60319",
        "qualifications": "MBBS, DDerm (UK), Pediatric & Adult Dermatology",
        "specialties": ["Contact Irritation", "Dry Skin", "Skin Aging"],
        "clinic_name": "F-7 Medical & Skin Associates",
        "city": "Islamabad",
        "clinic_address": "Plot 18, Street 9, Sector F-7/2, Islamabad",
        "bio": "Dedicated to patient education, contact dermatitis patch-testing, and gentle clinical skincare management.",
        "years_experience": 8,
        "consultation_fee_pkr": 3200,
        "languages_spoken": ["English", "Urdu"],
        "availability_slots": [
            {"slot": "2026-12-20 12:00", "mode": "video", "available": True},
            {"slot": "2026-12-21 10:30", "mode": "in_person", "available": True},
            {"slot": "2026-12-23 15:30", "mode": "video", "available": True},
        ],
    },
]


def seed_database(db: Session) -> None:
    """Populate initial verified articles, AI model registry, and demo accounts idempotently."""
    now = datetime.now(timezone.utc)

    # 1. Seed Admin User
    admin = db.scalar(select(User).where(User.email == "admin@skincareai.demo"))
    if not admin:
        admin = User(
            email="admin@skincareai.demo",
            password_hash=hash_password("AdminDemo@2026"),
            role="admin",
            preferred_language="en",
        )
        db.add(admin)
        db.flush()
        db.add(
            UserProfile(
                user_id=admin.id,
                full_name="Platform Administrator",
                city="Islamabad",
                learning_interests=["Sun protection", "Dermatologist consultation guidance"],
            )
        )

    # 2. Seed Demo Patient User
    patient = db.scalar(select(User).where(User.email == "patient@skincareai.demo"))
    if not patient:
        patient = User(
            email="patient@skincareai.demo",
            password_hash=hash_password("PatientDemo@2026"),
            role="patient",
            preferred_language="en",
        )
        db.add(patient)
        db.flush()
        db.add(
            UserProfile(
                user_id=patient.id,
                full_name="Amina Khan",
                phone="+92-300-0000000",
                age_band="25-34",
                city="Lahore",
                skin_type="Combination / Sensitive",
                learning_interests=["Dry skin", "Sun protection", "Eczema information"],
            )
        )
        db.add(
            Notification(
                user_id=patient.id,
                category="welcome",
                title="Welcome to SkinCare AI",
                message="Explore medically-reviewed guides, check photo quality before upload, or book a dermatologist consultation.",
                link_path="/library",
            )
        )

    # 3. Seed Dermatologist Users & Profiles
    for d in DERMATOLOGISTS_SEED:
        existing_user = db.scalar(select(User).where(User.email == d["email"]))
        if not existing_user:
            u = User(
                email=d["email"],
                password_hash=hash_password("DermDemo@2026"),
                role="dermatologist",
                preferred_language="en",
            )
            db.add(u)
            db.flush()
            db.add(
                UserProfile(
                    user_id=u.id,
                    full_name=d["full_name"],
                    city=d["city"],
                    learning_interests=d["specialties"],
                )
            )
            db.add(
                Dermatologist(
                    user_id=u.id,
                    full_name=d["full_name"],
                    license_number=d["license_number"],
                    qualifications=d["qualifications"],
                    specialties=d["specialties"],
                    clinic_name=d["clinic_name"],
                    city=d["city"],
                    clinic_address=d["clinic_address"],
                    bio=d["bio"],
                    years_experience=d["years_experience"],
                    consultation_fee_pkr=d["consultation_fee_pkr"],
                    languages_spoken=d["languages_spoken"],
                    availability_slots=d["availability_slots"],
                    is_verified=True,
                )
            )

    # 4. Seed Active AI Model Version
    demo_model = db.scalar(select(AIModel).where(AIModel.version == "skincare-vis-demo-v1.0"))
    if not demo_model:
        db.add(
            AIModel(
                version="skincare-vis-demo-v1.0",
                name="SkinCare Visual Pattern Educational Engine (Demo)",
                architecture="Deterministic CV Feature Extractor + Spatial Attention Map (PyTorch MobileNetV2/EfficientNet-B0 Ready)",
                supported_task="Educational Visual Appearance Categorization (Redness, Dryness Texture, Pigmented Contrast, Uniform Tone)",
                mode="demonstration",
                is_active=True,
                validation_metrics={
                    "clinical_validation_status": "NOT CLINICALLY VALIDATED - DEMONSTRATION MODE",
                    "synthetic_pipeline_f1": 0.0,
                    "note": "Outputs reflect deterministic visual descriptors only; never a medical diagnosis.",
                },
                limitations=(
                    "Demonstration mode computes deterministic color, texture, and contrast features rather than "
                    "clinically validated disease probabilities. It cannot detect skin cancer, diagnose infections, "
                    "or evaluate subsurface pathology. Lighting, camera white balance, and skin tone variations affect visual scores."
                ),
            )
        )

    # 5. Seed Medically-Reviewed Educational Articles
    for art in EDUCATIONAL_ARTICLES_SEED:
        existing_art = db.scalar(
            select(EducationalArticle).where(EducationalArticle.slug == art["slug"])
        )
        if not existing_art:
            db.add(
                EducationalArticle(
                    slug=art["slug"],
                    title=art["title"],
                    category=art["category"],
                    summary=art["summary"],
                    content_markdown=art["content_markdown"],
                    faqs=art["faqs"],
                    video_url=art["video_url"] or None,
                    video_title=art["video_title"] or None,
                    reading_minutes=art["reading_minutes"],
                    author_id=admin.id,
                    reviewed_by_id=admin.id,
                    reviewer_name=art["reviewer_name"],
                    review_status="published",
                    reviewed_at=now,
                )
            )

    db.commit()
