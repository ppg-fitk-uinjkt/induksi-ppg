import React, { useMemo, useState } from 'react';
import {
  ClipboardCheck,
  Search,
  Eye,
  CheckCircle2,
  Clock,
  AlertCircle,
  Download,
  RotateCcw,
  CheckSquare,
  Square,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { exportAdminTaskMonitoringXlsx } from '../../utils/excelHelper.js';
import { StatCard } from '../../components/ui/StatCard.jsx';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { DynamicFormRenderer } from '../../components/ui/DynamicFormRenderer.jsx';
import { formatDateTimeID } from '../../utils/geo.js';

export function AdminTaskMonitoring() {
  const { data, currentUser, gradeSubmission, gradeSubmissionsBatch } = useApp();
  const isAdminWrite = currentUser?.role === 'admin';
  const [filterInduksi, setFilterInduksi] = useState('all');
  const [filterFasilitator, setFilterFasilitator] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [query, setQuery] = useState('');
  const [inspectSub, setInspectSub] = useState(null);
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [revModalRow, setRevModalRow] = useState(null);
  const [revNote, setRevNote] = useState('');
  const [revDueAt, setRevDueAt] = useState('');
  const [bulkRevOpen, setBulkRevOpen] = useState(false);
  const [bulkRevNote, setBulkRevNote] = useState('');
  const [bulkRevDueAt, setBulkRevDueAt] = useState('');

  const userMap = useMemo(() => new Map(data.users.map((u) => [u.id, u])), [data.users]);
  const asgMap = useMemo(() => new Map(data.assignments.map((a) => [a.id, a])), [data.assignments]);
  const induksiMap = useMemo(
    () => new Map(data.induksiList.map((i) => [i.id, i])),
    [data.induksiList]
  );

  const facilitators = useMemo(
    () => data.users.filter((u) => u.role === 'fasilitator'),
    [data.users]
  );

  // Gabungkan pengumpulan yang masuk + peserta terplotting yang belum mengumpulkan
  const enrichedSubmissions = useMemo(() => {
    const subByKey = new Map();
    data.submissions.forEach((sub) => {
      subByKey.set(`${sub.assignmentId}::${sub.participantId}`, sub);
    });
    const rows = [];
    const usedKeys = new Set();

    data.plotting.forEach((plot) => {
      const peserta = userMap.get(plot.participantId);
      const fasilitator = userMap.get(plot.facilitatorId);
      const induksi = induksiMap.get(plot.induksiId);
      if (!peserta || !induksi) return;
      const induksiAsgs = data.assignments.filter(
        (a) => a.induksiId === plot.induksiId && (a.status === 'published' || a.status === 'closed')
      );
      induksiAsgs.forEach((assignment) => {
        const k = `${assignment.id}::${peserta.id}`;
        usedKeys.add(k);
        const sub = subByKey.get(k);
        if (sub) {
          rows.push({
            ...sub,
            rowKey: sub.id || k,
            peserta,
            fasilitator,
            assignment,
            induksi,
            plot,
          });
        } else {
          rows.push({
            id: `pending-${k}`,
            rowKey: `pending-${k}`,
            assignmentId: assignment.id,
            induksiId: induksi.id,
            participantId: peserta.id,
            answers: {},
            files: [],
            status: 'not_submitted',
            score: null,
            feedback: '',
            submittedAt: null,
            peserta,
            fasilitator,
            assignment,
            induksi,
            plot,
          });
        }
      });
    });

    // Sertakan submission yatim jika ada yang belum tercakup plotting
    data.submissions.forEach((sub) => {
      const k = `${sub.assignmentId}::${sub.participantId}`;
      if (usedKeys.has(k)) return;
      const plot = data.plotting.find(
        (p) => p.induksiId === sub.induksiId && p.participantId === sub.participantId
      );
      rows.push({
        ...sub,
        rowKey: sub.id || k,
        peserta: userMap.get(sub.participantId),
        fasilitator: plot ? userMap.get(plot.facilitatorId) : null,
        assignment: asgMap.get(sub.assignmentId),
        induksi: induksiMap.get(sub.induksiId),
        plot,
      });
    });

    return rows;
  }, [data.submissions, data.plotting, data.assignments, userMap, asgMap, induksiMap]);

  const isRowDueExpired = (item) => {
    if (!item) return false;
    const plot = item.plot;
    const dueIso = plot?.execEndAt
      ? `${String(plot.execEndAt).slice(0, 16)}:00+07:00`
      : plot?.execDate
      ? `${plot.execDate}T${
          /^([01]\d|2[0-3]):[0-5]\d$/.test(plot.execEndTime || '')
            ? plot.execEndTime
            : '23:59'
        }:00+07:00`
      : item.assignment?.dueAt || item.induksi?.endAt || '';
    if (!dueIso) return false;
    const ms = new Date(dueIso).getTime();
    return !Number.isNaN(ms) && ms < Date.now();
  };

  const filtered = useMemo(() => {
    return enrichedSubmissions.filter((item) => {
      if (filterInduksi !== 'all' && item.induksiId !== filterInduksi) return false;
      if (filterFasilitator !== 'all' && item.fasilitator?.id !== filterFasilitator) return false;
      if (filterStatus !== 'all' && item.status !== filterStatus) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const matchName = item.peserta?.fullName?.toLowerCase().includes(q);
        const matchAcc = item.peserta?.accountNo?.toLowerCase().includes(q);
        const matchTask = item.assignment?.title?.toLowerCase().includes(q);
        if (!matchName && !matchAcc && !matchTask) return false;
      }
      return true;
    });
  }, [enrichedSubmissions, filterInduksi, filterFasilitator, filterStatus, query]);

  const totalSubmitted = enrichedSubmissions.filter((s) => s.status !== 'not_submitted').length;
  const gradedCount = enrichedSubmissions.filter((s) => s.status === 'graded').length;
  const pendingCount = enrichedSubmissions.filter((s) => s.status === 'submitted').length;
  const revisionCount = enrichedSubmissions.filter((s) => s.status === 'revision').length;

  const allChecked =
    filtered.length > 0 && filtered.every((r) => selectedRowKeys.includes(r.rowKey));

  const toggleSelectAll = () => {
    if (allChecked) setSelectedRowKeys([]);
    else setSelectedRowKeys(filtered.map((r) => r.rowKey));
  };

  const toggleSelectRow = (rk) => {
    setSelectedRowKeys((prev) =>
      prev.includes(rk) ? prev.filter((k) => k !== rk) : [...prev, rk]
    );
  };

  const openSingleRevision = (item) => {
    setRevModalRow(item);
    setRevNote(item.feedback || '');
    const savedRev = item.revisionDueAt || item.answers?._revisionDueAt || '';
    setRevDueAt(savedRev ? String(savedRev).slice(0, 16) : '');
  };

  const handleSaveSingleRevision = (e) => {
    e.preventDefault();
    if (!revModalRow) return;
    gradeSubmission({
      submissionId: revModalRow.status !== 'not_submitted' ? revModalRow.id : null,
      assignmentId: revModalRow.assignmentId,
      induksiId: revModalRow.induksiId,
      participantId: revModalRow.participantId,
      score: null,
      status: 'revision',
      feedback: revNote.trim(),
      gradedBy: currentUser?.id,
      revisionDueAt: revDueAt ? `${revDueAt}:00+07:00` : '',
    });
    setRevModalRow(null);
  };

  const handleSaveBulkRevision = (e) => {
    e.preventDefault();
    const targets = filtered.filter((r) => selectedRowKeys.includes(r.rowKey));
    if (targets.length === 0) return;
    const entries = targets.map((r) => ({
      assignmentId: r.assignmentId,
      induksiId: r.induksiId,
      participantId: r.participantId,
      score: null,
      status: 'revision',
      feedback: bulkRevNote.trim(),
      revisionDueAt: bulkRevDueAt ? `${bulkRevDueAt}:00+07:00` : '',
    }));
    gradeSubmissionsBatch(entries, currentUser?.id);
    setSelectedRowKeys([]);
    setBulkRevNote('');
    setBulkRevDueAt('');
    setBulkRevOpen(false);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-extrabold text-slate-900">
          Monitoring Tugas Keseluruhan (Semua Fasilitator)
        </h2>
        <p className="text-sm text-slate-500">
          Pantau progres pengumpulan &amp; penilaian tugas seluruh peserta lintas fasilitator. Gunakan filter untuk menyaring per fasilitator atau sesi.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard label="Total Pengumpulan" value={totalSubmitted} icon={ClipboardCheck} tone="info" />
        <StatCard label="Sudah Dinilai" value={gradedCount} icon={CheckCircle2} tone="brand" delay={0.05} />
        <StatCard label="Menunggu Nilai" value={pendingCount} icon={Clock} tone="warning" delay={0.1} />
        <StatCard label="Perlu Revisi" value={revisionCount} icon={AlertCircle} tone="neutral" delay={0.15} />
      </div>

      <Card className="space-y-4">
        <CardHeader
          title={`Rekap Tugas Masuk (${filtered.length})`}
          description="Menampilkan keseluruhan data dari semua Dosen."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                icon={Download}
                disabled={filtered.length === 0}
                onClick={() => exportAdminTaskMonitoringXlsx(filtered, 'Monitoring_Semua_Tugas')}
              >
                Export Semua (.xlsx)
              </Button>
              <Button
                size="sm"
                variant="soft"
                icon={Download}
                disabled={filtered.filter((s) => s.status === 'graded').length === 0}
                onClick={() =>
                  exportAdminTaskMonitoringXlsx(
                    filtered.filter((s) => s.status === 'graded'),
                    'Monitoring_Sudah_Dinilai'
                  )
                }
              >
                Sudah Dinilai
              </Button>
              <Button
                size="sm"
                variant="secondary"
                icon={Download}
                disabled={filtered.filter((s) => s.status === 'submitted').length === 0}
                onClick={() =>
                  exportAdminTaskMonitoringXlsx(
                    filtered.filter((s) => s.status === 'submitted'),
                    'Monitoring_Belum_Dinilai'
                  )
                }
              >
                Belum Dinilai
              </Button>
            </div>
          }
        />

        {/* Filter Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari peserta / tugas..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full h-10 pl-9 pr-3 text-xs rounded-xl border border-slate-200 bg-white"
            />
          </div>

          <select
            value={filterFasilitator}
            onChange={(e) => setFilterFasilitator(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
          >
            <option value="all">Semua Fasilitator ({facilitators.length})</option>
            {facilitators.map((f) => (
              <option key={f.id} value={f.id}>
                {f.fullName}
              </option>
            ))}
          </select>

          <select
            value={filterInduksi}
            onChange={(e) => setFilterInduksi(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
          >
            <option value="all">Semua Sesi Induksi</option>
            {data.induksiList.map((ind) => (
              <option key={ind.id} value={ind.id}>
                {ind.code} — {ind.title}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
          >
            <option value="all">Semua Status</option>
            <option value="not_submitted">Belum Mengumpulkan</option>
            <option value="submitted">Menunggu Nilai</option>
            <option value="graded">Sudah Dinilai</option>
            <option value="revision">Perlu Revisi</option>
            <option value="upload_failed">Gagal Upload</option>
          </select>
        </div>

        {isAdminWrite && selectedRowKeys.length > 0 ? (
          <div className="px-4 py-3 rounded-2xl border border-amber-300 bg-amber-50 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs sm:text-sm font-bold text-amber-950">
              {selectedRowKeys.length} peserta dipilih untuk Revisi / Perpanjangan Deadline
            </span>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" onClick={() => setSelectedRowKeys([])}>
                Batal Pilih
              </Button>
              <Button
                size="sm"
                icon={RotateCcw}
                onClick={() => {
                  setBulkRevNote('');
                  setBulkRevDueAt('');
                  setBulkRevOpen(true);
                }}
              >
                Atur Revisi &amp; Deadline Massal ({selectedRowKeys.length})
              </Button>
            </div>
          </div>
        ) : null}

        {filtered.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title="Belum ada data tugas sesuai filter"
            description="Pengumpulan tugas oleh peserta akan otomatis tampil di tabel monitoring ini."
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                <tr>
                  {isAdminWrite ? (
                    <th className="px-3 py-3 text-center w-10">
                      <button
                        type="button"
                        onClick={toggleSelectAll}
                        className="text-slate-500 hover:text-brand-700"
                        title="Pilih semua baris"
                      >
                        {allChecked ? (
                          <CheckSquare className="w-4 h-4 text-brand-700" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                    </th>
                  ) : null}
                  <th className="px-4 py-3 text-left">Peserta</th>
                  <th className="px-4 py-3 text-left">Fasilitator Pendamping</th>
                  <th className="px-4 py-3 text-left">Sesi &amp; Tugas</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-left">Nilai</th>
                  <th className="px-4 py-3 text-left">Waktu Kumpul</th>
                  <th className="px-4 py-3 text-right">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filtered.map((item) => {
                  const isChecked = selectedRowKeys.includes(item.rowKey);
                  return (
                  <tr key={item.rowKey || item.id} className={isChecked ? 'bg-amber-50/50' : 'hover:bg-slate-50/70'}>
                    {isAdminWrite ? (
                      <td className="px-3 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => toggleSelectRow(item.rowKey)}
                          className="text-slate-400 hover:text-brand-700"
                          aria-label={`Pilih ${item.peserta?.fullName}`}
                        >
                          {isChecked ? (
                            <CheckSquare className="w-4 h-4 text-brand-700" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </td>
                    ) : null}
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{item.peserta?.fullName || '-'}</p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {item.peserta?.accountNo}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                      {item.fasilitator?.fullName || 'Belum Diplotting'}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-bold text-brand-700">{item.induksi?.code || '-'}</p>
                      <p className="text-xs text-slate-700 truncate max-w-[200px]">
                        {item.assignment?.code} — {item.assignment?.title}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        tone={
                          item.status === 'graded'
                            ? 'brand'
                            : item.status === 'upload_failed'
                            ? 'danger'
                            : item.status === 'revision'
                            ? 'warning'
                            : item.status === 'submitted'
                            ? 'info'
                            : 'neutral'
                        }
                      >
                        {item.status === 'graded'
                          ? 'Dinilai'
                          : item.status === 'upload_failed'
                          ? 'Gagal Upload'
                          : item.status === 'revision'
                          ? 'Revisi'
                          : item.status === 'submitted'
                          ? 'Menunggu Nilai'
                          : 'Belum Kumpul'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-extrabold tabular-nums text-slate-900">
                      {item.score !== null && item.score !== undefined ? item.score : '-'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 tabular-nums">
                      {item.submittedAt ? formatDateTimeID(item.submittedAt) : '-'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {isAdminWrite && item.status !== 'graded' ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={RotateCcw}
                            onClick={() => openSingleRevision(item)}
                          >
                            Revisi
                          </Button>
                        ) : null}
                        {item.status !== 'not_submitted' ? (
                          <Button
                            size="sm"
                            variant="soft"
                            icon={Eye}
                            onClick={() => setInspectSub(item)}
                          >
                            Lihat
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(inspectSub)}
        onClose={() => setInspectSub(null)}
        title={
          inspectSub
            ? `${inspectSub.assignment?.code || 'Tugas'} — ${inspectSub.peserta?.fullName || ''}`
            : ''
        }
        description={
          inspectSub
            ? `Fasilitator: ${inspectSub.fasilitator?.fullName || '-'} • Nilai: ${
                inspectSub.score ?? 'Belum dinilai'
              }`
            : ''
        }
        size="lg"
      >
        {inspectSub ? (
          <div className="space-y-4">
            <DynamicFormRenderer
              fields={inspectSub.assignment?.fields || []}
              values={inspectSub.answers || {}}
              files={inspectSub.files || []}
              readOnly
            />
            {inspectSub.feedback ? (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                <p className="font-bold uppercase">Feedback Fasilitator:</p>
                <p className="mt-1">{inspectSub.feedback}</p>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      {/* Modal Revisi & Deadline Perpanjangan (Admin) */}
      <Modal
        open={Boolean(revModalRow)}
        onClose={() => setRevModalRow(null)}
        title={`Atur Revisi & Deadline — ${revModalRow?.peserta?.fullName || ''}`}
        description={`${revModalRow?.assignment?.code || ''} — ${revModalRow?.assignment?.title || ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRevModalRow(null)}>
              Batal
            </Button>
            <Button type="submit" form="admin-single-rev-form" icon={RotateCcw}>
              Simpan Status Revisi
            </Button>
          </>
        }
      >
        <form id="admin-single-rev-form" onSubmit={handleSaveSingleRevision} className="space-y-3.5">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">
              Catatan Umum / Instruksi Revisi (Opsional)
            </label>
            <textarea
              rows={3}
              placeholder="Catatan perbaikan untuk mahasiswa (boleh dikosongkan)..."
              value={revNote}
              onChange={(e) => setRevNote(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            />
          </div>
          {isRowDueExpired(revModalRow) || revDueAt ? (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-1.5">
              <label className="block text-xs font-bold text-amber-950">
                Deadline Revisi / Perpanjangan di Luar Jadwal (WIB)
              </label>
              <input
                type="datetime-local"
                value={revDueAt}
                onChange={(e) => setRevDueAt(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-amber-300 bg-white text-xs sm:text-sm"
              />
              <p className="text-[11px] text-amber-800">
                {isRowDueExpired(revModalRow)
                  ? 'Waktu pengerjaan utama sudah habis — tentukan deadline ini agar mahasiswa dapat mengumpulkan/revisi.'
                  : 'Opsional: isi jika ingin memberi batas waktu khusus untuk revisi mahasiswa.'}
              </p>
            </div>
          ) : null}
        </form>
      </Modal>

      <Modal
        open={bulkRevOpen}
        onClose={() => setBulkRevOpen(false)}
        title={`Atur Revisi & Deadline Massal (${selectedRowKeys.length} Peserta)`}
        description="Seluruh peserta terpilih akan berstatus Perlu Revisi dengan catatan & deadline yang sama."
        footer={
          <>
            <Button variant="secondary" onClick={() => setBulkRevOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="admin-bulk-rev-form" icon={RotateCcw}>
              Terapkan Revisi Massal
            </Button>
          </>
        }
      >
        <form id="admin-bulk-rev-form" onSubmit={handleSaveBulkRevision} className="space-y-3.5">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">
              Catatan Umum untuk Semua Peserta Terpilih (Opsional)
            </label>
            <textarea
              rows={3}
              placeholder="Catatan untuk mahasiswa terpilih (boleh dikosongkan)..."
              value={bulkRevNote}
              onChange={(e) => setBulkRevNote(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            />
          </div>
          {(() => {
            const selectedList = filtered.filter((r) => selectedRowKeys.includes(r.rowKey));
            const hasExpired = selectedList.some(isRowDueExpired);
            if (!hasExpired && !bulkRevDueAt) return null;
            return (
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-1.5">
                <label className="block text-xs font-bold text-amber-950">
                  Deadline Revisi / Perpanjangan di Luar Jadwal (WIB)
                </label>
                <input
                  type="datetime-local"
                  value={bulkRevDueAt}
                  onChange={(e) => setBulkRevDueAt(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-amber-300 bg-white text-xs sm:text-sm"
                />
                <p className="text-[11px] text-amber-800">
                  Waktu pengerjaan utama sudah habis pada sebagian/seluruh peserta terpilih — tentukan batas waktu revisi agar mahasiswa tetap dapat mengumpulkan.
                </p>
              </div>
            );
          })()}
        </form>
      </Modal>
    </div>
  );
}
