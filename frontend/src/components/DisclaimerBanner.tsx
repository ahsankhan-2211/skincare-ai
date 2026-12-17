import { AlertTriangle } from 'lucide-react';

export function DisclaimerBanner({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`rounded-xl border border-amber-200 bg-amber-50/90 text-amber-950 ${
        compact ? 'px-3.5 py-2.5 text-xs' : 'p-4 text-sm'
      } flex items-start gap-3`}
      role="note"
      aria-label="Medical educational disclaimer"
    >
      <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
      <div>
        <p className="font-semibold">Educational &amp; Clinical-Support Notice</p>
        <p className="text-amber-900/90 mt-0.5">
          AI-generated information is educational and cannot confirm or exclude a medical condition.
          Consult a qualified dermatologist for professional assessment.
        </p>
      </div>
    </div>
  );
}
