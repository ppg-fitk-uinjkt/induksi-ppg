import React, { useMemo, useState } from 'react';
import { ClipboardCheck, Search, Eye, CheckCircle2, Clock, AlertCircle, Download } from 'lucide-react';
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
  const { data } = useApp();
  const [filterInduksi, setFilterInduksi] = useState('all');
  const [filterFasilitator, setFilterFasilitator] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [query, setQuery] = useState('');
  const [inspectSub, setInspectSub] = useState(null);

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

  // Enrich setiap submission dengan fasilitator yang memplotting peserta tersebut
  const enrichedSubmissions = useMemo(() => {
    return data.submissions.map((sub) => {
      const plot = data.plotting.find(
        (p) => p.induksiId === sub.induksiId && p.participantId === sub.participantId
      );
      const peserta = userMap.get(sub.participantId);
      const fasilitator = plot ? userMap.get(plot.facilitatorId) : null;
      const assignment = asgMap.get(sub.assignmentId);
      const induksi = induksiMap.get(sub.induksiId);
      return {
        ...sub,
        peserta,
        fasilitator,
        assignment,
        induksi,
      };
    });
  }, [data.submissions, data.plotting, userMap, asgMap, induksiMap]);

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

  const totalSubmitted = enrichedSubmissions.length;
  const gradedCount = enrichedSubmissions.filter((s) => s.status === 'graded').length;
  const pendingCount = enrichedSubmissions.filter((s) => s.status === 'submitted').length;
  const revisionCount = enrichedSubmissions.filter((s) => s.status === 'revision').length;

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
            <option value="submitted">Menunggu Nilai</option>
            <option value="graded">Sudah Dinilai</option>
            <option value="revision">Perlu Revisi</option>
          </select>
        </div>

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
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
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
                            : item.status === 'revision'
                            ? 'warning'
                            : 'info'
                        }
                      >
                        {item.status === 'graded'
                          ? 'Dinilai'
                          : item.status === 'revision'
                          ? 'Revisi'
                          : 'Menunggu Nilai'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-extrabold tabular-nums text-slate-900">
                      {item.score !== null && item.score !== undefined ? item.score : '-'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 tabular-nums">
                      {formatDateTimeID(item.submittedAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        size="sm"
                        variant="soft"
                        icon={Eye}
                        onClick={() => setInspectSub(item)}
                      >
                        Lihat
                      </Button>
                    </td>
                  </tr>
                ))}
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
    </div>
  );
}
