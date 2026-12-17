import React, { useEffect, useState } from 'react';
import { FileText, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../api/client';
import { ProtectedImage } from '../components/ProtectedImage';
import type { JournalEntry, SkinSubmission } from '../types';

export function JournalPage() {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [submissions, setSubmissions] = useState<SkinSubmission[]>([]);
  const [title, setTitle] = useState('');
  const [bodyArea, setBodyArea] = useState('forearm');
  const [comfortTag, setComfortTag] = useState('documenting');
  const [submissionId, setSubmissionId] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = () => {
    Promise.all([
      apiRequest<JournalEntry[]>('/journal'),
      apiRequest<SkinSubmission[]>('/submissions'),
    ]).then(([j, s]) => {
      setEntries(j);
      setSubmissions(s);
    });
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/journal', {
        method: 'POST',
        body: JSON.stringify({
          title,
          body_area: bodyArea,
          comfort_tag: comfortTag,
          notes,
          submission_id: submissionId || null,
        }),
      });
      setTitle('');
      setNotes('');
      setSubmissionId('');
      loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEntry = async (id: string) => {
    await apiRequest(`/journal/${id}`, { method: 'DELETE' });
    setEntries((prev) => prev.filter((e) => e.id !== id));
  };

  const handleDeleteSubmission = async (id: string) => {
    await apiRequest(`/submissions/${id}`, { method: 'DELETE' });
    loadData();
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <FileText className="h-6 w-6 text-medical-600" />
          Private Skin Health Journal
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Document your personal skincare observations, attach encrypted photos, and delete records anytime.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleAdd}
          className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4 h-fit"
        >
          <h2 className="font-semibold text-slate-900 flex items-center gap-1.5">
            <Plus className="h-4 w-4 text-medical-600" /> New Journal Entry
          </h2>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Entry title (e.g. Evening barrier routine)"
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              value={bodyArea}
              onChange={(e) => setBodyArea(e.target.value)}
              placeholder="Body area"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <select
              value={comfortTag}
              onChange={(e) => setComfortTag(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="documenting">Documenting</option>
              <option value="comfortable">Comfortable</option>
              <option value="dry_tight">Dry / Tight</option>
              <option value="itchy">Itchy / Sensitive</option>
            </select>
          </div>
          <select
            value={submissionId}
            onChange={(e) => setSubmissionId(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="">No attached photo (notes only)</option>
            {submissions.map((s) => (
              <option key={s.id} value={s.id}>
                Attach {s.reference_code} ({s.body_region})
              </option>
            ))}
          </select>
          <textarea
            required
            rows={4}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Personal observations, routine products used, triggers..."
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
          />
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-xl bg-medical-600 text-white text-sm font-semibold hover:bg-medical-700"
          >
            {saving ? 'Saving...' : 'Save Journal Record'}
          </button>
        </form>

        <div className="lg:col-span-8 space-y-6">
          <div className="space-y-3">
            <h2 className="font-semibold text-slate-900">Journal Timeline ({entries.length})</h2>
            {entries.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                No journal entries recorded yet.
              </div>
            ) : (
              entries.map((entry) => (
                <div
                  key={entry.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col sm:flex-row gap-4 justify-between"
                >
                  <div className="space-y-1.5 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-semibold text-slate-900">{entry.title}</h3>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-medical-50 text-medical-700 font-medium capitalize">
                        {entry.comfort_tag.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {new Date(entry.entry_date).toLocaleString()} • Area: {entry.body_area}
                      {entry.submission_ref ? ` • Photo ${entry.submission_ref}` : ''}
                    </p>
                    <p className="text-sm text-slate-700 pt-1 whitespace-pre-line">{entry.notes}</p>
                  </div>
                  {entry.submission_id && (
                    <ProtectedImage
                      submissionId={entry.submission_id}
                      kind="original"
                      alt={entry.title}
                      className="w-28 h-28 object-cover rounded-xl shrink-0 bg-slate-100"
                    />
                  )}
                  <button
                    onClick={() => handleDeleteEntry(entry.id)}
                    className="self-start p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    title="Delete journal entry"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
            <h2 className="font-semibold text-slate-900">Saved Encrypted Images ({submissions.length})</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              {submissions.map((s) => (
                <div key={s.id} className="flex items-center gap-3 p-3 rounded-xl border border-slate-100 bg-slate-50">
                  <ProtectedImage
                    submissionId={s.id}
                    kind="original"
                    alt={s.reference_code}
                    className="w-16 h-16 rounded-lg object-cover shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-mono font-bold text-slate-800">{s.reference_code}</p>
                    <p className="text-xs text-slate-600 capitalize">{s.body_region}</p>
                    <p className="text-[11px] text-slate-500">{new Date(s.created_at).toLocaleDateString()}</p>
                  </div>
                  <button
                    onClick={() => handleDeleteSubmission(s.id)}
                    className="p-2 rounded-lg text-rose-500 hover:bg-rose-100"
                    title="Permanently delete encrypted photo"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
