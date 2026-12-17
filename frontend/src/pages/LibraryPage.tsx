import { useEffect, useState } from 'react';
import { BookOpen, Bookmark, CheckCircle2, HelpCircle, PlayCircle, Search } from 'lucide-react';
import { apiRequest } from '../api/client';
import type { EducationalArticle } from '../types';

export function LibraryPage() {
  const [categories, setCategories] = useState<string[]>([]);
  const [articles, setArticles] = useState<EducationalArticle[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [search, setSearch] = useState('');
  const [activeArticle, setActiveArticle] = useState<EducationalArticle | null>(null);

  const loadArticles = () => {
    const params = new URLSearchParams();
    if (selectedCategory) params.set('category', selectedCategory);
    if (search) params.set('q', search);
    apiRequest<EducationalArticle[]>(`/library/articles?${params.toString()}`).then((list) => {
      setArticles(list);
      if (list.length > 0 && !activeArticle) setActiveArticle(list[0]);
    });
  };

  useEffect(() => {
    apiRequest<string[]>('/library/categories').then(setCategories);
  }, []);

  useEffect(() => {
    loadArticles();
  }, [selectedCategory, search]);

  const toggleSave = async (articleId: string) => {
    const res = await apiRequest<{ saved: boolean }>(`/library/articles/${articleId}/save`, {
      method: 'POST',
    });
    setArticles((prev) =>
      prev.map((a) => (a.id === articleId ? { ...a, is_saved: res.saved } : a))
    );
    if (activeArticle?.id === articleId) {
      setActiveArticle({ ...activeArticle, is_saved: res.saved });
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <BookOpen className="h-6 w-6 text-medical-600" />
          Skin Health Education Library
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Medically reviewed dermatology guides, FAQs, and educational resources across 9 core topics.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setSelectedCategory('')}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
            !selectedCategory ? 'bg-medical-600 text-white' : 'bg-white border border-slate-200 text-slate-700'
          }`}
        >
          All Categories
        </button>
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
              selectedCategory === cat
                ? 'bg-medical-600 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="relative max-w-md">
        <Search className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search educational articles..."
          className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
        />
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-3">
          {articles.map((art) => (
            <div
              key={art.id}
              onClick={() => setActiveArticle(art)}
              className={`cursor-pointer rounded-2xl border p-4 transition ${
                activeArticle?.id === art.id
                  ? 'border-medical-500 bg-medical-50/40 shadow-sm'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase text-medical-700">{art.category}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleSave(art.id);
                  }}
                  className={`p-1.5 rounded-lg ${
                    art.is_saved ? 'text-medical-600 bg-medical-100' : 'text-slate-400 hover:bg-slate-100'
                  }`}
                >
                  <Bookmark className="h-4 w-4" />
                </button>
              </div>
              <h2 className="font-semibold text-slate-900 mt-1">{art.title}</h2>
              <p className="text-xs text-slate-600 mt-1 line-clamp-2">{art.summary}</p>
              <p className="text-[11px] text-emerald-700 font-medium mt-2 flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" /> Reviewed by {art.reviewer_name}
              </p>
            </div>
          ))}
        </div>

        <div className="lg:col-span-7">
          {activeArticle && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5 sticky top-20">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="text-xs font-bold uppercase text-medical-700">{activeArticle.category}</span>
                  <h2 className="text-xl font-bold text-slate-900 mt-1">{activeArticle.title}</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Medically reviewed by {activeArticle.reviewer_name} • {activeArticle.reading_minutes} min read
                  </p>
                </div>
                <button
                  onClick={() => toggleSave(activeArticle.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                    activeArticle.is_saved
                      ? 'bg-medical-50 border-medical-200 text-medical-700'
                      : 'border-slate-200 text-slate-700'
                  }`}
                >
                  {activeArticle.is_saved ? 'Saved' : 'Save Article'}
                </button>
              </div>

              <div className="prose prose-sm max-w-none text-slate-700 whitespace-pre-line leading-relaxed">
                {activeArticle.content_markdown}
              </div>

              {activeArticle.video_title && (
                <div className="rounded-xl bg-clinical-50 border border-clinical-100 p-4 flex items-center gap-3">
                  <PlayCircle className="h-6 w-6 text-clinical-600 shrink-0" />
                  <div className="text-xs">
                    <p className="font-semibold text-clinical-950">Educational Video Module</p>
                    <p className="text-clinical-800">{activeArticle.video_title}</p>
                  </div>
                </div>
              )}

              {activeArticle.faqs.length > 0 && (
                <div className="pt-4 border-t border-slate-100 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <HelpCircle className="h-4 w-4 text-medical-600" /> Frequently Asked Questions
                  </h3>
                  {activeArticle.faqs.map((f, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-slate-50 text-xs space-y-1">
                      <p className="font-semibold text-slate-900">{f.q}</p>
                      <p className="text-slate-600">{f.a}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
