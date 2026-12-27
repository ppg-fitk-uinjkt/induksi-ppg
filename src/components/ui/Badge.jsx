import React from 'react';

const TONES = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200/80',
  brand: 'bg-brand-50 text-brand-800 border-brand-200/70',
  info: 'bg-sky-50 text-sky-700 border-sky-200/70',
  warning: 'bg-amber-50 text-amber-800 border-amber-200/70',
  danger: 'bg-rose-50 text-rose-700 border-rose-200/70',
};

export function Badge({ children, tone = 'neutral', icon: Icon, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-xl border whitespace-nowrap ${
        TONES[tone] || TONES.neutral
      } ${className}`}
    >
      {Icon ? <Icon className="w-3.5 h-3.5 shrink-0" /> : null}
      {children}
    </span>
  );
}
