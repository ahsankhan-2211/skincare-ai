import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Calendar, CheckCircle2, Eye, Lock, Plus } from 'lucide-react';
import { apiRequest } from '../api/client';
import { ProtectedImage } from '../components/ProtectedImage';
import { useAuth } from '../context/AuthContext';
import type { Appointment, Dermatologist, SkinSubmission } from '../types';

export function AppointmentsPage() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const [derms, setDerms] = useState<Dermatologist[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [submissions, setSubmissions] = useState<SkinSubmission[]>([]);

  const [selectedDermId, setSelectedDermId] = useState(params.get('derm') || '');
  const [slotDatetime, setSlotDatetime] = useState('');
  const [mode, setMode] = useState<'in_person' | 'video'>('in_person');
  const [reason, setReason] = useState('');
  const [healthSummary, setHealthSummary] = useState('');
  const [sharedSubId, setSharedSubId] = useState(params.get('submission') || '');
  const [shareConsent, setShareConsent] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Dermatologist observation state
  const [obsText, setObsText] = useState<Record<string, string>>({});
  const [newSlot, setNewSlot] = useState('2026-12-24 14:00');
  const [newSlotMode, setNewSlotMode] = useState<'in_person' | 'video'>('video');

  const loadAll = () => {
    apiRequest<Dermatologist[]>('/dermatologists').then((d) => {
      setDerms(d);
      if (!selectedDermId && d.length > 0) setSelectedDermId(d[0].id);
    });
    apiRequest<Appointment[]>('/dermatologists/appointments/me').then(setAppointments);
    if (user?.role !== 'dermatologist') {
      apiRequest<SkinSubmission[]>('/submissions').then(setSubmissions).catch(() => {});
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const selectedDerm = derms.find((d) => d.id === selectedDermId);
  const openSlots = selectedDerm?.availability_slots.filter((s) => s.available) || [];

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (sharedSubId && !shareConsent) {
      setError('Please check the explicit image-sharing consent box to attach a skin photograph.');
      return;
    }
    try {
      await apiRequest('/dermatologists/appointments', {
        method: 'POST',
        body: JSON.stringify({
          dermatologist_id: selectedDermId,
          slot_datetime: slotDatetime || (openSlots[0]?.slot ?? '2026-12-24 11:00'),
          consultation_mode: mode,
          reason,
          patient_health_summary: healthSummary || null,
          shared_submission_id: sharedSubId || null,
          share_image_consent: Boolean(sharedSubId && shareConsent),
        }),
      });
      setSuccess('Appointment confirmed!');
      setReason('');
      setHealthSummary('');
      setShareConsent(false);
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const submitObservation = async (apptId: string) => {
    const text = obsText[apptId];
    if (!text) return;
    await apiRequest(`/dermatologists/appointments/${apptId}/observations`, {
      method: 'PUT',
      body: JSON.stringify({ observations: text, status: 'completed' }),
    });
    loadAll();
  };

  const addAvailabilitySlot = async () => {
    const myDerm = derms.find((d) => d.id === user?.dermatologist_id);
    const currentSlots = myDerm?.availability_slots || [];
    await apiRequest('/dermatologists/me/availability', {
      method: 'PUT',
      body: JSON.stringify({
        availability_slots: [
          ...currentSlots,
          { slot: newSlot, mode: newSlotMode, available: true },
        ],
      }),
    });
    setSuccess('Availability slot added.');
    loadAll();
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Calendar className="h-6 w-6 text-medical-600" />
          {user?.role === 'dermatologist' ? 'Dermatologist Consultation Queue' : 'Appointment Booking & History'}
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          {user?.role === 'dermatologist'
            ? 'Review consented patient submissions, add professional observations, and manage open slots.'
            : 'Schedule a consultation and optionally share an encrypted image with explicit consent.'}
        </p>
      </div>

      {success && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 p-3 text-sm flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" /> {success}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 p-3 text-sm">{error}</div>
      )}

      {user?.role === 'dermatologist' ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
          <h2 className="font-semibold text-slate-900">Manage Availability Slots</h2>
          <div className="flex flex-wrap gap-3 items-center">
            <input
              value={newSlot}
              onChange={(e) => setNewSlot(e.target.value)}
              placeholder="YYYY-MM-DD HH:MM"
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <select
              value={newSlotMode}
              onChange={(e) => setNewSlotMode(e.target.value as 'in_person' | 'video')}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="video">Video Consultation</option>
              <option value="in_person">In-Person Visit</option>
            </select>
            <button
              onClick={addAvailabilitySlot}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-medical-600 text-white text-sm font-semibold"
            >
              <Plus className="h-4 w-4" /> Add Slot
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleBook} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <h2 className="font-semibold text-slate-900">Book a Dermatologist Consultation</h2>
          <div className="grid md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Dermatologist</label>
              <select
                value={selectedDermId}
                onChange={(e) => {
                  setSelectedDermId(e.target.value);
                  setSlotDatetime('');
                }}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                {derms.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name} ({d.city})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Available Slot</label>
              <select
                value={slotDatetime}
                onChange={(e) => setSlotDatetime(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                {openSlots.length === 0 ? (
                  <option value="2026-12-24 11:00">2026-12-24 11:00 (Request)</option>
                ) : (
                  openSlots.map((s) => (
                    <option key={s.slot} value={s.slot}>
                      {s.slot} ({s.mode})
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Consultation Mode</label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as 'in_person' | 'video')}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="in_person">In-Person Clinic</option>
                <option value="video">Video Consultation</option>
              </select>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Reason for Consultation</label>
              <input
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Persistent dry itchy patch on forearm"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Attach Saved Skin Photo (Optional)</label>
              <select
                value={sharedSubId}
                onChange={(e) => setSharedSubId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="">Do not share any image</option>
                {submissions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.reference_code} — {s.body_region}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <textarea
            rows={2}
            value={healthSummary}
            onChange={(e) => setHealthSummary(e.target.value)}
            placeholder="Optional health context (duration, current moisturizers/products, allergies)..."
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
          />

          {sharedSubId && (
            <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-medical-50 border border-medical-200 text-xs text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={shareConsent}
                onChange={(e) => setShareConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded text-medical-600"
              />
              <span>
                <strong className="inline-flex items-center gap-1">
                  <Lock className="h-3.5 w-3.5 text-medical-700" /> Explicit Image Sharing Consent:
                </strong>{' '}
                I authorize {selectedDerm?.full_name || 'the selected dermatologist'} to view my selected encrypted skin image and health summary for this consultation.
              </span>
            </label>
          )}

          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-medical-600 text-white text-sm font-semibold hover:bg-medical-700"
          >
            Confirm Appointment
          </button>
        </form>
      )}

      {/* Appointments List */}
      <div className="space-y-4">
        <h2 className="font-semibold text-slate-900">Appointments ({appointments.length})</h2>
        {appointments.map((a) => (
          <div key={a.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-bold text-slate-900">
                  {user?.role === 'dermatologist' ? `Patient: ${a.patient_name}` : a.dermatologist_name}
                </p>
                <p className="text-xs text-slate-600">
                  {a.clinic_name}, {a.city} • {a.slot_datetime} ({a.consultation_mode})
                </p>
                <p className="text-sm text-slate-800 mt-2">
                  <span className="font-semibold">Reason:</span> {a.reason}
                </p>
                {a.patient_health_summary && (
                  <p className="text-xs text-slate-600 mt-1">
                    <span className="font-semibold">Submitted Health Info:</span> {a.patient_health_summary}
                  </p>
                )}
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-bold uppercase bg-clinical-100 text-clinical-800">
                {a.status}
              </span>
            </div>

            {a.shared_submission_id && a.share_image_consent && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-4">
                <ProtectedImage
                  submissionId={a.shared_submission_id}
                  kind="original"
                  alt="Consented shared skin photograph"
                  className="w-24 h-24 rounded-lg object-cover"
                />
                <div className="text-xs text-slate-600">
                  <p className="font-semibold text-slate-800 flex items-center gap-1">
                    <Eye className="h-3.5 w-3.5 text-medical-600" />
                    Consented Image Attached ({a.shared_submission_ref})
                  </p>
                  <p className="mt-1">Authorized for consultation review only.</p>
                </div>
              </div>
            )}

            {a.dermatologist_observations && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950">
                <p className="font-semibold">Dermatologist Observations:</p>
                <p className="mt-1 whitespace-pre-line">{a.dermatologist_observations}</p>
              </div>
            )}

            {user?.role === 'dermatologist' && (
              <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100">
                <input
                  value={obsText[a.id] ?? ''}
                  onChange={(e) => setObsText((prev) => ({ ...prev, [a.id]: e.target.value }))}
                  placeholder="Enter professional consultation observations..."
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <button
                  onClick={() => submitObservation(a.id)}
                  className="px-4 py-2 rounded-xl bg-medical-600 text-white text-xs font-semibold"
                >
                  Save Observation
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
