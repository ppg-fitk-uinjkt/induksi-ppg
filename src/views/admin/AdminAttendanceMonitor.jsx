import React, { useMemo, useState } from 'react';
import {
  MapPin,
  UserCheck,
  CheckCircle2,
  Clock,
  AlertCircle,
  Search,
  FileSpreadsheet,
  Users,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { formatDateTimeID } from '../../utils/geo.js';
import { exportAttendanceMonitorXlsx } from '../../utils/excelHelper.js';
import { StatCard } from '../../components/ui/StatCard.jsx';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';

export function AdminAttendanceMonitor() {
  const { data } = useApp();
  const [filterInduksi, setFilterInduksi] = useState('all');
  const [filterFasilitator, setFilterFasilitator] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [query, setQuery] = useState('');

  const userMap = useMemo(() => new Map(data.users.map((u) => [u.id, u])), [data.users]);
  const induksiMap = useMemo(
    () => new Map(data.induksiList.map((i) => [i.id, i])),
    [data.induksiList]
  );
  const facilitators = useMemo(
    () => data.users.filter((u) => u.role === 'fasilitator'),
    [data.users]
  );

  // Seluruh baris plotting peserta x sesi Induksi beserta status absensinya
  const allRows = useMemo(() => {
    return data.plotting
      .map((plot) => {
        const peserta = userMap.get(plot.participantId);
        const fasilitator = userMap.get(plot.facilitatorId);
        const induksi = induksiMap.get(plot.induksiId);
        if (!peserta || !induksi) return null;
        const att = data.attendance.find(
          (a) => a.induksiId === plot.induksiId && a.participantId === plot.participantId
        );
        return {
          key: `${plot.induksiId}::${plot.participantId}`,
          peserta,
          fasilitator,
          induksi,
          att: att || null,
          status: att?.status || 'belum',
        };
      })
      .filter(Boolean);
  }, [data.plotting, data.attendance, userMap, induksiMap]);

  const filtered = useMemo(() => {
    return allRows.filter((r) => {
      if (filterInduksi !== 'all' && r.induksi.id !== filterInduksi) return false;
      if (filterFasilitator !== 'all' && r.fasilitator?.id !== filterFasilitator) return false;
      if (filterStatus !== 'all' && r.status !== filterStatus) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const match =
          r.peserta.fullName.toLowerCase().includes(q) ||
          r.peserta.accountNo.toLowerCase().includes(q) ||
          (r.fasilitator?.fullName || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [allRows, filterInduksi, filterFasilitator, filterStatus, query]);

  const hadirCount = filtered.filter((r) => r.status === 'hadir').length;
  const belumCount = filtered.filter((r) => r.status === 'belum').length;
  const otherCount = filtered.filter((r) =>
    ['izin', 'sakit', 'alpha'].includes(r.status)
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Monitor Presensi (Semua Sesi &amp; Fasilitator)
          </h2>
          <p className="text-sm text-slate-500">
            Pantau status kehadiran real-time seluruh peserta baik mode Presensi Mandiri maupun Oleh Fasilitator.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          icon={FileSpreadsheet}
          disabled={filtered.length === 0}
          onClick={() => exportAttendanceMonitorXlsx(filtered)}
        >
          Export .xlsx
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard label="Total Target Presensi" value={filtered.length} icon={Users} tone="info" />
        <StatCard label="Hadir" value={hadirCount} icon={CheckCircle2} tone="brand" delay={0.05} />
        <StatCard
          label="Izin / Sakit / Alpha"
          value={otherCount}
          icon={AlertCircle}
          tone="warning"
          delay={0.1}
        />
        <StatCard label="Belum Presensi" value={belumCount} icon={Clock} tone="neutral" delay={0.15} />
      </div>

      <Card className="space-y-4">
        <CardHeader
          title={`Log Kehadiran (${filtered.length})`}
          description="Menampilkan status presensi, jarak lokasi (jika mode mandiri), dan waktu pencatatan (WIB)."
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari peserta / fasilitator..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full h-10 pl-9 pr-3 text-xs rounded-xl border border-slate-200 bg-white"
            />
          </div>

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
            value={filterFasilitator}
            onChange={(e) => setFilterFasilitator(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
          >
            <option value="all">Semua Fasilitator</option>
            {facilitators.map((f) => (
              <option key={f.id} value={f.id}>
                {f.fullName}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
          >
            <option value="all">Semua Status</option>
            <option value="hadir">Hadir</option>
            <option value="izin">Izin</option>
            <option value="sakit">Sakit</option>
            <option value="alpha">Alpha</option>
            <option value="belum">Belum Presensi</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={MapPin}
            title="Belum ada data absensi"
            description="Lakukan plotting peserta pada sesi Induksi terlebih dahulu agar daftar presensi muncul di sini."
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-left">Peserta</th>
                  <th className="px-4 py-3 text-left">Sesi &amp; Mode</th>
                  <th className="px-4 py-3 text-left">Fasilitator</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-left">Info GPS / Catatan</th>
                  <th className="px-4 py-3 text-left">Waktu (WIB)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filtered.map((r) => (
                  <tr key={r.key} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{r.peserta.fullName}</p>
                      <p className="text-xs text-slate-500 tabular-nums">{r.peserta.accountNo}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-bold text-brand-700">{r.induksi.code}</p>
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                        {r.induksi.attendanceMode === 'gps' ? (
                          <MapPin className="w-3 h-3" />
                        ) : (
                          <UserCheck className="w-3 h-3" />
                        )}
                        {r.induksi.attendanceMode === 'gps' ? 'Presensi Mandiri' : 'Oleh Fasilitator'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                      {r.fasilitator?.fullName || '-'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        tone={
                          r.status === 'hadir'
                            ? 'brand'
                            : r.status === 'izin'
                            ? 'info'
                            : r.status === 'sakit'
                            ? 'warning'
                            : r.status === 'alpha'
                            ? 'danger'
                            : 'neutral'
                        }
                      >
                        {r.status === 'belum' ? 'BELUM PRESENSI' : r.status.toUpperCase()}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {r.att?.distanceM !== undefined ? (
                        <span className="block font-semibold tabular-nums">
                          {r.att.distanceM} m (
                          {r.att.isWithinRadius ? 'Dalam Radius' : 'Luar Radius'})
                        </span>
                      ) : null}
                      <span>{r.att?.note || '-'}</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {r.att ? formatDateTimeID(r.att.recordedAt) : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
