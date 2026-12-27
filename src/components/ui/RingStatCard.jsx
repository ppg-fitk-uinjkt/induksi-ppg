import React from 'react';
import { motion } from 'framer-motion';

/**
 * Kartu KPI dengan indikator lingkaran progres (mengacu pada grid 2x2 di sisi kanan referensi)
 */
export function RingStatCard({ valueLabel, title, percent = 0, delay = 0 }) {
  const clamped = Math.max(0, Math.min(100, percent));
  const size = 56;
  const stroke = 5.5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay }}
      className="bg-white rounded-2xl border border-slate-200/70 shadow-soft p-4 flex items-center gap-3.5 hover:border-brand-200 transition-colors"
    >
      <div className="relative w-14 h-14 shrink-0">
        <svg className="w-14 h-14 -rotate-90" viewBox={`0 0 ${size} ${size}`}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            className="stroke-brand-100"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            className="stroke-brand-600 transition-all duration-500"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-[11px] font-extrabold text-brand-800 tabular-nums leading-none">
            {valueLabel}
          </span>
        </div>
      </div>

      <p className="text-xs sm:text-[13px] font-bold text-slate-800 leading-snug">{title}</p>
    </motion.div>
  );
}
