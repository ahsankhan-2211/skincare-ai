/** Idempotent D1 database seeder for SkinCare AI demo accounts, dermatologists, AI model, and reviewed articles. */
import { hashPassword } from './crypto';

const ARTICLES = [
  {
    slug: 'understanding-acne-basics',
    title: 'Understanding Acne: Causes, Triggers, and Gentle Daily Care',
    category: 'Acne education',
    summary: 'Learn how clogged pores, excess sebum, and inflammation lead to acne, and evidence-based habits that support clearer skin.',
    reading_minutes: 5,
    reviewer_name: 'Dr. Ayesha Siddiqui, FCPS (Dermatology)',
    video_title: 'Dermatologist Overview: Non-Irritating Acne Cleansing Routine',
    content_markdown:
      '### What Causes Acne?\nAcne commonly develops when hair follicles become blocked by sebum and dead skin cells.\n\n### Gentle Evidence-Based Skin Habits\n- Cleanse mildly twice daily with a non-comedogenic cleanser.\n- Avoid picking or squeezing.\n- Choose non-comedogenic moisturizers and broad-spectrum SPF 30+.',
    faqs: [{ q: 'Does washing my face more often cure acne?', a: 'No. Over-washing strips the skin barrier and can worsen irritation.' }],
  },
  {
    slug: 'managing-dry-skin-barrier',
    title: 'Dry Skin (Xerosis): Restoring Hydration and Barrier Function',
    category: 'Dry skin',
    summary: 'Explore why skin loses moisture and how ceramides, humectants, and lukewarm showers protect the barrier.',
    reading_minutes: 4,
    reviewer_name: 'Dr. Hamza Qureshi, MD (Dermatology)',
    video_title: 'How to Lock In Moisture After Bathing',
    content_markdown:
      '### Why Skin Becomes Dry\nHot showers, low humidity, and harsh soaps reduce protective surface lipids.\n\n### Practical Hydration Steps\n1. Take short lukewarm showers.\n2. Apply fragrance-free cream on damp skin within 3 minutes.\n3. Look for ceramides, glycerin, and petrolatum.',
    faqs: [{ q: 'Is ointment better than lotion for very dry skin?', a: 'Creams and ointments seal moisture more effectively than thin lotions.' }],
  },
  {
    slug: 'eczema-atopic-dermatitis-guide',
    title: 'Eczema Information: Triggers, Flare Patterns, and Supportive Care',
    category: 'Eczema information',
    summary: 'An educational guide to atopic dermatitis, common triggers, and when to consult a dermatologist.',
    reading_minutes: 6,
    reviewer_name: 'Dr. Ayesha Siddiqui, FCPS (Dermatology)',
    video_title: 'Understanding the Skin Barrier in Eczema',
    content_markdown:
      '### What Is Eczema?\nEczema (commonly atopic dermatitis) causes dry, itchy, sensitive patches of skin and is not contagious.\n\n### Supportive Daily Habits\nMoisturize frequently with bland, fragrance-free emollients and consult a qualified dermatologist for a personalized plan.',
    faqs: [{ q: 'Is eczema contagious?', a: 'No, eczema cannot spread from person to person through touch.' }],
  },
  {
    slug: 'sun-protection-spf-essentials',
    title: 'Sun Protection & What SPF Means: UV Defense for All Skin Tones',
    category: 'Sun protection',
    summary: 'Understand UVA vs UVB rays, SPF numbers, and proper sunscreen application across every skin tone.',
    reading_minutes: 5,
    reviewer_name: 'Dr. Sana Tariq, MBBS, DDerm',
    video_title: 'Two-Finger Sunscreen Rule Explained',
    content_markdown:
      '### What Does SPF Mean?\nSPF measures protection against UVB rays. Choose Broad-Spectrum SPF 30+ to shield against both UVA and UVB rays, and reapply every 2 hours outdoors.',
    faqs: [{ q: 'Do darker skin tones still need sunscreen?', a: 'Yes. UV radiation still causes hyperpigmentation, photoaging, and skin cancer risk across all skin tones.' }],
  },
  {
    slug: 'daily-skin-hygiene-basics',
    title: 'Maintaining General Skin Hygiene Without Over-Stripping',
    category: 'Skin hygiene',
    summary: 'Balanced daily hygiene routines that keep skin clean and comfortable without harsh scrubbing.',
    reading_minutes: 4,
    reviewer_name: 'Dr. Hamza Qureshi, MD (Dermatology)',
    video_title: '',
    content_markdown:
      '### Balanced Hygiene Principles\nUse lukewarm water and mild pH-balanced cleansers, wash hands regularly, cleanse after heavy sweating, and use clean towels and pillowcases.',
    faqs: [{ q: 'Are antibacterial soaps needed for daily showering?', a: 'For routine everyday bathing, mild plain soap or syndet cleansers are generally recommended.' }],
  },
  {
    slug: 'common-causes-skin-irritation',
    title: 'Common Causes of Skin Irritation & Contact Sensitivity',
    category: 'General skin irritation',
    summary: 'Recognize irritant vs allergic contact triggers from cosmetics, metals, and fragrances.',
    reading_minutes: 5,
    reviewer_name: 'Dr. Sana Tariq, MBBS, DDerm',
    video_title: '',
    content_markdown:
      '### Why Skin Gets Irritated\nRedness or stinging often stems from contact dermatitis. Pause new fragranced products and seek urgent care if swelling, blistering, or breathing difficulty occurs.',
    faqs: [],
  },
  {
    slug: 'hair-and-scalp-health',
    title: 'Hair and Scalp Health: Dandruff, Dryness, and Gentle Care',
    category: 'Hair and scalp health',
    summary: 'Understand scalp barrier balance, flaking, and healthy washing habits.',
    reading_minutes: 4,
    reviewer_name: 'Dr. Ayesha Siddiqui, FCPS (Dermatology)',
    video_title: '',
    content_markdown:
      '### Caring for Scalp Skin\nMassage mild shampoo gently into the scalp, avoid overly tight hairstyles, and consult a dermatologist for patchy hair loss or persistent scaling.',
    faqs: [],
  },
  {
    slug: 'understanding-skin-aging',
    title: 'Healthy Skin Aging: Intrinsic Changes and Photoaging Protection',
    category: 'Skin aging',
    summary: 'Explore collagen changes over time, UV protection, and realistic skincare expectations.',
    reading_minutes: 4,
    reviewer_name: 'Dr. Hamza Qureshi, MD (Dermatology)',
    video_title: '',
    content_markdown:
      '### Intrinsic vs Extrinsic Aging\nDaily broad-spectrum SPF 30+, gentle moisturizing, sleep, and avoiding smoking support resilient skin.',
    faqs: [],
  },
  {
    slug: 'when-to-consult-a-dermatologist',
    title: 'When Should You Consult a Dermatologist? Red Flags & Preparation',
    category: 'Dermatologist consultation guidance',
    summary: 'Learn warning signs that call for prompt medical assessment and how to prepare for your visit.',
    reading_minutes: 5,
    reviewer_name: 'Dr. Sana Tariq, MBBS, DDerm',
    video_title: '',
    content_markdown:
      '### Signs Warranting Prompt Evaluation\nChanging moles, bleeding or non-healing spots, rapidly spreading rashes, pus, fever, or persistent irritation over 2 weeks require in-person medical evaluation.',
    faqs: [],
  },
];

