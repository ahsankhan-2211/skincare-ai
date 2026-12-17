import { useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiRequest } from '../api/client';

export function AdminPage() {
  const [analytics, setAnalytics] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [derms, setDerms] = useState<any[]>([]);
  const [models, setModels] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [error, setError] = useState('');

  const loadAll = () => {
    Promise.all([
      apiRequest('/admin/analytics'),
      apiRequest<any[]>('/admin/users'),
      apiRequest<any[]>('/admin/dermatologists'),
      apiRequest<any[]>('/admin/models'),
      apiRequest<any[]>('/admin/audit-logs'),
    ])
      .then(([a, u, d, m, l]) => {
        setAnalytics(a);
        setUsers(u);
        setDerms(d);
        setModels(m);
        setLogs(l);
      })
      .catch((e) => setError(e.message));
  };

  useEffect(() => {
    loadAll();
  }, []);

  const toggleUserActive = async (id: string, current: boolean) => {
    await apiRequest(`/admin/users/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ is_active: !current }),
    });
    loadAll();
  };

  const toggleDermVerify = async (id: string, current: boolean) => {
    await apiRequest(`/admin/dermatologists/${id}/verify?verified=${!current}`, {
      method: 'PUT',
    });
    loadAll();
  };

  if (error) return <div className="p-6 text-sm text-rose-600">{error}</div>;
  if (!analytics) return <div className="p-6 text-sm text-slate-500">Loading admin analytics...</div>;

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <ShieldAlert className="h-6 w-6 text-clinical-600" />
          Administrator Governance &amp; System Analytics
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Live database statistics, user/dermatologist verification, AI model registry, and audit log monitoring.
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {Object.entries(analytics.totals).map(([key, val]) => (
          <div key={key} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <p className="text-[11px] uppercase font-semibold text-slate-500">{key.replace('_', ' ')}</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">{String(val)}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h2 className="font-semibold text-slate-900 mb-3">Submission Quality Breakdown</h2>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.quality_distribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="value" fill="#0284c7" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
          <h2 className="font-semibold text-slate-900">Registered AI Models</h2>
          {models.map((m) => (
            <div key={m.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">{m.version}</span>
                <span className="px-2 py-0.5 rounded-full bg-clinical-100 text-clinical-800 font-semibold uppercase">
                  {m.mode} {m.is_active ? '• ACTIVE' : ''}
                </span>
              </div>
              <p className="text-slate-600">{m.architecture}</p>
              <p className="text-slate-500">{m.limitations}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
          <h2 className="font-semibold text-slate-900">Users ({users.length})</h2>
          <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 text-xs">
            {users.map((u) => (
              <div key={u.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900">{u.full_name} ({u.role})</p>
                  <p className="text-slate-500">{u.email}</p>
                </div>
                {u.role !== 'admin' && (
                  <button
                    onClick={() => toggleUserActive(u.id, u.is_active)}
                    className={`px-2.5 py-1 rounded-lg font-semibold ${
                      u.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {u.is_active ? 'Active' : 'Suspended'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
          <h2 className="font-semibold text-slate-900">Dermatologist Verification ({derms.length})</h2>
          <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 text-xs">
            {derms.map((d) => (
              <div key={d.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900">{d.full_name}</p>
                  <p className="text-slate-500">{d.license_number} • {d.city}</p>
                </div>
                <button
                  onClick={() => toggleDermVerify(d.id, d.is_verified)}
                  className={`px-2.5 py-1 rounded-lg font-semibold ${
                    d.is_verified ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {d.is_verified ? 'Verified' : 'Verify'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
        <h2 className="font-semibold text-slate-900">System Audit Logs (Latest 60)</h2>
        <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 text-xs">
          {logs.map((l) => (
            <div key={l.id} className="py-2 flex flex-wrap justify-between gap-2">
              <span className="font-mono font-semibold text-slate-800">{l.action}</span>
              <span className="text-slate-500">{l.resource_type} • {new Date(l.created_at).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
