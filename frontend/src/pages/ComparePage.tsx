import { useEffect, useState } from 'react';
import { Columns, Info } from 'lucide-react';
import { apiRequest } from '../api/client';
import { ProtectedImage } from '../components/ProtectedImage';
import type { SkinSubmission } from '../types';

export function ComparePage() {
  const [submissions, setSubmissions] = useState<SkinSubmission[]>([]);
  const [leftId, setLeftId] = useState('');
  const [rightId, setRightId] = useState('');

  useEffect(() => {
    apiRequest<SkinSubmission[]>('/submissions').then((list) => {
      setSubmissions(list);
      if (list.length >= 1) setLeftId(list[0].id);
      if (list.length >= 2) setRightId(list[1].id);
    });
  }, []);

  const left = submissions.find((s) => s.id === leftId);
  const right = submissions.find((s) => s.id === rightId);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Columns className="h-6 w-6 text-medical-600" />
          Side-by-Side Image Comparison
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Compare two saved photographs for personal visual documentation before a dermatology visit.
        </p>
      </div>

      <div className="rounded-xl bg-clinical-50 border border-clinical-200 p-4 text-xs text-clinical-950 flex items-start gap-2.5">
        <Info className="h-4 w-4 text-clinical-600 shrink-0 mt-0.5" />
        <p>
          Visual differences between photos can stem from lighting, camera angle, distance, or moisture levels.
          SkinCare AI does <strong>not</strong> automatically infer disease progression from photo comparisons—share
          your history with a qualified dermatologist for clinical interpretation.
        </p>
      </div>

      {submissions.length < 2 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-600">
          Upload at least two skin photographs to compare them side by side.
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-6">
          {[
            { label: 'Photo A', selectedId: leftId, onChange: setLeftId, item: left },
            { label: 'Photo B', selectedId: rightId, onChange: setRightId, item: right },
          ].map((col) => (
            <div key={col.label} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">{col.label}</label>
                <select
                  value={col.selectedId}
                  onChange={(e) => col.onChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  {submissions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.reference_code} — {s.body_region} ({new Date(s.created_at).toLocaleDateString()})
                    </option>
                  ))}
                </select>
              </div>
              {col.item && (
                <>
                  <ProtectedImage
                    submissionId={col.item.id}
                    kind="original"
                    alt={col.item.reference_code}
                    className="w-full h-72 object-contain rounded-xl bg-slate-100"
                  />
                  <div className="text-xs text-slate-600 space-y-1 bg-slate-50 p-3 rounded-xl">
                    <p>
                      <span className="font-semibold text-slate-900">Date:</span>{' '}
                      {new Date(col.item.created_at).toLocaleString()}
                    </p>
                    <p>
                      <span className="font-semibold text-slate-900">Area:</span> {col.item.body_region}
                    </p>
                    <p>
                      <span className="font-semibold text-slate-900">Notes:</span>{' '}
                      {col.item.user_notes || 'No personal notes'}
                    </p>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
