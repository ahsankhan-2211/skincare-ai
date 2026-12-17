import React, { useEffect, useState } from 'react';
import { CheckCircle2, Lock, Shield } from 'lucide-react';
import { apiRequest } from '../api/client';

export function PrivacyPage() {
  const [retentionDays, setRetentionDays] = useState(365);
  const [researchOptIn, setResearchOptIn] = useState(false);
  const [consents, setConsents] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [saved, setSaved] = useState(false);

  const load = () => {
    apiRequest<any>('/privacy/overview').then((data) => {
      setRetentionDays(data.data_retention_days);
      setResearchOptIn(data.allow_research_opt_in);
      setConsents(data.consents);
      setLogs(data.audit_logs);
    });
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(false);
    await apiRequest('/privacy/settings', {
      method: 'PUT',
      body: JSON.stringify({
        data_retention_days: Number(retentionDays),
        allow_research_opt_in: researchOptIn,
      }),
    });
    setSaved(true);
    load();
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Shield className="h-6 w-6 text-medical-600" />
          Settings &amp; Privacy Controls
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Manage data retention policies, inspect recorded consents, and review security audit events on your account.
        </p>
      </div>

      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div className="flex items-start gap-3 p-4 rounded-xl bg-medical-50/70 border border-medical-100 text-xs text-slate-700">
          <Lock className="h-4 w-4 text-medical-700 shrink-0 mt-0.5" />
          <p>
            Uploaded skin photographs are stored encrypted at rest using Fernet (AES-128-CBC + HMAC-SHA256) and
            never exposed via public URLs. You can permanently delete any image at any time from your Skin Journal.
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Image Retention Period (Days)
          </label>
          <select
            value={retentionDays}
            onChange={(e) => setRetentionDays(Number(e.target.value))}
            className="w-full sm:w-64 px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value={30}>30 days</option>
            <option value={90}>90 days</option>
            <option value={365}>365 days (1 year)</option>
            <option value={730}>730 days (2 years)</option>
          </select>
        </div>

        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={researchOptIn}
            onChange={(e) => setResearchOptIn(e.target.checked)}
            className="mt-1 h-4 w-4 rounded text-medical-600"
          />
          <span className="text-xs text-slate-700">
            <strong>Optional De-identified Research Consent:</strong> Allow anonymized quality metrics to be
            reviewed for future academic validation. Leaving this unchecked never restricts platform access.
          </span>
        </label>

        {saved && (
          <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" /> Privacy preferences saved and logged.
          </p>
        )}

        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-medical-600 text-white text-sm font-semibold hover:bg-medical-700"
        >
          Update Privacy Preferences
        </button>
      </form>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
          <h2 className="font-semibold text-slate-900">Recorded Consents</h2>
          <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 text-xs">
            {consents.map((c) => (
              <div key={c.id} className="py-2 flex justify-between gap-2">
                <span className="font-medium text-slate-800 capitalize">{c.consent_type.replace('_', ' ')}</span>
                <span className="text-slate-500">
                  {c.granted ? 'Granted' : 'Declined'} • {new Date(c.created_at).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
          <h2 className="font-semibold text-slate-900">Account Audit History</h2>
          <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 text-xs">
            {logs.map((l) => (
              <div key={l.id} className="py-2 flex justify-between gap-2">
                <span className="font-mono text-slate-800">{l.action}</span>
                <span className="text-slate-500">{new Date(l.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
