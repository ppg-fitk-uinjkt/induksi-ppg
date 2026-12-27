import React, { useMemo, useState } from 'react';
import {
  Save,
  Plus,
  Trash2,
  UploadCloud,
  Link2,
  ScanText,
  FileText,
  Eye,
  PenTool,
  ArrowUp,
  ArrowDown,
  Copy,
  Database,
  Edit3,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { FIELD_TYPES } from '../../data/seedData.js';
import {
  extractGoogleDocId,
  extractPlaceholders,
  extractTextFromDocx,
  keyToLabel,
} from '../../utils/templateParser.js';
import { callGasApi, getGasUrl } from '../../utils/gasClient.js';
import { nowWibIso } from '../../utils/geo.js';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { DynamicFormRenderer } from '../../components/ui/DynamicFormRenderer.jsx';
import { BeritaAcaraDocument } from '../../components/ui/BeritaAcaraDocument.jsx';

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-100';

const DEFAULT_SIG = {
  widthPx: 160,
  heightPx: 72,
  boxWidthPx: 260,
  boxHeightPx: 124,
  behindText: true,
  opacity: 92,
  offsetY: 4,
};

// Header sistem yang saling terhubung dan tersedia untuk dipilih pada mapping {{}}
const SYSTEM_HEADER_OPTIONS = [
  { key: 'Nomor Surat', label: 'Nomor Surat (Otomatis Urutan)' },
  { key: 'Hari', label: 'Hari (Real-time WIB saat submit)' },
  { key: 'Tanggal', label: 'Tanggal (Real-time WIB saat submit)' },
  { key: 'Bulan', label: 'Bulan (Real-time WIB saat submit)' },
  { key: 'Tahun', label: 'Tahun (Real-time WIB saat submit)' },
  { key: 'Hari, Tanggal', label: 'Hari, Tanggal Lengkap (Real-time WIB)' },
  { key: 'Bidang Studi', label: 'Bidang Studi (dari Plotting Peserta)' },
  { key: 'Fasilitator', label: 'Nama Fasilitator (dari Plotting)' },
  { key: 'Nama Fasilitator', label: 'Nama Lengkap Fasilitator' },
  { key: 'Link Folder Tugas', label: 'Link Folder Tugas (Google Drive Sesi)' },
  { key: 'Link Rekaman', label: 'Link Folder Rekaman (Google Drive Sesi)' },
  { key: 'Data Presensi', label: 'Tabel Data Presensi Peserta' },
  { key: 'Data Tugas', label: 'Tabel Data Tugas & Nilai' },
  { key: 'Rekapitulasi Nilai', label: 'Tabel Rekapitulasi Nilai Rata-Rata' },
  { key: 'QR Code', label: 'QR Code Verifikasi Keabsahan' },
];

const SYSTEM_KEYS_LOWER = new Map(
  SYSTEM_HEADER_OPTIONS.map((o) => [o.key.toLowerCase(), o.key])
);

function createEmptyBAField(type = 'paragraph', tagKey = '') {
  const needsOptions = ['radio', 'checkbox', 'select'].includes(type);
  const id = `ba-f-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  return {
    id,
    tagKey: tagKey || `field_${Math.random().toString(36).slice(2, 6)}`,
    type,
    label: tagKey ? keyToLabel(tagKey) : 'Pertanyaan Berita Acara Baru',
    description: '',
    placeholder: tagKey ? `Isi nilai untuk {{${tagKey}}}...` : '',
    required: true,
    options: needsOptions ? ['Opsi 1', 'Opsi 2'] : undefined,
  };
}

export function BATemplateManager() {
  const { data, saveBATemplate, updateSiteSettings, updateInduksiPatch, pushToast } = useApp();
  const [filterInduksiId, setFilterInduksiId] = useState('all');
  const [activeStep, setActiveStep] = useState(1);

  // Gabungkan Master Template + semua Template per-Induksi
  const templateItems = useMemo(() => {
    const masterItem = {
      ...data.baTemplate,
      scopeKey: 'master',
      induksiId: 'master',
      displayCode: 'MASTER',
      displayTitle: 'Template Default Global',
    };
    const sessionItems = Object.entries(data.baTemplatesByInduksi || {}).map(([indId, tplObj]) => {
      const ind = data.induksiList.find((i) => i.id === indId);
      return {
        ...data.baTemplate,
        ...tplObj,
        scopeKey: indId,
        induksiId: indId,
        displayCode: ind?.code || indId,
        displayTitle: tplObj.title || `Berita Acara ${ind?.code || ''}`,
      };
    });
    return [masterItem, ...sessionItems];
  }, [data.baTemplate, data.baTemplatesByInduksi, data.induksiList]);

  const visibleItems = useMemo(() => {
    if (filterInduksiId === 'all') return templateItems;
    return templateItems.filter(
      (t) => t.scopeKey === 'master' || t.induksiId === filterInduksiId
    );
  }, [templateItems, filterInduksiId]);

  const [selectedKey, setSelectedKey] = useState('master');
  const [draft, setDraft] = useState(() => ({
    ...JSON.parse(JSON.stringify(data.baTemplate)),
    scopeKey: 'master',
    induksiId: 'master',
    baReporterScheme: data.siteSettings?.baReporterScheme || 'facilitator',
    signatureConfig: { ...DEFAULT_SIG, ...(data.baTemplate.signatureConfig || {}) },
    placeholderMappings: data.baTemplate.placeholderMappings || {},
  }));
  const [mirrorValues, setMirrorValues] = useState({});
  const [mirrorSigPreview, setMirrorSigPreview] = useState('');
  const [pendingFile, setPendingFile] = useState(null);
  const [generatingTemplate, setGeneratingTemplate] = useState(false);
  const [templateGenerated, setTemplateGenerated] = useState(() =>
    Boolean(data.baTemplate?.rawContent?.trim())
  );

  const loadTemplateItem = (item) => {
    const ind = data.induksiList.find((i) => i.id === item.induksiId);
    setSelectedKey(item.scopeKey);
    setPendingFile(null);
    setTemplateGenerated(Boolean(item.rawContent?.trim()));
    setDraft({
      ...JSON.parse(JSON.stringify(item)),
      baReporterScheme:
        item.scopeKey === 'master'
          ? data.siteSettings?.baReporterScheme || 'facilitator'
          : ind?.baReporterScheme || 'inherit',
      signatureConfig: { ...DEFAULT_SIG, ...(item.signatureConfig || {}) },
      placeholderMappings: item.placeholderMappings || {},
    });
  };

  const handleCreateForInduksi = (sourceItem = null) => {
    if (data.induksiList.length === 0) {
      pushToast('Buat minimal 1 sesi Induksi terlebih dahulu untuk memplot template BA.', 'warning');
      return;
    }
    const targetInduksiId =
      filterInduksiId !== 'all'
        ? filterInduksiId
        : data.induksiList.find((i) => !data.baTemplatesByInduksi?.[i.id])?.id ||
          data.induksiList[0].id;
    const ind = data.induksiList.find((i) => i.id === targetInduksiId);
    const base = sourceItem
      ? JSON.parse(JSON.stringify(sourceItem))
      : JSON.parse(JSON.stringify(data.baTemplate));

    const nextDraft = {
      ...base,
      id: `tpl-${targetInduksiId}`,
      scopeKey: targetInduksiId,
      induksiId: targetInduksiId,
      followMaster: false,
      title: sourceItem
        ? `${base.title} — ${ind?.code || ''}`
        : `BERITA ACARA ${ind?.code?.toUpperCase() || 'INDUKSI'}`,
      baReporterScheme: ind?.baReporterScheme || 'inherit',
      signatureConfig: { ...DEFAULT_SIG, ...(base.signatureConfig || {}) },
      placeholderMappings: base.placeholderMappings || {},
    };
    setSelectedKey(targetInduksiId);
    setDraft(nextDraft);
    pushToast(
      sourceItem
        ? `Template BA disalin untuk ${ind?.code}. Klik Simpan Semua Konfigurasi untuk menerapkan.`
        : `Draft template BA baru untuk ${ind?.code} siap disusun.`,
      'info'
    );
  };

  const detected = useMemo(() => extractPlaceholders(draft.rawContent || ''), [draft.rawContent]);
  const sig = draft.signatureConfig || DEFAULT_SIG;

  // Tentukan mapping efektif untuk setiap {{tag}} yang terdeteksi
  const getTagMapping = (tagObj) => {
    const saved = draft.placeholderMappings?.[tagObj.key];
    if (saved) return saved;
    const matchedSystem = SYSTEM_KEYS_LOWER.get(tagObj.key.toLowerCase());
    if (matchedSystem) {
      return { source: 'system', systemField: matchedSystem };
    }
    return { source: 'manual', systemField: '' };
  };

  const setTagMapping = (tagKey, nextMapping) => {
    setDraft((prev) => {
      const nextMappings = {
        ...(prev.placeholderMappings || {}),
        [tagKey]: nextMapping,
      };
      let nextFields = [...(prev.extraFields || [])];
      if (nextMapping.source === 'manual') {
        const exists = nextFields.some(
          (f) => f.tagKey?.toLowerCase() === tagKey.toLowerCase()
        );
        if (!exists) {
          nextFields.push(createEmptyBAField('paragraph', tagKey));
        }
      } else {
        // Jika dipindah ke Ambil dari Sistem, hapus dari form manual jika tadinya otomatis dibuat
        nextFields = nextFields.filter(
          (f) => f.tagKey?.toLowerCase() !== tagKey.toLowerCase()
        );
      }
      return {
        ...prev,
        placeholderMappings: nextMappings,
        extraFields: nextFields,
      };
    });
  };

  const updateSig = (patch) => {
    setDraft((prev) => ({
      ...prev,
      signatureConfig: { ...(prev.signatureConfig || DEFAULT_SIG), ...patch },
    }));
  };

  const updateField = (idx, patch) => {
    setDraft((prev) => {
      const next = [...(prev.extraFields || [])];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, extraFields: next };
    });
  };

  const handleFieldTypeChange = (idx, nextType) => {
    const current = draft.extraFields[idx];
    const base = createEmptyBAField(nextType, current.tagKey);
    updateField(idx, {
      ...base,
      id: current.id,
      tagKey: current.tagKey,
      label: current.label,
      description: current.description,
      required: current.required,
    });
  };

  const moveField = (idx, dir) => {
    setDraft((prev) => {
      const next = [...(prev.extraFields || [])];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, extraFields: next };
    });
  };

  const duplicateField = (idx) => {
    setDraft((prev) => {
      const clone = {
        ...JSON.parse(JSON.stringify(prev.extraFields[idx])),
        id: `ba-f-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        tagKey: `${prev.extraFields[idx].tagKey || 'field'}_copy`,
      };
      const next = [...(prev.extraFields || [])];
      next.splice(idx + 1, 0, clone);
      return { ...prev, extraFields: next };
    });
  };

  const removeField = (idx) => {
    setDraft((prev) => ({
      ...prev,
      extraFields: (prev.extraFields || []).filter((_, i) => i !== idx),
    }));
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPendingFile(file);
    setTemplateGenerated(false);
    setDraft((prev) => ({
      ...prev,
      sourceMode: 'upload',
      sourceFileName: file.name,
    }));
    pushToast(`File "${file.name}" siap. Klik tombol Generate untuk membaca isi & {{}}.`, 'info');
    e.target.value = '';
  };

  const handleGenerateTemplate = async (overrideUrl = null) => {
    setGeneratingTemplate(true);
    try {
      let extractedText = '';
      const targetUrl = typeof overrideUrl === 'string' ? overrideUrl : draft.sourceUrl;
      if (!overrideUrl && draft.sourceMode === 'upload' && pendingFile) {
        const ext = (pendingFile.name.split('.').pop() || '').toLowerCase();
        if (ext === 'docx') {
          extractedText = await extractTextFromDocx(pendingFile);
        } else if (['txt', 'md', 'html', 'htm', 'xml'].includes(ext)) {
          extractedText = await pendingFile.text();
        }
        if (!extractedText) {
          pushToast(
            'Tidak ditemukan teks pada file tersebut. Pastikan file .docx/.txt valid.',
            'warning'
          );
        }
      } else if (targetUrl) {
        const docId = extractGoogleDocId(targetUrl);
        if (!docId) {
          pushToast('Link Google Docs tidak valid (tidak ditemukan ID dokumen).', 'warning');
          setGeneratingTemplate(false);
          return;
        }
        if (getGasUrl()) {
          const res = await callGasApi('ba.readTemplateDoc', { doc_id: docId });
          if (res?.ok && res?.data?.text) {
            extractedText = res.data.text;
          } else {
            pushToast(res?.message || 'Gagal membaca Google Docs dari Apps Script.', 'warning');
          }
        } else {
          extractedText = draft.rawContent || '';
          pushToast(
            'Mode lokal (tanpa Apps Script): menampilkan preview dari template tersimpan.',
            'info'
          );
        }
      } else {
        pushToast('Pilih file template atau tempel link Google Docs terlebih dahulu.', 'warning');
        setGeneratingTemplate(false);
        return;
      }

      if (extractedText) {
        const tags = extractPlaceholders(extractedText);
        setDraft((prev) => ({
          ...prev,
          rawContent: extractedText,
          detectedTags: tags.map((t) => t.key),
        }));
        setTemplateGenerated(true);
        pushToast(`Template berhasil digenerate — ${tags.length} tag {{...}} terdeteksi.`, 'success');
      }
    } catch (err) {
      pushToast(`Gagal generate template: ${err.message}`, 'warning');
    } finally {
      setGeneratingTemplate(false);
    }
  };

  const handleSave = () => {
    const isMaster = !draft.induksiId || draft.induksiId === 'master';
    const payload = {
      ...draft,
      followMaster: false,
      detectedTags: detected.map((d) => d.key),
    };
    saveBATemplate(payload, isMaster ? null : draft.induksiId);

    if (isMaster) {
      updateSiteSettings(
        { baReporterScheme: draft.baReporterScheme || 'facilitator' },
        null
      );
    } else {
      updateInduksiPatch(
        draft.induksiId,
        { baReporterScheme: draft.baReporterScheme || 'inherit' },
        null
      );
    }
    setSelectedKey(isMaster ? 'master' : draft.induksiId);
  };

  const targetInduksi =
    data.induksiList.find((i) => i.id === draft.induksiId) || data.induksiList[0] || null;
  const targetPlots = useMemo(() => {
    if (!targetInduksi) return [];
    return data.plotting.filter((p) => p.induksiId === targetInduksi.id);
  }, [data.plotting, targetInduksi]);
  const userMap = useMemo(() => new Map(data.users.map((u) => [u.id, u])), [data.users]);
  const firstFas = targetPlots[0] ? userMap.get(targetPlots[0].facilitatorId) : null;
  const realPesertaRows = targetPlots.map((p) => {
    const u = userMap.get(p.participantId);
    const att = data.attendance.find(
      (a) => a.induksiId === targetInduksi?.id && a.participantId === p.participantId
    );
    return {
      accountNo: u?.accountNo || '-',
      nim: u?.nim || u?.accountNo || '-',
      fullName: u?.fullName || '-',
      prodi: u?.prodi || '-',
      status: att ? att.status : 'Belum Presensi',
    };
  });
  const realBidangStudi =
    Array.from(new Set(realPesertaRows.map((r) => r.prodi).filter((x) => x && x !== '-'))).join(
      ', '
    ) || '-';
  const realTaskRows = targetPlots.map((p) => {
    const u = userMap.get(p.participantId);
    const subs = data.submissions.filter(
      (s) => s.induksiId === targetInduksi?.id && s.participantId === p.participantId
    );
    const graded = subs.filter((s) => s.score !== null && s.score !== undefined);
    const avg =
      graded.length > 0
        ? Math.round((graded.reduce((a, b) => a + Number(b.score || 0), 0) / graded.length) * 10) /
          10
        : '-';
    return {
      accountNo: u?.accountNo || '-',
      nim: u?.nim || u?.accountNo || '-',
      fullName: u?.fullName || '-',
      bidangStudi: u?.prodi || '-',
      statusLabel: graded.length > 0 ? 'Sudah Dinilai' : subs.length > 0 ? 'Terkumpul' : 'Belum',
      nilaiAkhir: avg,
    };
  });

  const mirrorBAData = {
    docNumber: `${draft.docPrefix}/${(targetInduksi?.code || 'IND1').replace(/\s+/g, '').toUpperCase()}/001`,
    reporterRole:
      draft.baReporterScheme === 'ketua_kelas' ? 'Ketua Kelas' : 'Fasilitator Pendamping',
    signedAt: nowWibIso(),
    facilitatorSignature: mirrorSigPreview,
    signatureConfig: sig,
    autoSnapshot: {
      induksiCode: targetInduksi?.code || '-',
      induksiTitle: targetInduksi?.title || '-',
      startAt: targetInduksi?.startAt || nowWibIso(),
      endAt: targetInduksi?.endAt || nowWibIso(),
      locationName: targetInduksi?.locationName || '-',
      bidangStudi: realBidangStudi,
      facilitatorName: firstFas?.fullName || '-',
      nipFasilitator: mirrorValues['ba-f-nip'] || '-',
      ketuaKelasName: '-',
      reporterName:
        draft.baReporterScheme === 'ketua_kelas' ? 'Ketua Kelas' : firstFas?.fullName || '-',
      attendanceMode:
        targetInduksi?.attendanceMode === 'facilitator' ? 'Oleh Fasilitator' : 'Presensi Mandiri',
      taskFolderUrl: targetInduksi?.taskFolderUrl || '-',
      recordingFolderUrl: targetInduksi?.recordingFolderUrl || '-',
      totalPeserta: realPesertaRows.length,
      hadir: realPesertaRows.filter((r) => String(r.status).toLowerCase() === 'hadir').length,
      izin: 0,
      sakit: 0,
      alpha: 0,
      tugasTerkumpul: realTaskRows.filter((r) => r.statusLabel !== 'Belum').length,
      pesertaRows: realPesertaRows,
      taskRows: realTaskRows,
    },
    manualValues: mirrorValues,
  };

  return (
    <div className="space-y-5">
      {/* Top Builder Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Builder: {draft.title || 'Template Berita Acara'}
          </h2>
          <p className="text-sm text-slate-500">
            Tahap 1: unggah file/link template &amp; deteksi {'{{}}'} → Tahap 2: petakan sumber sistem/manual → Tahap 3: atur pelapor, TTD &amp; preview.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {data.induksiList.length > 0 ? (
            <select
              value={filterInduksiId}
              onChange={(e) => setFilterInduksiId(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700"
            >
              <option value="all">Semua Sesi Induksi</option>
              {data.induksiList.map((ind) => (
                <option key={ind.id} value={ind.id}>
                  {ind.code}
                </option>
              ))}
            </select>
          ) : null}
          <select
            value=""
            disabled={data.induksiList.length === 0}
            onChange={(e) => {
              const src = templateItems.find((t) => t.scopeKey === e.target.value);
              if (src) handleCreateForInduksi(src);
            }}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700"
          >
            <option value="">Salin Template...</option>
            {templateItems.map((t) => (
              <option key={t.scopeKey} value={t.scopeKey}>
                Salin dari {t.displayCode}
              </option>
            ))}
          </select>
          <Button
            variant="secondary"
            icon={Plus}
            disabled={data.induksiList.length === 0}
            onClick={() => handleCreateForInduksi(null)}
          >
            Template Sesi Baru
          </Button>
          <Button icon={Save} onClick={handleSave}>
            Simpan Semua Konfigurasi
          </Button>
        </div>
      </div>

      {/* Horizontal Template Picker Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {visibleItems.map((item) => {
          const active = selectedKey === item.scopeKey;
          return (
            <button
              key={item.scopeKey}
              type="button"
              onClick={() => loadTemplateItem(item)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold transition-all ${
                active
                  ? 'bg-brand-600 text-white border-brand-600 shadow-card'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-brand-300'
              }`}
            >
              <span>{item.displayCode}</span>
              <span className={active ? 'text-white/80 font-medium' : 'text-slate-400 font-medium'}>
                {item.displayTitle}
              </span>
            </button>
          );
        })}
      </div>

      {/* 3-Step Tab Navigation (Template FIRST!) */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 1, label: `1. Template & Deteksi {{}} (${detected.length} Tag)` },
          {
            id: 2,
            label: `2. Pemetaan {{}} & Form Manual (${(draft.extraFields || []).length} Isian)`,
          },
          { id: 3, label: '3. Pengaturan Pelapor, TTD & Mirror Preview' },
        ].map((step) => {
          const isActive = activeStep === step.id;
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => setActiveStep(step.id)}
              className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                isActive
                  ? 'bg-brand-600 text-white shadow-card'
                  : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              {step.label}
            </button>
          );
        })}
      </div>

      {/* STEP 1: TEMPLATE & DETEKSI {{}} (DI AWAL) */}
      {activeStep === 1 ? (
        <Card className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">
                Upload Template (.docx / .txt / .html) — Deteksi Placeholder Otomatis
              </label>
              <label className="flex items-center gap-2.5 h-11 px-4 rounded-xl border border-dashed border-brand-300 bg-brand-50/40 hover:bg-brand-50 cursor-pointer text-xs font-bold text-brand-800">
                <UploadCloud className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {draft.sourceFileName || 'Pilih file template (.docx / .txt / .html)...'}
                </span>
                <input
                  type="file"
                  accept=".txt,.md,.html,.htm,.docx,.doc,.pdf"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">
                Atau Tempel Link Google Docs / Drive Template
              </label>
              <div className="relative">
                <Link2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="url"
                  value={draft.sourceUrl || ''}
                  onChange={(e) => {
                    const url = e.target.value;
                    const docId = extractGoogleDocId(url);
                    setDraft({
                      ...draft,
                      sourceMode: 'link',
                      sourceUrl: url,
                      sourceDocId: docId,
                    });
                    if (docId) {
                      handleGenerateTemplate(url);
                    }
                  }}
                  placeholder="https://docs.google.com/document/d/.../edit"
                  className={`${inputCls} pl-9 font-mono text-xs h-11`}
                />
              </div>
              {draft.sourceDocId ? (
                <p className="text-[11px] font-semibold text-brand-700 flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5" />
                  Doc ID terdeteksi: <span className="font-mono">{draft.sourceDocId}</span>
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <p className="text-xs text-slate-500">
              Setelah memilih file atau menempel link Google Docs, klik tombol{' '}
              <strong>Generate Template</strong> untuk memunculkan preview &amp; daftar{' '}
              <code>{'{{}}'}</code>.
            </p>
            <Button
              icon={Sparkles}
              disabled={generatingTemplate}
              onClick={() => handleGenerateTemplate()}
            >
              {generatingTemplate ? 'Membaca Template...' : 'Generate Template'}
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 uppercase">
                Plot ke Kegiatan Induksi
              </label>
              <select
                value={draft.induksiId || 'master'}
                onChange={(e) => setDraft({ ...draft, induksiId: e.target.value })}
                className={inputCls}
              >
                <option value="master">Master Template (Global)</option>
                {data.induksiList.map((ind) => (
                  <option key={ind.id} value={ind.id}>
                    {ind.code} — {ind.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2 space-y-1">
              <label className="text-[11px] font-bold text-slate-500 uppercase">
                Judul Dokumen Berita Acara
              </label>
              <input
                type="text"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                className={inputCls}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 uppercase">Prefix Surat</label>
              <input
                type="text"
                value={draft.docPrefix}
                onChange={(e) => setDraft({ ...draft, docPrefix: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>

          {templateGenerated ? (
            <div className="space-y-4 pt-3 border-t border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <ScanText className="w-4 h-4 text-brand-600" />
                  Hasil Preview Template &amp; Tag {'{{}}'} Terdeteksi ({detected.length} Tag)
                </label>
                <Button size="sm" variant="soft" onClick={() => setActiveStep(2)}>
                  Lanjut ke Pemetaan {'{{}}'} →
                </Button>
              </div>

              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 max-h-64 overflow-y-auto whitespace-pre-wrap font-mono text-xs text-slate-800 leading-relaxed">
                {draft.rawContent || 'Isi template kosong.'}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {detected.map((t) => {
                  const map = getTagMapping(t);
                  return (
                    <Badge
                      key={t.key}
                      tone={map.source === 'system' ? 'brand' : 'warning'}
                      className="font-mono text-[10px]"
                    >
                      {t.tag} ({map.source === 'system' ? 'Sistem' : 'Manual'})
                    </Badge>
                  );
                })}
              </div>
            </div>
          ) : null}
        </Card>
      ) : null}

      {/* STEP 2: PEMETAAN PLACEHOLDER {{}} (SISTEM VS MANUAL) & FORM BUILDER */}
      {activeStep === 2 ? (
        <div className="space-y-5">
          <Card className="space-y-4">
            <CardHeader
              title={`Pemetaan Placeholder {{}} (${detected.length} Terdeteksi)`}
              description="Untuk setiap tanda {{}}, pilih apakah nilainya diambil otomatis dari Header Sistem atau diisi manual oleh Fasilitator/Ketua Kelas."
              action={
                <Button size="sm" variant="soft" onClick={() => setActiveStep(3)}>
                  Lanjut ke Pengaturan &amp; Preview →
                </Button>
              }
            />

            {detected.length === 0 ? (
              <p className="text-xs text-slate-500 p-4 rounded-xl bg-slate-50 border border-slate-200">
                Belum ada tanda <code>{'{{...}}'}</code> di teks template pada Tahap 1. Tambahkan
                placeholder di Tahap 1 agar muncul di sini.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full text-xs sm:text-sm">
                  <thead className="bg-slate-50 text-slate-600 text-xs uppercase border-b border-slate-200">
                    <tr>
                      <th className="px-3.5 py-2.5 text-left w-10">#</th>
                      <th className="px-3.5 py-2.5 text-left">Tag Placeholder</th>
                      <th className="px-3.5 py-2.5 text-left w-48">Sumber Data</th>
                      <th className="px-3.5 py-2.5 text-left">
                        Header Sistem Terhubung / Label Form Manual
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {detected.map((tagObj, idx) => {
                      const map = getTagMapping(tagObj);
                      const linkedField = (draft.extraFields || []).find(
                        (f) => f.tagKey?.toLowerCase() === tagObj.key.toLowerCase()
                      );
                      return (
                        <tr key={tagObj.key} className="hover:bg-slate-50/70">
                          <td className="px-3.5 py-3 text-slate-400 font-bold tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="px-3.5 py-3">
                            <p className="font-bold text-slate-900">{keyToLabel(tagObj.key)}</p>
                            <p className="font-mono text-[11px] text-brand-700">{tagObj.tag}</p>
                          </td>
                          <td className="px-3.5 py-3">
                            <select
                              value={map.source}
                              onChange={(e) => {
                                const nextSrc = e.target.value;
                                const defaultSys =
                                  SYSTEM_KEYS_LOWER.get(tagObj.key.toLowerCase()) ||
                                  SYSTEM_HEADER_OPTIONS[0].key;
                                setTagMapping(tagObj.key, {
                                  source: nextSrc,
                                  systemField: nextSrc === 'system' ? defaultSys : '',
                                });
                              }}
                              className={inputCls}
                            >
                              <option value="system">Ambil dari Sistem</option>
                              <option value="manual">Isi Manual (Form)</option>
                            </select>
                          </td>
                          <td className="px-3.5 py-3">
                            {map.source === 'system' ? (
                              <div className="flex items-center gap-2">
                                <Database className="w-4 h-4 text-brand-600 shrink-0" />
                                <select
                                  value={map.systemField || ''}
                                  onChange={(e) =>
                                    setTagMapping(tagObj.key, {
                                      source: 'system',
                                      systemField: e.target.value,
                                    })
                                  }
                                  className={inputCls}
                                >
                                  {SYSTEM_HEADER_OPTIONS.map((opt) => (
                                    <option key={opt.key} value={opt.key}>
                                      {opt.key} — {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2">
                                <Edit3 className="w-4 h-4 text-amber-600 shrink-0" />
                                <span className="text-xs text-slate-600">
                                  Terhubung ke form manual:{' '}
                                  <strong className="text-slate-900">
                                    {linkedField?.label || keyToLabel(tagObj.key)}
                                  </strong>{' '}
                                  ({linkedField?.type || 'paragraph'})
                                </span>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* Detail Form Isian Manual (Fasilitator / Ketua Kelas) */}
          <Card className="space-y-4">
            <CardHeader
              title={`Detail Isian Form Manual (${(draft.extraFields || []).length} Item)`}
              description="Atur tipe input, urutan, dan status wajib untuk placeholder yang dipilih Isi Manual."
              action={
                <Button
                  size="sm"
                  icon={Plus}
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      extraFields: [
                        ...(prev.extraFields || []),
                        createEmptyBAField('paragraph'),
                      ],
                    }))
                  }
                >
                  Tambah Isian Manual
                </Button>
              }
            />

            <div className="space-y-3">
              {(draft.extraFields || []).map((field, idx) => (
                <div
                  key={field.id}
                  className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-brand-700">#{idx + 1}</span>
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-slate-600">
                        {`{{${field.tagKey || field.id}}}`}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveField(idx, -1)}
                        disabled={idx === 0}
                        className="p-1 rounded-lg text-slate-500 hover:bg-white disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveField(idx, 1)}
                        disabled={idx === (draft.extraFields || []).length - 1}
                        className="p-1 rounded-lg text-slate-500 hover:bg-white disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateField(idx)}
                        className="p-1 rounded-lg text-slate-500 hover:bg-white"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeField(idx)}
                        className="p-1 rounded-lg text-rose-500 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      type="text"
                      value={field.label}
                      onChange={(e) => updateField(idx, { label: e.target.value })}
                      placeholder="Label Pertanyaan"
                      className="sm:col-span-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold"
                    />
                    <select
                      value={field.type}
                      onChange={(e) => handleFieldTypeChange(idx, e.target.value)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold"
                    >
                      {FIELD_TYPES.filter((t) => t.value !== 'file_upload').map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(field.required)}
                        onChange={(e) => updateField(idx, { required: e.target.checked })}
                        className="accent-brand-600 rounded"
                      />
                      Wajib diisi
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      ) : null}

      {/* STEP 3: PENGATURAN PELAPOR, TTD & MIRROR PREVIEW */}
      {activeStep === 3 ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-6 space-y-4">
            <Card className="space-y-4">
              <CardHeader
                title="Pengaturan Pelapor & Kop Surat"
                description="Tentukan pihak pembuat Berita Acara serta identitas kop surat."
              />
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Penanggung Jawab Pembuat BA
                  </label>
                  <select
                    value={draft.baReporterScheme || 'inherit'}
                    onChange={(e) => setDraft({ ...draft, baReporterScheme: e.target.value })}
                    className={inputCls}
                  >
                    {draft.induksiId && draft.induksiId !== 'master' ? (
                      <option value="inherit">Ikuti Pengaturan Global</option>
                    ) : null}
                    <option value="facilitator">Oleh Fasilitator</option>
                    <option value="ketua_kelas">Oleh Ketua Kelas</option>
                    <option value="both">Keduanya (Fasilitator &amp; Ketua)</option>
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-500 uppercase">
                      Nama Institusi
                    </label>
                    <input
                      type="text"
                      value={draft.headerInstansi}
                      onChange={(e) => setDraft({ ...draft, headerInstansi: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-500 uppercase">
                      Fakultas / Program
                    </label>
                    <input
                      type="text"
                      value={draft.headerFakultas}
                      onChange={(e) => setDraft({ ...draft, headerFakultas: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                </div>
              </div>
            </Card>

            <Card className="space-y-4 border-brand-200/80">
              <CardHeader
                title="Kolom Tanda Tangan Fasilitator (Behind Text)"
                description="Sesuaikan ukuran kotak/tabel dan gambar tanda tangan."
                action={
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer bg-brand-50 px-3 py-1.5 rounded-xl border border-brand-200">
                    <input
                      type="checkbox"
                      checked={Boolean(sig.behindText)}
                      onChange={(e) => updateSig({ behindText: e.target.checked })}
                      className="accent-brand-600 w-4 h-4 rounded"
                    />
                    Behind Text
                  </label>
                }
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <div className="flex justify-between font-bold text-slate-700">
                    <span>Lebar TTD</span>
                    <span className="tabular-nums text-brand-700">{sig.widthPx} px</span>
                  </div>
                  <input
                    type="range"
                    min={80}
                    max={280}
                    value={sig.widthPx}
                    onChange={(e) => updateSig({ widthPx: Number(e.target.value) })}
                    className="w-full accent-brand-600"
                  />
                </label>
                <label className="space-y-1">
                  <div className="flex justify-between font-bold text-slate-700">
                    <span>Tinggi TTD</span>
                    <span className="tabular-nums text-brand-700">{sig.heightPx} px</span>
                  </div>
                  <input
                    type="range"
                    min={36}
                    max={140}
                    value={sig.heightPx}
                    onChange={(e) => updateSig({ heightPx: Number(e.target.value) })}
                    className="w-full accent-brand-600"
                  />
                </label>
                <label className="space-y-1">
                  <div className="flex justify-between font-bold text-slate-700">
                    <span>Lebar Kotak</span>
                    <span className="tabular-nums text-brand-700">{sig.boxWidthPx} px</span>
                  </div>
                  <input
                    type="range"
                    min={200}
                    max={380}
                    value={sig.boxWidthPx}
                    onChange={(e) => updateSig({ boxWidthPx: Number(e.target.value) })}
                    className="w-full accent-brand-600"
                  />
                </label>
                <label className="space-y-1">
                  <div className="flex justify-between font-bold text-slate-700">
                    <span>Tinggi Kotak</span>
                    <span className="tabular-nums text-brand-700">{sig.boxHeightPx} px</span>
                  </div>
                  <input
                    type="range"
                    min={96}
                    max={180}
                    value={sig.boxHeightPx}
                    onChange={(e) => updateSig({ boxHeightPx: Number(e.target.value) })}
                    className="w-full accent-brand-600"
                  />
                </label>
              </div>
              <div className="flex items-center justify-between pt-1">
                <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer">
                  <PenTool className="w-3.5 h-3.5" />
                  Uji Gambar TTD
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const reader = new FileReader();
                      reader.onload = () => setMirrorSigPreview(String(reader.result || ''));
                      reader.readAsDataURL(f);
                    }}
                  />
                </label>
                {mirrorSigPreview ? (
                  <button
                    type="button"
                    onClick={() => setMirrorSigPreview('')}
                    className="text-xs font-semibold text-rose-600 hover:underline"
                  >
                    Hapus Contoh TTD
                  </button>
                ) : null}
              </div>
            </Card>

            <Card className="space-y-3">
              <CardHeader
                title="Simulasi Pengisian Form Manual"
                description="Isian di bawah ini langsung terlihat di Mirror Preview sebelah kanan."
              />
              <DynamicFormRenderer
                fields={draft.extraFields || []}
                values={mirrorValues}
                onChange={setMirrorValues}
              />
            </Card>
          </div>

          <div className="xl:col-span-6 space-y-3 xl:sticky xl:top-4">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-brand-700">
                <Eye className="w-4 h-4" />
                Mirror Preview Berita Acara
              </div>
              <Badge tone="brand">Live</Badge>
            </div>
            <div className="max-h-[82vh] overflow-y-auto rounded-2xl">
              <BeritaAcaraDocument
                template={draft}
                beritaAcara={mirrorBAData}
                verificationBaseUrl={data.siteSettings?.verificationBaseUrl}
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
