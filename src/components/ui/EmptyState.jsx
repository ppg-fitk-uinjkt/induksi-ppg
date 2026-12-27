import React from 'react';

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-4 border border-dashed border-slate-200 rounded-2xl bg-slate-50/60">
      {Icon ? (
        <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-slate-400 mb-3 shadow-card">
          <Icon className="w-6 h-6" />
        </div>
      ) : null}
      <h4 className="text-sm font-bold text-slate-800">{title}</h4>
      {description ? <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-md">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
