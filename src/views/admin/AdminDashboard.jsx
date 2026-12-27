import React from 'react';
import {
  CalendarDays,
  MapPin,
  UserCheck,
  ArrowRight,
  CheckCircle2,
  Circle,
  Palette,
  Play,
  Megaphone,
  KeyRound,
  Users,
  ClipboardCheck,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { RingStatCard } from '../../components/ui/RingStatCard.jsx';
import { TrendChartCard } from '../../components/ui/TrendChartCard.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { formatDateTimeID } from '../../utils/geo.js';

export function AdminDashboard({ onNavigate }) {
  const { data, updateInduksiPatch } = useApp();
  const pesertaList = data.users.filter((u) => u.role === 'peserta');
  const fasilitatorList = data.users.filter((u) => u.role === 'fasilitator');
  const openSessions = data.induksiList.filter((i) => i.status === 'open').length;
  const totalSessions = data.induksiList.length;

  const checklist = [
    {
      id: 'participants',
      title: 'Data Peserta (.xlsx)',
      desc: `${pesertaList.length} peserta`,
      done: pesertaList.length > 0,
      icon: Users,
    },
    {
      id: 'facilitators',
      title: 'Akun Fasilitator',
      desc: `${fasilitatorList.length} akun`,
      done: fasilitatorList.length > 0,
      icon: UserCheck,
    },
    {
      id: 'induksi',
      title: 'Sesi Induksi',
      desc: `${openSessions}/${totalSessions} aktif`,
      done: openSessions > 0,
      icon: CalendarDays,
    },
    {
      id: 'plotting',
      title: 'Plotting Peserta (Per Sesi)',
      desc: `${data.plotting.length} relasi`,
      done: data.plotting.length > 0,
      icon: Users,
    },
    {
      id: 'assignments',
      title: 'Form Penugasan',
      desc: `${data.assignments.length} tugas`,
      done: data.assignments.length > 0,
      icon: ClipboardCheck,
    },
  ];
  const doneSteps = checklist.filter((c) => c.done).length;

  // Data grafik aktivitas dinamis berdasarkan state aktual
  const chartPoints = [
    { label: 'Fas', value: fasilitatorList.length },
    { label: 'WOS', value: pesertaList.length },
    { label: 'Sesi', value: totalSessions },
    { label: 'Plot', value: data.plotting.length },
    { label: 'Absen', value: data.attendance.length },
    { label: 'Tugas', value: data.submissions.length },
    { label: 'BA', value: data.beritaAcara.length },
  ];

  const toggleActive = (sesi) => {
    const nextStatus = sesi.status === 'open' ? 'closed' : 'open';
    updateInduksiPatch(
      sesi.id,
      { status: nextStatus },
      nextStatus === 'open'
        ? `${sesi.code} diaktifkan — Fasilitator & Peserta kini dapat mengakses.`
        : `${sesi.code} dinonaktifkan — dikunci sementara untuk Fasilitator & Peserta.`
    );
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* LEFT MAIN COLUMN (8 cols) — matching reference layout */}
      <div className="xl:col-span-8 space-y-6">
        {/* Hero Banner with customizable brand gradient */}
        <div className="rounded-2xl bg-gradient-to-br from-brand-700 via-brand-600 to-brand-500 text-white p-6 sm:p-8 shadow-elevated relative overflow-hidden">
          <div className="absolute -right-16 -top-16 w-56 h-56 rounded-2xl bg-white/10 rotate-12 pointer-events-none" />
          <div className="absolute right-8 -bottom-14 w-44 h-44 rounded-2xl bg-white/10 -rotate-12 pointer-events-none" />

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="space-y-3 max-w-lg">
              <p className="text-[11px] font-bold uppercase tracking-widest text-white/80">
                {data.siteSettings?.appSubtitle || 'FITK UIN Jakarta • PPG 2026'}
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
                Atur &amp; Kendalikan Seluruh Sesi Induksi Terpusat
              </h2>
              <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
                Urutan persiapan Admin baru: siapkan <strong>Peserta</strong>, buat akun{' '}
                <strong>Fasilitator</strong>, buka <strong>Sesi Induksi</strong>, lalu lakukan{' '}
                <strong>Plotting Peserta per sesi</strong>.
              </p>
              <div className="pt-1 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(
                      pesertaList.length === 0
                        ? 'participants'
                        : fasilitatorList.length === 0
                        ? 'facilitators'
                        : totalSessions === 0
                        ? 'induksi'
                        : 'plotting'
                    )
                  }
                  className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-white text-brand-700 font-bold text-xs sm:text-sm shadow-soft hover:bg-brand-50 transition-colors"
                >
                  {pesertaList.length === 0
                    ? '1. Mulai Isi Peserta'
                    : fasilitatorList.length === 0
                    ? '2. Buat Fasilitator'
                    : totalSessions === 0
                    ? '3. Buat Sesi Induksi'
                    : '4. Plotting per Sesi'}
                  <Play className="w-3.5 h-3.5 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('participants')}
                  className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-white/15 border border-white/25 text-white font-bold text-xs sm:text-sm hover:bg-white/25 transition-colors"
                >
                  Data Peserta (.xlsx)
                </button>
              </div>
            </div>

            {/* Clean circular summary emblem */}
            <div className="hidden sm:flex flex-col items-center justify-center w-32 h-32 rounded-2xl bg-white/15 border border-white/20 shrink-0">
              <span className="text-3xl font-extrabold tabular-nums">
                {doneSteps}/{checklist.length}
              </span>
              <span className="text-[11px] font-semibold text-white/85 mt-1">Tahap Siap</span>
            </div>
          </div>
        </div>

        {/* Sesi Induksi Cards (like "My Courses" row in reference) */}
        <div className="space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
              Daftar Sesi Induksi
            </h3>
            <Button size="sm" variant="soft" iconRight={ArrowRight} onClick={() => onNavigate('induksi')}>
              Kelola Semua
            </Button>
          </div>

          {data.induksiList.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="Belum ada sesi Induksi dibuat"
              description="Buat sesi Induksi pertama Anda. Anda dapat mengaktifkan atau menonaktifkan sesi kapan saja."
              action={
                <Button size="sm" onClick={() => onNavigate('induksi')}>
                  Buat Sesi Induksi
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {data.induksiList.map((sesi) => {
                const isOpen = sesi.status === 'open';
                const plottedCount = new Set(
                  data.plotting.filter((p) => p.induksiId === sesi.id).map((p) => p.participantId)
                ).size;
                const progress =
                  pesertaList.length > 0 ? Math.round((plottedCount / pesertaList.length) * 100) : 0;

                return (
                  <Card
                    key={sesi.id}
                    padding="p-3.5"
                    className="flex flex-col justify-between gap-3 hover:border-brand-300 transition-colors"
                  >
                    <div className="space-y-3">
                      {/* Colored Cover matching reference cards */}
                      <div className="h-24 rounded-xl bg-gradient-to-br from-brand-800 to-brand-500 p-3.5 flex flex-col justify-between text-white relative overflow-hidden">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-lg bg-white/20">
                            {sesi.code}
                          </span>
                          {/* Quick Aktif / Non-aktif Switch */}
                          <button
                            type="button"
                            onClick={() => toggleActive(sesi)}
                            title={isOpen ? 'Klik untuk non-aktifkan' : 'Klik untuk aktifkan'}
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold transition-colors ${
                              isOpen ? 'bg-emerald-400 text-slate-900' : 'bg-white/25 text-white'
                            }`}
                          >
                            {isOpen ? 'AKTIF' : 'NON-AKTIF'}
                          </button>
                        </div>
                        <p className="text-xs font-bold line-clamp-2 leading-snug">{sesi.title}</p>
                      </div>

                      <div className="space-y-2 px-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <Badge
                            tone={sesi.attendanceMode === 'gps' ? 'brand' : 'info'}
                            icon={sesi.attendanceMode === 'gps' ? MapPin : UserCheck}
                          >
                            {sesi.attendanceMode === 'gps' ? 'GPS' : 'Fasilitator'}
                          </Badge>
                          <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                            {plottedCount} Plot
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate">
                          {formatDateTimeID(sesi.startAt)}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      <div className="w-full h-1.5 bg-brand-100 rounded-lg overflow-hidden">
                        <div
                          className="h-full bg-brand-600 rounded-lg transition-all"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-slate-500">
                          {isOpen ? 'Dibuka' : 'Terkunci'}
                        </span>
                        <button
                          type="button"
                          onClick={() => onNavigate('plotting')}
                          className="w-7 h-7 rounded-xl bg-brand-600 text-white flex items-center justify-center hover:bg-brand-700 transition-colors"
                          title="Plotting peserta"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {/* Setup Steps Grid (like "Popular Courses" section in reference) */}
        <div className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
              Alur Persiapan Admin
            </h3>
            <Badge tone={doneSteps === checklist.length ? 'brand' : 'neutral'}>
              {doneSteps} dari {checklist.length} selesai
            </Badge>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {checklist.map((step, idx) => {
              const Icon = step.icon;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => onNavigate(step.id)}
                  className="bg-white rounded-2xl border border-slate-200/70 shadow-soft p-4 text-left hover:border-brand-300 transition-all flex flex-col justify-between gap-3 group"
                >
                  <div className="flex items-center justify-between">
                    <span className="w-9 h-9 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </span>
                    {step.done ? (
                      <CheckCircle2 className="w-4 h-4 text-brand-600" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-300" />
                    )}
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Langkah {idx + 1}
                    </p>
                    <p className="text-sm font-bold text-slate-900 mt-0.5">{step.title}</p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <span className="text-xs font-bold text-slate-600 tabular-nums">{step.desc}</span>
                    <span className="px-2.5 py-1 rounded-xl bg-brand-600 text-white text-[11px] font-bold group-hover:bg-brand-700">
                      Buka
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* RIGHT INSIGHT RAIL (4 cols) — matching reference right column */}
      <div className="xl:col-span-4 space-y-5">
        {/* 2x2 Ring Stat Cards */}
        <div className="grid grid-cols-2 gap-3.5">
          <RingStatCard
            valueLabel={`${doneSteps}/${checklist.length}`}
            title="Tahap Siap"
            percent={(doneSteps / checklist.length) * 100}
            delay={0}
          />
          <RingStatCard
            valueLabel={`${openSessions}/${totalSessions || 1}`}
            title="Induksi Aktif"
            percent={totalSessions > 0 ? (openSessions / totalSessions) * 100 : 0}
            delay={0.05}
          />
          <RingStatCard
            valueLabel={`${fasilitatorList.length}`}
            title="Akun Fasilitator"
            percent={Math.min(fasilitatorList.length * 25, 100)}
            delay={0.1}
          />
          <RingStatCard
            valueLabel={`${pesertaList.length}`}
            title="Data Peserta"
            percent={Math.min(pesertaList.length * 12.5, 100)}
            delay={0.15}
          />
        </div>

        {/* Statistics Wave Chart */}
        <TrendChartCard
          title="Statistik Sistem"
          subtitle="Distribusi Data Aktual"
          filterLabel="Live"
          points={chartPoints}
        />

        {/* Soft Tinted Custom Branding Card (matching promo card in bottom right) */}
        <div className="rounded-2xl bg-brand-100/80 border border-brand-200/70 p-5 flex items-center justify-between gap-4">
          <div className="space-y-2">
            <h4 className="text-sm font-extrabold text-brand-900">Kustom Warna &amp; Favicon</h4>
            <p className="text-xs text-brand-800/80 leading-relaxed">
              Ubah warna tema aplikasi dan unggah atau tempel URL favicon institusi Anda.
            </p>
            <Button size="sm" icon={Palette} onClick={() => onNavigate('settings')}>
              Atur Tampilan
            </Button>
          </div>
          <div className="w-14 h-14 rounded-2xl bg-white/80 text-brand-600 flex items-center justify-center shrink-0 shadow-soft">
            <Megaphone className="w-7 h-7" />
          </div>
        </div>
      </div>
    </div>
  );
}
