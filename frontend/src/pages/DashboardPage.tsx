import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Bookmark,
  Calendar,
  Camera,
  FileText,
  Sparkles,
  Upload,
} from 'lucide-react';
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
import { useAuth } from '../context/AuthContext';
import { DisclaimerBanner } from '../components/DisclaimerBanner';
import type { EducationalArticle } from '../types';

interface DashboardSummary {
  metrics: {
    total_submissions: number;
    quality_passed: number;
    analyses_completed: number;
    journal_entries: number;
    upcoming_appointments: number;
    saved_articles: number;
  };
  quality_breakdown: { status: string; count: number }[];
  recent_submissions: {
    id: string;
    reference_code: string;
    body_region: string;
    quality_status: string;
    created_at: string;
    primary_pattern?: string | null;
    is_demo_mode: boolean;
  }[];
  upcoming_appointments: {
    id: string;
    dermatologist_name: string;
    clinic_name: string;
    slot_datetime: string;
    consultation_mode: string;
    status: string;
  }[];
  saved_articles: {
    id: string;
    title: string;
    category: string;
    reading_minutes: number;
  }[];
}

export function DashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [recommended, setRecommended] = useState<EducationalArticle[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiRequest<DashboardSummary>('/dashboard/summary'),
      apiRequest<EducationalArticle[]>('/library/recommendations'),
    ])
      .then(([dash, recs]) => {
        setSummary(dash);
        setRecommended(recs);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading || !summary) {
    return (
      <div className="space-y-4">
        <div className="h-24 rounded-2xl bg-white border border-slate-200 animate-pulse" />
        <div className="grid sm:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-2xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const m = summary.metrics;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Welcome back, {user?.profile.full_name}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Your private skin-health education hub, encrypted journal, and dermatologist schedule.
          </p>
        </div>
        <Link
          to="/upload"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-medical-600 text-white text-sm font-semibold hover:bg-medical-700 transition"
        >
          <Upload className="h-4 w-4" />
          New Skin Photo Assessment
        </Link>
      </div>

      <DisclaimerBanner compact />

      {/* Real Database Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Uploaded Submissions', value: m.total_submissions, icon: Camera, color: 'text-medical-600 bg-medical-50' },
          { label: 'Analyses Completed', value: m.analyses_completed, icon: Activity, color: 'text-clinical-600 bg-clinical-50' },
          { label: 'Journal Entries', value: m.journal_entries, icon: FileText, color: 'text-emerald-600 bg-emerald-50' },
          { label: 'Active Appointments', value: m.upcoming_appointments, icon: Calendar, color: 'text-indigo-600 bg-indigo-50' },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{stat.label}</span>
                <span className={`p-2 rounded-xl ${stat.color}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">{stat.value}</p>
            </div>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Image Quality Breakdown Chart */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h2 className="font-semibold text-slate-900 mb-1">Image Quality Distribution</h2>
          <p className="text-xs text-slate-500 mb-4">Computed live from your active encrypted submissions</p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.quality_breakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="status" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0d9488" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Image Submissions & Analyses */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-slate-900">Recent Submissions &amp; Educational Analysis</h2>
            <Link to="/upload" className="text-xs font-semibold text-medical-600 hover:underline">
              + Upload Photo
            </Link>
          </div>
          {summary.recent_submissions.length === 0 ? (
            <div className="text-center py-10 text-sm text-slate-500">
              No skin photos uploaded yet. Upload a clear photo to run quality checks and educational analysis.
            </div>
          ) : (
            <div className="space-y-3">
              {summary.recent_submissions.map((sub) => (
                <div
                  key={sub.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-100 bg-slate-50/70"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-slate-800">{sub.reference_code}</span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full capitalize ${
                          sub.quality_status === 'suitable'
                            ? 'bg-emerald-100 text-emerald-700'
                            : sub.quality_status === 'borderline'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {sub.quality_status}
                      </span>
                      {sub.primary_pattern && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-clinical-100 text-clinical-700 font-medium">
                          Demo Mode
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      Area: <span className="font-medium capitalize">{sub.body_region}</span>
                      {sub.primary_pattern ? ` • ${sub.primary_pattern}` : ' • Quality review only'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/quality/${sub.id}`}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Quality
                    </Link>
                    {sub.primary_pattern && (
                      <Link
                        to={`/analysis/${sub.id}`}
                        className="px-3 py-1.5 rounded-lg bg-medical-600 text-white text-xs font-semibold hover:bg-medical-700"
                      >
                        View Analysis
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Appointments, Saved Articles, and Smart Learning Recommendations */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-slate-900">Appointments</h2>
            <Link to="/appointments" className="text-xs font-semibold text-medical-600 hover:underline">
              Manage
            </Link>
          </div>
          {summary.upcoming_appointments.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No scheduled appointments yet.</p>
          ) : (
            <div className="space-y-2.5">
              {summary.upcoming_appointments.map((a) => (
                <div key={a.id} className="p-3 rounded-xl border border-slate-100 bg-slate-50 text-xs">
                  <p className="font-semibold text-slate-900">{a.dermatologist_name}</p>
                  <p className="text-slate-600 mt-0.5">{a.clinic_name}</p>
                  <div className="flex items-center justify-between mt-2">
                    <span className="font-medium text-clinical-700">{a.slot_datetime}</span>
                    <span className="uppercase text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-700">
                      {a.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-slate-900 flex items-center gap-1.5">
              <Bookmark className="h-4 w-4 text-medical-600" />
              Saved Articles
            </h2>
            <Link to="/library" className="text-xs font-semibold text-medical-600 hover:underline">
              Library
            </Link>
          </div>
          {summary.saved_articles.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">
              Bookmark articles in the Education Library to build your personal reading list.
            </p>
          ) : (
            <div className="space-y-2.5">
              {summary.saved_articles.map((art) => (
                <Link
                  key={art.id}
                  to="/library"
                  className="block p-3 rounded-xl border border-slate-100 hover:border-medical-200 bg-slate-50 text-xs"
                >
                  <span className="text-[10px] font-semibold text-medical-700 uppercase">{art.category}</span>
                  <p className="font-semibold text-slate-900 mt-0.5">{art.title}</p>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-slate-900 flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-clinical-600" />
              Recommended Topics
            </h2>
            <Link to="/profile" className="text-xs font-semibold text-clinical-600 hover:underline">
              Edit Interests
            </Link>
          </div>
          <p className="text-[11px] text-slate-500 mb-3">
            Selected from your profile learning interests (never from unverified predictions).
          </p>
          <div className="space-y-2">
            {recommended.map((art) => (
              <Link
                key={art.id}
                to="/library"
                className="block p-2.5 rounded-xl border border-slate-100 hover:bg-clinical-50/40 text-xs"
              >
                <p className="font-semibold text-slate-800">{art.title}</p>
                <p className="text-slate-500 mt-0.5">{art.category} • {art.reading_minutes} min read</p>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