const DERMS = [
  {
    email: 'dr.ayesha@skincareai.demo',
    full_name: 'Dr. Ayesha Siddiqui',
    license_number: 'PMC-DERM-44102',
    qualifications: 'MBBS, FCPS (Dermatology), Clinical Educator',
    specialties: ['General Dermatology', 'Eczema & Sensitive Skin', 'Acne Care'],
    clinic_name: 'Clifton Skin & Barrier Clinic',
    city: 'Karachi',
    clinic_address: 'Suite 304, Marine Medical Plaza, Clifton Block 4, Karachi',
    bio: 'Board-certified dermatologist with 11 years of experience in inflammatory skin conditions, acne education, and barrier-first skincare across diverse skin tones.',
    years_experience: 11,
    fee: 3500,
    languages: ['English', 'Urdu'],
    slots: [
      { slot: '2026-12-20 10:00', mode: 'in_person', available: true },
      { slot: '2026-12-20 11:30', mode: 'video', available: true },
      { slot: '2026-12-21 15:00', mode: 'in_person', available: true },
    ],
  },
  {
    email: 'dr.hamza@skincareai.demo',
    full_name: 'Dr. Hamza Qureshi',
    license_number: 'PMC-DERM-51890',
    qualifications: 'MBBS, MD (Dermatology), Dermoscopy Fellow',
    specialties: ['Pigmented Spot Evaluation', 'Sun Protection', 'Hair & Scalp'],
    clinic_name: 'Gulberg Dermatology Center',
    city: 'Lahore',
    clinic_address: '42-B Main Boulevard, Gulberg III, Lahore',
    bio: 'Focuses on dermoscopic assessment of pigmented spots, scalp disorders, and evidence-based photoprotection guidance.',
    years_experience: 9,
    fee: 3000,
    languages: ['English', 'Urdu', 'Punjabi'],
    slots: [
      { slot: '2026-12-20 14:00', mode: 'video', available: true },
      { slot: '2026-12-21 11:00', mode: 'in_person', available: true },
    ],
  },
  {
    email: 'dr.sana@skincareai.demo',
    full_name: 'Dr. Sana Tariq',
    license_number: 'PMC-DERM-60319',
    qualifications: 'MBBS, DDerm (UK), Pediatric & Adult Dermatology',
    specialties: ['Contact Irritation', 'Dry Skin', 'Skin Aging'],
    clinic_name: 'F-7 Medical & Skin Associates',
    city: 'Islamabad',
    clinic_address: 'Plot 18, Street 9, Sector F-7/2, Islamabad',
    bio: 'Dedicated to patient education, contact dermatitis patch-testing, and gentle clinical skincare management.',
    years_experience: 8,
    fee: 3200,
    languages: ['English', 'Urdu'],
    slots: [
      { slot: '2026-12-20 12:00', mode: 'video', available: true },
      { slot: '2026-12-21 10:30', mode: 'in_person', available: true },
    ],
  },
];

