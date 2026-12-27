import React from 'react';

export function Card({ children, className = '', padding = 'p-5 sm:p-6' }) {
  return (
    <div
      className={`bg-white border border-slate-200/80 rounded-2xl shadow-soft ${padding} ${className}`}
    >
      {children}
    </div>
  );
}

export function CardHeader({ title, description, action, className = '' }) {
  return (
    <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${className}`}>
      <div className="min-w-0">
        <h3 className="text-base font-bold text-slate-900 tracking-tight">{title}</h3>
        {description ? <p className="text-sm text-slate-500 mt-0.5">{description}</p> : null}
      </div>
      {action ? <div className="flex items-center gap-2 shrink-0">{action}</div> : null}
    </div>
  );
}
