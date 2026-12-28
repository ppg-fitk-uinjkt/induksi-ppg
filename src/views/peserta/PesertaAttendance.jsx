import React from 'react';
import { UserCheck, CheckCircle2, Clock, Video, ExternalLink } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { formatDateTimeID } from '../../utils/geo.js';

export function PesertaAttendance({ induksiId }) {
  const { data, currentUser } = useApp();

  const plottedIds = new Set(
    data.plotting
      .filter((p) => p.participantId === currentUser?.id)
      .map((p) => p.induksiId)
  );
  const visibleSessions = data.induksiList.filter(
    (i) =>
      i.status === 'open' &&
      (plottedIds.size === 0 || plottedIds.has(i.id)) &&
      (!induksiId || i.id === induksiId)
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-extrabold text-slate-900">Status Presensi Kehadiran</h2>
        <p className="text-sm text-slate-500">
          Presensi kehadiran pada seluruh sesi Induksi dicatat dan divalidasi langsung oleh{' '}
          <span className="font-semibold text-slate-700">Fasilitator Pendamping</span>.
        </p>
      </div>

      {visibleSessions.length === 0 ? (
        <EmptyState
          icon={UserCheck}
          title="Belum ada sesi Induksi yang dibuka"
          description="Status presensi akan tampil di sini setelah Admin membuka sesi Induksi."
        />
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {visibleSessions.map((sesi) => {
          const att = data.attendance.find(
            (a) => a.induksiId === sesi.id && a.participantId === currentUser?.id
          );
          const plot = data.plotting.find(
            (p) => p.induksiId === sesi.id && p.participantId === currentUser?.id
          );
          const fas = data.users.find((u) => u.id === plot?.facilitatorId);

          return (
            <Card key={sesi.id} className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold px-2.5 py-1 rounded-xl bg-slate-900 text-white">
                      {sesi.code}
                    </span>
                    <Badge tone="info" icon={UserCheck}>
                      Oleh Fasilitator
                    </Badge>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 mt-2">{sesi.title}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{sesi.locationName}</p>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 text-xs text-slate-600 space-y-1">
                <p>
                  <span className="font-semibold text-slate-800">Jadwal:</span>{' '}
                  {formatDateTimeID(sesi.startAt)} — {formatDateTimeID(sesi.endAt)}
                </p>
                <p>
                  <span className="font-semibold text-slate-800">Dosen Pendamping:</span>{' '}
                  {fas?.fullName || 'Menunggu Plotting'}
                </p>
                <p>
                  <span className="font-semibold text-slate-800">Kelas:</span>{' '}
                  {plot?.namaKelas || currentUser?.kelas || '-'}
                </p>
                <p>
                  <span className="font-semibold text-slate-800">Link Zoom:</span>{' '}
                  {plot?.linkZoom ? (
                    <a
                      href={plot.linkZoom}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-bold text-brand-700 hover:underline"
                    >
                      <Video className="w-3.5 h-3.5" />
                      Gabung Zoom
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    '-'
                  )}
                </p>
                <p>
                  <span className="font-semibold text-slate-800">ID / Password Zoom:</span>{' '}
                  <span className="tabular-nums">
                    {plot?.idZoom || '-'} / {plot?.passwordZoom || '-'}
                  </span>
                </p>
              </div>

              {att ? (
                <div className="p-4 rounded-2xl border border-brand-200 bg-brand-50/70 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-brand-800 uppercase">
                      <CheckCircle2 className="w-4 h-4" />
                      Status: {att.status}
                    </span>
                    <span className="text-[11px] text-brand-700 font-semibold">
                      {formatDateTimeID(att.recordedAt)}
                    </span>
                  </div>
                  {att.note ? (
                    <p className="text-xs text-brand-900">Catatan: {att.note}</p>
                  ) : null}
                </div>
              ) : (
                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/80 flex items-center gap-2.5 text-xs text-slate-600">
                  <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Menunggu pencatatan presensi oleh Fasilitator pendamping.</span>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
