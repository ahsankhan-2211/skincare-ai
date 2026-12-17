import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Camera,
  CheckCircle2,
  Lock,
  MessageSquare,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { DisclaimerBanner } from '../components/DisclaimerBanner';
import { useAuth } from '../context/AuthContext';

export function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <header className="border-b border-slate-100 sticky top-0 bg-white/95 backdrop-blur z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-medical-500 to-clinical-600 flex items-center justify-center text-white">
              <Activity className="h-5 w-5" />
            </div>
            <span className="font-bold text-lg tracking-tight">SkinCare AI</span>
          </div>
          <div className="flex items-center gap-3">
            {user ? (
              <Link
                to="/dashboard"
                className="px-4 py-2 rounded-xl bg-medical-600 text-white text-sm font-semibold hover:bg-medical-700 transition"
              >
                Open Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/auth"
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-100 transition"
                >
                  Sign In
                </Link>
                <Link
                  to="/auth?mode=register"
                  className="px-4 py-2 rounded-xl bg-medical-600 text-white text-sm font-semibold hover:bg-medical-700 transition"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-24">
        <div className="grid lg:grid-cols-2 gap-12 items-center">
          <div>
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-medical-50 text-medical-700 border border-medical-100 text-xs font-semibold mb-6">
              <ShieldCheck className="h-4 w-4" />
              Privacy-First Educational Skin Health Platform
            </span>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-tight">
              Accessible Skin Health Education &amp; Dermatologist Connection
            </h1>
            <p className="mt-5 text-lg text-slate-600 leading-relaxed">
              Check skin photograph clarity, explore explainable visual-pattern education in demonstration mode,
              maintain an encrypted personal skin journal, ask our multilingual RAG assistant, and book verified
              dermatologists with explicit sharing consent.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to={user ? '/upload' : '/auth?mode=register'}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-medical-600 text-white font-semibold hover:bg-medical-700 transition shadow-sm"
              >
                Start Educational Assessment
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to={user ? '/dermatologists' : '/auth'}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 transition"
              >
                Find a Dermatologist
              </Link>
            </div>
            <div className="mt-8">
              <DisclaimerBanner />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            {[
              {
                icon: Camera,
                title: 'Image Quality Gate',
                desc: 'Detects blur, poor lighting, low resolution, and off-center framing before running analysis.',
                color: 'bg-medical-50 text-medical-600',
              },
              {
                icon: Activity,
                title: 'Explainable AI Attention',
                desc: 'Transparent spatial attention & Grad-CAM overlays showing mathematical focus, never diagnoses.',
                color: 'bg-clinical-50 text-clinical-600',
              },
              {
                icon: MessageSquare,
                title: 'Multilingual RAG Assistant',
                desc: 'Verified skincare education in English, Urdu, and Roman Urdu with urgent red-flag guidance.',
                color: 'bg-emerald-50 text-emerald-600',
              },
              {
                icon: Stethoscope,
                title: 'Consented Care Booking',
                desc: 'Book dermatologists online and share encrypted skin photos only when you grant explicit consent.',
                color: 'bg-indigo-50 text-indigo-600',
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div key={card.title} className="rounded-2xl border border-slate-200 p-6 bg-white shadow-sm">
                  <div className={`h-11 w-11 rounded-xl ${card.color} flex items-center justify-center mb-4`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="font-semibold text-slate-900">{card.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{card.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="bg-slate-50 border-t border-slate-200 py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid md:grid-cols-3 gap-6">
          <div className="flex items-start gap-3">
            <Lock className="h-5 w-5 text-medical-600 mt-0.5 shrink-0" />
            <div>
              <h4 className="font-semibold text-slate-900">Encrypted At Rest</h4>
              <p className="text-sm text-slate-600 mt-1">
                Uploaded photos are stripped of EXIF metadata, Fernet-encrypted on private storage, and never exposed on public URLs.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <BookOpen className="h-5 w-5 text-clinical-600 mt-0.5 shrink-0" />
            <div>
              <h4 className="font-semibold text-slate-900">Medically Reviewed Library</h4>
              <p className="text-sm text-slate-600 mt-1">
                Nine structured dermatology education categories reviewed before publication with transparent reviewer attribution.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 mt-0.5 shrink-0" />
            <div>
              <h4 className="font-semibold text-slate-900">Role-Based Access Control</h4>
              <p className="text-sm text-slate-600 mt-1">
                Dedicated Patient, Dermatologist, and Administrator portals backed by JWT, bcrypt, and full audit logging.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
