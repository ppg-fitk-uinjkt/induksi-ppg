import React, { useState } from 'react';
import {
  GraduationCap,
  Eye,
  EyeOff,
  ArrowRight,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { Button } from '../components/ui/Button.jsx';

export function LoginView() {
  const { data, login } = useApp();
  const [accountNo, setAccountNo] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const isMonitoringPath =
    typeof window !== 'undefined' &&
    window.location.pathname.toLowerCase().startsWith('/monitoring');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await login(accountNo, password);
      if (!res.ok) setError(res.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-4 sm:p-6 lg:p-10">
      <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Brand & Highlights */}
        <div className="lg:col-span-7 rounded-2xl bg-gradient-to-br from-brand-800 via-brand-700 to-brand-500 text-white p-7 sm:p-10 flex flex-col justify-between relative overflow-hidden shadow-elevated">
          <div className="absolute -right-24 -top-24 w-72 h-72 rounded-2xl border border-white/15 rotate-12 pointer-events-none" />
          <div className="absolute -right-12 -bottom-20 w-64 h-64 rounded-2xl bg-white/10 border border-white/15 -rotate-6 pointer-events-none" />

          <div className="relative z-10 space-y-6">
            <div className="inline-flex items-center gap-3 px-3.5 py-2 rounded-2xl bg-white/15 border border-white/20">
              <GraduationCap className="w-5 h-5 text-white" />
              <span className="text-xs font-bold tracking-wide uppercase text-white">
                {data.siteSettings?.appSubtitle || 'FITK UIN Jakarta • PPG Batch 1 2026'}
              </span>
            </div>

            <div className="space-y-3 max-w-xl">
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-[1.15]">
                {data.siteSettings?.appName || 'Portal Web Induksi PPG'}
              </h1>
              <p className="text-sm sm:text-base text-white/85 leading-relaxed">
                Portal terpadu pelaksanaan kegiatan Induksi PPG FITK UIN Syarif Hidayatullah Jakarta.
              </p>
            </div>
          </div>
        </div>

        {/* Right Clean Login Form (No Demo Accounts!) */}
        <div className="lg:col-span-5 bg-white border border-slate-200/80 rounded-2xl shadow-elevated p-6 sm:p-8 flex flex-col justify-center gap-6">
          <div className="space-y-2">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              {isMonitoringPath ? 'Masuk ke Portal Monitoring' : 'Masuk ke Portal Induksi'}
            </h2>
            <p className="text-sm text-slate-500">
              Gunakan <strong>Username / Nomor Akun</strong> dan <strong>Password / NIK</strong> Anda untuk masuk.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Username / Nomor Akun
              </label>
              <input
                type="text"
                required
                autoComplete="username"
                value={accountNo}
                onChange={(e) => setAccountNo(e.target.value)}
                placeholder="Masukkan username atau nomor akun"
                className="w-full h-11 px-4 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-brand-600 focus:ring-2 focus:ring-brand-100 text-sm font-medium transition-all"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Password / NIK
              </label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password atau NIK"
                  className="w-full h-11 pl-4 pr-11 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-brand-600 focus:ring-2 focus:ring-brand-100 text-sm font-medium transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="p-2 text-slate-400 hover:text-slate-700 absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg"
                  aria-label="Tampilkan atau sembunyikan password"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error ? (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                {error}
              </div>
            ) : null}

            <Button type="submit" size="lg" className="w-full" disabled={loading} iconRight={ArrowRight}>
              {loading ? 'Memverifikasi...' : 'Masuk Sekarang'}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
