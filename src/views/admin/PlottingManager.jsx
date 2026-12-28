import React, { useMemo, useState } from 'react';
import {
  UserPlus,
  Trash2,
  Search,
  CheckSquare,
  Square,
  FolderCheck,
  Users,
  Crown,
  Download,
  UploadCloud,
  FileSpreadsheet,
  AlertTriangle,
  CheckCircle2,
  Pencil,
  Video,
  ExternalLink,
  CalendarDays,
} from 'lucide-react';
import { formatDateTimeID } from '../../utils/geo.js';
import { getInduksiScheduleParts } from '../../utils/templateParser.js';
import { useApp } from '../../context/AppContext.jsx';
import {
  downloadPlottingTemplateXlsx,
  exportPlottingToXlsx,
  parsePlottingXlsx,
} from '../../utils/excelHelper.js';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';

export function PlottingManager() {
  const {
    data,
    assignPlotting,
    updatePlottingMeta,
    updateFacilitatorPlottingMeta,
    removePlotting,
    setKetuaKelas,
    importPlottingBatch,
    pushToast,
  } = useApp();
  const [selectedInduksiId, setSelectedInduksiId] = useState(data.induksiList[0]?.id || '');
  const fasilitatorList = useMemo(
    () => data.users.filter((u) => u.role === 'fasilitator'),
    [data.users]
  );
  const pesertaList = useMemo(
    () => data.users.filter((u) => u.role === 'peserta'),
    [data.users]
  );
  const [selectedFasilitatorId, setSelectedFasilitatorId] = useState(fasilitatorList[0]?.id || '');
  const [selectedPesertaIds, setSelectedPesertaIds] = useState([]);
  const [query, setQuery] = useState('');
  const [importPreview, setImportPreview] = useState([]);
  const [importFileName, setImportFileName] = useState('');
  const [bulkMeta, setBulkMeta] = useState({
    namaKelas: '',
    linkZoom: '',
    idZoom: '',
    passwordZoom: '',
  });
  const [editPlotModal, setEditPlotModal] = useState(null);
  const [editPlotForm, setEditPlotForm] = useState({
    namaKelas: '',
    linkZoom: '',
    idZoom: '',
    passwordZoom: '',
  });
  const [editFasModal, setEditFasModal] = useState(null);
  const [editFasForm, setEditFasForm] = useState({
    namaKelas: '',
    linkZoom: '',
    idZoom: '',
    passwordZoom: '',
  });

  const sessionPlots = useMemo(
    () => data.plotting.filter((p) => p.induksiId === selectedInduksiId),
    [data.plotting, selectedInduksiId]
  );

  const plotMap = useMemo(() => {
    const map = new Map();
    sessionPlots.forEach((p) => map.set(p.participantId, p.facilitatorId));
    return map;
  }, [sessionPlots]);

  const plotObjMap = useMemo(() => {
    const map = new Map();
    sessionPlots.forEach((p) => map.set(p.participantId, p));
    return map;
  }, [sessionPlots]);

  const userMap = useMemo(() => new Map(data.users.map((u) => [u.id, u])), [data.users]);

  const filteredPeserta = useMemo(() => {
    if (!query.trim()) return pesertaList;
    const q = query.trim().toLowerCase();
    return pesertaList.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q) ||
        p.accountNo.toLowerCase().includes(q) ||
        p.prodi.toLowerCase().includes(q)
    );
  }, [pesertaList, query]);

  const togglePeserta = (id) => {
    setSelectedPesertaIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBulkAssign = () => {
    if (!selectedInduksiId || !selectedFasilitatorId || selectedPesertaIds.length === 0) return;
    const extras = {};
    if (bulkMeta.namaKelas.trim()) extras.namaKelas = bulkMeta.namaKelas.trim();
    if (bulkMeta.linkZoom.trim()) extras.linkZoom = bulkMeta.linkZoom.trim();
    if (bulkMeta.idZoom.trim()) extras.idZoom = bulkMeta.idZoom.trim();
    if (bulkMeta.passwordZoom.trim()) extras.passwordZoom = bulkMeta.passwordZoom.trim();
    assignPlotting(selectedInduksiId, selectedFasilitatorId, selectedPesertaIds, extras);
    setSelectedPesertaIds([]);
  };

  const openEditPlot = (peserta, plotObj) => {
    setEditPlotModal({ peserta, plotObj });
    const legacyStart =
      plotObj?.execDate && plotObj?.execStartTime
        ? `${plotObj.execDate}T${plotObj.execStartTime}`
        : plotObj?.execDate
        ? `${plotObj.execDate}T08:00`
        : '';
    const legacyEnd =
      plotObj?.execDate && plotObj?.execEndTime
        ? `${plotObj.execDate}T${plotObj.execEndTime}`
        : plotObj?.execDate
        ? `${plotObj.execDate}T16:00`
        : '';
    setEditPlotForm({
      namaKelas: plotObj?.namaKelas || peserta?.kelas || '',
      linkZoom: plotObj?.linkZoom || '',
      idZoom: plotObj?.idZoom || '',
      passwordZoom: plotObj?.passwordZoom || '',
      execStartAt: plotObj?.execStartAt ? String(plotObj.execStartAt).slice(0, 16) : legacyStart,
      execEndAt: plotObj?.execEndAt ? String(plotObj.execEndAt).slice(0, 16) : legacyEnd,
    });
  };

  const handleSaveEditPlot = (e) => {
    e.preventDefault();
    if (!editPlotModal?.peserta) return;
    const ok = updatePlottingMeta(selectedInduksiId, editPlotModal.peserta.id, editPlotForm);
    if (ok) setEditPlotModal(null);
  };

  const openEditFas = (fas, fasPlots, classNames, zoomPlot) => {
    setEditFasModal(fas);
    const schedPlot = fasPlots.find(
      (p) => p.execStartAt || p.execEndAt || p.execDate || p.execStartTime || p.execEndTime
    );
    const legacyStart =
      schedPlot?.execDate && schedPlot?.execStartTime
        ? `${schedPlot.execDate}T${schedPlot.execStartTime}`
        : schedPlot?.execDate
        ? `${schedPlot.execDate}T08:00`
        : '';
    const legacyEnd =
      schedPlot?.execDate && schedPlot?.execEndTime
        ? `${schedPlot.execDate}T${schedPlot.execEndTime}`
        : schedPlot?.execDate
        ? `${schedPlot.execDate}T16:00`
        : '';
    setEditFasForm({
      namaKelas: classNames[0] || '',
      linkZoom: zoomPlot?.linkZoom || '',
      idZoom: zoomPlot?.idZoom || '',
      passwordZoom: zoomPlot?.passwordZoom || '',
      execStartAt: schedPlot?.execStartAt ? String(schedPlot.execStartAt).slice(0, 16) : legacyStart,
      execEndAt: schedPlot?.execEndAt ? String(schedPlot.execEndAt).slice(0, 16) : legacyEnd,
    });
  };

  const handleSaveEditFas = (e) => {
    e.preventDefault();
    if (!editFasModal) return;
    const ok = updateFacilitatorPlottingMeta(
      selectedInduksiId,
      editFasModal.id,
      editFasForm
    );
    if (ok) setEditFasModal(null);
  };

  const currentInduksi = data.induksiList.find((i) => i.id === selectedInduksiId);

  const handleUploadPlotting = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parsePlottingXlsx(file, {
        induksiList: data.induksiList,
        facilitators: fasilitatorList,
        participants: pesertaList,
        fallbackInduksiId: selectedInduksiId,
      });
      if (parsed.length === 0) {
        pushToast('File Excel plotting kosong atau format kolom tidak sesuai.', 'warning');
      } else {
        setImportPreview(parsed);
        setImportFileName(file.name);
      }
    } catch (err) {
      pushToast(`Gagal membaca file Excel: ${err.message}`, 'warning');
    }
    e.target.value = '';
  };

  if (data.induksiList.length === 0 || fasilitatorList.length === 0 || pesertaList.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Plotting Dosen &amp; Peserta</h2>
          <p className="text-sm text-slate-500">
            Tentukan siapa yang mendampingi setiap peserta pada masing-masing sesi Induksi.
          </p>
        </div>
        <EmptyState
          icon={Users}
          title="Prasyarat plotting belum lengkap"
          description={`Saat ini tersedia: ${fasilitatorList.length} Dosen, ${pesertaList.length} Peserta, dan ${data.induksiList.length} Sesi Induksi. Buat akun Dosen, impor data peserta, dan buat minimal 1 sesi Induksi terlebih dahulu.`}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Plotting Dosen &amp; Peserta</h2>
          <p className="text-sm text-slate-500">
            Plot manual atau gunakan <strong>Template Excel (.xlsx)</strong> yang tertanam Kode Induksi &amp; Kode Dosen dari sistem.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedInduksiId}
            onChange={(e) => {
              setSelectedInduksiId(e.target.value);
              setSelectedPesertaIds([]);
            }}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-800 shadow-card"
          >
            {data.induksiList.map((ind) => (
              <option key={ind.id} value={ind.id}>
                {ind.code} — {ind.title}
              </option>
            ))}
          </select>
          <Button
            variant="secondary"
            size="sm"
            icon={Download}
            onClick={() =>
              downloadPlottingTemplateXlsx({
                selectedInduksi: currentInduksi,
                induksiList: data.induksiList,
                facilitators: fasilitatorList,
                participants: pesertaList,
                existingPlotting: data.plotting,
                ketuaKelasByInduksi: data.ketuaKelasByInduksi,
              })
            }
          >
            Template .xlsx
          </Button>
          <label className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 text-xs font-semibold rounded-xl border border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100 cursor-pointer transition-colors">
            <UploadCloud className="w-4 h-4" />
            Import .xlsx
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleUploadPlotting}
              className="hidden"
            />
          </label>
          <Button
            variant="secondary"
            size="sm"
            icon={FileSpreadsheet}
            disabled={sessionPlots.length === 0}
            onClick={() =>
              exportPlottingToXlsx({
                selectedInduksi: currentInduksi,
                plotting: data.plotting,
                users: data.users,
                ketuaKelasByInduksi: data.ketuaKelasByInduksi,
              })
            }
          >
            Export .xlsx
          </Button>
        </div>
      </div>

      {/* Ringkasan per Dosen */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {fasilitatorList.map((fas) => {
          const fasPlots = sessionPlots.filter((p) => p.facilitatorId === fas.id);
          const assignedCount = fasPlots.length;
          const classNames = Array.from(
            new Set(
              fasPlots
                .map((p) => p.namaKelas || userMap.get(p.participantId)?.kelas || '')
                .filter(Boolean)
            )
          );
          const zoomPlot = fasPlots.find((p) => p.linkZoom || p.idZoom || p.passwordZoom);
          const schedPlot = fasPlots.find(
            (p) => p.execStartAt || p.execEndAt || p.execDate || p.execStartTime || p.execEndTime
          );
          const customPelaksanaan =
            schedPlot?.execStartAt || schedPlot?.execEndAt
              ? `${schedPlot.execStartAt ? formatDateTimeID(schedPlot.execStartAt) : '-'} — ${
                  schedPlot.execEndAt ? formatDateTimeID(schedPlot.execEndAt) : '-'
                }`
              : schedPlot?.execDate
              ? `${getInduksiScheduleParts(`${schedPlot.execDate}T08:00:00+07:00`).hariTanggal}${
                  schedPlot.execStartTime || schedPlot.execEndTime
                    ? ` (${schedPlot.execStartTime || '-'} - ${schedPlot.execEndTime || '-'} WIB)`
                    : ''
                }`
              : '';
          const pelaksanaanText =
            customPelaksanaan ||
            (currentInduksi?.startAt
              ? `${formatDateTimeID(currentInduksi.startAt)}${
                  currentInduksi?.endAt ? ` — ${formatDateTimeID(currentInduksi.endAt)}` : ''
                }`
              : '-');

          return (
            <Card key={fas.id} className="space-y-3" padding="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-sky-700 uppercase">Dosen</p>
                  <p className="text-sm font-bold text-slate-900 truncate mt-0.5">{fas.fullName}</p>
                  <p className="text-xs text-slate-500 truncate">{fas.accountNo}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Badge tone="info">{assignedCount} Peserta</Badge>
                  <button
                    type="button"
                    disabled={assignedCount === 0}
                    onClick={() => openEditFas(fas, fasPlots, classNames, zoomPlot)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:border-brand-300 hover:text-brand-700 disabled:opacity-40 transition-colors"
                    title={
                      assignedCount === 0
                        ? 'Plot peserta terlebih dahulu untuk mengedit kelas & Zoom'
                        : 'Edit Kelas & Zoom untuk Dosen ini secara manual'
                    }
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 pt-2.5 border-t border-slate-100 text-xs">
                <div className="truncate">
                  <span className="text-slate-500 font-medium">Kelas: </span>
                  <span className="font-semibold text-slate-800">
                    {classNames.length > 0 ? classNames.join(', ') : '-'}
                  </span>
                </div>
                <div className="truncate">
                  <span className="text-slate-500 font-medium">Link Zoom: </span>
                  {zoomPlot?.linkZoom ? (
                    <a
                      href={zoomPlot.linkZoom}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline"
                    >
                      Buka Link
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    <span className="font-semibold text-slate-800">-</span>
                  )}
                </div>
                <div className="truncate">
                  <span className="text-slate-500 font-medium">ID Zoom: </span>
                  <span className="font-semibold tabular-nums text-slate-800">
                    {zoomPlot?.idZoom || '-'}
                  </span>
                </div>
                <div className="truncate">
                  <span className="text-slate-500 font-medium">Password Zoom: </span>
                  <span className="font-semibold tabular-nums text-slate-800">
                    {zoomPlot?.passwordZoom || '-'}
                  </span>
                </div>
                <div className="sm:col-span-2 truncate flex items-center gap-1 text-[11px] text-slate-500 pt-0.5">
                  <CalendarDays className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="font-medium">Pelaksanaan:</span>
                  <span className="font-semibold text-slate-700 truncate">{pelaksanaanText}</span>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Bulk Assign Toolbar */}
      <Card className="space-y-4">
        <CardHeader
          title={`Daftar Plotting — ${currentInduksi?.code || ''}`}
          description="Centang peserta untuk memplotting atau memindahkan ke Dosen tujuan."
        />

        <div className="flex flex-col lg:flex-row gap-3 lg:items-center justify-between p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari nama, nomor akun, atau bidang studi..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full h-10 pl-9 pr-3 text-sm rounded-xl border border-slate-200 bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedFasilitatorId}
              onChange={(e) => setSelectedFasilitatorId(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800"
            >
              {fasilitatorList.map((f) => (
                <option key={f.id} value={f.id}>
                  Plot ke: {f.fullName}
                </option>
              ))}
            </select>
            <Button
              icon={UserPlus}
              disabled={selectedPesertaIds.length === 0}
              onClick={handleBulkAssign}
            >
              Simpan Plotting ({selectedPesertaIds.length})
            </Button>
          </div>
        </div>

        {/* Opsional: Set Nama Kelas & Info Zoom saat Bulk Plotting */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 p-3 rounded-2xl bg-slate-50/70 border border-dashed border-slate-200">
          <input
            type="text"
            placeholder="Nama Kelas (Opsional)"
            value={bulkMeta.namaKelas}
            onChange={(e) => setBulkMeta((m) => ({ ...m, namaKelas: e.target.value }))}
            className="h-9 px-3 text-xs rounded-xl border border-slate-200 bg-white"
          />
          <input
            type="text"
            placeholder="Link Zoom (Opsional)"
            value={bulkMeta.linkZoom}
            onChange={(e) => setBulkMeta((m) => ({ ...m, linkZoom: e.target.value }))}
            className="h-9 px-3 text-xs rounded-xl border border-slate-200 bg-white"
          />
          <input
            type="text"
            placeholder="ID Zoom (Opsional)"
            value={bulkMeta.idZoom}
            onChange={(e) => setBulkMeta((m) => ({ ...m, idZoom: e.target.value }))}
            className="h-9 px-3 text-xs rounded-xl border border-slate-200 bg-white"
          />
          <input
            type="text"
            placeholder="Password Zoom (Opsional)"
            value={bulkMeta.passwordZoom}
            onChange={(e) => setBulkMeta((m) => ({ ...m, passwordZoom: e.target.value }))}
            className="h-9 px-3 text-xs rounded-xl border border-slate-200 bg-white"
          />
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left w-12">Pilih</th>
                <th className="px-4 py-3 text-left">Nomor Akun</th>
                <th className="px-4 py-3 text-left">Nama Peserta</th>
                <th className="px-4 py-3 text-left">Bidang Studi</th>
                <th className="px-4 py-3 text-left">Nama Kelas</th>
                <th className="px-4 py-3 text-left">Info Zoom</th>
                <th className="px-4 py-3 text-left">Dosen Pendamping</th>
                <th className="px-4 py-3 text-left">Peran Kelas (BA)</th>
                <th className="px-4 py-3 text-left">Folder Drive</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filteredPeserta.map((p) => {
                const plotObj = plotObjMap.get(p.id);
                const fasId = plotObj?.facilitatorId;
                const fas = fasId ? userMap.get(fasId) : null;
                const checked = selectedPesertaIds.includes(p.id);
                const isKetua = data.ketuaKelasByInduksi?.[selectedInduksiId] === p.id;
                const kelasDisplay = plotObj?.namaKelas || p.kelas || '-';
                const hasZoom = Boolean(plotObj?.linkZoom || plotObj?.idZoom || plotObj?.passwordZoom);
                return (
                  <tr key={p.id} className={checked ? 'bg-brand-50/40' : 'hover:bg-slate-50/70'}>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => togglePeserta(p.id)}
                        className="text-slate-500 hover:text-brand-700"
                        aria-label={`Pilih ${p.fullName}`}
                      >
                        {checked ? (
                          <CheckSquare className="w-5 h-5 text-brand-700" />
                        ) : (
                          <Square className="w-5 h-5" />
                        )}
                      </button>
                    </td>
                    <td className="px-4 py-3 font-semibold tabular-nums text-slate-700">
                      {p.accountNo}
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900">{p.fullName}</td>
                    <td className="px-4 py-3 text-slate-600">{p.prodi}</td>
                    <td className="px-4 py-3 text-slate-700 font-medium">{kelasDisplay}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {hasZoom ? (
                        <div className="space-y-0.5">
                          {plotObj?.linkZoom ? (
                            <a
                              href={plotObj.linkZoom}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline"
                            >
                              <Video className="w-3 h-3" />
                              Link Zoom
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          ) : (
                            <span className="text-slate-400">Link: -</span>
                          )}
                          <p className="tabular-nums text-[11px] text-slate-500">
                            ID: {plotObj?.idZoom || '-'} • Pass: {plotObj?.passwordZoom || '-'}
                          </p>
                        </div>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {fas ? (
                        <Badge tone="brand">{fas.fullName}</Badge>
                      ) : (
                        <Badge tone="warning">Belum Diplotting</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {fas ? (
                        <button
                          type="button"
                          onClick={() => setKetuaKelas(selectedInduksiId, isKetua ? null : p.id)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold border transition-all ${
                            isKetua
                              ? 'bg-amber-50 border-amber-300 text-amber-800 shadow-card'
                              : 'bg-white border-slate-200 text-slate-500 hover:border-brand-300 hover:text-brand-700'
                          }`}
                        >
                          <Crown className="w-3.5 h-3.5" />
                          {isKetua ? 'Ketua Kelas' : 'Jadikan Ketua'}
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {fas ? (
                        <span className="inline-flex items-center gap-1 text-brand-800 font-medium">
                          <FolderCheck className="w-3.5 h-3.5" />
                          Siap
                        </span>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {fas ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditPlot(p, plotObj)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-brand-700 hover:bg-brand-50 transition-colors"
                            title="Edit Nama Kelas & Info Zoom"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removePlotting(selectedInduksiId, p.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            title="Hapus dari sesi ini"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          variant="soft"
                          onClick={() =>
                            assignPlotting(selectedInduksiId, selectedFasilitatorId, [p.id], {
                              namaKelas: bulkMeta.namaKelas.trim() || p.kelas || '',
                              linkZoom: bulkMeta.linkZoom.trim(),
                              idZoom: bulkMeta.idZoom.trim(),
                              passwordZoom: bulkMeta.passwordZoom.trim(),
                            })
                          }
                        >
                          Plot
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Modal Edit Nama Kelas & Info Zoom */}
      <Modal
        open={Boolean(editPlotModal)}
        onClose={() => setEditPlotModal(null)}
        title={`Edit Kelas & Zoom — ${editPlotModal?.peserta?.fullName || ''}`}
        description={`Sesi: ${currentInduksi?.code || ''} • Seluruh kolom bersifat opsional.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditPlotModal(null)}>
              Batal
            </Button>
            <Button type="submit" form="edit-plot-meta-form">
              Simpan Perubahan
            </Button>
          </>
        }
      >
        <form id="edit-plot-meta-form" onSubmit={handleSaveEditPlot} className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Nama Kelas (Opsional)
            </label>
            <input
              type="text"
              placeholder="Contoh: PAI-A / Kelas 1"
              value={editPlotForm.namaKelas}
              onChange={(e) => setEditPlotForm((f) => ({ ...f, namaKelas: e.target.value }))}
              className="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Link Zoom (Opsional)
            </label>
            <input
              type="text"
              placeholder="https://zoom.us/j/..."
              value={editPlotForm.linkZoom}
              onChange={(e) => setEditPlotForm((f) => ({ ...f, linkZoom: e.target.value }))}
              className="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                ID Zoom (Opsional)
              </label>
              <input
                type="text"
                placeholder="123 456 7890"
                value={editPlotForm.idZoom}
                onChange={(e) => setEditPlotForm((f) => ({ ...f, idZoom: e.target.value }))}
                className="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Password Zoom (Opsional)
              </label>
              <input
                type="text"
                placeholder="ppg2026"
                value={editPlotForm.passwordZoom}
                onChange={(e) => setEditPlotForm((f) => ({ ...f, passwordZoom: e.target.value }))}
                className="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 space-y-3">
            <p className="text-xs font-extrabold text-slate-700">
              Rentang Waktu Pelaksanaan &amp; Batas Tugas Mahasiswa (Opsional)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tanggal &amp; Waktu Mulai
                </label>
                <input
                  type="datetime-local"
                  min={(currentInduksi?.startAt || '').slice(0, 16) || undefined}
                  max={(currentInduksi?.endAt || '').slice(0, 16) || undefined}
                  value={editPlotForm.execStartAt || ''}
                  onChange={(e) => setEditPlotForm((f) => ({ ...f, execStartAt: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs sm:text-sm"
                />
                {editPlotForm.execStartAt ? (
                  <p className="text-[11px] text-brand-700 font-semibold mt-1">
                    {formatDateTimeID(editPlotForm.execStartAt)}
                  </p>
                ) : null}
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tanggal &amp; Waktu Berakhir (Deadline Tugas)
                </label>
                <input
                  type="datetime-local"
                  min={
                    editPlotForm.execStartAt ||
                    (currentInduksi?.startAt || '').slice(0, 16) ||
                    undefined
                  }
                  max={(currentInduksi?.endAt || '').slice(0, 16) || undefined}
                  value={editPlotForm.execEndAt || ''}
                  onChange={(e) => setEditPlotForm((f) => ({ ...f, execEndAt: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs sm:text-sm"
                />
                {editPlotForm.execEndAt ? (
                  <p className="text-[11px] text-brand-700 font-semibold mt-1">
                    {formatDateTimeID(editPlotForm.execEndAt)}
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </form>
      </Modal>

      {/* Modal Edit Kelas & Zoom Manual per Dosen */}
      <Modal
        open={Boolean(editFasModal)}
        onClose={() => setEditFasModal(null)}
        title={`Edit Kelas & Zoom Dosen — ${editFasModal?.fullName || ''}`}
        description={`Berlaku untuk seluruh peserta bimbingan Dosen ini pada sesi ${currentInduksi?.code || ''}.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditFasModal(null)}>
              Batal
            </Button>
            <Button type="submit" form="edit-fas-meta-form">
              Simpan untuk Semua Peserta Dosen Ini
            </Button>
          </>
        }
      >
        <form id="edit-fas-meta-form" onSubmit={handleSaveEditFas} className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Nama Kelas (Opsional)
            </label>
            <input
              type="text"
              placeholder="Contoh: PAI-A / Akidah Akhlak 1"
              value={editFasForm.namaKelas}
              onChange={(e) => setEditFasForm((f) => ({ ...f, namaKelas: e.target.value }))}
              className="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Link Zoom (Opsional)
            </label>
            <input
              type="text"
              placeholder="https://zoom.us/j/..."
              value={editFasForm.linkZoom}
              onChange={(e) => setEditFasForm((f) => ({ ...f, linkZoom: e.target.value }))}
              className="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                ID Zoom (Opsional)
              </label>
              <input
                type="text"
                placeholder="123 456 7890"
                value={editFasForm.idZoom}
                onChange={(e) => setEditFasForm((f) => ({ ...f, idZoom: e.target.value }))}
                className="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Password Zoom (Opsional)
              </label>
              <input
                type="text"
                placeholder="ppg2026"
                value={editFasForm.passwordZoom}
                onChange={(e) => setEditFasForm((f) => ({ ...f, passwordZoom: e.target.value }))}
                className="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 space-y-3">
            <p className="text-xs font-extrabold text-slate-700">
              Rentang Waktu Pelaksanaan &amp; Acuan Batas Tugas Mahasiswa (Opsional)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tanggal &amp; Waktu Mulai
                </label>
                <input
                  type="datetime-local"
                  min={(currentInduksi?.startAt || '').slice(0, 16) || undefined}
                  max={(currentInduksi?.endAt || '').slice(0, 16) || undefined}
                  value={editFasForm.execStartAt || ''}
                  onChange={(e) => setEditFasForm((f) => ({ ...f, execStartAt: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs sm:text-sm"
                />
                {editFasForm.execStartAt ? (
                  <p className="text-[11px] text-brand-700 font-semibold mt-1">
                    {formatDateTimeID(editFasForm.execStartAt)}
                  </p>
                ) : null}
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tanggal &amp; Waktu Berakhir (Deadline Tugas)
                </label>
                <input
                  type="datetime-local"
                  min={
                    editFasForm.execStartAt ||
                    (currentInduksi?.startAt || '').slice(0, 16) ||
                    undefined
                  }
                  max={(currentInduksi?.endAt || '').slice(0, 16) || undefined}
                  value={editFasForm.execEndAt || ''}
                  onChange={(e) => setEditFasForm((f) => ({ ...f, execEndAt: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs sm:text-sm"
                />
                {editFasForm.execEndAt ? (
                  <p className="text-[11px] text-brand-700 font-semibold mt-1">
                    {formatDateTimeID(editFasForm.execEndAt)}
                  </p>
                ) : null}
              </div>
            </div>
            {!editFasForm.execStartAt && !editFasForm.execEndAt ? (
              <p className="text-[11px] text-slate-500">
                Kosongkan untuk tetap mengikuti durasi bawaan sesi/tugas.
              </p>
            ) : null}
          </div>
        </form>
      </Modal>

      {/* Modal Preview & Validasi Trigger Import Excel Plotting */}
      {(() => {
        const validRows = importPreview.filter((r) => r.valid);
        const invalidRows = importPreview.filter((r) => !r.valid);
        return (
          <Modal
            open={importPreview.length > 0}
            onClose={() => setImportPreview([])}
            title={`Validasi Import Plotting (${importFileName})`}
            description={`Validasi otomatis terhadap Trigger Induksi, Kode Dosen, dan Nomor Akun Peserta.`}
            size="2xl"
            footer={
              <>
                <Button variant="secondary" onClick={() => setImportPreview([])}>
                  Batal
                </Button>
                <Button
                  icon={UploadCloud}
                  disabled={validRows.length === 0}
                  onClick={() => {
                    importPlottingBatch(validRows);
                    setImportPreview([]);
                  }}
                >
                  Simpan {validRows.length} Plotting Valid
                </Button>
              </>
            }
          >
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Badge tone="brand" icon={CheckCircle2}>
                  {validRows.length} Baris Valid
                </Badge>
                {invalidRows.length > 0 ? (
                  <Badge tone="danger" icon={AlertTriangle}>
                    {invalidRows.length} Baris Perlu Perbaikan (Dilewati)
                  </Badge>
                ) : null}
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2.5 text-left">Baris</th>
                      <th className="px-3 py-2.5 text-left">Induksi (Trigger)</th>
                      <th className="px-3 py-2.5 text-left">Peserta</th>
                      <th className="px-3 py-2.5 text-left">Fasilitator (Trigger)</th>
                      <th className="px-3 py-2.5 text-left">Kelas &amp; Zoom</th>
                      <th className="px-3 py-2.5 text-left">Peran</th>
                      <th className="px-3 py-2.5 text-left">Status Validasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {importPreview.map((r) => (
                      <tr key={r.rowNumber} className={r.valid ? '' : 'bg-rose-50/50'}>
                        <td className="px-3 py-2 tabular-nums text-slate-500">#{r.rowNumber}</td>
                        <td className="px-3 py-2 font-bold text-slate-800">
                          {r.matchedInduksi?.code || r.induksiKey}
                        </td>
                        <td className="px-3 py-2">
                          <span className="font-bold tabular-nums">{r.pesertaAcc}</span>
                          {r.matchedPeserta ? (
                            <span className="text-slate-500 block">{r.matchedPeserta.fullName}</span>
                          ) : null}
                        </td>
                        <td className="px-3 py-2">
                          <span className="font-bold tabular-nums">{r.fasKey}</span>
                          {r.matchedFas ? (
                            <span className="text-slate-500 block">{r.matchedFas.fullName}</span>
                          ) : null}
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          <span className="font-semibold text-slate-800 block">
                            {r.namaKelas || '-'}
                          </span>
                          <span className="text-[11px] text-slate-500 block">
                            ID: {r.idZoom || '-'} • Pass: {r.passwordZoom || '-'}
                          </span>
                          <span className="text-[11px] text-slate-500 block">
                            {r.execStartAt || r.execEndAt
                              ? `${(r.execStartAt || '-').replace('T', ' ')} s/d ${(r.execEndAt || '-').replace('T', ' ')}`
                              : r.execDate
                              ? `${r.execDate} (${r.execStartTime || '-'} - ${r.execEndTime || '-'})`
                              : '-'}
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          {r.isKetuaKelas ? <Badge tone="warning">Ketua Kelas</Badge> : 'Peserta'}
                        </td>
                        <td className="px-3 py-2">
                          {r.valid ? (
                            <Badge tone="brand">Siap Diimpor</Badge>
                          ) : (
                            <span className="text-rose-700 font-semibold">{r.errorText}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </Modal>
        );
      })()}
    </div>
  );
}
