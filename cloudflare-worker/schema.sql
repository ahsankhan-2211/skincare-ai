-- SkinCare AI Cloudflare D1 Relational Schema (13 Core Tables + Supporting Tables)
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'patient',
  is_active INTEGER NOT NULL DEFAULT 1,
  preferred_language TEXT NOT NULL DEFAULT 'en',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  phone TEXT,
  age_band TEXT,
  city TEXT,
  skin_type TEXT,
  learning_interests TEXT NOT NULL DEFAULT '[]',
  data_retention_days INTEGER NOT NULL DEFAULT 365,
  allow_research_opt_in INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS dermatologists (
  id TEXT PRIMARY KEY,
  user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  license_number TEXT UNIQUE NOT NULL,
  qualifications TEXT NOT NULL,
  specialties TEXT NOT NULL DEFAULT '[]',
  clinic_name TEXT NOT NULL,
  city TEXT NOT NULL,
  clinic_address TEXT NOT NULL,
  bio TEXT NOT NULL,
  years_experience INTEGER NOT NULL DEFAULT 5,
  consultation_fee_pkr INTEGER NOT NULL DEFAULT 3000,
  languages_spoken TEXT NOT NULL DEFAULT '[]',
  availability_slots TEXT NOT NULL DEFAULT '[]',
  is_verified INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS skin_image_submissions (
  id TEXT PRIMARY KEY,
  reference_code TEXT UNIQUE NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  encrypted_image_path TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  body_region TEXT NOT NULL DEFAULT 'unspecified',
  user_notes TEXT,
  capture_source TEXT NOT NULL DEFAULT 'desktop',
  quality_status TEXT NOT NULL DEFAULT 'pending',
  is_deleted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS image_metadata (
  id TEXT PRIMARY KEY,
  submission_id TEXT UNIQUE NOT NULL REFERENCES skin_image_submissions(id) ON DELETE CASCADE,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  mime_format TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL,
  sha256_checksum TEXT NOT NULL,
  blur_score REAL NOT NULL,
  brightness_score REAL NOT NULL,
  contrast_score REAL NOT NULL,
  framing_score REAL NOT NULL,
  quality_issues TEXT NOT NULL DEFAULT '[]',
  recommendations TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_models (
  id TEXT PRIMARY KEY,
  version TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  architecture TEXT NOT NULL,
  supported_task TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'demonstration',
  is_active INTEGER NOT NULL DEFAULT 1,
  validation_metrics TEXT NOT NULL DEFAULT '{}',
  limitations TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_analysis_results (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL REFERENCES skin_image_submissions(id) ON DELETE CASCADE,
  model_id TEXT NOT NULL REFERENCES ai_models(id),
  supported_task TEXT NOT NULL,
  primary_pattern TEXT NOT NULL,
  confidence_score REAL,
  pattern_scores TEXT NOT NULL DEFAULT '{}',
  visual_descriptors TEXT NOT NULL DEFAULT '{}',
  uncertainty_score REAL NOT NULL DEFAULT 0,
  is_uncertain INTEGER NOT NULL DEFAULT 0,
  is_out_of_distribution INTEGER NOT NULL DEFAULT 0,
  is_demo_mode INTEGER NOT NULL DEFAULT 1,
  heatmap_encrypted_path TEXT,
  overlay_encrypted_path TEXT,
  explainability_method TEXT NOT NULL,
  explainability_summary TEXT NOT NULL,
  educational_explanation TEXT NOT NULL,
  model_limitations TEXT NOT NULL,
  next_steps TEXT NOT NULL DEFAULT '[]',
  disclaimer TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS educational_articles (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  summary TEXT NOT NULL,
  content_markdown TEXT NOT NULL,
  faqs TEXT NOT NULL DEFAULT '[]',
  video_url TEXT,
  video_title TEXT,
  reading_minutes INTEGER NOT NULL DEFAULT 4,
  author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_by_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewer_name TEXT NOT NULL,
  review_status TEXT NOT NULL DEFAULT 'published',
  reviewed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS saved_articles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  article_id TEXT NOT NULL REFERENCES educational_articles(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(user_id, article_id)
);

CREATE TABLE IF NOT EXISTS user_journal_entries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  submission_id TEXT REFERENCES skin_image_submissions(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  body_area TEXT NOT NULL DEFAULT 'general',
  notes TEXT NOT NULL,
  comfort_tag TEXT NOT NULL DEFAULT 'documenting',
  entry_date TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  dermatologist_id TEXT NOT NULL REFERENCES dermatologists(id) ON DELETE CASCADE,
  shared_submission_id TEXT REFERENCES skin_image_submissions(id) ON DELETE SET NULL,
  slot_datetime TEXT NOT NULL,
  consultation_mode TEXT NOT NULL DEFAULT 'in_person',
  status TEXT NOT NULL DEFAULT 'confirmed',
  reason TEXT NOT NULL,
  patient_health_summary TEXT,
  share_image_consent INTEGER NOT NULL DEFAULT 0,
  dermatologist_observations TEXT,
  observation_added_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'system',
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  link_path TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_consent_records (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  submission_id TEXT REFERENCES skin_image_submissions(id) ON DELETE SET NULL,
  appointment_id TEXT REFERENCES appointments(id) ON DELETE SET NULL,
  consent_type TEXT NOT NULL,
  granted INTEGER NOT NULL,
  consent_text_version TEXT NOT NULL DEFAULT 'v1.0',
  ip_address TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  details TEXT NOT NULL DEFAULT '{}',
  ip_address TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL,
  sender TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'en',
  content TEXT NOT NULL,
  sources TEXT NOT NULL DEFAULT '[]',
  urgent_flag INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS encrypted_media_blobs (
  storage_key TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL REFERENCES skin_image_submissions(id) ON DELETE CASCADE,
  mime_type TEXT NOT NULL,
  iv_b64 TEXT NOT NULL,
  ciphertext_b64 TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_submissions_user_active ON skin_image_submissions(user_id, is_deleted);
CREATE INDEX IF NOT EXISTS ix_appointments_derm ON appointments(dermatologist_id, status);
CREATE INDEX IF NOT EXISTS ix_audit_created ON audit_logs(created_at DESC);
