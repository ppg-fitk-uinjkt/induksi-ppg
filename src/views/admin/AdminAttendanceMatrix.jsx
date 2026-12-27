import React, { useMemo, useState } from 'react';
import { CalendarCheck2, FileSpreadsheet, Search, Users } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { exportAttendanceMatrixXlsx } from '../../utils/excelHelper.js';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';

export function AdminAttendanceMatrix() {
  const { data } = useApp();
  const [filterFasilitator, setFilterFasilitator] = useState('all');
  const [query, setQuery] = useState('');

  const pesertaList = useMemo(
    () => data.users.filter((u) => u.role === 'peserta'),
    [data.users]
  );
  const facilitators = useMemo(
    () => data.users.filter((u) => u.role === 'fasilitator'),
    [data.users]
  );

  // Bangun matriks: setiap peserta x setiap pertemuan (Induksi 1, Induksi 2, ...)
  const matrixRows = useMemo(() => {
    return pesertaList.map((peserta) => {
      const byInduksi = {};
      let plottedCount = 0;
      let hadirCount = 0;
      const fasIds = new Set();

      data.induksiList.forEach((ind) => {
        const plot = data.plotting.find(
          (p) => p.induksiId === ind.id && p.participantId === peserta.id
        );
        if (!plot) {
          byInduksi[ind.id] = null;
          return;
        }
        plottedCount += 1;
        fasIds.add(plot.facilitatorId);
        const att = data.attendance.find(
          (a) => a.induksiId === ind.id && a.participantId === peserta.id
        );
        const status = att?.status || 'belum';
        if (status === 'hadir') hadirCount += 1;

        byInduksi[ind.id] = {
          status,
          label: status === 'belum' ? 'Belum' : status.toUpperCase(),
        };
      });

      const percent = plottedCount > 0 ? Math.round((hadirCount / plottedCount) * 100) : 0;

      return {
        peserta,
        fasIds,
        byInduksi,
        plottedCount,
        hadirCount,
        percent,
      };
    });
  }, [pesertaList, data.induksiList, data.plotting, data.attendance]);

  const filtered = useMemo(() => {
    return matrixRows.filter((row) => {
      if (filterFasilitator !== 'all' && !row.fasIds.has(filterFasilitator)) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const match =
          row.peserta.fullName.toLowerCase().includes(q) ||
          row.peserta.accountNo.toLowerCase().includes(q) ||
          (row.peserta.prodi || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [matrixRows, filterFasilitator, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Data Presensi Lengkap per Pertemuan
          </h2>
          <p className="text-sm text-slate-500">
            Matriks rekap kehadiran setiap peserta di seluruh pertemuan / sesi Induksi beserta persentase kehadiran.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          icon={FileSpreadsheet}
          disabled={filtered.length === 0 || data.induksiList.length === 0}
          onClick={() =>
            exportAttendanceMatrixXlsx({
              pesertaRows: filtered,
              induksiList: data.induksiList,
            })
          }
        >
          Export Matriks .xlsx
        </Button>
      </div>

      <Card className="space-y-4">
        <CardHeader
          title={`Rekap Kehadiran (${filtered.length} Peserta × ${data.induksiList.length} Pertemuan)`}
          description="Menampilkan status per pertemuan setiap peserta."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari peserta / prodi..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="h-9 pl-9 pr-3 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-brand-600"
                />
              </div>
              <select
                value={filterFasilitator}
                onChange={(e) => setFilterFasilitator(e.target.value)}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
              >
                <option value="all">Semua Fasilitator</option>
                {facilitators.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.fullName}
                  </option>
                ))}
              </select>
            </div>
          }
        />

        {pesertaList.length === 0 || data.induksiList.length === 0 ? (
          <EmptyState
            icon={pesertaList.length === 0 ? Users : CalendarCheck2}
            title="Data matriks belum tersedia"
            description="Pastikan sudah ada data Peserta dan minimal 1 sesi Induksi."
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-left sticky left-0 bg-slate-50 z-10">Peserta</th>
                  <th className="px-4 py-3 text-left">Prodi</th>
                  {data.induksiList.map((ind) => (
                    <th key={ind.id} className="px-4 py-3 text-center whitespace-nowrap">
                      {ind.code}
                    </th>
                  ))}
                  <th className="px-4 py-3 text-center whitespace-nowrap">Total Hadir</th>
                  <th className="px-4 py-3 text-center whitespace-nowrap">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filtered.map((row) => (
                  <tr key={row.peserta.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 sticky left-0 bg-white z-10">
                      <p className="font-bold text-slate-900 whitespace-nowrap">
                        {row.peserta.fullName}
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {row.peserta.accountNo}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {row.peserta.prodi || '-'}
                    </td>
                    {data.induksiList.map((ind) => {
                      const cell = row.byInduksi[ind.id];
                      if (!cell) {
                        return (
                          <td key={ind.id} className="px-4 py-3 text-center text-xs text-slate-300">
                            -
                          </td>
                        );
                      }
                      const tone =
                        cell.status === 'hadir'
                          ? 'brand'
                          : cell.status === 'izin'
                          ? 'info'
                          : cell.status === 'sakit'
                          ? 'warning'
                          : cell.status === 'alpha'
                          ? 'danger'
                          : 'neutral';
                      return (
                        <td key={ind.id} className="px-4 py-3 text-center">
                          <Badge tone={tone}>{cell.label}</Badge>
                        </td>
                      );
                    })}
                    <td className="px-4 py-3 text-center font-bold tabular-nums text-slate-800 whitespace-nowrap">
                      {row.hadirCount} / {row.plottedCount}
                    </td>
                    <td className="px-4 py-3 text-center font-extrabold tabular-nums text-brand-700">
                      {row.percent}%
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
