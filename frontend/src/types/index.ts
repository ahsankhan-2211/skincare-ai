export type UserRole = 'patient' | 'dermatologist' | 'admin';

export interface UserProfile {
  full_name: string;
  phone?: string | null;
  age_band?: string | null;
  city?: string | null;
  skin_type?: string | null;
  learning_interests: string[];
  data_retention_days: number;
  allow_research_opt_in: boolean;
}

export interface User {
  id: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  preferred_language: 'en' | 'ur' | 'roman_ur';
  created_at: string;
  profile: UserProfile;
  dermatologist_id?: string | null;
}

export interface ImageMetadata {
  width: number;
  height: number;
  mime_format: string;
  file_size_bytes: number;
  blur_score: number;
  brightness_score: number;
  contrast_score: number;
  framing_score: number;
  quality_issues: string[];
  recommendations: string[];
}

export interface AIAnalysisResult {
  id: string;
  model_version: string;
  model_mode: string;
  supported_task: string;
  primary_pattern: string;
  confidence_score: number | null;
  pattern_scores: Record<string, number>;
  visual_descriptors: Record<string, number>;
  uncertainty_score: number;
  is_uncertain: boolean;
  is_out_of_distribution: boolean;
  is_demo_mode: boolean;
  explainability_method: string;
  explainability_summary: string;
  educational_explanation: string;
  model_limitations: string;
  next_steps: string[];
  disclaimer: string;
  analyzed_at: string;
  has_heatmap: boolean;
}

export interface SkinSubmission {
  id: string;
  reference_code: string;
  original_filename: string;
  body_region: string;
  user_notes?: string | null;
  capture_source: string;
  quality_status: 'suitable' | 'borderline' | 'unsuitable' | string;
  created_at: string;
  metadata?: ImageMetadata | null;
  analysis?: AIAnalysisResult | null;
}

export interface Dermatologist {
  id: string;
  full_name: string;
  license_number: string;
  qualifications: string;
  specialties: string[];
  clinic_name: string;
  city: string;
  clinic_address: string;
  bio: string;
  years_experience: number;
  consultation_fee_pkr: number;
  languages_spoken: string[];
  availability_slots: { slot: string; mode: string; available: boolean }[];
  is_verified: boolean;
}

export interface Appointment {
  id: string;
  patient_id: string;
  patient_name: string;
  dermatologist_id: string;
  dermatologist_name: string;
  clinic_name: string;
  city: string;
  slot_datetime: string;
  consultation_mode: string;
  status: string;
  reason: string;
  patient_health_summary?: string | null;
  share_image_consent: boolean;
  shared_submission_id?: string | null;
  shared_submission_ref?: string | null;
  dermatologist_observations?: string | null;
  observation_added_at?: string | null;
  created_at: string;
}

export interface EducationalArticle {
  id: string;
  slug: string;
  title: string;
  category: string;
  summary: string;
  content_markdown: string;
  faqs: { q: string; a: string }[];
  video_url?: string | null;
  video_title?: string | null;
  reading_minutes: number;
  reviewer_name: string;
  review_status: string;
  reviewed_at?: string | null;
  is_saved: boolean;
}

export interface JournalEntry {
  id: string;
  title: string;
  body_area: string;
  notes: string;
  comfort_tag: string;
  entry_date: string;
  submission_id?: string | null;
  submission_ref?: string | null;
}
