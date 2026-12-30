import React, { useEffect, useMemo, useState } from 'react';
import { Timer, BookOpen, Save, Clock, Users } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { formatDateTimeID } from '../../utils/geo.js';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100';

export function FasilitatorStudiKasusSetup({ induksiId, onSaved } = {}) {
  const { data, currentUser, saveStudiKasusSchedule } = useApp();
  const activeSessions = useMemo(
    () => data.induksiList.filter((i) => i.status === 'open'),
    [data.induksiList]
  );
  const bank = data.studiKasusBank || [];

  const [selectedInduksiId, setSelectedInduksiId] = useState(
    induksiId || activeSessions[0]?.id || ''
  );
  useEffect(() => {
    if (induksiId && activeSessions.some((i) => i.id === induksiId)) {
      setSelectedInduksiId(induksiId);
    }
  }, [induksiId, activeSessions]);
  const effectiveInduksiId = activeSessions.some((i) => i.id === selectedInduksiId)
    ? selectedInduksiId
    : activeSessions[0]?.id || '';

  const existingSchedule = useMemo(
    () =>
      (data.studiKasusSchedules || []).find(
        (s) => s.induksiId === effectiveInduksiId && s.facilitatorId === currentUser?.id
      ),
    [data.studiKasusSchedules, effectiveInduksiId, currentUser]
  );

  const [paketId, setPaketId] = useState(existingSchedule?.paketId || bank[0]?.id || '');
  const [durationMinutes, setDurationMinutes] = useState(
    existingSchedule?.durationMinutes ?? 30
  );

  useEffect(() => {
    if (existingSchedule) {
      setPaketId(existingSchedule.paketId);
      setDurationMinutes(existingSchedule.durationMinutes ?? 30);
    } else {
      setPaketId(bank[0]?.id || '');
      setDurationMinutes(30);
    }
  }, [existingSchedule, bank]);

  const selectedInduksi = activeSessions.find((i) => i.id === effectiveInduksiId);

  const plottedCount = useMemo(
    () =>
      data.plotting.filter(
        (p) => p.induksiId === effectiveInduksiId && p.facilitatorId === currentUser?.id
      ).length,
    [data.plotting, effectiveInduksiId, currentUser]
  );

  const selectedPaket = bank.find((p) => p.id === paketId);

  const handleSave = (e) => {
    e.preventDefault();
    if (!effectiveInduksiId || !paketId) return;
    saveStudiKasusSchedule({
      induksiId: effectiveInduksiId,
      facilitatorId: currentUser?.id,
      paketId,
      durationMinutes: Math.max(1, Number(durationMinutes) || 30),
    });
    if (onSaved) onSaved();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Atur Paket &amp; Timer Studi Kasus
          </h2>
          <p className="text-sm text-slate-500">
            Pilih paket soal Studi Kasus dari Bank Soal Admin dan atur durasi pengerjaan (berjalan saat peserta klik Mulai). Waktu kegiatan mengikuti sesi Induksi.
          </p>
        </div>
        <select
          value={effectiveInduksiId}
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

      {bank.length === 0 || !effectiveInduksiId ? (
        <EmptyState
          icon={BookOpen}
          title="Bank Soal Studi Kasus atau Sesi Aktif belum tersedia"
          description="Admin perlu menyiapkan paket soal di Bank Soal Studi Kasus dan mengaktifkan minimal 1 sesi Induksi."
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <Card className="xl:col-span-7 space-y-5">
            <CardHeader
              title="Konfigurasi Paket & Durasi Timer (WIB)"
              description={`Berlaku untuk ${plottedCount} peserta bimbingan Anda pada sesi ini.`}
            />

            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600 uppercase">
                  Pilih Paket Soal Studi Kasus (Dari Admin)
                </label>
                <select
                  value={paketId}
                  onChange={(e) => setPaketId(e.target.value)}
                  className={inputCls}
                >
                  {bank.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} [{p.category}] — {p.title}
                    </option>
                  ))}
                </select>
                {Array.isArray(existingSchedule?.activatedPaketIds) &&
                existingSchedule.activatedPaketIds.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] font-semibold text-slate-500">
                      Paket aktif di penilaian &amp; BA ({existingSchedule.activatedPaketIds.length}):
                    </span>
                    {existingSchedule.activatedPaketIds.map((pid) => {
                      const pObj = bank.find((b) => b.id === pid);
                      return (
                        <Badge key={pid} tone={pid === paketId ? 'brand' : 'info'}>
                          {pObj?.code || pid}
                        </Badge>
                      );
                    })}
                  </div>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600 uppercase">
                  Durasi Pengerjaan (Menit)
                </label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <input
                    type="number"
                    min={1}
                    max={480}
                    required
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                    className={`${inputCls} sm:max-w-[160px] tabular-nums font-bold`}
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-500 flex items-center gap-1 mr-1">
                      <Clock className="w-3.5 h-3.5" />
                      Preset:
                    </span>
                    {[15, 30, 45, 60, 90].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setDurationMinutes(m)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                          Number(durationMinutes) === m
                            ? 'bg-brand-600 text-white'
                            : 'bg-slate-100 hover:bg-brand-50 hover:text-brand-700 text-slate-700'
                        }`}
                      >
                        {m} Menit
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Timer akan mulai menghitung mundur saat peserta menekan tombol{' '}
                  <strong>Mulai Mengerjakan</strong>. Jadwal kegiatan mengikuti sesi Induksi:{' '}
                  <strong className="text-slate-700">
                    {selectedInduksi
                      ? `${formatDateTimeID(selectedInduksi.startAt)} s/d ${formatDateTimeID(
                          selectedInduksi.endAt
                        )}`
                      : '-'}
                  </strong>
                  .
                </p>
              </div>

              <div className="pt-2 flex justify-end">
                <Button type="submit" icon={Save}>
                  Simpan &amp; Aktifkan Timer
                </Button>
              </div>
            </form>
          </Card>

          <Card className="xl:col-span-5 space-y-4">
            <CardHeader
              title="Pratinjau Paket Terpilih"
              description="Pertanyaan pemantik sama untuk semua paket (4 kotak anti-Enter)."
            />
            {selectedPaket ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="brand">{selectedPaket.code}</Badge>
                  <Badge tone="info">{selectedPaket.category}</Badge>
                  <Badge tone="neutral" icon={Users}>
                    {plottedCount} Peserta
                  </Badge>
                </div>
                <p className="text-sm font-bold text-slate-900">{selectedPaket.title}</p>
                <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                  {selectedPaket.caseText}
                </p>
                {existingSchedule ? (
                  <div className="p-3 rounded-xl bg-brand-50/70 border border-brand-200 text-xs text-brand-900 space-y-0.5">
                    <p className="font-bold flex items-center gap-1.5">
                      <Timer className="w-3.5 h-3.5" />
                      Durasi Aktif Saat Ini:
                    </p>
                    <p className="tabular-nums font-semibold">
                      {existingSchedule.durationMinutes ?? 30} Menit (dimulai saat peserta klik Mulai)
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}
          </Card>
        </div>
      )}
    </div>
  );
}
