import React, { useEffect, useState } from 'react';
import { AlertTriangle, BookOpen, Globe, MessageSquare, Send, Trash2 } from 'lucide-react';
import { apiRequest } from '../api/client';
import { DisclaimerBanner } from '../components/DisclaimerBanner';

interface ChatMsg {
  id: string;
  sender: 'user' | 'assistant';
  language: string;
  content: string;
  sources: { topic: string; source: string }[];
  urgent_flag: boolean;
}

const EXAMPLE_QUESTIONS = [
  'What is dry skin?',
  'What is eczema?',
  'What is acne?',
  'What does SPF mean?',
  'When should I consult a dermatologist?',
  'Khushk jild aur kharish mein kya farq hai?',
  'خشک جلد کی دیکھ بھال کیسے کریں؟',
];

export function AssistantPage() {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [language, setLanguage] = useState<'auto' | 'en' | 'ur' | 'roman_ur'>('auto');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    apiRequest<ChatMsg[]>('/assistant/history').then(setMessages).catch(() => {});
  }, []);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setSending(true);
    const tempUser: ChatMsg = {
      id: `tmp-${Date.now()}`,
      sender: 'user',
      language,
      content: trimmed,
      sources: [],
      urgent_flag: false,
    };
    setMessages((prev) => [...prev, tempUser]);
    setInput('');
    try {
      const res = await apiRequest<any>('/assistant/chat', {
        method: 'POST',
        body: JSON.stringify({ message: trimmed, language }),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: res.id,
          sender: 'assistant',
          language: res.language,
          content: res.answer,
          sources: res.sources || [],
          urgent_flag: res.urgent_flag,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const clearHistory = async () => {
    await apiRequest('/assistant/history', { method: 'DELETE' });
    setMessages([]);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <MessageSquare className="h-6 w-6 text-medical-600" />
            AI Skin Health Assistant (RAG)
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Retrieves answers from verified dermatology sources in English, Urdu, and Roman Urdu.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs">
            <Globe className="h-4 w-4 text-medical-600" />
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as any)}
              className="bg-transparent font-semibold text-slate-700 focus:outline-none"
            >
              <option value="auto">Auto Detect</option>
              <option value="en">English</option>
              <option value="ur">Urdu (اردو)</option>
              <option value="roman_ur">Roman Urdu</option>
            </select>
          </div>
          <button
            onClick={clearHistory}
            className="p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-rose-600"
            title="Clear chat history"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      <DisclaimerBanner compact />

      <div className="flex flex-wrap gap-2">
        {EXAMPLE_QUESTIONS.map((q) => (
          <button
            key={q}
            onClick={() => sendMessage(q)}
            className="text-xs px-3 py-1.5 rounded-full bg-white border border-slate-200 hover:border-medical-400 hover:bg-medical-50 text-slate-700 transition"
          >
            {q}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col h-[520px]">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 && (
            <div className="text-center py-16 text-sm text-slate-500">
              Ask any general skin-health question in English, Urdu, or Roman Urdu.
            </div>
          )}
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                dir={m.language === 'ur' ? 'rtl' : 'ltr'}
                className={`max-w-[85%] rounded-2xl p-4 text-sm leading-relaxed ${
                  m.sender === 'user'
                    ? 'bg-medical-600 text-white'
                    : m.urgent_flag
                    ? 'bg-rose-50 border border-rose-200 text-rose-950'
                    : 'bg-slate-50 border border-slate-200 text-slate-800'
                }`}
              >
                {m.urgent_flag && m.sender === 'assistant' && (
                  <div className="flex items-center gap-1.5 text-rose-700 font-bold text-xs mb-2">
                    <AlertTriangle className="h-4 w-4" /> URGENT MEDICAL GUIDANCE
                  </div>
                )}
                <p className="whitespace-pre-line">{m.content}</p>
                {m.sources && m.sources.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-slate-200/80 space-y-1">
                    <p className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                      <BookOpen className="h-3 w-3" /> Verified Medical References:
                    </p>
                    {m.sources.map((s, idx) => (
                      <p key={idx} className="text-[11px] text-slate-600">
                        • {s.topic} — {s.source}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="p-3 border-t border-slate-100 flex gap-2"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about dry skin, eczema, acne, SPF, or when to see a doctor..."
            className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-medical-500"
          />
          <button
            type="submit"
            disabled={sending}
            className="px-4 py-2.5 rounded-xl bg-medical-600 text-white font-semibold text-sm hover:bg-medical-700 disabled:opacity-60 inline-flex items-center gap-1.5"
          >
            <Send className="h-4 w-4" />
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
