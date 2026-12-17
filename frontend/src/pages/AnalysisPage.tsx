import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, BookOpen, Calendar, Eye, Info, Layers, ShieldAlert } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../api/client';
import { DisclaimerBanner } from '../components/DisclaimerBanner';
import { ProtectedImage } from '../components/ProtectedImage';
import type { SkinSubmission } from '../types';

export function AnalysisPage() {
  const { id } = useParams<{ id: string }>();
  const [sub, setSub] = useState<SkinSubmission | null>(null);
  const [viewMode, setViewMode] = useState<'overlay' | 'heatmap' | 'original' | 'split'>('overlay');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    apiRequest<SkinSubmission>(`/submissions/${id}`)
      .then(setSub)
      .catch((e) => setError(e.message));
  }, [id]);

  if (error) return <div className="p-6 text-sm text-rose-600">{error}</div>;
  if (!sub) return <div className="p-6 text-sm text-slate-500">Loading analysis results...</div>;
  if (!sub.analysis) {
    return (
      <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <h1 className="text-xl font-bold text-slate-900">No AI Analysis Available</h1>
        <p className="text-sm text-slate-600">
          This submission did not meet quality requirements for automated educational analysis.
        </p>
        <Link to={`/quality/${sub.id}`} className="text-sm font-semibold text-medical-600 hover:underline">
          View Image Quality Report
        </Link>
      </div>
    );
  }

  const a = sub.analysis;
  const chartData = Object.entries(a.pattern_scores).map(([pattern, score]) => ({
    name: pattern.split(' / ')[0],
    scorePct: Math.round(score * 100),
  }));

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded bg-slate-200 text-slate-800">
              {sub.reference_code}
            </span>
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-clinical-100 text-clinical-800">
              {a.is_demo_mode ? 'DEMONSTRATION MODE (Not Clinically Validated)' : 'Validated Model'}
            </span>
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 capitalize">
              Quality: {sub.quality_status}
            </span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Educational Image Analysis &amp; Explainability</h1>
        </div>
        <Link
          to={`/appointments?submission=${sub.id}`}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-medical-600 text-white text-sm font-semibold hover:bg-medical-700"
        >
          <Calendar className="h-4 w-4" />
          Consult a Dermatologist
        </Link>
      </div>

      <DisclaimerBanner />

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Explainable AI Viewer */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="font-semibold text-slate-900 flex items-center gap-2">
              <Layers className="h-4 w-4 text-medical-600" />
              Explainable AI Attention Viewer
            </h2>
            <div className="flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
              {(['overlay', 'heatmap', 'original', 'split'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setViewMode(m)}
                  className={`px-2.5 py-1 rounded-lg capitalize transition ${
                    viewMode === m ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {viewMode === 'split' ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-[11px] font-semibold text-slate-500 mb-1">Original Image</p>
                <ProtectedImage
                  submissionId={sub.id}
                  kind="original"
                  alt="Original skin image"
                  className="w-full h-60 object-contain rounded-xl bg-slate-100"
                />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-500 mb-1">Attention Overlay</p>
                <ProtectedImage
                  submissionId={sub.id}
                  kind="overlay"
                  alt="Explainable AI attention overlay"
                  className="w-full h-60 object-contain rounded-xl bg-slate-100"
                />
              </div>
            </div>
          ) : (
            <ProtectedImage
              submissionId={sub.id}
              kind={viewMode}
              alt={`Skin image ${viewMode}`}
              className="w-full max-h-80 object-contain rounded-xl bg-slate-100 border border-slate-100"
            />
          )}

          <div className="rounded-xl bg-clinical-50 border border-clinical-100 p-3.5 text-xs text-clinical-900 space-y-1">
            <p className="font-semibold flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5" />
              Method: {a.explainability_method}
            </p>
            <p className="leading-relaxed">{a.explainability_summary}</p>
          </div>
        </div>

        {/* Educational Summary & Scores */}
        <div className="lg:col-span-6 space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50">
                <span className="text-slate-500 block">Supported Model Task</span>
                <span className="font-semibold text-slate-900">{a.supported_task}</span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50">
                <span className="text-slate-500 block">Model Version &amp; Date</span>
                <span className="font-semibold text-slate-900">
                  {a.model_version} • {new Date(a.analyzed_at).toLocaleDateString()}
                </span>
              </div>
            </div>

            {(a.is_uncertain || a.is_out_of_distribution) && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 flex items-start gap-2">
                <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">
                    {a.is_out_of_distribution
                      ? 'Out-of-Distribution Visual Input Flagged'
                      : 'Elevated Model Uncertainty Detected'}
                  </p>
                  <p className="mt-0.5">
                    Uncertainty entropy score: {a.uncertainty_score}. Do not rely on this output; retake in neutral daylight or consult a dermatologist.
                  </p>
                </div>
              </div>
            )}

            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase">Observed Visual Appearance Pattern</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">{a.primary_pattern}</p>
              {a.confidence_score !== null && (
                <p className="text-xs text-slate-600 mt-0.5">
                  Visual-pattern similarity score (non-diagnostic):{' '}
                  <span className="font-bold text-medical-700">{(a.confidence_score * 100).toFixed(1)}%</span>
                </p>
              )}
            </div>

            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} layout="vertical" margin={{ left: 10, right: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val: number) => `${val}%`} />
                  <Bar dataKey="scorePct" fill="#0284c7" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="text-sm text-slate-700 leading-relaxed">
              <p className="font-semibold text-slate-900 mb-1 flex items-center gap-1.5">
                <Info className="h-4 w-4 text-medical-600" /> Educational Explanation
              </p>
              <p>{a.educational_explanation}</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div>
              <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5 mb-1.5">
                <ShieldAlert className="h-4 w-4 text-amber-600" /> Model Limitations
              </p>
              <p className="text-xs text-slate-600 leading-relaxed">{a.model_limitations}</p>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5 mb-1.5">
                <BookOpen className="h-4 w-4 text-medical-600" /> Recommended Next Steps
              </p>
              <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                {a.next_steps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
