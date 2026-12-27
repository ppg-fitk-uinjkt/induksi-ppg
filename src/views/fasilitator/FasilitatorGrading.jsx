import React, { useEffect, useMemo, useState } from 'react';
import { ClipboardCheck, Save, FileText, FolderOpen, Search, Clock, Timer } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { DynamicFormRenderer } from '../../components/ui/DynamicFormRenderer.jsx';
import { FasilitatorStudiKasusSetup } from './FasilitatorStudiKasusSetup.jsx';
import { formatDateTimeID } from '../../utils/geo.js';

export function FasilitatorGrading({ induksiId }) {
  const { data, currentUser, gradeSubmission } = useApp();
  const [filterInduksi, setFilterInduksi] = useState(induksiId || 'all');
  const [filterAssignment, setFilterAssignment] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [query, setQuery] = useState('');
  const [skModalOpen, setSkModalOpen] = useState(false);

  useEffect(() => {
    setFilterInduksi(induksiId || 'all');
    setFilterAssignment('all');
  }, [induksiId]);

  const userMap = useMemo(() => new Map(data.users.map((u) => [u.id, u])), [data.users]);
  const induksiMap = useMemo(
    () => new Map(data.induksiList.map((i) => [i.id, i])),
    [data.induksiList]
  );

  // Bangun seluruh pasangan (Peserta yang diplotting x Tugas pada Sesi Induksi)
  // agar peserta yang BELUM mengumpulkan tetap muncul & tetap bisa dinilai
  const allRows = useMemo(() => {
    const myPlots = data.plotting.filter((p) => p.facilitatorId === currentUser?.id);
    const rows = [];

    myPlots.forEach((plot) => {
      const peserta = userMap.get(plot.participantId);
      const induksi = induksiMap.get(plot.induksiId);
      if (!peserta || !induksi) return;

      const sessionAssignments = data.assignments.filter(
        (a) => a.induksiId === plot.induksiId && a.status === 'published'
      );

      sessionAssignments.forEach((asg) => {
        const sub = data.submissions.find(
          (s) => s.assignmentId === asg.id && s.participantId === plot.participantId
        );
        const status = sub ? sub.status : 'not_submitted';
        rows.push({
          rowKey: `${plot.induksiId}::${asg.id}::${plot.participantId}`,
          induksi,
          assignment: asg,
          peserta,
          submission: sub || null,
          status,
        });
      });
    });

    return rows;
  }, [data.plotting, data.assignments, data.submissions, currentUser, userMap, induksiMap]);

  const filteredRows = useMemo(() => {
    return allRows.filter((row) => {
      if (filterInduksi !== 'all' && row.induksi.id !== filterInduksi) return false;
      if (filterAssignment !== 'all' && row.assignment.id !== filterAssignment) return false;
      if (filterStatus !== 'all' && row.status !== filterStatus) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const match =
          row.peserta.fullName.toLowerCase().includes(q) ||
          row.peserta.accountNo.toLowerCase().includes(q) ||
          row.assignment.title.toLowerCase().includes(q) ||
          row.assignment.code.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [allRows, filterInduksi, filterAssignment, filterStatus, query]);

  const [selectedKey, setSelectedKey] = useState(filteredRows[0]?.rowKey || null);
  const selectedRow =
    filteredRows.find((r) => r.rowKey === selectedKey) || filteredRows[0] || null;

  const [score, setScore] = useState(selectedRow?.submission?.score ?? '');
  const [status, setStatus] = useState(
    selectedRow?.submission?.status === 'revision' ? 'revision' : 'graded'
  );
  const [feedback, setFeedback] = useState(selectedRow?.submission?.feedback || '');

  useEffect(() => {
    setScore(selectedRow?.submission?.score ?? '');
    setStatus(selectedRow?.submission?.status === 'revision' ? 'revision' : 'graded');
    setFeedback(selectedRow?.submission?.feedback || '');
  }, [
    selectedRow?.rowKey,
    selectedRow?.submission?.score,
    selectedRow?.submission?.status,
    selectedRow?.submission?.feedback,
  ]);

  const handleGrade = (e) => {
    e.preventDefault();
    if (!selectedRow) return;
    gradeSubmission({
      submissionId: selectedRow.submission?.id || null,
      assignmentId: selectedRow.assignment.id,
      induksiId: selectedRow.induksi.id,
      participantId: selectedRow.peserta.id,
      score,
      status,
      feedback,
      gradedBy: currentUser?.id,
    });
  };

  const myInduksiOptions = useMemo(() => {
    const ids = new Set(allRows.map((r) => r.induksi.id));
    return data.induksiList.filter((i) => ids.has(i.id));
  }, [allRows, data.induksiList]);

  const myAssignmentOptions = useMemo(() => {
    const map = new Map();
    allRows.forEach((r) => {
      if (filterInduksi === 'all' || r.induksi.id === filterInduksi) {
        map.set(r.assignment.id, r.assignment);
      }
    });
    return Array.from(map.values());
  }, [allRows, filterInduksi]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Monitoring &amp; Penilaian Tugas Bimbingan
          </h2>
          <p className="text-sm text-slate-500">
            Menampilkan seluruh peserta yang diplotting kepada Anda — baik yang sudah mengumpulkan maupun yang belum — dan semuanya dapat langsung dinilai.
          </p>
        </div>
        <Button size="sm" variant="soft" icon={Timer} onClick={() => setSkModalOpen(true)}>
          Paket &amp; Timer Studi Kasus
        </Button>
      </div>

      {/* Filter Bar */}
      <Card padding="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari nama, akun, atau tugas..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full h-10 pl-9 pr-3 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-brand-600"
            />
          </div>

          <select
            value={filterInduksi}
            onChange={(e) => {
              setFilterInduksi(e.target.value);
              setFilterAssignment('all');
            }}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
          >
            <option value="all">Semua Sesi Induksi</option>
            {myInduksiOptions.map((ind) => (
              <option key={ind.id} value={ind.id}>
                {ind.code} — {ind.title}
              </option>
            ))}
          </select>

          <select
            value={filterAssignment}
            onChange={(e) => setFilterAssignment(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
          >
            <option value="all">Semua Penugasan</option>
            {myAssignmentOptions.map((asg) => (
              <option key={asg.id} value={asg.id}>
                {asg.code} — {asg.title}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
          >
            <option value="all">Semua Status ({allRows.length})</option>
            <option value="not_submitted">Belum Mengumpulkan</option>
            <option value="submitted">Menunggu Nilai</option>
            <option value="graded">Sudah Dinilai</option>
            <option value="revision">Perlu Revisi</option>
          </select>
        </div>
      </Card>

      {filteredRows.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="Belum ada peserta / tugas sesuai filter"
          description="Pastikan Anda sudah diplotting peserta oleh Admin dan sudah ada penugasan yang dipublikasikan."
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Queue */}
          <Card className="xl:col-span-4 space-y-2.5 max-h-[75vh] overflow-y-auto" padding="p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400 px-1">
              Daftar Peserta &amp; Tugas ({filteredRows.length})
            </p>
            {filteredRows.map((row) => {
              const active = selectedRow?.rowKey === row.rowKey;
              const sub = row.submission;
              return (
                <button
                  key={row.rowKey}
                  type="button"
                  onClick={() => setSelectedKey(row.rowKey)}
                  className={`w-full p-3.5 rounded-2xl border text-left transition-all space-y-1.5 ${
                    active
                      ? 'bg-brand-50/80 border-brand-400 shadow-card'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-500">
                      {row.induksi.code} • {row.assignment.code}
                    </span>
                    <Badge
                      tone={
                        row.status === 'graded'
                          ? 'brand'
                          : row.status === 'revision'
                          ? 'warning'
                          : row.status === 'submitted'
                          ? 'info'
                          : 'neutral'
                      }
                    >
                      {row.status === 'graded'
                        ? `Dinilai (${sub?.score ?? '-'})`
                        : row.status === 'revision'
                        ? 'Perlu Revisi'
                        : row.status === 'submitted'
                        ? 'Menunggu Nilai'
                        : 'Belum Kumpul'}
                    </Badge>
                  </div>
                  <p className="text-sm font-bold text-slate-900">{row.peserta.fullName}</p>
                  <p className="text-xs text-slate-500 truncate">
                    {row.peserta.accountNo} • {row.assignment.title}
                  </p>
                </button>
              );
            })}
          </Card>

          {/* Detail & Grading Form */}
          {selectedRow ? (
            <div className="xl:col-span-8 space-y-4">
              <Card className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold px-2 py-0.5 rounded-lg bg-slate-900 text-white">
                        {selectedRow.assignment.code}
                      </span>
                      <span className="text-xs font-semibold text-slate-500">
                        {selectedRow.induksi.code} •{' '}
                        {selectedRow.submission?.submittedAt
                          ? `Dikumpulkan ${formatDateTimeID(selectedRow.submission.submittedAt)}`
                          : 'Belum mengumpulkan melalui form'}
                      </span>
                    </div>
                    <h3 className="text-lg font-extrabold text-slate-900 mt-1.5">
                      {selectedRow.peserta.fullName}
                    </h3>
                    <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-1">
                      <FolderOpen className="w-3.5 h-3.5 text-amber-600" />
                      {selectedRow.peserta.accountNo} • {selectedRow.assignment.title}
                    </p>
                  </div>
                  <Badge tone="neutral" icon={FileText}>
                    {selectedRow.submission?.files?.length || 0} Lampiran
                  </Badge>
                </div>

                {selectedRow.submission && selectedRow.submission.submittedAt ? (
                  <DynamicFormRenderer
                    fields={selectedRow.assignment.fields || []}
                    values={selectedRow.submission.answers || {}}
                    files={selectedRow.submission.files || []}
                    readOnly
                  />
                ) : (
                  <div className="p-5 rounded-2xl border border-dashed border-amber-300 bg-amber-50/60 text-amber-900 flex items-start gap-3">
                    <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="text-xs space-y-1">
                      <p className="font-bold text-sm">Peserta Belum Mengumpulkan Tugas</p>
                      <p className="leading-relaxed">
                        Anda tetap dapat langsung memberikan nilai (mis. 0 atau nilai observasi
                        pendampingan) serta catatan umpan balik di form penilaian di bawah ini.
                      </p>
                    </div>
                  </div>
                )}
              </Card>

              <Card>
                <CardHeader
                  title="Form Penilaian Fasilitator"
                  description={`Berikan skor (0–${selectedRow.assignment.maxScore || 100}) dan catatan umpan balik untuk ${selectedRow.peserta.fullName}.`}
                  className="mb-4"
                />
                <form onSubmit={handleGrade} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-600 uppercase">
                        Skor Nilai (Maks. {selectedRow.assignment.maxScore || 100})
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={selectedRow.assignment.maxScore || 100}
                        required
                        value={score}
                        onChange={(e) => setScore(e.target.value)}
                        className="w-full h-11 px-4 rounded-xl border border-slate-200 text-base font-extrabold tabular-nums focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-600 uppercase">
                        Status Penilaian
                      </label>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value)}
                        className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm font-semibold focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                      >
                        <option value="graded">Selesai Dinilai (Disetujui)</option>
                        <option value="revision">Perlu Revisi Peserta</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600 uppercase">
                      Umpan Balik / Catatan Fasilitator
                    </label>
                    <textarea
                      rows={3}
                      required
                      placeholder="Tuliskan apresiasi atau catatan perbaikan untuk peserta..."
                      value={feedback}
                      onChange={(e) => setFeedback(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                    />
                  </div>

                  <div className="flex justify-end">
                    <Button type="submit" icon={Save}>
                      Simpan Penilaian
                    </Button>
                  </div>
                </form>
              </Card>
            </div>
          ) : null}
        </div>
      )}

      <Modal
        open={skModalOpen}
        onClose={() => setSkModalOpen(false)}
        title="Pengaturan Paket & Timer Studi Kasus"
        size="2xl"
      >
        <FasilitatorStudiKasusSetup />
      </Modal>
    </div>
  );
}
