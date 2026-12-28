import React, { useMemo, useState } from 'react';
import {
  Users,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  ArrowRight,
  Video,
  ExternalLink,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { StatCard } from '../../components/ui/StatCard.jsx';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { ProgressBar } from '../../components/ui/ProgressBar.jsx';

export function FasilitatorDashboard({ onNavigate }) {
  const { data, currentUser } = useApp();
  const activeSessions = useMemo(
    () => data.induksiList.filter((i) => i.status === 'open'),
    [data.induksiList]
  );
  const [selectedInduksiId, setSelectedInduksiId] = useState(
    activeSessions[0]?.id || ''
  );

  const userMap = useMemo(() => new Map(data.users.map((u) => [u.id, u])), [data.users]);

  const myPlots = useMemo(
    () =>
      data.plotting.filter(
        (p) => p.facilitatorId === currentUser?.id && p.induksiId === selectedInduksiId
      ),
    [data.plotting, currentUser, selectedInduksiId]
  );

  const sessionAssignments = useMemo(
    () => data.assignments.filter((a) => a.induksiId === selectedInduksiId),
    [data.assignments, selectedInduksiId]
  );

  const myParticipantIds = useMemo(() => new Set(myPlots.map((p) => p.participantId)), [myPlots]);

  const hadirCount = useMemo(
    () =>
      data.attendance.filter(
        (a) =>
          a.induksiId === selectedInduksiId &&
          myParticipantIds.has(a.participantId) &&
          a.status === 'hadir'
      ).length,
    [data.attendance, selectedInduksiId, myParticipantIds]
  );

  const pendingGrading = useMemo(
    () =>
      data.submissions.filter(
        (s) => myParticipantIds.has(s.participantId) && s.status === 'submitted'
      ).length,
    [data.submissions, myParticipantIds]
  );

  const myBAs = useMemo(
    () =>
      data.beritaAcara.filter(
        (b) => b.facilitatorId === currentUser?.id && b.induksiId === selectedInduksiId
      ).length,
    [data.beritaAcara, currentUser, selectedInduksiId]
  );

  const currentInduksi = data.induksiList.find((i) => i.id === selectedInduksiId);

  const sessionClassZoom = useMemo(() => {
    const classNames = Array.from(
      new Set(
        myPlots
          .map((p) => p.namaKelas || userMap.get(p.participantId)?.kelas || '')
          .filter(Boolean)
      )
    );
    const zoomPlot = myPlots.find((p) => p.linkZoom || p.idZoom || p.passwordZoom);
    return {
      kelas: classNames.length > 0 ? classNames.join(', ') : '-',
      linkZoom: zoomPlot?.linkZoom || '',
      idZoom: zoomPlot?.idZoom || '-',
      passwordZoom: zoomPlot?.passwordZoom || '-',
    };
  }, [myPlots, userMap]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Monitoring Progres Peserta Bimbingan
          </h2>
          <p className="text-sm text-slate-500">
            Pantau kehadiran, kelengkapan pengumpulan tugas, dan status Berita Acara kelompok Anda.
          </p>
        </div>
        <select
          value={selectedInduksiId}
          onChange={(e) => setSelectedInduksiId(e.target.value)}
          className="h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-800 shadow-card"
        >
          {activeSessions.length === 0 ? (
            <option value="">Belum ada sesi aktif</option>
          ) : (
            activeSessions.map((ind) => (
              <option key={ind.id} value={ind.id}>
                {ind.code} — {ind.title}
              </option>
            ))
          )}
        </select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Peserta Diplotting"
          value={myPlots.length}
          helper={currentInduksi?.code}
          icon={Users}
          tone="info"
          delay={0}
        />
        <StatCard
          label="Sudah Hadir"
          value={`${hadirCount} / ${myPlots.length}`}
          helper="Presensi oleh Dosen"
          icon={CheckCircle2}
          tone="brand"
          delay={0.05}
        />
        <StatCard
          label="Perlu Dinilai"
          value={pendingGrading}
          helper="Pengumpulan berstatus terkumpul"
          icon={ClipboardCheck}
          tone="warning"
          delay={0.1}
        />
        <StatCard
          label="Berita Acara"
          value={myBAs > 0 ? `${myBAs} Terbit` : 'Belum Ada'}
          helper="Auto-fill dari data sesi"
          icon={FileText}
          tone="neutral"
          delay={0.15}
        />
      </div>

      {/* Info Kelas & Zoom Sesi (Opsional dari Plotting) */}
      <Card padding="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5">
            <span className="text-slate-500 font-semibold block">Nama Kelas</span>
            <span className="text-sm font-bold text-slate-900">{sessionClassZoom.kelas}</span>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5">
            <span className="text-slate-500 font-semibold block">Link Zoom</span>
            {sessionClassZoom.linkZoom ? (
              <a
                href={sessionClassZoom.linkZoom}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-sm font-bold text-brand-700 hover:underline truncate max-w-full"
              >
                <Video className="w-3.5 h-3.5 shrink-0" />
                Buka Zoom
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            ) : (
              <span className="text-sm font-bold text-slate-900">-</span>
            )}
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5">
            <span className="text-slate-500 font-semibold block">ID Zoom</span>
            <span className="text-sm font-bold text-slate-900 tabular-nums">
              {sessionClassZoom.idZoom}
            </span>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5">
            <span className="text-slate-500 font-semibold block">Password Zoom</span>
            <span className="text-sm font-bold text-slate-900 tabular-nums">
              {sessionClassZoom.passwordZoom}
            </span>
          </div>
        </div>
      </Card>

      <Card className="space-y-4">
        <CardHeader
          title={`Tabel Progres Peserta — ${currentInduksi?.code || ''}`}
          description="Menampilkan peserta yang diplotting Admin kepada Anda beserta status terbaru."
          action={
            <Button
              size="sm"
              iconRight={ArrowRight}
              disabled={!selectedInduksiId}
              onClick={() => onNavigate(`ind::${selectedInduksiId}::berita-acara`)}
            >
              Buat Berita Acara
            </Button>
          }
        />

        {myPlots.length === 0 ? (
          <div className="p-8 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 text-sm text-slate-500">
            Belum ada peserta yang diplotting kepada Anda pada sesi ini.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-left">Peserta</th>
                  <th className="px-4 py-3 text-left">Kelas &amp; Zoom</th>
                  <th className="px-4 py-3 text-left">Kehadiran</th>
                  <th className="px-4 py-3 text-left">Progres Tugas</th>
                  <th className="px-4 py-3 text-left">Nilai Terbaru</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {myPlots.map((plot) => {
                  const peserta = userMap.get(plot.participantId);
                  const att = data.attendance.find(
                    (a) => a.induksiId === selectedInduksiId && a.participantId === plot.participantId
                  );
                  const subs = data.submissions.filter(
                    (s) => s.induksiId === selectedInduksiId && s.participantId === plot.participantId
                  );
                  const graded = subs.filter((s) => s.score !== null && s.score !== undefined);
                  const avg =
                    graded.length > 0
                      ? Math.round(
                          graded.reduce((sum, item) => sum + Number(item.score || 0), 0) /
                            graded.length
                        )
                      : null;

                  return (
                    <tr key={plot.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5">
                        <p className="font-bold text-slate-900">{peserta?.fullName}</p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {peserta?.accountNo} • {peserta?.prodi}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        <p className="font-semibold text-slate-800">
                          {plot.namaKelas || peserta?.kelas || '-'}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          ID: {plot.idZoom || '-'} • Pass: {plot.passwordZoom || '-'}
                        </p>
                        {plot.linkZoom ? (
                          <a
                            href={plot.linkZoom}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 hover:underline mt-0.5"
                          >
                            Link Zoom
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5">
                        {att ? (
                          <Badge
                            tone={
                              att.status === 'hadir'
                                ? 'brand'
                                : att.status === 'izin'
                                ? 'info'
                                : att.status === 'sakit'
                                ? 'warning'
                                : 'danger'
                            }
                          >
                            {att.status.toUpperCase()}
                            {att.mode === 'gps' ? ' (GPS)' : ''}
                          </Badge>
                        ) : (
                          <Badge tone="neutral">Belum Absen</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3.5 min-w-[180px]">
                        <ProgressBar
                          value={subs.length}
                          max={Math.max(sessionAssignments.length, 1)}
                          label={`${subs.length} / ${sessionAssignments.length} tugas`}
                        />
                      </td>
                      <td className="px-4 py-3.5 font-extrabold tabular-nums text-slate-900">
                        {avg !== null ? `${avg} / 100` : '-'}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <Button
                          size="sm"
                          variant="soft"
                          onClick={() => onNavigate(`ind::${selectedInduksiId}::grading`)}
                        >
                          Nilai Tugas
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
