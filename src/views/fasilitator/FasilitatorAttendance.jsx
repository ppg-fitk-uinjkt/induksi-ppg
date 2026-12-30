import React, { useEffect, useMemo, useState } from 'react';
import { MapPin, UserCheck, Save, CheckCheck, Lock, ShieldCheck, RotateCcw } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { formatDateTimeID } from '../../utils/geo.js';

export function FasilitatorAttendance({ induksiId }) {
  const { data, currentUser, saveFacilitatorAttendanceBatch, fixateSessionData, unfixateSessionData } = useApp();
  const [fixConfirmOpen, setFixConfirmOpen] = useState(false);
  const activeSessions = useMemo(
    () => data.induksiList.filter((i) => i.status === 'open'),
    [data.induksiList]
  );
  const [selectedInduksiId, setSelectedInduksiId] = useState(
    induksiId ||
      activeSessions.find((i) => i.attendanceMode === 'facilitator')?.id ||
      activeSessions[0]?.id ||
      ''
  );

  useEffect(() => {
    if (induksiId) setSelectedInduksiId(induksiId);
  }, [induksiId]);

  const userMap = useMemo(() => new Map(data.users.map((u) => [u.id, u])), [data.users]);
  const currentInduksi = data.induksiList.find((i) => i.id === selectedInduksiId);

  const myPlots = useMemo(
    () =>
      data.plotting.filter(
        (p) => p.facilitatorId === currentUser?.id && p.induksiId === selectedInduksiId
      ),
    [data.plotting, currentUser, selectedInduksiId]
  );

  const [draft, setDraft] = useState({});

  useEffect(() => {
    const initial = {};
    myPlots.forEach((p) => {
      const existing = data.attendance.find(
        (a) => a.induksiId === selectedInduksiId && a.participantId === p.participantId
      );
      initial[p.participantId] = {
        status: existing?.status || 'hadir',
        note: existing?.note || '',
      };
    });
    setDraft(initial);
  }, [myPlots, data.attendance, selectedInduksiId]);

  const isFacilitatorMode = currentInduksi?.attendanceMode === 'facilitator';

  // Kunci presensi jika sudah difixasi atau Berita Acara untuk sesi & fasilitator ini sudah diterbitkan
  const fixationEntry = (data.fixations || {})[`${selectedInduksiId}::${currentUser?.id}`];
  const isAttendanceFixed = Boolean(fixationEntry?.attendanceFixedAt);
  const isLockedByBA = useMemo(
    () =>
      data.beritaAcara.some(
        (ba) =>
          ba.induksiId === selectedInduksiId &&
          (ba.facilitatorId === currentUser?.id ||
            ba.autoSnapshot?.facilitatorName === currentUser?.fullName)
      ),
    [data.beritaAcara, selectedInduksiId, currentUser]
  );
  const isLocked = isLockedByBA || isAttendanceFixed;

  const handleConfirmFixasi = () => {
    if (isFacilitatorMode && myPlots.length > 0) {
      handleSave();
    }
    fixateSessionData(selectedInduksiId, currentUser?.id, 'attendance');
    setFixConfirmOpen(false);
  };

  const markAllPresent = () => {
    const next = { ...draft };
    myPlots.forEach((p) => {
      next[p.participantId] = { ...(next[p.participantId] || {}), status: 'hadir' };
    });
    setDraft(next);
  };

  const handleSave = () => {
    const entries = myPlots.map((p) => ({
      participantId: p.participantId,
      status: draft[p.participantId]?.status || 'hadir',
      note: draft[p.participantId]?.note || '',
    }));
    saveFacilitatorAttendanceBatch(selectedInduksiId, entries, currentUser?.id);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Presensi Peserta Bimbingan</h2>
          <p className="text-sm text-slate-500">
            Catat kehadiran seluruh peserta yang telah diplotting kepada Anda pada sesi ini.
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

      {/* Mode Banner */}
      <div
        className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          isFacilitatorMode
            ? 'bg-sky-50 border-sky-200 text-sky-900'
            : 'bg-brand-50 border-brand-200 text-brand-900'
        }`}
      >
        <div className="flex items-start gap-3">
          {isFacilitatorMode ? (
            <UserCheck className="w-5 h-5 shrink-0 mt-0.5 text-sky-700" />
          ) : (
            <MapPin className="w-5 h-5 shrink-0 mt-0.5 text-brand-700" />
          )}
          <div>
            <p className="text-sm font-bold">
              Mode Aktif: {isFacilitatorMode ? 'Presensi Oleh Fasilitator' : 'Presensi Mandiri'}
            </p>
            <p className="text-xs opacity-85 mt-0.5">
              {isFacilitatorMode
                ? 'Silakan tandai status kehadiran masing-masing peserta yang diplotting kepada Anda lalu klik Simpan.'
                : 'Peserta melakukan presensi mandiri. Anda dapat memantau status, jarak radius, dan catatan di bawah ini.'}
            </p>
          </div>
        </div>
        {myPlots.length > 0 && !isLocked ? (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isFacilitatorMode ? (
              <>
                <Button size="sm" variant="secondary" icon={CheckCheck} onClick={markAllPresent}>
                  Semua Hadir
                </Button>
                <Button size="sm" icon={Save} onClick={handleSave}>
                  Simpan Presensi
                </Button>
              </>
            ) : null}
            <Button
              size="sm"
              variant="danger"
              icon={Lock}
              onClick={() => setFixConfirmOpen(true)}
            >
              Fixasi Presensi
            </Button>
          </div>
        ) : isLocked ? (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Badge tone="brand" icon={ShieldCheck}>
              Presensi Terfixasi
            </Badge>
            {isAttendanceFixed && !isLockedByBA ? (
              <Button
                size="sm"
                variant="secondary"
                icon={RotateCcw}
                onClick={() => unfixateSessionData(selectedInduksiId, currentUser?.id, 'attendance')}
              >
                Batalkan Fixasi
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {isLocked ? (
        <div className="p-4 rounded-2xl border border-rose-200 bg-rose-50/80 text-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Lock className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="text-xs space-y-0.5">
              <p className="font-extrabold text-sm">
                {isAttendanceFixed
                  ? `Presensi Terkunci — Sudah Difixasi (${formatDateTimeID(fixationEntry.attendanceFixedAt)})`
                  : 'Presensi Terkunci — Berita Acara Sudah Diterbitkan'}
              </p>
              <p className="text-rose-800">
                {isLockedByBA
                  ? 'Berita Acara sesi ini sudah diterbitkan sehingga presensi terkunci permanen.'
                  : 'Data presensi sedang dikunci. Klik "Batalkan Fixasi" jika perlu memperbaiki daftar hadir sebelum menerbitkan Berita Acara.'}
              </p>
            </div>
          </div>
          {isAttendanceFixed && !isLockedByBA ? (
            <Button
              size="sm"
              variant="secondary"
              icon={RotateCcw}
              className="shrink-0"
              onClick={() => unfixateSessionData(selectedInduksiId, currentUser?.id, 'attendance')}
            >
              Batalkan Fixasi
            </Button>
          ) : null}
        </div>
      ) : null}

      <Card>
        <CardHeader
          title={`Daftar Peserta — ${currentInduksi?.code || ''}`}
          description={`${myPlots.length} peserta terplotting kepada Anda.`}
          className="mb-4"
        />

        {isFacilitatorMode ? (
          <div className="space-y-3">
            {myPlots.map((plot, idx) => {
              const peserta = userMap.get(plot.participantId);
              const entry = draft[plot.participantId] || { status: 'hadir', note: '' };
              return (
                <div
                  key={plot.id}
                  className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 flex flex-col lg:flex-row lg:items-center gap-4"
                >
                  <div className="min-w-0 lg:w-64 shrink-0">
                    <p className="text-sm font-bold text-slate-900">
                      <span className="text-slate-400 mr-1.5 tabular-nums">{idx + 1}.</span>
                      {peserta?.fullName}
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                      {peserta?.accountNo} • {peserta?.prodi}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { key: 'hadir', label: 'Hadir', cls: 'bg-brand-800 text-white border-brand-800' },
                      { key: 'izin', label: 'Izin', cls: 'bg-sky-700 text-white border-sky-700' },
                      { key: 'sakit', label: 'Sakit', cls: 'bg-amber-600 text-white border-amber-600' },
                      { key: 'alpha', label: 'Alpha', cls: 'bg-rose-600 text-white border-rose-600' },
                    ].map((opt) => {
                      const active = entry.status === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          disabled={isLocked}
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              [plot.participantId]: { ...entry, status: opt.key },
                            }))
                          }
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                            active
                              ? opt.cls
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <input
                    type="text"
                    disabled={isLocked}
                    placeholder="Catatan kehadiran (opsional)..."
                    value={entry.note}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        [plot.participantId]: { ...entry, note: e.target.value },
                      }))
                    }
                    className="flex-1 h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-800"
                  />
                </div>
              );
            })}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-left">Peserta</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-left">Jarak ke Lokasi</th>
                  <th className="px-4 py-3 text-left">Waktu Check-In</th>
                  <th className="px-4 py-3 text-left">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {myPlots.map((plot) => {
                  const peserta = userMap.get(plot.participantId);
                  const att = data.attendance.find(
                    (a) =>
                      a.induksiId === selectedInduksiId && a.participantId === plot.participantId
                  );
                  return (
                    <tr key={plot.id}>
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{peserta?.fullName}</p>
                        <p className="text-xs text-slate-500 tabular-nums">{peserta?.accountNo}</p>
                      </td>
                      <td className="px-4 py-3">
                        {att ? (
                          <Badge tone={att.isWithinRadius ? 'brand' : 'warning'}>
                            {att.isWithinRadius ? 'Hadir • Dalam Radius' : 'Perlu Verifikasi'}
                          </Badge>
                        ) : (
                          <Badge tone="neutral">Belum Check-In</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs tabular-nums text-slate-700">
                        {att?.distanceM !== undefined
                          ? `${att.distanceM} m (Radius ${currentInduksi?.radiusM} m)`
                          : '-'}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {att ? formatDateTimeID(att.recordedAt) : '-'}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{att?.note || '-'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={fixConfirmOpen}
        onClose={() => setFixConfirmOpen(false)}
        title="Konfirmasi Fixasi Presensi"
        description={`Sesi: ${currentInduksi?.code || ''} — ${currentInduksi?.title || ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFixConfirmOpen(false)}>
              Batal
            </Button>
            <Button variant="danger" icon={Lock} onClick={handleConfirmFixasi}>
              Ya, Fixasi &amp; Kunci Permanen
            </Button>
          </>
        }
      >
        <div className="p-4 rounded-2xl border border-amber-300 bg-amber-50 text-xs sm:text-sm text-amber-950 space-y-2 leading-relaxed">
          <p className="font-bold">Perhatian sebelum melakukan fixasi:</p>
          <p>
            Setelah Anda menekan <strong>Ya, Fixasi &amp; Kunci Permanen</strong>, seluruh data
            presensi peserta pada sesi ini akan disimpan dan{' '}
            <strong>tidak dapat diubah atau diedit kembali</strong>.
          </p>
          <p>Fixasi Presensi diperlukan sebelum Anda dapat melanjutkan ke Preview Berita Acara.</p>
        </div>
      </Modal>
    </div>
  );
}