export async function ensureSeeded(db: D1Database): Promise<void> {
  const existing = await db.prepare('SELECT id FROM users LIMIT 1').first();
  if (existing) return;

  const now = new Date().toISOString();
  const adminId = crypto.randomUUID();
  const patientId = crypto.randomUUID();

  await db
    .prepare(
      'INSERT INTO users (id, email, password_hash, role, is_active, preferred_language, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?, ?)'
    )
    .bind(adminId, 'admin@skincareai.demo', await hashPassword('AdminDemo@2026'), 'admin', 'en', now, now)
    .run();

  await db
    .prepare(
      'INSERT INTO user_profiles (id, user_id, full_name, city, learning_interests, data_retention_days, allow_research_opt_in, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 365, 0, ?, ?)'
    )
    .bind(
      crypto.randomUUID(),
      adminId,
      'Platform Administrator',
      'Islamabad',
      JSON.stringify(['Sun protection', 'Dermatologist consultation guidance']),
      now,
      now
    )
    .run();

  await db
    .prepare(
      'INSERT INTO users (id, email, password_hash, role, is_active, preferred_language, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?, ?)'
    )
    .bind(patientId, 'patient@skincareai.demo', await hashPassword('PatientDemo@2026'), 'patient', 'en', now, now)
    .run();

  await db
    .prepare(
      'INSERT INTO user_profiles (id, user_id, full_name, phone, age_band, city, skin_type, learning_interests, data_retention_days, allow_research_opt_in, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 365, 0, ?, ?)'
    )
    .bind(
      crypto.randomUUID(),
      patientId,
      'Amina Khan',
      '+92-300-0000000',
      '25-34',
      'Lahore',
      'Combination / Sensitive',
      JSON.stringify(['Dry skin', 'Sun protection', 'Eczema information']),
      now,
      now
    )
    .run();

  await db
    .prepare(
      'INSERT INTO notifications (id, user_id, category, title, message, is_read, link_path, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)'
    )
    .bind(
      crypto.randomUUID(),
      patientId,
      'welcome',
      'Welcome to SkinCare AI',
      'Explore medically-reviewed guides, check photo quality before upload, or book a dermatologist consultation.',
      '/library',
      now,
      now
    )
    .run();

  for (const d of DERMS) {
    const uid = crypto.randomUUID();
    await db
      .prepare(
        'INSERT INTO users (id, email, password_hash, role, is_active, preferred_language, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?, ?)'
      )
      .bind(uid, d.email, await hashPassword('DermDemo@2026'), 'dermatologist', 'en', now, now)
      .run();
    await db
      .prepare(
        'INSERT INTO user_profiles (id, user_id, full_name, city, learning_interests, data_retention_days, allow_research_opt_in, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 365, 0, ?, ?)'
      )
      .bind(crypto.randomUUID(), uid, d.full_name, d.city, JSON.stringify(d.specialties), now, now)
      .run();
    await db
      .prepare(
        'INSERT INTO dermatologists (id, user_id, full_name, license_number, qualifications, specialties, clinic_name, city, clinic_address, bio, years_experience, consultation_fee_pkr, languages_spoken, availability_slots, is_verified, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)'
      )
      .bind(
        crypto.randomUUID(),
        uid,
        d.full_name,
        d.license_number,
        d.qualifications,
        JSON.stringify(d.specialties),
        d.clinic_name,
        d.city,
        d.clinic_address,
        d.bio,
        d.years_experience,
        d.fee,
        JSON.stringify(d.languages),
        JSON.stringify(d.slots),
        now,
        now
      )
      .run();
  }

  await db
    .prepare(
      'INSERT INTO ai_models (id, version, name, architecture, supported_task, mode, is_active, validation_metrics, limitations, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)'
    )
    .bind(
      crypto.randomUUID(),
      'skincare-vis-demo-v1.0',
      'SkinCare Visual Pattern Educational Engine (Demo)',
      'Deterministic CV Feature Extractor + Spatial Attention Map',
      'Educational Visual Appearance Categorization (Redness, Dryness Texture, Pigmented Contrast, Uniform Tone)',
      'demonstration',
      JSON.stringify({ clinical_validation_status: 'NOT CLINICALLY VALIDATED - DEMONSTRATION MODE' }),
      'Demonstration mode computes deterministic color, texture, and contrast features rather than clinically validated disease probabilities.',
      now,
      now
    )
    .run();

  for (const a of ARTICLES) {
    await db
      .prepare(
        'INSERT INTO educational_articles (id, slug, title, category, summary, content_markdown, faqs, video_title, reading_minutes, author_id, reviewed_by_id, reviewer_name, review_status, reviewed_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .bind(
        crypto.randomUUID(),
        a.slug,
        a.title,
        a.category,
        a.summary,
        a.content_markdown,
        JSON.stringify(a.faqs),
        a.video_title || null,
        a.reading_minutes,
        adminId,
        adminId,
        a.reviewer_name,
        'published',
        now,
        now,
        now
      )
      .run();
  }
}
