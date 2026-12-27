import React from 'react';
import { motion } from 'framer-motion';

const ICON_TONES = {
  brand: 'bg-brand-50 text-brand-700 border-brand-100',
  info: 'bg-sky-50 text-sky-700 border-sky-100',
  warning: 'bg-amber-50 text-amber-700 border-amber-100',
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
};

export function StatCard({ label, value, helper, icon: Icon, tone = 'brand', delay = 0 }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay }}
      className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-soft flex items-start justify-between gap-4"
    >
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
        <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1.5 tabular-nums tracking-tight">
          {value}
        </p>
        {helper ? <p className="text-xs text-slate-500 mt-1.5">{helper}</p> : null}
      </div>
      {Icon ? (
        <div
          className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${
            ICON_TONES[tone] || ICON_TONES.brand
          }`}
        >
          <Icon className="w-5 h-5" />
        </div>
      ) : null}
    </motion.div>
  );
}
