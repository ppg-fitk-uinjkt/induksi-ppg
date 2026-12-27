import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';

const STYLES = {
  success: {
    wrap: 'bg-white border-brand-200 text-slate-900',
    icon: CheckCircle2,
    iconColor: 'text-brand-700',
  },
  info: {
    wrap: 'bg-white border-sky-200 text-slate-900',
    icon: Info,
    iconColor: 'text-sky-600',
  },
  warning: {
    wrap: 'bg-white border-amber-200 text-slate-900',
    icon: AlertTriangle,
    iconColor: 'text-amber-600',
  },
};

export function ToastContainer() {
  const { toasts, dismissToast } = useApp();

  return (
    <div className="fixed bottom-4 right-4 z-[70] flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm no-print">
      <AnimatePresence>
        {toasts.map((toast) => {
          const style = STYLES[toast.type] || STYLES.success;
          const Icon = style.icon;
          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              className={`flex items-start gap-3 p-3.5 rounded-2xl border shadow-elevated ${style.wrap}`}
            >
              <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${style.iconColor}`} />
              <p className="text-sm font-medium text-slate-800 flex-1 leading-snug">
                {toast.message}
              </p>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="text-slate-400 hover:text-slate-700 p-0.5 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
