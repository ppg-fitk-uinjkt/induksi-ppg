import React, { useMemo } from 'react';
import {
  MapPin,
  ClipboardCheck,
  Award,
  Users,
  ArrowRight,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { StatCard } from '../../components/ui/StatCard.jsx';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { ProgressBar } from '../../components/ui/ProgressBar.jsx';
import { getEffectiveBAConfig } from '../../utils/templateParser.js';

export function PesertaDashboard({ onNavigate }) {
  const { data, currentUser } = useApp();

  const myPlots = useMemo(
    () => data.plotting.filter((p) => p.participantId === currentUser?.id),
    [data.plotting, currentUser]
  );

  const myAttendance = useMemo(
    () => data.attendance.filter((a) => a.participantId === currentUser?.id),
    [data.attendance, currentUser]
  );

  const mySubmissions = useMemo(
    () => data.submissions.filter((s) => s.participantId === currentUser?.id),
    [data.submissions, currentUser]
  );

  const publishedAssignments = useMemo(
    () => data.assignments.filter((a) => a.status === 'published'),
    [data.assignments]
  );

  const gradedSubs = mySubmissions.filter((s) => s.score !== null && s.score !== undefined);
  const avgScore =
    gradedSubs.length > 0
      ? Math.round(gradedSubs.reduce((acc, s) => acc + Number(s.score || 0), 0) / gradedSubs.length)
      : '-';

  const primaryPlot = myPlots[0];
  const facilitator = data.users.find((u) => u.id === primaryPlot?.facilitatorId);
  const isKetuaAny = Object.values(data.ketuaKelasByInduksi || {}).includes(currentUser?.id);
  const showKetuaBA = data.induksiList.some((ind) => {
    if (ind.status !== 'open') return false;
    if (data.ketuaKelasByInduksi?.[ind.id] !== currentUser?.id) return false;
    const { reporterScheme } = getEffectiveBAConfig(data, ind.id);
    return reporterScheme === 'ketua_kelas' || reporterScheme === 'both';
  });

  return (
    <div className="space-y-6">
      {/* Welcome Banner matching custom theme gradient */}
      <div className="rounded-2xl bg-gradient-to-br from-brand-700 via-brand-600 to-brand-500 text-white p-6 sm:p-7 shadow-elevated">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center px-2.5 py-1 rounded-xl bg-white/15 border border-white/20 text-white text-xs font-bold tabular-nums">
              Nomor Akun: {currentUser?.accountNo}
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              Halo, {currentUser?.fullName}
            </h2>
            <p className="text-xs sm:text-sm text-white/85">
              Program Studi: {currentUser?.prodi} • Fasilitator Pendamping:{' '}
              <span className="font-bold text-white">
                {facilitator?.fullName || 'Menunggu Plotting Admin'}
              </span>
              {isKetuaAny ? ' • Ditunjuk sebagai Ketua Kelas' : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            {showKetuaBA ? (
              <button
                type="button"
                onClick={() => onNavigate('berita-acara')}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-amber-300 text-slate-900 text-xs font-extrabold shadow-card hover:bg-amber-200 transition-colors"
              >
                Buat Berita Acara
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                const firstActive = data.induksiList.find((i) => i.status === 'open');
                if (firstActive) onNavigate(`ind::${firstActive.id}::attendance`);
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-white text-brand-700 text-xs font-bold shadow-card hover:bg-brand-50 transition-colors"
            >
              <MapPin className="w-4 h-4" />
              Presensi
            </button>
            <button
              type="button"
              onClick={() => {
                const firstActive = data.induksiList.find((i) => i.status === 'open');
                if (firstActive) onNavigate(`ind::${firstActive.id}::assignments`);
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-white/15 border border-white/25 text-white text-xs font-bold hover:bg-white/25 transition-colors"
            >
              Kerjakan Tugas
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Kehadiran Tercatat"
          value={`${myAttendance.filter((a) => a.status === 'hadir').length} / ${myPlots.length}`}
          helper="Berdasarkan sesi terplotting"
          icon={MapPin}
          tone="brand"
          delay={0}
        />
        <StatCard
          label="Tugas Terkumpul"
          value={`${mySubmissions.length} / ${publishedAssignments.length}`}
          helper="Tersimpan di folder Drive pribadi"
          icon={ClipboardCheck}
          tone="info"
          delay={0.05}
        />
        <StatCard
          label="Rata-rata Nilai"
          value={avgScore}
          helper={`${gradedSubs.length} tugas sudah dinilai`}
          icon={Award}
          tone="warning"
          delay={0.1}
        />
        <StatCard
          label="Fasilitator"
          value={myPlots.length > 0 ? 'Terplotting' : 'Menunggu'}
          helper={facilitator?.fullName || '-'}
          icon={Users}
          tone="neutral"
          delay={0.15}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="space-y-4">
          <CardHeader
            title="Progres Keseluruhan Saya"
            description="Lengkapi absensi dan seluruh penugasan sesuai tenggat."
          />
          <ProgressBar
            value={myAttendance.filter((a) => a.status === 'hadir').length}
            max={Math.max(myPlots.length, 1)}
            label="Progres Kehadiran"
            tone="brand"
          />
          <ProgressBar
            value={mySubmissions.length}
            max={Math.max(publishedAssignments.length, 1)}
            label="Progres Pengumpulan Tugas"
            tone="info"
          />
        </Card>

        <Card className="space-y-3">
          <CardHeader
            title="Status Sesi Induksi"
            description="Cek mode presensi yang diatur Admin pada setiap sesi."
          />
          {data.induksiList
            .filter((i) => i.status !== 'draft')
            .map((ind) => {
              const att = myAttendance.find((a) => a.induksiId === ind.id);
              return (
                <div
                  key={ind.id}
                  className="p-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/60 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">
                      {ind.code} — {ind.title}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Mode: {ind.attendanceMode === 'gps' ? 'Presensi Mandiri' : 'Oleh Fasilitator'}
                    </p>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {ind.taskFolderUrl ? (
                        <a
                          href={ind.taskFolderUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] font-bold text-brand-700 hover:underline"
                        >
                          Folder Tugas Drive ↗
                        </a>
                      ) : null}
                      {ind.recordingFolderUrl ? (
                        <a
                          href={ind.recordingFolderUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] font-bold text-sky-700 hover:underline"
                        >
                          Folder Rekaman Drive ↗
                        </a>
                      ) : null}
                    </div>
                  </div>
                  {att ? (
                    <Badge tone={att.status === 'hadir' ? 'brand' : 'warning'}>
                      {att.status.toUpperCase()}
                    </Badge>
                  ) : (
                    <Badge tone="neutral">Belum Presensi</Badge>
                  )}
                </div>
              );
            })}
        </Card>
      </div>
    </div>
  );
}
