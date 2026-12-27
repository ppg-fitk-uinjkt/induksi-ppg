import React, { useMemo, useState } from 'react';
import {
  Save,
  Plus,
  Trash2,
  Sparkles,
  UploadCloud,
  Link2,
  ScanText,
  FileText,
  Eye,
  PenTool,
  ArrowUp,
  ArrowDown,
  Copy,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { FIELD_TYPES } from '../../data/seedData.js';
import {
  AUTOFILL_VARIABLE_META,
  extractGoogleDocId,
  extractPlaceholders,
  keyToLabel,
} from '../../utils/templateParser.js';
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

function createEmptyBAField(type = 'paragraph') {
  const needsOptions = ['radio', 'checkbox', 'select'].includes(type);
  const id = `ba-f-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  return {
    id,
    tagKey: `field_${Math.random().toString(36).slice(2, 6)}`,
    type,
    label: 'Pertanyaan Berita Acara Baru',
    description: '',
    placeholder: '',
    required: false,
    options: needsOptions ? ['Opsi 1', 'Opsi 2'] : undefined,
  };
}

export function BATemplateManager() {
  const { data, saveBATemplate, updateSiteSettings, updateInduksiPatch, pushToast } = useApp();
  const [filterInduksiId, setFilterInduksiId] = useState('all');

  // Gabungkan Master Template + semua Template per-Induksi menjadi daftar yang seragam seperti Form Builder Tugas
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
  }));
  const [mirrorValues, setMirrorValues] = useState({});
  const [mirrorSigPreview, setMirrorSigPreview] = useState('');

  const loadTemplateItem = (item) => {
    const ind = data.induksiList.find((i) => i.id === item.induksiId);
    setSelectedKey(item.scopeKey);
    setDraft({
      ...JSON.parse(JSON.stringify(item)),
      baReporterScheme:
        item.scopeKey === 'master'
          ? data.siteSettings?.baReporterScheme || 'facilitator'
          : ind?.baReporterScheme || 'inherit',
      signatureConfig: { ...DEFAULT_SIG, ...(item.signatureConfig || {}) },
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
    };
    setSelectedKey(targetInduksiId);
    setDraft(nextDraft);
    pushToast(
      sourceItem
        ? `Template BA disalin untuk ${ind?.code}. Klik Simpan untuk menerapkan.`
        : `Draft template BA baru untuk ${ind?.code} siap disusun.`,
      'info'
    );
  };

  const detected = useMemo(() => extractPlaceholders(draft.rawContent || ''), [draft.rawContent]);
  const autoDetected = detected.filter((d) => d.isAutoFill);
  const customDetected = detected.filter((d) => !d.isAutoFill);
  const sig = draft.signatureConfig || DEFAULT_SIG;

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
    const base = createEmptyBAField(nextType);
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
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (['txt', 'md', 'html', 'htm', 'xml'].includes(ext)) {
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || '');
        const tags = extractPlaceholders(text);
        setDraft((prev) => ({
          ...prev,
          sourceMode: 'upload',
          sourceFileName: file.name,
          rawContent: text,
          detectedTags: tags.map((t) => t.key),
        }));
        pushToast(`File "${file.name}" terbaca — ${tags.length} tag {{...}} terdeteksi.`, 'success');
      };
      reader.readAsText(file);
    } else {
      setDraft((prev) => ({ ...prev, sourceMode: 'upload', sourceFileName: file.name }));
      pushToast(`File "${file.name}" dilampirkan. Paste teksnya untuk deteksi {{...}}.`, 'info');
    }
    e.target.value = '';
  };

  const syncCustomTagsToForm = () => {
    if (customDetected.length === 0) {
      pushToast('Tidak ada tag kustom baru.', 'info');
      return;
    }
    const existingKeys = new Set((draft.extraFields || []).map((f) => f.tagKey).filter(Boolean));
    const additions = customDetected
      .filter((d) => !existingKeys.has(d.key))
      .map((d) => ({
        id: `ba-f-${d.key}-${Date.now()}`,
        tagKey: d.key,
        type: 'paragraph',
        label: keyToLabel(d.key),
        placeholder: `Isi nilai untuk {{${d.key}}}...`,
        required: true,
      }));
    if (additions.length === 0) {
      pushToast('Semua tag kustom sudah ada di form.', 'info');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      extraFields: [...(prev.extraFields || []), ...additions],
      detectedTags: detected.map((d) => d.key),
    }));
    pushToast(`${additions.length} field baru ditambahkan otomatis!`, 'success');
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

  const targetInduksi = data.induksiList.find((i) => i.id === draft.induksiId);
  const mirrorBAData = {
    docNumber: `${draft.docPrefix}/${(targetInduksi?.code || 'IND1').replace(/\s+/g, '').toUpperCase()}/001`,
    reporterRole:
      draft.baReporterScheme === 'ketua_kelas' ? 'Ketua Kelas' : 'Fasilitator Pendamping',
    signedAt: new Date().toISOString(),
    facilitatorSignature: mirrorSigPreview,
    signatureConfig: sig,
    autoSnapshot: {
      induksiCode: targetInduksi?.code || 'Master Preview',
      induksiTitle: targetInduksi?.title || 'Contoh Judul Sesi Induksi',
      startAt: targetInduksi?.startAt || '2026-12-26T08:00',
      endAt: targetInduksi?.endAt || '2026-12-26T16:00',
      locationName: targetInduksi?.locationName || 'Gedung FITK UIN Jakarta',
      bidangStudi: 'Pendidikan Matematika',
      facilitatorName: 'Dr. Nama Fasilitator, M.Pd.',
      nipFasilitator: '198501012010011001',
      ketuaKelasName: 'Nama Ketua Kelas',
      reporterName:
        draft.baReporterScheme === 'ketua_kelas'
          ? 'Nama Ketua Kelas'
          : 'Dr. Nama Fasilitator, M.Pd.',
      attendanceMode: targetInduksi?.attendanceMode === 'facilitator' ? 'Oleh Fasilitator' : 'Presensi Mandiri',
      taskFolderUrl: targetInduksi?.taskFolderUrl || 'https://drive.google.com/drive/folders/folder-tugas',
      recordingFolderUrl:
        targetInduksi?.recordingFolderUrl || 'https://drive.google.com/drive/folders/folder-rekaman',
      totalPeserta: 2,
      hadir: 2,
      izin: 0,
      sakit: 0,
      alpha: 0,
      tugasTerkumpul: 2,
      pesertaRows: [
        { accountNo: '2026010001', nim: '2601100001', fullName: 'Contoh Peserta 1', status: 'Hadir' },
        { accountNo: '2026010002', nim: '2601100002', fullName: 'Contoh Peserta 2', status: 'Hadir' },
      ],
      taskRows: [
        {
          accountNo: '2026010001',
          nim: '2601100001',
          fullName: 'Contoh Peserta 1',
          attempts: [{ score: 90, feedback: 'Sangat baik' }],
        },
        {
          accountNo: '2026010002',
          nim: '2601100002',
          fullName: 'Contoh Peserta 2',
          attempts: [
            { score: 72, feedback: 'Perlu revisi' },
            { score: 88, feedback: 'Sudah diperbaiki' },
          ],
        },
      ],
    },
    manualValues: mirrorValues,
  };

  return (
    <div className="space-y-5">
      {/* Header matching AssignmentBuilder */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Template Berita Acara + Mirror Preview
          </h2>
          <p className="text-sm text-slate-500">
            Sama seperti Form Builder Tugas: buat &amp; plot Berita Acara per kegiatan Induksi, atau salin dari Master / template yang ada.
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
            className="h-10 rounded-xl border border-brand-200 bg-brand-50 px-3 text-xs font-bold text-brand-800"
          >
            <option value="">Ikuti / Salin Template BA...</option>
            {templateItems.map((t) => (
              <option key={t.scopeKey} value={t.scopeKey}>
                Salin dari {t.displayCode} — {t.displayTitle}
              </option>
            ))}
          </select>
          <Button
            icon={Plus}
            disabled={data.induksiList.length === 0}
            onClick={() => handleCreateForInduksi(null)}
          >
            Template BA Baru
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

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT: Editor (7 cols) */}
        <div className="xl:col-span-7 space-y-4">
          {/* Metadata & Plotting ke Sesi Induksi (persis AssignmentBuilder!) */}
          <Card className="space-y-3" padding="p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                Plotting &amp; Identitas Template Berita Acara
              </p>
              <Button size="sm" icon={Save} onClick={handleSave}>
                Simpan Template
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 uppercase">
                  Plot ke Kegiatan Induksi
                </label>
                <select
                  value={draft.induksiId || 'master'}
                  onChange={(e) => setDraft({ ...draft, induksiId: e.target.value })}
                  className={inputCls}
                >
                  <option value="master">Master Template (Default Global)</option>
                  {data.induksiList.map((ind) => (
                    <option key={ind.id} value={ind.id}>
                      {ind.code} — {ind.title}
                    </option>
                  ))}
                </select>
              </div>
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
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <label className="text-[11px] font-bold text-slate-500 uppercase">Judul Dokumen</label>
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 uppercase">Nama Institusi</label>
                <input
                  type="text"
                  value={draft.headerInstansi}
                  onChange={(e) => setDraft({ ...draft, headerInstansi: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 uppercase">Fakultas / Program</label>
                <input
                  type="text"
                  value={draft.headerFakultas}
                  onChange={(e) => setDraft({ ...draft, headerFakultas: e.target.value })}
                  className={inputCls}
                />
              </div>
            </div>
          </Card>

          {/* Upload / Link Source + {{}} Detector */}
          <Card className="space-y-4">
            <CardHeader
              title="Sumber Template Dokumen & Deteksi {{ }}"
              description="Upload file atau tempel link Google Docs dengan penanda {{variabel}}."
              action={
                <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, sourceMode: 'upload' })}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold ${
                      draft.sourceMode === 'upload' ? 'bg-white text-brand-700 shadow-card' : 'text-slate-500'
                    }`}
                  >
                    <UploadCloud className="w-3.5 h-3.5" />
                    Upload
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, sourceMode: 'link' })}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold ${
                      draft.sourceMode === 'link' ? 'bg-white text-brand-700 shadow-card' : 'text-slate-500'
                    }`}
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    Link Docs
                  </button>
                </div>
              }
            />

            {draft.sourceMode === 'upload' ? (
              <label className="flex flex-col items-center justify-center gap-1.5 p-5 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 hover:border-brand-400 cursor-pointer text-center">
                <UploadCloud className="w-5 h-5 text-brand-600" />
                <p className="text-xs font-bold text-slate-800">
                  {draft.sourceFileName || 'Klik untuk upload file template (.txt/.md/.html/.docx)'}
                </p>
                <input
                  type="file"
                  accept=".txt,.md,.html,.htm,.docx,.doc,.pdf"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            ) : (
              <div className="space-y-1.5">
                <input
                  type="url"
                  value={draft.sourceUrl || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      sourceUrl: e.target.value,
                      sourceDocId: extractGoogleDocId(e.target.value),
                    })
                  }
                  placeholder="https://docs.google.com/document/d/.../edit"
                  className={`${inputCls} font-mono text-xs`}
                />
                {draft.sourceDocId ? (
                  <p className="text-[11px] font-semibold text-brand-700 flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5" />
                    Doc ID: <span className="font-mono">{draft.sourceDocId}</span>
                  </p>
                ) : null}
              </div>
            )}

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <ScanText className="w-4 h-4 text-brand-600" />
                  Isi Teks Template ({detected.length} tag)
                </label>
                <Button size="sm" variant="soft" icon={Sparkles} onClick={syncCustomTagsToForm}>
                  Sinkron Tag Kustom → Form ({customDetected.length})
                </Button>
              </div>
              <textarea
                rows={5}
                value={draft.rawContent || ''}
                onChange={(e) => setDraft({ ...draft, rawContent: e.target.value })}
                className={`${inputCls} font-mono text-xs leading-relaxed`}
              />
              <div className="flex flex-wrap gap-1.5">
                {autoDetected.map((t) => (
                  <Badge key={t.key} tone="brand" className="font-mono text-[10px]">
                    {t.tag}
                  </Badge>
                ))}
                {customDetected.map((t) => (
                  <Badge key={t.key} tone="warning" className="font-mono text-[10px]">
                    {t.tag}
                  </Badge>
                ))}
              </div>
              <details className="pt-1">
                <summary className="text-[11px] font-bold text-brand-700 cursor-pointer">
                  Klik untuk sisipkan variabel auto-fill ({Object.keys(AUTOFILL_VARIABLE_META).length})
                </summary>
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {Object.keys(AUTOFILL_VARIABLE_META).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          rawContent: `${prev.rawContent || ''}\n{{${key}}}`,
                        }))
                      }
                      className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-brand-100 text-[10px] font-mono font-bold text-slate-700"
                    >
                      + {`{{${key}}}`}
                    </button>
                  ))}
                </div>
              </details>
            </div>
          </Card>

          {/* Pengaturan Kolom TTD Behind Text */}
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
                <PenTool className="w-3.5 h-3.5 text-brand-600" />
                Uji Contoh TTD (PNG)
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const r = new FileReader();
                    r.onload = () => setMirrorSigPreview(String(r.result || ''));
                    r.readAsDataURL(f);
                    e.target.value = '';
                  }}
                  className="hidden"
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

          {/* Rich Dynamic Field Builder (identical to AssignmentBuilder!) */}
          <div className="space-y-3">
            {(draft.extraFields || []).map((field, idx) => (
              <Card key={field.id} padding="p-4" className="space-y-3 border-l-4 border-l-brand-600">
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="flex-1 space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase">
                      Field BA #{idx + 1}
                    </label>
                    <input
                      type="text"
                      value={field.label}
                      onChange={(e) => updateField(idx, { label: e.target.value })}
                      className={`${inputCls} font-semibold`}
                    />
                  </div>
                  <div className="sm:w-36 space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase">
                      Tag {'{{key}}'}
                    </label>
                    <input
                      type="text"
                      value={field.tagKey || ''}
                      onChange={(e) => updateField(idx, { tagKey: e.target.value })}
                      className={`${inputCls} font-mono text-xs`}
                    />
                  </div>
                  <div className="sm:w-44 space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase">
                      Tipe Input
                    </label>
                    <select
                      value={field.type}
                      onChange={(e) => handleFieldTypeChange(idx, e.target.value)}
                      className={inputCls}
                    >
                      {FIELD_TYPES.filter((t) => t.value !== 'file_upload').map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {['radio', 'checkbox', 'select'].includes(field.type) ? (
                  <div className="space-y-2 rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                    <p className="text-[10px] font-bold text-slate-500 uppercase">Opsi Pilihan</p>
                    {(field.options || []).map((opt, oIdx) => (
                      <div key={oIdx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={opt}
                          onChange={(e) => {
                            const nextOpts = [...(field.options || [])];
                            nextOpts[oIdx] = e.target.value;
                            updateField(idx, { options: nextOpts });
                          }}
                          className={`${inputCls} py-1.5 text-xs`}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateField(idx, {
                              options: (field.options || []).filter((_, i) => i !== oIdx),
                            })
                          }
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                    <Button
                      size="sm"
                      variant="soft"
                      icon={Plus}
                      onClick={() =>
                        updateField(idx, {
                          options: [...(field.options || []), `Opsi ${(field.options?.length || 0) + 1}`],
                        })
                      }
                    >
                      Tambah Opsi
                    </Button>
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(field.required)}
                      onChange={(e) => updateField(idx, { required: e.target.checked })}
                      className="accent-brand-600 w-4 h-4 rounded"
                    />
                    Wajib diisi
                  </label>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveField(idx, -1)}
                      disabled={idx === 0}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveField(idx, 1)}
                      disabled={idx === (draft.extraFields || []).length - 1}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateField(idx)}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeField(idx)}
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </Card>
            ))}

            <Button
              variant="secondary"
              className="w-full border-dashed border-2"
              icon={Plus}
              onClick={() =>
                setDraft((prev) => ({
                  ...prev,
                  extraFields: [...(prev.extraFields || []), createEmptyBAField('paragraph')],
                }))
              }
            >
              Tambah Field Berita Acara Baru
            </Button>
          </div>
        </div>

        {/* RIGHT: STICKY MIRROR PREVIEW (5 cols) */}
        <div className="xl:col-span-5 xl:sticky xl:top-20 space-y-4 max-h-[calc(100vh-6rem)] overflow-y-auto pr-1">
          <div className="flex items-center justify-between">
            <Badge tone="brand" icon={Eye}>
              Mirror Preview Real-Time
            </Badge>
            <span className="text-[11px] text-slate-500 font-medium">
              {targetInduksi ? `Khusus ${targetInduksi.code}` : 'Master Template'}
            </span>
          </div>

          <BeritaAcaraDocument template={draft} beritaAcara={mirrorBAData} />

          <Card className="space-y-3 bg-slate-50/70" padding="p-4">
            <p className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
              Mirror Form Input Pengisi
            </p>
            <DynamicFormRenderer
              fields={draft.extraFields || []}
              values={mirrorValues}
              onChange={setMirrorValues}
            />
          </Card>
        </div>
      </div>
    </div>
  );
}
