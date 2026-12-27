import React, { useMemo, useState } from 'react';
import {
  FileDown,
  FileText,
  CheckSquare,
  Square,
  Search,
  Printer,
  Layers,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { getEffectiveBAConfig } from '../../utils/templateParser.js';
import { formatDateTimeID } from '../../utils/geo.js';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { BeritaAcaraDocument } from '../../components/ui/BeritaAcaraDocument.jsx';

export function AdminBADownload() {
  const { data } = useApp();
  const [filterInduksi, setFilterInduksi] = useState('all');
  const [filterFasilitator, setFilterFasilitator] = useState('all');
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [printTargets, setPrintTargets] = useState([]);

  const facilitators = useMemo(
    () => data.users.filter((u) => u.role === 'fasilitator'),
    [data.users]
  );

  const resolveKelas = (ba) => {
    if (ba?.autoSnapshot?.kelasName && ba.autoSnapshot.kelasName !== '-') {
      return ba.autoSnapshot.kelasName;
    }
    const fasId =
      ba?.facilitatorId ||
      facilitators.find((f) => f.fullName === ba?.autoSnapshot?.facilitatorName)?.id;
    if (!fasId) return '-';
    const userMap = new Map(data.users.map((u) => [u.id, u]));
    const kelasList = Array.from(
      new Set(
        data.plotting
          .filter(
            (p) =>
              p.facilitatorId === fasId &&
              (!ba.induksiId || p.induksiId === ba.induksiId)
          )
          .map((p) => (userMap.get(p.participantId)?.kelas || '').trim())
          .filter(Boolean)
      )
    );
    return kelasList.join(', ') || '-';
  };

  const filtered = useMemo(() => {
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
        const kelasText = resolveKelas(ba);
        const hay = `${ba.docNumber} ${ba.autoSnapshot?.induksiCode} ${ba.autoSnapshot?.facilitatorName} ${ba.autoSnapshot?.ketuaKelasName} ${ba.autoSnapshot?.bidangStudi} ${kelasText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.beritaAcara, data.plotting, data.users, filterInduksi, filterFasilitator, query, facilitators]);

  const toggleOne = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleAll = () => {
    if (selectedIds.length === filtered.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map((b) => b.id));
    }
  };

  const getDirectPdfUrl = (ba) => {
    if (ba?.driveFileId) {
      return `https://drive.google.com/uc?export=download&id=${ba.driveFileId}`;
    }
    return ba?.driveUrl || '';
  };

  const triggerPdfPrint = (items) => {
    if (items.length === 0) return;
    const directItems = items.filter((b) => getDirectPdfUrl(b));
    const fallbackItems = items.filter((b) => !getDirectPdfUrl(b));

    directItems.forEach((b) => {
      const a = document.createElement('a');
      a.href = getDirectPdfUrl(b);
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.download = `${(b.docNumber || 'Berita_Acara').replace(/[^a-zA-Z0-9_-]+/g, '_')}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    });

    if (fallbackItems.length > 0) {
      setPrintTargets(fallbackItems);
      window.setTimeout(() => {
        window.print();
      }, 150);
    }
  };

  const selectedItems = filtered.filter((b) => selectedIds.includes(b.id));

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 no-print">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Unduh Berita Acara (Massal &amp; Pilihan PDF)
          </h2>
          <p className="text-sm text-slate-500">
            Centang Berita Acara pilihan atau unduh seluruhnya secara massal dalam 1 berkas PDF rapi per halaman.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            icon={Printer}
            disabled={selectedItems.length === 0}
            onClick={() => triggerPdfPrint(selectedItems)}
          >
            Unduh Pilihan PDF ({selectedItems.length})
          </Button>
          <Button
            icon={FileDown}
            disabled={filtered.length === 0}
            onClick={() => triggerPdfPrint(filtered)}
          >
            Unduh Massal PDF ({filtered.length})
          </Button>
        </div>
      </div>

      <Card className="space-y-4 no-print">
        <CardHeader
          title={`Pilih Berita Acara (${selectedItems.length} dari ${filtered.length} dipilih)`}
          description="Gunakan filter atau centang dokumen yang ingin digabung dan disimpan sebagai PDF."
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari nomor surat, dosen, kelas..."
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
            <option value="all">Semua Dosen</option>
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

        {filtered.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="Belum ada Berita Acara tersedia"
            description="Berita Acara yang sudah diterbitkan oleh Dosen / Ketua Kelas akan muncul di sini untuk diunduh dalam format PDF."
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-left w-12">
                    <button type="button" onClick={toggleAll} aria-label="Pilih semua">
                      {selectedIds.length === filtered.length && filtered.length > 0 ? (
                        <CheckSquare className="w-5 h-5 text-brand-700" />
                      ) : (
                        <Square className="w-5 h-5 text-slate-400" />
                      )}
                    </button>
                  </th>
                  <th className="px-4 py-3 text-left">Nomor &amp; Sesi</th>
                  <th className="px-4 py-3 text-left">Dosen</th>
                  <th className="px-4 py-3 text-left">Kelas</th>
                  <th className="px-4 py-3 text-left">Bidang Studi</th>
                  <th className="px-4 py-3 text-left">Tanggal Terbit (WIB)</th>
                  <th className="px-4 py-3 text-right">Unduh Satuan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filtered.map((ba) => {
                  const checked = selectedIds.includes(ba.id);
                  const induksiObj = data.induksiList.find((i) => i.id === ba.induksiId);
                  const fasObj = facilitators.find((f) => f.id === ba.facilitatorId);
                  const displayDocNum = ba.docNumber || `BA (${ba.id?.slice(-6) || '-'})`;
                  const displayIndCode = ba.autoSnapshot?.induksiCode || induksiObj?.code || '-';
                  const displayDosen = ba.autoSnapshot?.facilitatorName || fasObj?.fullName || '-';
                  const displayKelas = resolveKelas(ba);
                  const displayBidang = ba.autoSnapshot?.bidangStudi || '-';
                  return (
                    <tr key={ba.id} className={checked ? 'bg-brand-50/40' : 'hover:bg-slate-50/70'}>
                      <td className="px-4 py-3">
                        <button type="button" onClick={() => toggleOne(ba.id)}>
                          {checked ? (
                            <CheckSquare className="w-5 h-5 text-brand-700" />
                          ) : (
                            <Square className="w-5 h-5 text-slate-400" />
                          )}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900 tabular-nums text-xs">
                          {displayDocNum}
                        </p>
                        <Badge tone="brand" className="mt-1">
                          {displayIndCode}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-slate-800">
                        {displayDosen}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-brand-700">
                        {displayKelas}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {displayBidang}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 tabular-nums">
                        {formatDateTimeID(ba.signedAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="sm"
                          variant="soft"
                          icon={FileDown}
                          onClick={() => triggerPdfPrint([ba])}
                        >
                          {getDirectPdfUrl(ba) ? 'Unduh PDF Asli' : 'PDF'}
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

      {/* Area Cetak PDF (Hanya muncul rapi di preview cetak & PDF; saat normal tampil sebagai ringkasan siap cetak) */}
      {printTargets.length > 0 ? (
        <div className="space-y-6">
          <div className="flex items-center justify-between no-print">
            <Badge tone="info" icon={Layers}>
              Antrean Cetak PDF: {printTargets.length} Dokumen
            </Badge>
            <Button size="sm" variant="secondary" icon={Printer} onClick={() => window.print()}>
              Cetak / Simpan PDF Ulang
            </Button>
          </div>
          {printTargets.map((ba) => (
            <div key={ba.id} className="print-page-break">
              <BeritaAcaraDocument
                template={
                  ba.templateSnapshot || getEffectiveBAConfig(data, ba.induksiId).template
                }
                beritaAcara={ba}
                verificationBaseUrl={data.siteSettings?.verificationBaseUrl}
              />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
