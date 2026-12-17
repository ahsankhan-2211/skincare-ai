import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Calendar, MapPin, Search, Stethoscope } from 'lucide-react';
import { apiRequest } from '../api/client';
import type { Dermatologist } from '../types';

export function DermatologistsPage() {
  const [derms, setDerms] = useState<Dermatologist[]>([]);
  const [city, setCity] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  const load = () => {
    const params = new URLSearchParams();
    if (city) params.set('city', city);
    if (specialty) params.set('specialty', specialty);
    if (onlyAvailable) params.set('only_available', 'true');
    apiRequest<Dermatologist[]>(`/dermatologists?${params.toString()}`).then(setDerms);
  };

  useEffect(() => {
    load();
  }, [city, specialty, onlyAvailable]);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Stethoscope className="h-6 w-6 text-medical-600" />
          Verified Dermatologist Directory
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Discover qualified dermatologists by location, clinical specialty, and open appointment slots.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[180px] relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Filter by city (Karachi, Lahore, Islamabad)..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm"
          />
        </div>
        <input
          value={specialty}
          onChange={(e) => setSpecialty(e.target.value)}
          placeholder="Specialty (Acne, Eczema, Pigmented)..."
          className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-slate-200 text-sm"
        />
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={onlyAvailable}
            onChange={(e) => setOnlyAvailable(e.target.checked)}
            className="rounded border-slate-300 text-medical-600"
          />
          Available Slots Only
        </label>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
        {derms.map((d) => {
          const openSlots = d.availability_slots.filter((s) => s.available).length;
          return (
            <div key={d.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-bold text-slate-900">{d.full_name}</h2>
                    <p className="text-xs text-medical-700 font-medium">{d.qualifications}</p>
                  </div>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                    Verified
                  </span>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">{d.bio}</p>

                <div className="flex flex-wrap gap-1.5">
                  {d.specialties.map((s) => (
                    <span key={s} className="text-[11px] px-2.5 py-0.5 rounded-full bg-clinical-50 text-clinical-800 border border-clinical-100">
                      {s}
                    </span>
                  ))}
                </div>

                <div className="text-xs text-slate-600 space-y-1 pt-1">
                  <p className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    {d.clinic_name}, {d.city}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Award className="h-3.5 w-3.5 text-slate-400" />
                    {d.years_experience} yrs experience • Fee: PKR {d.consultation_fee_pkr}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">{openSlots} open slots</span>
                <Link
                  to={`/appointments?derm=${d.id}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-medical-600 text-white text-xs font-semibold hover:bg-medical-700"
                >
                  <Calendar className="h-3.5 w-3.5" />
                  Book Visit
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
