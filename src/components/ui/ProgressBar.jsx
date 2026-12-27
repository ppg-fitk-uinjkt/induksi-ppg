import React from 'react';

export function ProgressBar({ value = 0, max = 100, label, tone = 'brand' }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  const barColor =
    tone === 'warning'
      ? 'bg-amber-500'
      : tone === 'info'
      ? 'bg-sky-600'
      : 'bg-brand-700';

  return (
    <div className="w-full">
      {label ? (
        <div className="flex items-center justify-between text-xs mb-1">
          <span className="text-slate-600 font-medium">{label}</span>
          <span className="text-slate-900 font-bold tabular-nums">{pct}%</span>
        </div>
      ) : null}
      <div className="w-full h-2.5 bg-slate-100 rounded-lg overflow-hidden border border-slate-200/60">
        <div
          className={`h-full rounded-lg transition-all duration-300 ${barColor}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
