import React, { useMemo, useState } from 'react';
import { FileText, Mail, Eye, Printer, Search, CheckCircle2, Users } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { getEffectiveBAConfig } from '../../utils/templateParser.js';
import { formatDateTimeID } from '../../utils/geo.js';
import { StatCard } from '../../components/ui/StatCard.jsx';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { BeritaAcaraDocument } from '../../components/ui/BeritaAcaraDocument.jsx';

export function AdminBAMonitoring() {
  const { data } = useApp();
  const [filterInduksi, setFilterInduksi] = useState('all');
  const [filterFasilitator, setFilterFasilitator] = useState('all');
  const [query, setQuery] = useState('');
  const [previewBA, setPreviewBA] = useState(null);

  const facilitators = useMemo(
    () => data.users.filter((u) => u.role === 'fasilitator'),
    [data.users]
  );

  const emailOutbox = data.emailOutbox || [];

  const filteredBAs = useMemo(() => {
    return data.beritaAcara.filter((ba) => {
      if (filterInduksi !== 'all' && ba.induksiId !== filterInduksi) return false;
      if (filterFasilitator !== 'all') {
        const fasName = facilitators.find((f) => f.id === filterFasilitator)?.fullName;
        if (
          ba.facilitatorId !== filterFasilitator &&
          ba.autoSnapshot?.facilitatorName !== fasName
        ) {
          return false;
        }
      }
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const hay = `${ba.docNumber} ${ba.autoSnapshot?.induksiCode} ${ba.autoSnapshot?.facilitatorName} ${ba.autoSnapshot?.ketuaKelasName} ${ba.autoSnapshot?.reporterName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.beritaAcara, filterInduksi, filterFasilitator, query, facilitators]);

  const sentEmailCount = emailOutbox.filter((e) => e.status === 'sent').length;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-extrabold text-slate-900">
          Monitoring &amp; Rekap Berita Acara
        </h2>
        <p className="text-sm text-slate-500">
          Rekap seluruh Berita Acara yang sudah terbit dari kelas &amp; fasilitator mana saja, beserta status pengiriman otomatis ke email Fasilitator.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Total Berita Acara Terbit"
          value={data.beritaAcara.length}
          icon={FileText}
          tone="brand"
        />
        <StatCard
          label="Terkirim ke Email Fasilitator"
          value={sentEmailCount}
          helper={`${emailOutbox.length} total log email`}
          icon={Mail}
          tone="info"
          delay={0.05}
        />
        <StatCard
          label="Fasilitator Terdaftar"
          value={facilitators.length}
          icon={Users}
          tone="neutral"
          delay={0.1}
        />
      </div>

      <Card className="space-y-4">
        <CardHeader
          title={`Rekap Berita Acara (${filteredBAs.length})`}
          description="Menampilkan kelas/kelompok, fasilitator pendamping, pembuat BA, serta status email notifikasi."
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari nomor surat, fasilitator, kelas..."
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
            <option value="all">Semua Fasilitator</option>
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
        </div>

        {filteredBAs.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="Belum ada Berita Acara terbit"
            description="Setelah Fasilitator atau Ketua Kelas menerbitkan Berita Acara, rekapnya tampil di sini dan otomatis dikirim ke email Fasilitator."
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-left">Nomor &amp; Sesi</th>
                  <th className="px-4 py-3 text-left">Fasilitator &amp; Ketua Kelas</th>
                  <th className="px-4 py-3 text-left">Pembuat BA</th>
                  <th className="px-4 py-3 text-left">Kehadiran</th>
                  <th className="px-4 py-3 text-left">Email ke Fasilitator</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredBAs.map((ba) => {
                  const mailLog = emailOutbox.find((m) => m.baId === ba.id);
                  return (
                    <tr key={ba.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900 tabular-nums text-xs">
                          {ba.docNumber}
                        </p>
                        <p className="text-xs text-brand-700 font-semibold mt-0.5">
                          {ba.autoSnapshot?.induksiCode} • {formatDateTimeID(ba.signedAt)}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-xs font-bold text-slate-900">
                          Fasilitator: {ba.autoSnapshot?.facilitatorName || '-'}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Ketua Kelas: {ba.autoSnapshot?.ketuaKelasName || '-'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={ba.reporterRole === 'Ketua Kelas' ? 'warning' : 'info'}>
                          {ba.reporterRole || 'Fasilitator'}
                        </Badge>
                        <p className="text-[11px] text-slate-500 mt-1">
                          {ba.autoSnapshot?.reporterName || '-'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs font-bold tabular-nums text-slate-800">
                        {ba.autoSnapshot?.hadir ?? 0} / {ba.autoSnapshot?.totalPeserta ?? 0} hadir
                      </td>
                      <td className="px-4 py-3">
                        {mailLog ? (
                          <div className="space-y-0.5">
                            <Badge
                              tone={mailLog.status === 'sent' ? 'brand' : 'warning'}
                              icon={CheckCircle2}
                            >
                              {mailLog.status === 'sent' ? 'Terkirim' : 'Email Kosong'}
                            </Badge>
                            <p className="text-[11px] text-slate-500 truncate max-w-[180px]">
                              {mailLog.recipientEmail}
                            </p>
                          </div>
                        ) : (
                          <Badge tone="neutral">-</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={Eye}
                          onClick={() => setPreviewBA(ba)}
                        >
                          Lihat / PDF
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

      <Modal
        open={Boolean(previewBA)}
        onClose={() => setPreviewBA(null)}
        title="Pratinjau Dokumen Berita Acara"
        size="2xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPreviewBA(null)}>
              Tutup
            </Button>
            <Button icon={Printer} onClick={() => window.print()}>
              Cetak / Simpan PDF
            </Button>
          </>
        }
      >
        <BeritaAcaraDocument
          template={
            previewBA?.templateSnapshot ||
            getEffectiveBAConfig(data, previewBA?.induksiId).template
          }
          beritaAcara={previewBA}
          verificationBaseUrl={data.siteSettings?.verificationBaseUrl}
          onOpenVerification={(docNum) => {
            setPreviewBA(null);
            window.open(`/?verify=${encodeURIComponent(docNum)}`, '_blank');
          }}
        />
      </Modal>
    </div>
  );
}
