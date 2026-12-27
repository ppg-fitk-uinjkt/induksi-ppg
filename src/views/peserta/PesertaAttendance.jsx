import React, { useState } from 'react';
import {
  MapPin,
  Navigation,
  CheckCircle2,
  AlertTriangle,
  UserCheck,
  LocateFixed,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { calculateDistanceMeters, formatDateTimeID } from '../../utils/geo.js';

export function PesertaAttendance({ induksiId }) {
  const { data, currentUser, submitGpsAttendance, pushToast } = useApp();
  const [notesByInduksi, setNotesByInduksi] = useState({});
  const [loadingId, setLoadingId] = useState(null);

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

  const recordCoords = (sesi, lat, lng, accuracyM) => {
    const distanceM = calculateDistanceMeters(lat, lng, sesi.lat, sesi.lng);
    const isWithinRadius = distanceM <= sesi.radiusM;
    submitGpsAttendance({
      induksiId: sesi.id,
      participantId: currentUser?.id,
      status: 'hadir',
      recordedBy: currentUser?.id,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      accuracyM: Math.round(accuracyM),
      distanceM,
      isWithinRadius,
      note: notesByInduksi[sesi.id] || '',
    });
  };

  const handleRealGps = (sesi) => {
    if (!navigator.geolocation) {
      pushToast('Browser tidak mendukung geolokasi. Gunakan tombol simulasi lokasi.', 'warning');
      return;
    }
    setLoadingId(sesi.id);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLoadingId(null);
        recordCoords(sesi, pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy || 15);
      },
      () => {
        setLoadingId(null);
        pushToast(
          'Izin lokasi ditolak atau tidak tersedia. Gunakan tombol Simulasi Lokasi untuk uji preview.',
          'warning'
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-extrabold text-slate-900">Presensi Kehadiran</h2>
        <p className="text-sm text-slate-500">
          Jika mode sesi diatur <span className="font-semibold text-slate-700">Presensi Mandiri</span>, Anda dapat langsung mengirim presensi dengan validasi radius lokasi.
        </p>
      </div>

      {visibleSessions.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title="Belum ada sesi Induksi yang dibuka"
          description="Sesi presensi akan muncul di sini setelah Admin membuat dan membuka sesi Induksi."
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
          const isGps = sesi.attendanceMode === 'gps';

          return (
            <Card key={sesi.id} className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold px-2.5 py-1 rounded-xl bg-slate-900 text-white">
                      {sesi.code}
                    </span>
                    <Badge
                      tone={isGps ? 'brand' : 'info'}
                      icon={isGps ? MapPin : UserCheck}
                    >
                      {isGps ? 'Presensi Mandiri' : 'Oleh Fasilitator'}
                    </Badge>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 mt-2">{sesi.title}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{sesi.locationName}</p>
                </div>
              </div>

              {isGps ? (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs text-slate-600 space-y-1">
                    <p className="tabular-nums">
                      <span className="font-semibold text-slate-800">Titik Acuan:</span> {sesi.lat}, {sesi.lng}
                    </p>
                    <p className="tabular-nums">
                      <span className="font-semibold text-slate-800">Batas Radius Valid:</span> {sesi.radiusM} meter
                    </p>
                  </div>

                  {att ? (
                    <div
                      className={`p-4 rounded-2xl border space-y-1.5 ${
                        att.isWithinRadius
                          ? 'bg-brand-50/80 border-brand-200 text-brand-900'
                          : 'bg-amber-50 border-amber-200 text-amber-900'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-sm font-extrabold">
                        {att.isWithinRadius ? (
                          <CheckCircle2 className="w-4 h-4 text-brand-700" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-600" />
                        )}
                        {att.isWithinRadius
                          ? 'Kehadiran Tercatat (Dalam Radius)'
                          : 'Tercatat di Luar Radius (Perlu Verifikasi)'}
                      </div>
                      <p className="text-xs tabular-nums">
                        Waktu: {formatDateTimeID(att.recordedAt)} • Jarak: {att.distanceM} m
                      </p>
                      {att.note ? <p className="text-xs">Catatan: {att.note}</p> : null}
                    </div>
                  ) : null}

                  <input
                    type="text"
                    placeholder="Tambahkan catatan opsional sebelum check-in..."
                    value={notesByInduksi[sesi.id] || ''}
                    onChange={(e) =>
                      setNotesByInduksi((prev) => ({ ...prev, [sesi.id]: e.target.value }))
                    }
                    className="w-full h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-xs focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  />

                  <div className="flex flex-wrap gap-2">
                    <Button
                      icon={LocateFixed}
                      disabled={loadingId === sesi.id}
                      onClick={() => handleRealGps(sesi)}
                    >
                      {loadingId === sesi.id ? 'Mengambil Lokasi...' : 'Kirim Presensi Lokasi'}
                    </Button>
                    <Button
                      variant="soft"
                      size="sm"
                      icon={Navigation}
                      onClick={() => recordCoords(sesi, sesi.lat + 0.0004, sesi.lng + 0.0003, 10)}
                    >
                      Simulasi Dalam Radius
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => recordCoords(sesi, sesi.lat + 0.004, sesi.lng + 0.003, 25)}
                    >
                      Simulasi Luar Radius
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl border border-sky-200 bg-sky-50/70 text-sky-900 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-bold">
                    <UserCheck className="w-4 h-4 text-sky-700" />
                    Presensi Dilakukan oleh Fasilitator
                  </div>
                  <p className="text-xs text-sky-800/90 leading-relaxed">
                    Pada sesi ini Admin menonaktifkan absen mandiri. Kehadiran Anda dicatat oleh{' '}
                    <span className="font-bold">{fas?.fullName || 'Fasilitator Pendamping'}</span>{' '}
                    berdasarkan daftar plotting.
                  </p>
                  <div className="pt-1">
                    {att ? (
                      <Badge tone={att.status === 'hadir' ? 'brand' : 'warning'}>
                        Status Tercatat: {att.status.toUpperCase()}
                      </Badge>
                    ) : (
                      <Badge tone="neutral">Menunggu Input Fasilitator</Badge>
                    )}
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
