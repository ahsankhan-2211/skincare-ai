import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CheckCircle2, RefreshCw, XCircle } from 'lucide-react';
import { apiRequest } from '../api/client';
import { ProtectedImage } from '../components/ProtectedImage';
import type { SkinSubmission } from '../types';

export function QualityPage() {
  const { id } = useParams<{ id: string }>();
  const [sub, setSub] = useState<SkinSubmission | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    apiRequest<SkinSubmission>(`/submissions/${id}`)
      .then(setSub)
      .catch((e) => setError(e.message));
  }, [id]);

  if (error) return <div className="p-6 text-rose-600 text-sm">{error}</div>;
  if (!sub) return <div className="p-6 text-slate-500 text-sm">Loading quality report...</div>;

  const meta = sub.metadata;
  const unsuitable = sub.quality_status === 'unsuitable';

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-mono text-slate-500">Submission {sub.reference_code}</span>
          <h1 className="text-2xl font-bold text-slate-900">Image Quality Assessment</h1>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold uppercase ${
            sub.quality_status === 'suitable'
              ? 'bg-emerald-100 text-emerald-800'
              : sub.quality_status === 'borderline'
              ? 'bg-amber-100 text-amber-800'
              : 'bg-rose-100 text-rose-800'
          }`}
        >
          {sub.quality_status === 'suitable' ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : sub.quality_status === 'borderline' ? (
            <AlertTriangle className="h-4 w-4" />
          ) : (
            <XCircle className="h-4 w-4" />
          )}
          Status: {sub.quality_status}
        </span>
      </div>

      {unsuitable && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-900">
          <h2 className="font-bold text-base">AI Analysis Withheld Due to Image Quality</h2>
          <p className="text-sm mt-1">
            To avoid unreliable outputs on blurry, poorly lit, or low-resolution photos, SkinCare AI does not force
            an AI result. Please capture a clearer photograph or consult a dermatologist directly.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              to="/upload"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Submit Better Image
            </Link>
            <Link
              to="/dermatologists"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-rose-200 text-rose-800 text-xs font-semibold"
            >
              Find a Dermatologist
            </Link>
          </div>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 mb-2">Encrypted Submission Preview</p>
          <ProtectedImage
            submissionId={sub.id}
            kind="original"
            alt="Encrypted uploaded skin photograph"
            className="w-full max-h-80 object-contain rounded-xl bg-slate-100"
          />
        </div>

        {meta && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <h3 className="font-semibold text-slate-900">Computer Vision Quality Metrics</h3>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="p-3 rounded-xl bg-slate-50">
                <p className="text-xs text-slate-500">Resolution &amp; Format</p>
                <p className="font-bold text-slate-900">{meta.width} x {meta.height} ({meta.mime_format})</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50">
                <p className="text-xs text-slate-500">Sharpness (Laplacian)</p>
                <p className="font-bold text-slate-900">{meta.blur_score}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50">
                <p className="text-xs text-slate-500">Brightness (0–255)</p>
                <p className="font-bold text-slate-900">{meta.brightness_score}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50">
                <p className="text-xs text-slate-500">Center Framing Score</p>
                <p className="font-bold text-slate-900">{meta.framing_score} / 100</p>
              </div>
            </div>

            {meta.quality_issues.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-rose-700 mb-1">Detected Issues</p>
                <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                  {meta.quality_issues.map((issue, idx) => (
                    <li key={idx}>{issue}</li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <p className="text-xs font-semibold text-medical-700 mb-1">Guidance</p>
              <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                {meta.recommendations.map((rec, idx) => (
                  <li key={idx}>{rec}</li>
                ))}
              </ul>
            </div>

            {sub.analysis && (
              <Link
                to={`/analysis/${sub.id}`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-medical-600 text-white text-xs font-semibold hover:bg-medical-700"
              >
                Open Educational Analysis &amp; Heatmap <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
