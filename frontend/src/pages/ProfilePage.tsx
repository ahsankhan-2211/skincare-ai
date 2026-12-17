import React, { useEffect, useState } from 'react';
import { CheckCircle2, User as UserIcon } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

const TOPICS = [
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

export function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const [fullName, setFullName] = useState('');
  const [city, setCity] = useState('');
  const [phone, setPhone] = useState('');
  const [skinType, setSkinType] = useState('');
  const [ageBand, setAgeBand] = useState('');
  const [lang, setLang] = useState<'en' | 'ur' | 'roman_ur'>('en');
  const [interests, setInterests] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!user) return;
    setFullName(user.profile.full_name || '');
    setCity(user.profile.city || '');
    setPhone(user.profile.phone || '');
    setSkinType(user.profile.skin_type || '');
    setAgeBand(user.profile.age_band || '');
    setLang(user.preferred_language || 'en');
    setInterests(user.profile.learning_interests || []);
  }, [user]);

  const toggleTopic = (t: string) => {
    setInterests((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(false);
    await apiRequest('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify({
        full_name: fullName,
        city,
        phone,
        skin_type: skinType,
        age_band: ageBand,
        preferred_language: lang,
        learning_interests: interests,
      }),
    });
    await refreshUser();
    setSaved(true);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <UserIcon className="h-6 w-6 text-medical-600" />
          Personal Profile &amp; Learning Preferences
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Select skincare topics of interest to personalize your educational recommendations.
        </p>
      </div>

      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Self-Described Skin Type</label>
            <input
              value={skinType}
              onChange={(e) => setSkinType(e.target.value)}
              placeholder="e.g. Dry, Combination, Sensitive"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Age Band</label>
            <select
              value={ageBand}
              onChange={(e) => setAgeBand(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="">Prefer not to say</option>
              <option value="18-24">18–24</option>
              <option value="25-34">25–34</option>
              <option value="35-44">35–44</option>
              <option value="45-59">45–59</option>
              <option value="60+">60+</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Preferred Language</label>
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value as any)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="en">English</option>
              <option value="ur">Urdu (اردو)</option>
              <option value="roman_ur">Roman Urdu</option>
            </select>
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold text-slate-700 mb-2">Educational Learning Interests</p>
          <div className="flex flex-wrap gap-2">
            {TOPICS.map((t) => {
              const selected = interests.includes(t);
              return (
                <button
                  type="button"
                  key={t}
                  onClick={() => toggleTopic(t)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                    selected
                      ? 'bg-medical-600 text-white border-medical-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {t}
                </button>
              );
            })}
          </div>
        </div>

        {saved && (
          <div className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" /> Profile updated successfully.
          </div>
        )}

        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-medical-600 text-white text-sm font-semibold hover:bg-medical-700"
        >
          Save Profile
        </button>
      </form>
    </div>
  );
}
