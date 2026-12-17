/**
 * SkinCare AI — Full-Stack Cloudflare Worker Edge API + Static Assets Handler.
 * Backed by Cloudflare D1 (SQLite) and Web Crypto AES-256-GCM / PBKDF2-SHA256 / HS256 JWT.
 */
import { decryptBytes, encryptBytes, hashPassword, sha256Hex, signJwt, verifyJwt, verifyPassword } from './crypto';
import { analyzeSkinImage, assessImageQuality } from './cv';
import { answerSkinQuestion } from './rag';
import { ensureSeeded } from './seed';

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  JWT_SECRET: string;
  IMAGE_ENC_KEY: string;
}

const EDUCATION_CATEGORIES = [
  'Acne education',
  'Dry skin',
  'Eczema information',
  'Sun protection',
  'Skin hygiene',
  'General skin irritation',
  'Hair and scalp health',
  'Skin aging',
  'Dermatologist consultation guidance',
];

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function errJson(detail: unknown, status = 400): Response {
  return json({ detail }, status);
}

async function audit(
  db: D1Database,
  action: string,
  resourceType: string,
  resourceId: string | null,
  actorUserId: string | null,
  details: Record<string, unknown>,
  request: Request
) {
  const ip = request.headers.get('cf-connecting-ip') || null;
  await db
    .prepare(
      'INSERT INTO audit_logs (id, actor_user_id, action, resource_type, resource_id, details, ip_address, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .bind(
      crypto.randomUUID(),
      actorUserId,
      action,
      resourceType,
      resourceId,
      JSON.stringify(details),
      ip,
      new Date().toISOString()
    )
    .run();
}

async function notify(
  db: D1Database,
  userId: string,
  category: string,
  title: string,
  message: string,
  linkPath: string | null
) {
  const now = new Date().toISOString();
  await db
    .prepare(
      'INSERT INTO notifications (id, user_id, category, title, message, is_read, link_path, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)'
    )
    .bind(crypto.randomUUID(), userId, category, title, message, linkPath, now, now)
    .run();
}

async function getAuthUser(request: Request, env: Env) {
  const auth = request.headers.get('Authorization') || '';
  const url = new URL(request.url);
  const raw = auth.startsWith('Bearer ') ? auth.slice(7).trim() : url.searchParams.get('token') || '';
  if (!raw) return null;
  const payload = await verifyJwt(raw, env.JWT_SECRET);
  if (!payload || typeof payload.sub !== 'string') return null;
  const user = await env.DB.prepare('SELECT * FROM users WHERE id = ? AND is_active = 1').bind(payload.sub).first<any>();
  return user || null;
}

async function serializeUser(db: D1Database, user: any) {
  const profile = await db.prepare('SELECT * FROM user_profiles WHERE user_id = ?').bind(user.id).first<any>();
  const derm = await db.prepare('SELECT id FROM dermatologists WHERE user_id = ?').bind(user.id).first<any>();
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    is_active: Boolean(user.is_active),
    preferred_language: user.preferred_language,
    created_at: user.created_at,
    profile: {
      full_name: profile?.full_name || user.email,
      phone: profile?.phone || null,
      age_band: profile?.age_band || null,
      city: profile?.city || null,
      skin_type: profile?.skin_type || null,
      learning_interests: profile ? JSON.parse(profile.learning_interests || '[]') : [],
      data_retention_days: profile?.data_retention_days ?? 365,
      allow_research_opt_in: Boolean(profile?.allow_research_opt_in),
    },
    dermatologist_id: derm?.id || null,
  };
}

async function serializeSubmission(db: D1Database, sub: any) {
  const meta = await db.prepare('SELECT * FROM image_metadata WHERE submission_id = ?').bind(sub.id).first<any>();
  const analysis = await db
    .prepare(
      'SELECT r.*, m.version as model_version, m.mode as model_mode FROM ai_analysis_results r JOIN ai_models m ON m.id = r.model_id WHERE r.submission_id = ? ORDER BY r.created_at DESC LIMIT 1'
    )
    .bind(sub.id)
    .first<any>();

  return {
    id: sub.id,
    reference_code: sub.reference_code,
    original_filename: sub.original_filename,
    body_region: sub.body_region,
    user_notes: sub.user_notes,
    capture_source: sub.capture_source,
    quality_status: sub.quality_status,
    created_at: sub.created_at,
    metadata: meta
      ? {
          width: meta.width,
          height: meta.height,
          mime_format: meta.mime_format,
          file_size_bytes: meta.file_size_bytes,
          blur_score: meta.blur_score,
          brightness_score: meta.brightness_score,
          contrast_score: meta.contrast_score,
          framing_score: meta.framing_score,
          quality_issues: JSON.parse(meta.quality_issues || '[]'),
          recommendations: JSON.parse(meta.recommendations || '[]'),
        }
      : null,
    analysis: analysis
      ? {
          id: analysis.id,
          model_version: analysis.model_version,
          model_mode: analysis.model_mode,
          supported_task: analysis.supported_task,
          primary_pattern: analysis.primary_pattern,
          confidence_score: analysis.confidence_score,
          pattern_scores: JSON.parse(analysis.pattern_scores || '{}'),
          visual_descriptors: JSON.parse(analysis.visual_descriptors || '{}'),
          uncertainty_score: analysis.uncertainty_score,
          is_uncertain: Boolean(analysis.is_uncertain),
          is_out_of_distribution: Boolean(analysis.is_out_of_distribution),
          is_demo_mode: Boolean(analysis.is_demo_mode),
          explainability_method: analysis.explainability_method,
          explainability_summary: analysis.explainability_summary,
          educational_explanation: analysis.educational_explanation,
          model_limitations: analysis.model_limitations,
          next_steps: JSON.parse(analysis.next_steps || '[]'),
          disclaimer: analysis.disclaimer,
          analyzed_at: analysis.created_at,
          has_heatmap: Boolean(analysis.heatmap_encrypted_path),
        }
      : null,
  };
}

async function authorizeSubmissionAccess(db: D1Database, sub: any, user: any): Promise<boolean> {
  if (!sub || sub.is_deleted) return false;
  if (sub.user_id === user.id) return true;
  if (user.role === 'dermatologist') {
    const derm = await db.prepare('SELECT id FROM dermatologists WHERE user_id = ?').bind(user.id).first<any>();
    if (!derm) return false;
    const appt = await db
      .prepare(
        'SELECT id FROM appointments WHERE dermatologist_id = ? AND shared_submission_id = ? AND share_image_consent = 1 LIMIT 1'
      )
      .bind(derm.id, sub.id)
      .first();
    return Boolean(appt);
  }
  return false;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    console.log(JSON.stringify({ event: 'request', method, path }));

    if (!path.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    try {
      await ensureSeeded(env.DB);

      if (path === '/api/health' && method === 'GET') {
        return json({
          status: 'ok',
          app: 'SkinCare AI',
          runtime: 'Cloudflare Workers + D1',
          model_version: 'skincare-vis-demo-v1.0',
          disclaimer: 'Educational platform only — not a medical diagnosis tool.',
        });
      }

      const apiPath = path.replace(/^\/api\/v1/, '');

      // --- AUTH ---
      if (apiPath === '/auth/register' && method === 'POST') {
        const body = (await request.json()) as any;
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        if (!email || password.length < 8) return errJson('Valid email and 8+ char password required.', 400);
        const dup = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
        if (dup) return errJson('An account with this email already exists.', 409);

        const now = new Date().toISOString();
        const uid = crypto.randomUUID();
        const role = body.role === 'dermatologist' ? 'dermatologist' : 'patient';
        await env.DB
          .prepare(
            'INSERT INTO users (id, email, password_hash, role, is_active, preferred_language, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?, ?)'
          )
          .bind(uid, email, await hashPassword(password), role, body.preferred_language || 'en', now, now)
          .run();
        await env.DB
          .prepare(
            'INSERT INTO user_profiles (id, user_id, full_name, city, learning_interests, data_retention_days, allow_research_opt_in, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 365, 0, ?, ?)'
          )
          .bind(
            crypto.randomUUID(),
            uid,
            String(body.full_name || email).trim(),
            body.city || null,
            JSON.stringify(['Sun protection', 'Skin hygiene']),
            now,
            now
          )
          .run();

        if (role === 'dermatologist') {
          const lic = String(body.license_number || `PENDING-${uid.slice(0, 8).toUpperCase()}`);
          await env.DB
            .prepare(
              'INSERT INTO dermatologists (id, user_id, full_name, license_number, qualifications, specialties, clinic_name, city, clinic_address, bio, years_experience, consultation_fee_pkr, languages_spoken, availability_slots, is_verified, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 5, 3000, ?, ?, 0, ?, ?)'
            )
            .bind(
              crypto.randomUUID(),
              uid,
              String(body.full_name || email).trim(),
              lic,
              body.qualifications || 'MBBS, Dermatology Specialist',
              JSON.stringify(body.specialties || ['General Dermatology']),
              body.clinic_name || 'SkinCare Partner Clinic',
              body.city || 'Lahore',
              body.clinic_address || 'To be updated',
              'Registered dermatologist awaiting administrator verification.',
              JSON.stringify(['English', 'Urdu']),
              JSON.stringify([]),
              now,
              now
            )
            .run();
        }

        ctx.waitUntil(
          Promise.all([
            notify(env.DB, uid, 'account', 'Account Created', 'Welcome to SkinCare AI.', '/privacy'),
            audit(env.DB, 'USER_REGISTERED', 'user', uid, uid, { role }, request),
          ])
        );

        const user = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(uid).first<any>();
        const token = await signJwt({ sub: uid, role }, env.JWT_SECRET);
        return json({ access_token: token, token_type: 'bearer', user: await serializeUser(env.DB, user) }, 201);
      }

      if (apiPath === '/auth/login' && method === 'POST') {
        const body = (await request.json()) as any;
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        const user = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first<any>();
        if (!user || !(await verifyPassword(password, user.password_hash))) {
          ctx.waitUntil(audit(env.DB, 'LOGIN_FAILED', 'user', null, null, { email }, request));
          return errJson('Invalid email or password.', 401);
        }
        if (!user.is_active) return errJson('This account has been deactivated by an administrator.', 403);
        ctx.waitUntil(audit(env.DB, 'USER_LOGIN', 'user', user.id, user.id, { role: user.role }, request));
        const token = await signJwt({ sub: user.id, role: user.role }, env.JWT_SECRET);
        return json({ access_token: token, token_type: 'bearer', user: await serializeUser(env.DB, user) });
      }

      if (apiPath === '/dermatologists' && method === 'GET') {
        const city = url.searchParams.get('city')?.toLowerCase() || '';
        const specialty = url.searchParams.get('specialty')?.toLowerCase() || '';
        const onlyAvail = url.searchParams.get('only_available') === 'true';
        const { results } = await env.DB
          .prepare('SELECT * FROM dermatologists WHERE is_verified = 1 ORDER BY years_experience DESC')
          .all<any>();
        const out = results
          .map((d) => ({
            id: d.id,
            full_name: d.full_name,
            license_number: d.license_number,
            qualifications: d.qualifications,
            specialties: JSON.parse(d.specialties || '[]'),
            clinic_name: d.clinic_name,
            city: d.city,
            clinic_address: d.clinic_address,
            bio: d.bio,
            years_experience: d.years_experience,
            consultation_fee_pkr: d.consultation_fee_pkr,
            languages_spoken: JSON.parse(d.languages_spoken || '[]'),
            availability_slots: JSON.parse(d.availability_slots || '[]'),
            is_verified: Boolean(d.is_verified),
          }))
          .filter((d) => {
            if (city && !d.city.toLowerCase().includes(city)) return false;
            if (specialty && !d.specialties.some((s: string) => s.toLowerCase().includes(specialty))) return false;
            if (onlyAvail && !d.availability_slots.some((s: any) => s.available)) return false;
            return true;
          });
        return json(out);
      }

      if (apiPath === '/library/categories' && method === 'GET') {
        return json(EDUCATION_CATEGORIES);
      }

      // Require authenticated user for all remaining endpoints
      const user = await getAuthUser(request, env);
      if (!user) return errJson('Authentication credentials were not provided or expired.', 401);

      if (apiPath === '/auth/me' && method === 'GET') {
        return json(await serializeUser(env.DB, user));
      }

      if (apiPath === '/auth/profile' && method === 'PUT') {
        const body = (await request.json()) as any;
        const now = new Date().toISOString();
        const cur = await env.DB.prepare('SELECT * FROM user_profiles WHERE user_id = ?').bind(user.id).first<any>();
        await env.DB
          .prepare(
            'UPDATE user_profiles SET full_name = ?, phone = ?, age_band = ?, city = ?, skin_type = ?, learning_interests = ?, updated_at = ? WHERE user_id = ?'
          )
          .bind(
            body.full_name ?? cur.full_name,
            body.phone ?? cur.phone,
            body.age_band ?? cur.age_band,
            body.city ?? cur.city,
            body.skin_type ?? cur.skin_type,
            body.learning_interests ? JSON.stringify(body.learning_interests) : cur.learning_interests,
            now,
            user.id
          )
          .run();
        if (body.preferred_language) {
          await env.DB
            .prepare('UPDATE users SET preferred_language = ?, updated_at = ? WHERE id = ?')
            .bind(body.preferred_language, now, user.id)
            .run();
        }
        ctx.waitUntil(audit(env.DB, 'PROFILE_UPDATED', 'user_profile', user.id, user.id, {}, request));
        const refreshed = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first<any>();
        return json(await serializeUser(env.DB, refreshed));
      }

      if (apiPath === '/auth/notifications' && method === 'GET') {
        const { results } = await env.DB
          .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30')
          .bind(user.id)
          .all<any>();
        return json(results.map((n) => ({ ...n, is_read: Boolean(n.is_read) })));
      }

      const notifMatch = apiPath.match(/^\/auth\/notifications\/([^/]+)\/read$/);
      if (notifMatch && method === 'POST') {
        await env.DB
          .prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?')
          .bind(notifMatch[1], user.id)
          .run();
        return json({ status: 'ok' });
      }

      // --- DASHBOARD & PRIVACY ---
      if (apiPath === '/dashboard/summary' && method === 'GET') {
        const { results: subs } = await env.DB
          .prepare('SELECT * FROM skin_image_submissions WHERE user_id = ? AND is_deleted = 0 ORDER BY created_at DESC')
          .bind(user.id)
          .all<any>();
        const jCount = await env.DB
          .prepare('SELECT COUNT(*) as c FROM user_journal_entries WHERE user_id = ?')
          .bind(user.id)
          .first<{ c: number }>();
        const { results: appts } = await env.DB
          .prepare(
            'SELECT a.*, d.full_name as derm_name, d.clinic_name FROM appointments a JOIN dermatologists d ON d.id = a.dermatologist_id WHERE a.patient_id = ? ORDER BY a.created_at DESC LIMIT 5'
          )
          .bind(user.id)
          .all<any>();
        const { results: savedArts } = await env.DB
          .prepare(
            'SELECT e.id, e.title, e.category, e.reading_minutes FROM educational_articles e JOIN saved_articles s ON s.article_id = e.id WHERE s.user_id = ?'
          )
          .bind(user.id)
          .all<any>();

        let analysesCount = 0;
        const recentSubs = [];
        for (const s of subs) {
          const an = await env.DB
            .prepare('SELECT primary_pattern, is_demo_mode FROM ai_analysis_results WHERE submission_id = ? ORDER BY created_at DESC LIMIT 1')
            .bind(s.id)
            .first<any>();
          if (an) analysesCount++;
          if (recentSubs.length < 5) {
            recentSubs.push({
              id: s.id,
              reference_code: s.reference_code,
              body_region: s.body_region,
              quality_status: s.quality_status,
              created_at: s.created_at,
              primary_pattern: an?.primary_pattern || null,
              is_demo_mode: an ? Boolean(an.is_demo_mode) : true,
            });
          }
        }

        return json({
          metrics: {
            total_submissions: subs.length,
            quality_passed: subs.filter((s) => s.quality_status === 'suitable' || s.quality_status === 'borderline').length,
            analyses_completed: analysesCount,
            journal_entries: jCount?.c || 0,
            upcoming_appointments: appts.filter((a) => a.status === 'confirmed' || a.status === 'pending').length,
            saved_articles: savedArts.length,
          },
          quality_breakdown: [
            { status: 'Suitable', count: subs.filter((s) => s.quality_status === 'suitable').length },
            { status: 'Borderline', count: subs.filter((s) => s.quality_status === 'borderline').length },
            { status: 'Unsuitable', count: subs.filter((s) => s.quality_status === 'unsuitable').length },
          ],
          recent_submissions: recentSubs,
          upcoming_appointments: appts.map((a) => ({
            id: a.id,
            dermatologist_name: a.derm_name,
            clinic_name: a.clinic_name,
            slot_datetime: a.slot_datetime,
            consultation_mode: a.consultation_mode,
            status: a.status,
          })),
          saved_articles: savedArts,
        });
      }

      if (apiPath === '/privacy/overview' && method === 'GET') {
        const prof = await env.DB.prepare('SELECT data_retention_days, allow_research_opt_in FROM user_profiles WHERE user_id = ?').bind(user.id).first<any>();
        const { results: consents } = await env.DB
          .prepare('SELECT * FROM user_consent_records WHERE user_id = ? ORDER BY created_at DESC LIMIT 30')
          .bind(user.id)
          .all<any>();
        const { results: logs } = await env.DB
          .prepare('SELECT id, action, resource_type, created_at FROM audit_logs WHERE actor_user_id = ? ORDER BY created_at DESC LIMIT 25')
          .bind(user.id)
          .all<any>();
        return json({
          data_retention_days: prof?.data_retention_days ?? 365,
          allow_research_opt_in: Boolean(prof?.allow_research_opt_in),
          consents: consents.map((c) => ({ ...c, granted: Boolean(c.granted) })),
          audit_logs: logs,
        });
      }

      if (apiPath === '/privacy/settings' && method === 'PUT') {
        const body = (await request.json()) as any;
        const now = new Date().toISOString();
        await env.DB
          .prepare('UPDATE user_profiles SET data_retention_days = ?, allow_research_opt_in = ?, updated_at = ? WHERE user_id = ?')
          .bind(Number(body.data_retention_days || 365), body.allow_research_opt_in ? 1 : 0, now, user.id)
          .run();
        await env.DB
          .prepare(
            'INSERT INTO user_consent_records (id, user_id, consent_type, granted, consent_text_version, ip_address, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
          )
          .bind(
            crypto.randomUUID(),
            user.id,
            'data_retention',
            body.allow_research_opt_in ? 1 : 0,
            'v1.0',
            request.headers.get('cf-connecting-ip') || null,
            now,
            now
          )
          .run();
        ctx.waitUntil(audit(env.DB, 'PRIVACY_SETTINGS_UPDATED', 'user_profile', user.id, user.id, body, request));
        return json({ status: 'updated' });
      }

      // --- SUBMISSIONS, QUALITY GATE, AI ANALYSIS & ENCRYPTED MEDIA ---
      if (apiPath === '/submissions/upload' && method === 'POST') {
        const form = await request.formData();
        const consent = String(form.get('consent_granted') || '') === 'true';
        if (!consent) return errJson('Explicit consent is required before uploading or processing skin images.', 400);

        const file = form.get('file') as File | null;
        if (!file) return errJson('Image file is required.', 400);
        const rawBytes = new Uint8Array(await file.arrayBuffer());
        if (rawBytes.length > 5 * 1024 * 1024) return errJson('Image exceeds 5 MB edge upload limit.', 413);

        const quality = assessImageQuality(rawBytes, file.name);
        if (!quality.isValid || !quality.decoded) {
          return errJson(
            {
              message: 'Unsupported or unreadable image format. Please upload a valid JPG, JPEG, or PNG.',
              quality_status: quality.qualityStatus,
              issues: quality.issues,
              recommendations: quality.recommendations,
            },
            422
          );
        }

        const now = new Date().toISOString();
        const subId = crypto.randomUUID();
        const refCode = `SKN-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
        const origKey = `users/${user.id}/${subId}/original`;
        const encOrig = await encryptBytes(rawBytes, env.IMAGE_ENC_KEY);
        const sha = await sha256Hex(rawBytes);

        await env.DB
          .prepare(
            'INSERT INTO skin_image_submissions (id, reference_code, user_id, encrypted_image_path, original_filename, body_region, user_notes, capture_source, quality_status, is_deleted, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)'
          )
          .bind(
            subId,
            refCode,
            user.id,
            origKey,
            file.name.slice(0, 240),
            String(form.get('body_region') || 'unspecified').slice(0, 80),
            String(form.get('user_notes') || '').slice(0, 2000) || null,
            String(form.get('capture_source') || 'desktop').slice(0, 32),
            quality.qualityStatus,
            now,
            now
          )
          .run();

        await env.DB
          .prepare(
            'INSERT INTO encrypted_media_blobs (storage_key, submission_id, mime_type, iv_b64, ciphertext_b64, created_at) VALUES (?, ?, ?, ?, ?, ?)'
          )
          .bind(
            origKey,
            subId,
            quality.mimeFormat === 'PNG' ? 'image/png' : 'image/jpeg',
            encOrig.ivB64,
            encOrig.ciphertextB64,
            now
          )
          .run();

        await env.DB
          .prepare(
            'INSERT INTO image_metadata (id, submission_id, width, height, mime_format, file_size_bytes, sha256_checksum, blur_score, brightness_score, contrast_score, framing_score, quality_issues, recommendations, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
          )
          .bind(
            crypto.randomUUID(),
            subId,
            quality.width,
            quality.height,
            quality.mimeFormat,
            quality.fileSizeBytes,
            sha,
            quality.blurScore,
            quality.brightnessScore,
            quality.contrastScore,
            quality.framingScore,
            JSON.stringify(quality.issues),
            JSON.stringify(quality.recommendations),
            now,
            now
          )
          .run();

        await env.DB
          .prepare(
            'INSERT INTO user_consent_records (id, user_id, submission_id, consent_type, granted, consent_text_version, ip_address, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)'
          )
          .bind(
            crypto.randomUUID(),
            user.id,
            subId,
            'ai_processing',
            'v1.0',
            request.headers.get('cf-connecting-ip') || null,
            now,
            now
          )
          .run();

        if (quality.qualityStatus === 'suitable' || quality.qualityStatus === 'borderline') {
          const activeModel = await env.DB
            .prepare('SELECT id FROM ai_models WHERE is_active = 1 ORDER BY created_at DESC LIMIT 1')
            .first<{ id: string }>();
          const aiOut = analyzeSkinImage(quality.decoded);
          const hmKey = `heatmaps/${user.id}/${subId}/heatmap`;
          const ovKey = `heatmaps/${user.id}/${subId}/overlay`;
          const encHm = await encryptBytes(aiOut.heatmapPng, env.IMAGE_ENC_KEY);
          const encOv = await encryptBytes(aiOut.overlayPng, env.IMAGE_ENC_KEY);

          await env.DB
            .prepare(
              'INSERT INTO encrypted_media_blobs (storage_key, submission_id, mime_type, iv_b64, ciphertext_b64, created_at) VALUES (?, ?, ?, ?, ?, ?)'
            )
            .bind(hmKey, subId, 'image/png', encHm.ivB64, encHm.ciphertextB64, now)
            .run();
          await env.DB
            .prepare(
              'INSERT INTO encrypted_media_blobs (storage_key, submission_id, mime_type, iv_b64, ciphertext_b64, created_at) VALUES (?, ?, ?, ?, ?, ?)'
            )
            .bind(ovKey, subId, 'image/png', encOv.ivB64, encOv.ciphertextB64, now)
            .run();

          await env.DB
            .prepare(
              'INSERT INTO ai_analysis_results (id, submission_id, model_id, supported_task, primary_pattern, confidence_score, pattern_scores, visual_descriptors, uncertainty_score, is_uncertain, is_out_of_distribution, is_demo_mode, heatmap_encrypted_path, overlay_encrypted_path, explainability_method, explainability_summary, educational_explanation, model_limitations, next_steps, disclaimer, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            )
            .bind(
              crypto.randomUUID(),
              subId,
              activeModel!.id,
              aiOut.supportedTask,
              aiOut.primaryPattern,
              aiOut.confidenceScore,
              JSON.stringify(aiOut.patternScores),
              JSON.stringify(aiOut.visualDescriptors),
              aiOut.uncertaintyScore,
              aiOut.isUncertain ? 1 : 0,
              aiOut.isOutOfDistribution ? 1 : 0,
              1,
              hmKey,
              ovKey,
              aiOut.explainabilityMethod,
              aiOut.explainabilitySummary,
              aiOut.educationalExplanation,
              aiOut.modelLimitations,
              JSON.stringify(aiOut.nextSteps),
              aiOut.disclaimer,
              now,
              now
            )
            .run();

          ctx.waitUntil(
            notify(
              env.DB,
              user.id,
              'analysis',
              `Educational Analysis Ready (${refCode})`,
              'Your encrypted skin photo passed quality verification and educational visual analysis is ready.',
              `/analysis/${subId}`
            )
          );
        }

        ctx.waitUntil(
          audit(env.DB, 'IMAGE_UPLOADED', 'skin_image_submission', subId, user.id, { quality_status: quality.qualityStatus, reference_code: refCode }, request)
        );
        const created = await env.DB.prepare('SELECT * FROM skin_image_submissions WHERE id = ?').bind(subId).first();
        return json(await serializeSubmission(env.DB, created), 201);
      }

      if (apiPath === '/submissions' && method === 'GET') {
        const { results } = await env.DB
          .prepare('SELECT * FROM skin_image_submissions WHERE user_id = ? AND is_deleted = 0 ORDER BY created_at DESC')
          .bind(user.id)
          .all();
        const out = [];
        for (const s of results) out.push(await serializeSubmission(env.DB, s));
        return json(out);
      }

      const mediaMatch = apiPath.match(/^\/submissions\/([^/]+)\/media\/(original|heatmap|overlay)$/);
      if (mediaMatch && method === 'GET') {
        const [, subId, kind] = mediaMatch;
        const sub = await env.DB.prepare('SELECT * FROM skin_image_submissions WHERE id = ?').bind(subId).first<any>();
        if (!(await authorizeSubmissionAccess(env.DB, sub, user))) {
          return errJson('Unauthorized media access.', 403);
        }
        let key = sub.encrypted_image_path;
        if (kind !== 'original') {
          const res = await env.DB
            .prepare('SELECT heatmap_encrypted_path, overlay_encrypted_path FROM ai_analysis_results WHERE submission_id = ? ORDER BY created_at DESC LIMIT 1')
            .bind(subId)
            .first<any>();
          if (!res) return errJson('Visualization not found.', 404);
          key = kind === 'heatmap' ? res.heatmap_encrypted_path : res.overlay_encrypted_path;
        }
        const blobRow = await env.DB.prepare('SELECT * FROM encrypted_media_blobs WHERE storage_key = ?').bind(key).first<any>();
        if (!blobRow) return errJson('Media object not found.', 404);
        const plain = await decryptBytes(blobRow.iv_b64, blobRow.ciphertext_b64, env.IMAGE_ENC_KEY);
        return new Response(plain, {
          status: 200,
          headers: {
            'Content-Type': blobRow.mime_type,
            'Cache-Control': 'private, no-store',
            'X-Content-Type-Options': 'nosniff',
          },
        });
      }

      const subMatch = apiPath.match(/^\/submissions\/([^/]+)$/);
      if (subMatch) {
        const subId = subMatch[1];
        const sub = await env.DB.prepare('SELECT * FROM skin_image_submissions WHERE id = ?').bind(subId).first<any>();
        if (method === 'GET') {
          if (!(await authorizeSubmissionAccess(env.DB, sub, user))) return errJson('Submission not found or access denied.', 404);
          return json(await serializeSubmission(env.DB, sub));
        }
        if (method === 'DELETE') {
          if (!sub || sub.user_id !== user.id || sub.is_deleted) return errJson('Submission not found.', 404);
          await env.DB.prepare('DELETE FROM encrypted_media_blobs WHERE submission_id = ?').bind(subId).run();
          await env.DB.prepare('UPDATE skin_image_submissions SET is_deleted = 1, updated_at = ? WHERE id = ?').bind(new Date().toISOString(), subId).run();
          ctx.waitUntil(audit(env.DB, 'SUBMISSION_DELETED', 'skin_image_submission', subId, user.id, {}, request));
          return json({ status: 'deleted', id: subId });
        }
      }

      // --- JOURNAL ---
      if (apiPath === '/journal' && method === 'GET') {
        const { results } = await env.DB
          .prepare(
            'SELECT j.*, s.reference_code, s.is_deleted FROM user_journal_entries j LEFT JOIN skin_image_submissions s ON s.id = j.submission_id WHERE j.user_id = ? ORDER BY j.entry_date DESC'
          )
          .bind(user.id)
          .all<any>();
        return json(
          results.map((r) => ({
            id: r.id,
            title: r.title,
            body_area: r.body_area,
            notes: r.notes,
            comfort_tag: r.comfort_tag,
            entry_date: r.entry_date,
            submission_id: r.submission_id && !r.is_deleted ? r.submission_id : null,
            submission_ref: r.submission_id && !r.is_deleted ? r.reference_code : null,
          }))
        );
      }

      if (apiPath === '/journal' && method === 'POST') {
        const body = (await request.json()) as any;
        const now = new Date().toISOString();
        const id = crypto.randomUUID();
        await env.DB
          .prepare(
            'INSERT INTO user_journal_entries (id, user_id, submission_id, title, body_area, notes, comfort_tag, entry_date, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
          )
          .bind(id, user.id, body.submission_id || null, body.title, body.body_area || 'general', body.notes, body.comfort_tag || 'documenting', now, now, now)
          .run();
        return json({ id, title: body.title, body_area: body.body_area, notes: body.notes, comfort_tag: body.comfort_tag, entry_date: now, submission_id: body.submission_id || null }, 201);
      }

      const jMatch = apiPath.match(/^\/journal\/([^/]+)$/);
      if (jMatch && method === 'DELETE') {
        await env.DB.prepare('DELETE FROM user_journal_entries WHERE id = ? AND user_id = ?').bind(jMatch[1], user.id).run();
        return json({ status: 'deleted', id: jMatch[1] });
      }

      // --- RAG ASSISTANT ---
      if (apiPath === '/assistant/history' && method === 'GET') {
        const sid = url.searchParams.get('session_id') || 'default';
        const { results } = await env.DB
          .prepare('SELECT * FROM chat_messages WHERE user_id = ? AND session_id = ? ORDER BY created_at ASC LIMIT 100')
          .bind(user.id, sid)
          .all<any>();
        return json(results.map((m) => ({ ...m, sources: JSON.parse(m.sources || '[]'), urgent_flag: Boolean(m.urgent_flag) })));
      }

      if (apiPath === '/assistant/history' && method === 'DELETE') {
        const sid = url.searchParams.get('session_id') || 'default';
        await env.DB.prepare('DELETE FROM chat_messages WHERE user_id = ? AND session_id = ?').bind(user.id, sid).run();
        return json({ status: 'cleared' });
      }

      if (apiPath === '/assistant/chat' && method === 'POST') {
        const body = (await request.json()) as any;
        const sid = body.session_id || 'default';
        const reply = answerSkinQuestion(String(body.message || ''), String(body.language || 'auto'));
        const now = new Date().toISOString();
        const botId = crypto.randomUUID();
        await env.DB
          .prepare('INSERT INTO chat_messages (id, user_id, session_id, sender, language, content, sources, urgent_flag, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)')
          .bind(crypto.randomUUID(), user.id, sid, 'user', reply.language, String(body.message || '').trim(), '[]', now)
          .run();
        await env.DB
          .prepare('INSERT INTO chat_messages (id, user_id, session_id, sender, language, content, sources, urgent_flag, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(botId, user.id, sid, 'assistant', reply.language, reply.answer, JSON.stringify(reply.sources), reply.urgentFlag ? 1 : 0, now)
          .run();
        return json({
          id: botId,
          language: reply.language,
          answer: reply.answer,
          sources: reply.sources,
          urgent_flag: reply.urgentFlag,
          disclaimer: reply.disclaimer,
          created_at: now,
        });
      }

      // --- APPOINTMENTS & DERMATOLOGIST ACTIONS ---
      if (apiPath === '/dermatologists/appointments/me' && method === 'GET') {
        let rows: any[] = [];
        if (user.role === 'dermatologist') {
          const derm = await env.DB.prepare('SELECT id FROM dermatologists WHERE user_id = ?').bind(user.id).first<any>();
          if (derm) {
            rows = (
              await env.DB
                .prepare(
                  'SELECT a.*, d.full_name as derm_name, d.clinic_name, d.city, p.full_name as patient_name, s.reference_code as sub_ref, s.is_deleted FROM appointments a JOIN dermatologists d ON d.id = a.dermatologist_id LEFT JOIN user_profiles p ON p.user_id = a.patient_id LEFT JOIN skin_image_submissions s ON s.id = a.shared_submission_id WHERE a.dermatologist_id = ? ORDER BY a.created_at DESC'
                )
                .bind(derm.id)
                .all<any>()
            ).results;
          }
        } else {
          rows = (
            await env.DB
              .prepare(
                'SELECT a.*, d.full_name as derm_name, d.clinic_name, d.city, p.full_name as patient_name, s.reference_code as sub_ref, s.is_deleted FROM appointments a JOIN dermatologists d ON d.id = a.dermatologist_id LEFT JOIN user_profiles p ON p.user_id = a.patient_id LEFT JOIN skin_image_submissions s ON s.id = a.shared_submission_id WHERE a.patient_id = ? ORDER BY a.created_at DESC'
              )
              .bind(user.id)
              .all<any>()
          ).results;
        }
        return json(
          rows.map((a) => {
            const hasImg = Boolean(a.share_image_consent && a.shared_submission_id && !a.is_deleted);
            return {
              id: a.id,
              patient_id: a.patient_id,
              patient_name: a.patient_name || 'Patient',
              dermatologist_id: a.dermatologist_id,
              dermatologist_name: a.derm_name,
              clinic_name: a.clinic_name,
              city: a.city,
              slot_datetime: a.slot_datetime,
              consultation_mode: a.consultation_mode,
              status: a.status,
              reason: a.reason,
              patient_health_summary: a.patient_health_summary,
              share_image_consent: Boolean(a.share_image_consent),
              shared_submission_id: hasImg ? a.shared_submission_id : null,
              shared_submission_ref: hasImg ? a.sub_ref : null,
              dermatologist_observations: a.dermatologist_observations,
              observation_added_at: a.observation_added_at,
              created_at: a.created_at,
            };
          })
        );
      }

      if (apiPath === '/dermatologists/appointments' && method === 'POST') {
        const body = (await request.json()) as any;
        const derm = await env.DB.prepare('SELECT * FROM dermatologists WHERE id = ? AND is_verified = 1').bind(body.dermatologist_id).first<any>();
        if (!derm) return errJson('Verified dermatologist not found.', 404);
        if (body.shared_submission_id && !body.share_image_consent) {
          return errJson('Explicit consent is required to share an uploaded image with a dermatologist.', 400);
        }
        const now = new Date().toISOString();
        const apptId = crypto.randomUUID();
        await env.DB
          .prepare(
            'INSERT INTO appointments (id, patient_id, dermatologist_id, shared_submission_id, slot_datetime, consultation_mode, status, reason, patient_health_summary, share_image_consent, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
          )
          .bind(
            apptId,
            user.id,
            derm.id,
            body.shared_submission_id || null,
            body.slot_datetime,
            body.consultation_mode || 'in_person',
            'confirmed',
            body.reason,
            body.patient_health_summary || null,
            body.shared_submission_id && body.share_image_consent ? 1 : 0,
            now,
            now
          )
          .run();

        if (body.shared_submission_id) {
          await env.DB
            .prepare(
              'INSERT INTO user_consent_records (id, user_id, submission_id, appointment_id, consent_type, granted, consent_text_version, ip_address, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?)'
            )
            .bind(crypto.randomUUID(), user.id, body.shared_submission_id, apptId, 'dermatologist_image_share', 'v1.0', request.headers.get('cf-connecting-ip') || null, now, now)
            .run();
        }
        ctx.waitUntil(audit(env.DB, 'APPOINTMENT_BOOKED', 'appointment', apptId, user.id, { dermatologist_id: derm.id }, request));
        return json({ id: apptId, status: 'confirmed' }, 201);
      }

      const obsMatch = apiPath.match(/^\/dermatologists\/appointments\/([^/]+)\/observations$/);
      if (obsMatch && method === 'PUT') {
        if (user.role !== 'dermatologist') return errJson('Access restricted to dermatologists.', 403);
        const body = (await request.json()) as any;
        const now = new Date().toISOString();
        await env.DB
          .prepare('UPDATE appointments SET dermatologist_observations = ?, status = ?, observation_added_at = ?, updated_at = ? WHERE id = ?')
          .bind(body.observations, body.status || 'completed', now, now, obsMatch[1])
          .run();
        return json({ status: 'updated' });
      }

      if (apiPath === '/dermatologists/me/availability' && method === 'PUT') {
        if (user.role !== 'dermatologist') return errJson('Access restricted to dermatologists.', 403);
        const body = (await request.json()) as any;
        await env.DB
          .prepare('UPDATE dermatologists SET availability_slots = ?, updated_at = ? WHERE user_id = ?')
          .bind(JSON.stringify(body.availability_slots || []), new Date().toISOString(), user.id)
          .run();
        return json({ status: 'updated' });
      }

      // --- EDUCATIONAL LIBRARY ---
      if ((apiPath === '/library/articles' || apiPath === '/library/recommendations') && method === 'GET') {
        const { results: savedRows } = await env.DB.prepare('SELECT article_id FROM saved_articles WHERE user_id = ?').bind(user.id).all<any>();
        const savedSet = new Set(savedRows.map((r) => r.article_id));
        const { results: arts } = await env.DB
          .prepare("SELECT * FROM educational_articles WHERE review_status = 'published' ORDER BY category ASC, title ASC")
          .all<any>();
        const serialized = arts.map((a) => ({
          ...a,
          faqs: JSON.parse(a.faqs || '[]'),
          is_saved: savedSet.has(a.id),
        }));
        if (apiPath === '/library/recommendations') {
          const prof = await env.DB.prepare('SELECT learning_interests FROM user_profiles WHERE user_id = ?').bind(user.id).first<any>();
          const interests = new Set((prof ? JSON.parse(prof.learning_interests || '[]') : []).map((s: string) => s.toLowerCase()));
          const matched = serialized.filter((a) => interests.has(a.category.toLowerCase()));
          return json((matched.length ? matched : serialized).slice(0, 4));
        }
        const cat = url.searchParams.get('category')?.toLowerCase() || '';
        const q = url.searchParams.get('q')?.toLowerCase() || '';
        return json(
          serialized.filter(
            (a) =>
              (!cat || a.category.toLowerCase() === cat) &&
              (!q || a.title.toLowerCase().includes(q) || a.summary.toLowerCase().includes(q) || a.category.toLowerCase().includes(q))
          )
        );
      }

      const saveArtMatch = apiPath.match(/^\/library\/articles\/([^/]+)\/save$/);
      if (saveArtMatch && method === 'POST') {
        const artId = saveArtMatch[1];
        const existing = await env.DB.prepare('SELECT id FROM saved_articles WHERE user_id = ? AND article_id = ?').bind(user.id, artId).first<any>();
        if (existing) {
          await env.DB.prepare('DELETE FROM saved_articles WHERE id = ?').bind(existing.id).run();
          return json({ saved: false, article_id: artId });
        }
        const now = new Date().toISOString();
        await env.DB.prepare('INSERT INTO saved_articles (id, user_id, article_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').bind(crypto.randomUUID(), user.id, artId, now, now).run();
        return json({ saved: true, article_id: artId });
      }

      // --- ADMIN CONSOLE ---
      if (apiPath.startsWith('/admin/')) {
        if (user.role !== 'admin') return errJson('Access restricted. Required role: admin.', 403);
        if (apiPath === '/admin/analytics' && method === 'GET') {
          const users = await env.DB.prepare('SELECT COUNT(*) as c FROM users').first<{ c: number }>();
          const patients = await env.DB.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'patient'").first<{ c: number }>();
          const derms = await env.DB.prepare('SELECT COUNT(*) as c FROM dermatologists').first<{ c: number }>();
          const subs = await env.DB.prepare('SELECT COUNT(*) as c FROM skin_image_submissions WHERE is_deleted = 0').first<{ c: number }>();
          const analyses = await env.DB.prepare('SELECT COUNT(*) as c FROM ai_analysis_results').first<{ c: number }>();
          const appts = await env.DB.prepare('SELECT COUNT(*) as c FROM appointments').first<{ c: number }>();
          const arts = await env.DB.prepare('SELECT COUNT(*) as c FROM educational_articles').first<{ c: number }>();
          const qDist = [];
          for (const st of ['suitable', 'borderline', 'unsuitable']) {
            const row = await env.DB.prepare('SELECT COUNT(*) as c FROM skin_image_submissions WHERE quality_status = ? AND is_deleted = 0').bind(st).first<{ c: number }>();
            qDist.push({ name: st, value: row?.c || 0 });
          }
          return json({
            totals: {
              users: users?.c || 0,
              patients: patients?.c || 0,
              dermatologists: derms?.c || 0,
              active_submissions: subs?.c || 0,
              ai_analyses: analyses?.c || 0,
              appointments: appts?.c || 0,
              educational_articles: arts?.c || 0,
            },
            quality_distribution: qDist,
          });
        }
        if (apiPath === '/admin/users' && method === 'GET') {
          const { results } = await env.DB
            .prepare('SELECT u.id, u.email, u.role, u.is_active, u.created_at, p.full_name, p.city FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id ORDER BY u.created_at DESC')
            .all<any>();
          return json(results.map((u) => ({ ...u, is_active: Boolean(u.is_active) })));
        }
        const userStatusMatch = apiPath.match(/^\/admin\/users\/([^/]+)\/status$/);
        if (userStatusMatch && method === 'PUT') {
          const body = (await request.json()) as any;
          await env.DB.prepare('UPDATE users SET is_active = ? WHERE id = ?').bind(body.is_active ? 1 : 0, userStatusMatch[1]).run();
          return json({ id: userStatusMatch[1], is_active: Boolean(body.is_active) });
        }
        if (apiPath === '/admin/dermatologists' && method === 'GET') {
          const { results } = await env.DB.prepare('SELECT id, full_name, license_number, qualifications, city, clinic_name, is_verified FROM dermatologists').all<any>();
          return json(results.map((d) => ({ ...d, is_verified: Boolean(d.is_verified) })));
        }
        const dermVerifyMatch = apiPath.match(/^\/admin\/dermatologists\/([^/]+)\/verify$/);
        if (dermVerifyMatch && method === 'PUT') {
          const verified = url.searchParams.get('verified') === 'true';
          await env.DB.prepare('UPDATE dermatologists SET is_verified = ? WHERE id = ?').bind(verified ? 1 : 0, dermVerifyMatch[1]).run();
          return json({ id: dermVerifyMatch[1], is_verified: verified });
        }
        if (apiPath === '/admin/models' && method === 'GET') {
          const { results } = await env.DB.prepare('SELECT * FROM ai_models ORDER BY created_at DESC').all<any>();
          return json(results.map((m) => ({ ...m, is_active: Boolean(m.is_active), validation_metrics: JSON.parse(m.validation_metrics || '{}') })));
        }
        if (apiPath === '/admin/audit-logs' && method === 'GET') {
          const { results } = await env.DB.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 60').all<any>();
          return json(results.map((l) => ({ ...l, details: JSON.parse(l.details || '{}') })));
        }
      }

      return errJson('API endpoint not found.', 404);
    } catch (err) {
      console.error(JSON.stringify({ event: 'error', path, error: err instanceof Error ? err.message : String(err) }));
      return errJson(err instanceof Error ? err.message : 'Internal server error', 500);
    }
  },
} satisfies ExportedHandler<Env>;
